// PC.SYNC.01 — /api/desktop/* for WarLike DeskTop. Bearer from the desktop's PKCE pairing,
// kept in memory by the desktop and sent without cookies. Exact-origin CORS, no credentials.
import {DESKTOP_ORIGIN,desktopPairing,usage,listFiles,readFile,writeFile,deleteFile,readPrefs,writePrefs,setDesktopAccess,DESKTOP_MAX_FILE,SYNCED_PREFS,type DesktopPrincipal} from './desktop-sync.ts';
import {validState} from './heart-pairing.ts';
import {session,mustChange} from './warlike-auth.ts';
import {tokenFrom} from './warlike-auth-http.ts';
import {authorizePrincipal} from './application-access.ts';
import {rateLimit} from './security-store.ts';
import {limitApiRequest,requestRateScope} from './request-security.ts';
import {HttpError,errorResponse,readJsonObject,readLimitedBytes} from './security.ts';
import type {Principal} from './policy.ts';

export type DesktopEnvironment={DB?:D1Database;BUCKET?:R2Bucket;WARLIKE_AUTH_ENABLED?:string};
export const isDesktopEndpoint=(path:string)=>/^\/api\/desktop(?:\/|$)/.test(path);
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const bearer=(request:Request)=>request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
function sameServerOrigin(request:Request){const url=new URL(request.url);if(url.protocol!=='https:'||request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')throw new HttpError(403,'Origine refusée.')}
async function cookieUser(db:D1Database,request:Request):Promise<Principal>{
 const user=await session(db,tokenFrom(request));if(!user)throw new HttpError(401,'Connexion WarLike requise.');
 await authorizePrincipal(db,user,new URL(request.url));
 if(await mustChange(db,user.id))throw new HttpError(403,'Remplace tes identifiants temporaires avant de continuer.');
 return user;
}
async function budget(db:D1Database,id:string,request:Request){await limitApiRequest(db,id,request);await rateLimit(db,id,'desktop:'+requestRateScope(request.method,new URL(request.url).pathname),request.method==='GET'?600:240)}

export async function desktopHttp(request:Request,env:DesktopEnvironment):Promise<Response>{
 const url=new URL(request.url),origin=request.headers.get('origin');
 const serverOnly=url.pathname==='/api/desktop/authorize'||url.pathname==='/api/desktop/access';
 let response:Response;
 try{
  if(!isDesktopEndpoint(url.pathname))throw new HttpError(404,'Route introuvable.');
  if(origin&&origin!==url.origin&&(serverOnly||origin!==DESKTOP_ORIGIN))throw new HttpError(403,'Origine refusée.');
  if(request.method==='OPTIONS'){
   if(serverOnly||origin!==DESKTOP_ORIGIN)throw new HttpError(403,'Prévol refusé.');
   response=new Response(null,{status:204});
  }else{
   if(!env.DB||env.WARLIKE_AUTH_ENABLED!=='true')throw new HttpError(503,'Connexion WarLike ou base de données indisponible.');
   const db=env.DB,path=url.pathname;
   if(path==='/api/desktop/access'){
    const user=await cookieUser(db,request);if(user.role!=='owner')throw new HttpError(403,'Réservé au propriétaire.');await budget(db,user.id,request);
    if(request.method==='GET')response=json({access:(await db.prepare('SELECT member_id,status,version,updated_at FROM desktop_access LIMIT 1000').all()).results});
    else if(request.method==='POST'){sameServerOrigin(request);const input=await readJsonObject(request,1024);await setDesktopAccess(db,user,input.memberId,input.enabled);response=json({updated:true})}
    else throw new HttpError(405,'Méthode non autorisée.');
   }else if(path==='/api/desktop/authorize'){
    if(request.method!=='POST')throw new HttpError(405,'Méthode non autorisée.');sameServerOrigin(request);
    const user=await cookieUser(db,request);await budget(db,user.id,request);const input=await readJsonObject(request,2048);
    if(!validState(input.state))throw new HttpError(400,'État d’association invalide.');
    const code=await desktopPairing.issue(db,user,input.challenge);
    response=json({redirect:DESKTOP_ORIGIN+'/#warlike_desktop_code='+encodeURIComponent(code)+'&state='+encodeURIComponent(input.state)});
   }else if(path==='/api/desktop/exchange'){
    if(request.method!=='POST')throw new HttpError(405,'Méthode non autorisée.');
    if(origin!==DESKTOP_ORIGIN)throw new HttpError(403,'Échange réservé au PC WarLike.');
    await rateLimit(db,request.headers.get('cf-connecting-ip')||'unknown-client','desktop-code-exchange',20,900);
    const input=await readJsonObject(request,2048),issued=await desktopPairing.exchange(db,input.code,input.verifier);
    if(!issued)throw new HttpError(401,'Code invalide, expiré ou déjà utilisé.');
    response=json({token:issued.token,expiresAt:issued.expiresAt});
   }else{
    const token=bearer(request),user=await desktopPairing.principal<DesktopPrincipal>(db,token);
    if(!user||!token)throw new HttpError(401,'Session du PC WarLike absente, expirée ou révoquée.');
    await authorizePrincipal(db,user,url);await budget(db,user.id,request);
    response=await route(env,db,user,token,request,url);
   }
  }
 }catch(error){response=errorResponse(error)}
 return desktopCors(request,response);
}

async function route(env:DesktopEnvironment,db:D1Database,user:DesktopPrincipal,token:string,request:Request,url:URL):Promise<Response>{
 const path=url.pathname,method=request.method;
 if(path==='/api/desktop/me'&&method==='GET')return json({userId:user.id,displayName:user.name,expiresAt:user.expiresAt,storage:await usage(db,user.id),syncedPrefs:SYNCED_PREFS});
 if(path==='/api/desktop/revoke'&&method==='POST'){await readJsonObject(request,256);await desktopPairing.revoke(db,token);return json({revoked:true})}
 if(path==='/api/desktop/prefs'){
  if(method==='GET')return json(await readPrefs(db,user.id));
  if(method==='PUT'){const input=await readJsonObject(request,70000);return json(await writePrefs(db,user.id,input.prefs,input.expectedRevision))}
  throw new HttpError(405,'Méthode non autorisée.');
 }
 if(path==='/api/desktop/files'&&method==='GET')return json(await listFiles(db,user.id,url.searchParams.get('since')));
 if(path==='/api/desktop/files/content'){
  if(!env.BUCKET)throw new HttpError(503,'Stockage des fichiers indisponible.');
  const filePath=url.searchParams.get('path');
  if(method==='GET'){const file=await readFile(db,env.BUCKET,user.id,filePath);return new Response(file.body,{headers:{'Content-Type':'application/octet-stream','X-Desktop-Content-Type':file.contentType,'X-Desktop-Revision':String(file.revision),'X-Desktop-SHA256':file.sha256,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'attachment'}})}
  if(method==='PUT'){
   if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/octet-stream')throw new HttpError(415,'Contenu binaire requis.');
   const bytes=await readLimitedBytes(request,DESKTOP_MAX_FILE);
   return json(await writeFile(db,env.BUCKET,user.id,filePath,url.searchParams.get('expectedRevision'),bytes,request.headers.get('x-desktop-content-type')),200);
  }
  if(method==='DELETE')return json(await deleteFile(db,env.BUCKET,user.id,filePath,url.searchParams.get('expectedRevision')));
  throw new HttpError(405,'Méthode non autorisée.');
 }
 throw new HttpError(404,'Route introuvable.');
}

export function desktopCors(request:Request,response:Response):Response{
 const url=new URL(request.url),origin=request.headers.get('origin');
 if(!isDesktopEndpoint(url.pathname)||origin!==DESKTOP_ORIGIN||url.pathname==='/api/desktop/authorize'||url.pathname==='/api/desktop/access')return response;
 const headers=new Headers(response.headers);headers.set('Access-Control-Allow-Origin',DESKTOP_ORIGIN);
 const vary=new Set((headers.get('Vary')||'').split(',').map(x=>x.trim()).filter(Boolean));vary.add('Origin');headers.set('Vary',[...vary].join(', '));
 headers.set('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');headers.set('Access-Control-Allow-Headers','Authorization, Content-Type, X-Desktop-Content-Type');
 headers.set('Access-Control-Expose-Headers','X-Desktop-Content-Type, X-Desktop-Revision, X-Desktop-SHA256');headers.set('Access-Control-Max-Age','600');
 return new Response(response.body,{status:response.status,headers});
}
