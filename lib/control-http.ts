// CC.01 — /api/control/* router for WarLike Control Center.
// Browser identity: a Control bearer obtained by PKCE, kept in memory by the console,
// sent with credentials:'omit'. The Server cookie is used only on Server's own origin
// (consent and owner access management). CORS: exact Control Center origin, no credentials.
import {CONTROL_ORIGIN,permissionSummary,type ControlPrincipal} from './control-contract.ts';
import {issueControlCode,exchangeControlCode,controlPrincipal,revokeControlSession} from './control-sessions.ts';
import {setControlMembership,listControlAccess} from './control-access.ts';
import {requestApproval,decideApproval,listApprovals,authorizeControlAction} from './control-approvals.ts';
import {recordControlAudit} from './control-audit.ts';
import {validState} from './heart-pairing.ts';
import {session,mustChange} from './warlike-auth.ts';
import {tokenFrom} from './warlike-auth-http.ts';
import {authorizePrincipal} from './application-access.ts';
import {rateLimit} from './security-store.ts';
import {limitApiRequest,requestRateScope} from './request-security.ts';
import {HttpError,errorResponse,readJsonObject} from './security.ts';
import type {Principal} from './policy.ts';

export type ControlEnvironment={DB?:D1Database;WARLIKE_AUTH_ENABLED?:string;[key:string]:unknown};
export type ControlContext={db:D1Database;env:ControlEnvironment;user:ControlPrincipal&{expiresAt:number};request:Request;url:URL;
 /** Server-side permission gate; throws 403 and audits the refusal. */
 authorize:(action:string,projectId?:string,options?:{approvalId?:unknown;params?:unknown})=>Promise<unknown>};
export type ControlRoute={method:string;pattern:RegExp;handle:(ctx:ControlContext,match:RegExpMatchArray)=>Promise<Response>};
// Later lots (CC.02 connectors, CC.03 GitHub) register their routes here.
const extraRoutes:ControlRoute[]=[];
export function registerControlRoutes(routes:ControlRoute[]){for(const r of routes)if(!extraRoutes.includes(r))extraRoutes.push(r)}

export const isControlEndpoint=(path:string)=>/^\/api\/control(?:\/|$)/.test(path);
export const controlJson=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const bearer=(request:Request)=>request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
function sameServerOrigin(request:Request){const url=new URL(request.url);if(url.protocol!=='https:'||request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')throw new HttpError(403,'Origine refusée.')}
async function cookieUser(db:D1Database,request:Request):Promise<Principal>{
 const user=await session(db,tokenFrom(request));if(!user)throw new HttpError(401,'Connexion WarLike requise.');
 await authorizePrincipal(db,user,new URL(request.url));
 if(await mustChange(db,user.id))throw new HttpError(403,'Remplace tes identifiants temporaires avant de continuer.');
 return user;
}
async function budget(db:D1Database,id:string,request:Request){await limitApiRequest(db,id,request);await rateLimit(db,id,'control:'+requestRateScope(request.method,new URL(request.url).pathname),request.method==='GET'?120:30)}

export async function controlHttp(request:Request,env:ControlEnvironment):Promise<Response>{
 const url=new URL(request.url),origin=request.headers.get('origin');
 const serverOnly=url.pathname==='/api/control/authorize'||url.pathname==='/api/control/access';
 let response:Response;
 try{
  if(!isControlEndpoint(url.pathname))throw new HttpError(404,'Route introuvable.');
  // Default deny on origins: only Server itself (consent/admin) or the exact console origin.
  if(origin&&origin!==url.origin&&(serverOnly||origin!==CONTROL_ORIGIN))throw new HttpError(403,'Origine refusée.');
  if(request.method==='OPTIONS'){
   if(serverOnly||origin!==CONTROL_ORIGIN)throw new HttpError(403,'Prévol refusé.');
   response=new Response(null,{status:204});
  }else{
   if(!env.DB||env.WARLIKE_AUTH_ENABLED!=='true')throw new HttpError(503,'Connexion WarLike ou base de données indisponible.');
   const db=env.DB;
   if(url.pathname==='/api/control/access'){
    const user=await cookieUser(db,request);if(user.role!=='owner')throw new HttpError(403,'Gestion des accès réservée au propriétaire.');await budget(db,user.id,request);
    if(request.method==='GET')response=controlJson(await listControlAccess(db));
    else if(request.method==='POST'){sameServerOrigin(request);const input=await readJsonObject(request,8192);await setControlMembership(db,user,input.memberId,input.role,input.projects,input.enabled);response=controlJson({updated:true})}
    else throw new HttpError(405,'Méthode non autorisée.');
   }else if(url.pathname==='/api/control/authorize'){
    if(request.method!=='POST')throw new HttpError(405,'Méthode non autorisée.');sameServerOrigin(request);
    const user=await cookieUser(db,request);await budget(db,user.id,request);const input=await readJsonObject(request,2048);
    if(!validState(input.state))throw new HttpError(400,'État d’association invalide.');
    const code=await issueControlCode(db,user,input.challenge);
    await recordControlAudit(db,user.id,'session.authorize','allowed');
    response=controlJson({redirect:CONTROL_ORIGIN+'/#warlike_control_code='+encodeURIComponent(code)+'&state='+encodeURIComponent(input.state)});
   }else if(url.pathname==='/api/control/exchange'){
    if(request.method!=='POST')throw new HttpError(405,'Méthode non autorisée.');
    if(origin!==CONTROL_ORIGIN)throw new HttpError(403,'Échange réservé au Control Center.');
    await rateLimit(db,request.headers.get('cf-connecting-ip')||'unknown-client','control-code-exchange',20,900);
    const input=await readJsonObject(request,2048),issued=await exchangeControlCode(db,input.code,input.verifier);
    if(!issued){await recordControlAudit(db,null,'session.exchange','denied');throw new HttpError(401,'Code invalide, expiré ou déjà utilisé.')}
    await recordControlAudit(db,issued.memberId,'session.exchange','allowed');
    response=controlJson({token:issued.token,expiresAt:issued.expiresAt});
   }else{
    const token=bearer(request),user=await controlPrincipal(db,token);
    if(!user||!token)throw new HttpError(401,'Session Control Center absente, expirée ou révoquée.');
    await authorizePrincipal(db,user,url);await budget(db,user.id,request);
    const ctx:ControlContext={db,env,user,request,url,authorize:(action,projectId,options)=>authorizeControlAction(db,user,action,projectId,options)};
    response=await bearerRoute(ctx,token);
   }
  }
 }catch(error){response=errorResponse(error)}
 return controlCors(request,response);
}

async function bearerRoute(ctx:ControlContext,token:string):Promise<Response>{
 const {db,user,request,url}=ctx,path=url.pathname,method=request.method;
 if(path==='/api/control/me'&&method==='GET'){
  await ctx.authorize('control.read');
  return controlJson({userId:user.id,displayName:user.name,role:user.controlRole,projects:user.projects,expiresAt:user.expiresAt,permissions:permissionSummary(user)});
 }
 if(path==='/api/control/revoke'&&method==='POST'){await readJsonObject(request,1024);await revokeControlSession(db,token);await recordControlAudit(db,user.id,'session.revoke','allowed');return controlJson({revoked:true})}
 if(path==='/api/control/permissions/check'&&method==='POST'){
  // Read-only preview for the UI; never consumes an approval and is not an authorization.
  const input=await readJsonObject(request,2048);const {can,isControlAction,requiresApproval}=await import('./control-contract.ts');
  return controlJson({allowed:can(user,input.action,input.projectId),requiresApproval:isControlAction(input.action)&&requiresApproval(input.action)});
 }
 if(path==='/api/control/approvals'){
  if(method==='GET'){await ctx.authorize('control.read');return controlJson({approvals:await listApprovals(db,user)})}
  if(method==='POST'){const input=await readJsonObject(request,12288);return controlJson(await requestApproval(db,user,{action:input.action,projectId:input.projectId,params:input.params,summary:input.summary}),201)}
  throw new HttpError(405,'Méthode non autorisée.');
 }
 const decision=path.match(/^\/api\/control\/approvals\/([0-9a-f-]{36})\/decision$/);
 if(decision){if(method!=='POST')throw new HttpError(405,'Méthode non autorisée.');const input=await readJsonObject(request,1024);return controlJson(await decideApproval(db,user,decision[1],input.decision))}
 if(path==='/api/control/audit'&&method==='GET'){
  await ctx.authorize('audit.read');
  const rows=await db.prepare('SELECT id,actor_id,action,project_id,target_id,outcome,detail,created_at FROM control_audit ORDER BY created_at DESC LIMIT 200').all();
  return controlJson({events:rows.results});
 }
 for(const route of extraRoutes){if(route.method!==method)continue;const match=path.match(route.pattern);if(match)return route.handle(ctx,match)}
 throw new HttpError(404,'Route introuvable.');
}

export function controlCors(request:Request,response:Response):Response{
 const url=new URL(request.url),origin=request.headers.get('origin');
 if(!isControlEndpoint(url.pathname)||origin!==CONTROL_ORIGIN||url.pathname==='/api/control/authorize'||url.pathname==='/api/control/access')return response;
 const headers=new Headers(response.headers);headers.set('Access-Control-Allow-Origin',CONTROL_ORIGIN);
 const vary=new Set((headers.get('Vary')||'').split(',').map(x=>x.trim()).filter(Boolean));vary.add('Origin');headers.set('Vary',[...vary].join(', '));
 headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');headers.set('Access-Control-Allow-Headers','Authorization, Content-Type');headers.set('Access-Control-Max-Age','600');
 return new Response(response.body,{status:response.status,headers});
}
