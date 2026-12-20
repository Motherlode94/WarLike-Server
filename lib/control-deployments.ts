// CC.03 — Deployment registry and real HTTP checks.
// URLs come from declared deployments (the Hub catalog, plus Server's own Pages copy),
// never from repository names. Three separate facts are reported per deployment:
//  - http: what an HTTP GET from Server actually returned (status code, not an opaque response);
//  - api: functional health, only where a health endpoint is declared;
//  - deployment: Cloudflare-side state, "unverified" until the Cloudflare lot (CC.06) reads it.
import {hubApplications} from './hub-policy.ts';
import {boundedFetch,boundedJson,type OutboundOptions} from './control-outbound.ts';
import {controlAudit} from './control-audit.ts';
import {rateLimit} from './security-store.ts';
import {HttpError} from './security.ts';
import type {ControlPrincipal} from './control-contract.ts';

export type Deployment={id:string;name:string;url:string;source:'hub-catalog'|'server';
 /** Repository proposed for this deployment, to be confirmed by the owner; null = unknown. */
 repo:string|null;repoConfirmed:false;healthPath:string|null;note:string|null};
// Proposed repository for each Hub application. Proposals, not facts: the UI says so.
const proposedRepo:Record<string,string|null>={
 studio:'Motherlode94/WarLike-Studio',engine:'Motherlode94/WarLike-Engine',mail:'Motherlode94/WarLike-Mail',node:'Motherlode94/WarLike-Node',
 monteur:'Motherlode94/WarLike-Monteur',library:'Motherlode94/WarLike-Library',modeliser:'Motherlode94/WarLike-Modeliser',games:null,
 chat:'Motherlode94/WarLike-Chat',radio:'Motherlode94/WarLike-Radio',store:'Motherlode94/WarLike-Asset-Stores',misc:'Motherlode94/WarLike-MISC',
 browser:'Motherlode94/Warlike-Browser','android-hub':'Motherlode94/WarLike-Android-Hub',heart:'Motherlode94/WarLike-Heart','rig-studio':'Motherlode94/WarLike-Rig-Studio',
 ebook:'Motherlode94/WarLike-Ebook',academy:'Motherlode94/WarLike-Academy',business:'Motherlode94/WarLike-Business',records:'Motherlode94/WarLike-Records',
 heliana:'Motherlode94/WarLike-HelianA',tower:'Motherlode94/WarLike-Tower',networks:'Motherlode94/WarLike-Networks',telecom:'Motherlode94/WarLike-Telecom',
 'control-center':'Motherlode94/WarLike-Control-Center',mcp:'Motherlode94/WarLike-MCP',online:'Motherlode94/WarLike-Online',hub:'Motherlode94/WarLike-Hub',
 'visual-code':null,warscripts:'Motherlode94/WarScripts',warwebassembly:'Motherlode94/WarWebAssembly',
};
export function deploymentRegistry():Deployment[]{
 const list:Deployment[]=[];
 for(const app of hubApplications){
  if(!app.external||typeof app.path!=='string'||!/^https:\/\/[a-z0-9-]+\.pages\.dev\/?$/.test(app.path))continue;
  list.push({id:app.id,name:app.name,url:app.path.endsWith('/')?app.path:app.path+'/',source:'hub-catalog',repo:proposedRepo[app.id]??null,repoConfirmed:false,healthPath:null,
   note:proposedRepo[app.id]===undefined?'Application du Hub sans dépôt proposé.':null});
 }
 list.push({id:'server-pages',name:'WarLike Server (copie Pages)',url:'https://warlike-server.pages.dev/',source:'server',repo:'Motherlode94/WarLike-Server',repoConfirmed:false,healthPath:'/api/health',
  note:'Page de statut statique ; /api/health répond 503 tant que le runtime Workers n’est pas déployé.'});
 return list;
}
export const deploymentById=(id:unknown)=>typeof id==='string'?deploymentRegistry().find(d=>d.id===id):undefined;

type CheckRow={deployment_id:string;http_state:string;http_status:number|null;api_state:string;api_status:number|null;latency_ms:number|null;checked_at:number};
export function describeDeployment(d:Deployment,row:CheckRow|null){
 return {...d,
  http:row?{state:row.http_state,status:row.http_status,latencyMs:row.latency_ms,checkedAt:row.checked_at}:{state:'not_checked',status:null,latencyMs:null,checkedAt:null},
  api:!d.healthPath?{state:'not_applicable',status:null}:row?{state:row.api_state,status:row.api_status}:{state:'not_checked',status:null},
  deployment:{state:'unverified',reason:'État Cloudflare non lu : connecteur Cloudflare (CC.06) requis.'}};
}
export async function listDeployments(db:D1Database){
 const rows=new Map((await db.prepare('SELECT * FROM control_deployment_checks').all<CheckRow>()).results.map(r=>[r.deployment_id,r]));
 return deploymentRegistry().map(d=>describeDeployment(d,rows.get(d.id)??null));
}
export async function checkDeployment(db:D1Database,user:ControlPrincipal,id:unknown,options:OutboundOptions={},now=Date.now()){
 const d=deploymentById(id);if(!d)throw new HttpError(404,'Déploiement inconnu.');
 await rateLimit(db,user.id,'control-deployment-check',120,600,now);
 await rateLimit(db,d.id,'control-deployment-check-target',10,600,now);
 const started=Date.now();
 const page=await boundedFetch(d.url,{method:'GET',headers:{Accept:'text/html,application/json','User-Agent':'WarLike-Server-Control/0.4'}},{retries:1,...options});
 const status=page.response?.status??null;await page.response?.body?.cancel().catch(()=>{});
 const http_state=status===null?'unreachable':status<400?'reachable':'http_error';
 let api_state='not_applicable',api_status:number|null=null;
 if(d.healthPath){
  const health=await boundedFetch(new URL(d.healthPath,d.url).href,{method:'GET',headers:{Accept:'application/json','User-Agent':'WarLike-Server-Control/0.4'}},{retries:1,...options});
  api_status=health.response?.status??null;
  if(!health.response)api_state='unreachable';
  else{const type=health.response.headers.get('content-type')||'';const body=type.includes('json')?await boundedJson(health.response,64_000):(await health.response.body?.cancel().catch(()=>{}),null);
   api_state=body===null?'invalid_response':api_status===200?'healthy':'unhealthy'}
 }
 await db.batch([
  db.prepare(`INSERT INTO control_deployment_checks(deployment_id,http_state,http_status,api_state,api_status,latency_ms,checked_at,checked_by) VALUES(?,?,?,?,?,?,?,?)
   ON CONFLICT(deployment_id) DO UPDATE SET http_state=excluded.http_state,http_status=excluded.http_status,api_state=excluded.api_state,api_status=excluded.api_status,latency_ms=excluded.latency_ms,checked_at=excluded.checked_at,checked_by=excluded.checked_by`)
   .bind(d.id,http_state,status,api_state,api_status,Date.now()-started,now,user.id),
  controlAudit(db,user.id,'deployments.check','allowed',{targetId:d.id,detail:`http=${http_state}/${status??'-'} api=${api_state}/${api_status??'-'}`},now),
 ]);
 return describeDeployment(d,{deployment_id:d.id,http_state,http_status:status,api_state,api_status,latency_ms:Date.now()-started,checked_at:now});
}
