// CC.02 — Extensible connector registry for the Control Center.
// Secrets come only from Server deployment secrets (env); they never reach D1, logs,
// audit or any response. A connector is "operational" only on a fresh, real, successful
// verification made with the secret currently configured; otherwise it says why not.
import {sha256} from './heart-pairing.ts';
import {boundedFetch,boundedJson,type OutboundOptions} from './control-outbound.ts';
import {controlAudit,scrub} from './control-audit.ts';
import {rateLimit} from './security-store.ts';
import {HttpError} from './security.ts';
import type {ControlPrincipal} from './control-contract.ts';

export type ConnectorState='not_configured'|'unverified'|'operational'|'degraded'|'unavailable'|'revoked';
export const connectorStates:readonly ConnectorState[]=['not_configured','unverified','operational','degraded','unavailable','revoked'];
type CheckedState=Exclude<ConnectorState,'not_configured'|'unverified'>;
export type ProbeOutcome={state:CheckedState;httpStatus:number|null;detail:string};
export type ConnectorDefinition={
 id:string;name:string;category:'code'|'projects'|'communication'|'infrastructure'|'ai'|'3d';
 /** Deployment secret names, first found wins. Values are never returned. */
 secretEnv:readonly string[];
 /** What the probe proves, shown to the operator. */
 proves:string;
 request:(secret:string)=>{url:string;init:RequestInit};
 interpret:(status:number,body:unknown)=>ProbeOutcome;
};
export const FRESHNESS_MS=60*60_000;

const byStatus=(status:number,body:unknown,ok:(body:unknown)=>boolean,label:string):ProbeOutcome=>{
 if(status>=200&&status<300)return ok(body)?{state:'operational',httpStatus:status,detail:label+' : authentification vérifiée.'}:{state:'degraded',httpStatus:status,detail:label+' : réponse inattendue.'};
 if(status===401)return {state:'revoked',httpStatus:status,detail:label+' : secret refusé (révoqué, expiré ou invalide).'};
 if(status===403)return {state:'degraded',httpStatus:status,detail:label+' : accès refusé ou permissions insuffisantes.'};
 if(status===429)return {state:'degraded',httpStatus:status,detail:label+' : limite de débit atteinte.'};
 if(status===402)return {state:'degraded',httpStatus:status,detail:label+' : crédit ou facturation insuffisant.'};
 return {state:'unavailable',httpStatus:status,detail:label+' : service indisponible (HTTP '+status+').'};
};
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const json={Accept:'application/json','User-Agent':'WarLike-Server-Control/0.3'};

export const connectorRegistry:readonly ConnectorDefinition[]=[
 {id:'github',name:'GitHub',category:'code',secretEnv:['WARLIKE_GITHUB_READ_TOKEN'],proves:'Le jeton est accepté par GET /user.',
  request:s=>({url:'https://api.github.com/user',init:{headers:{...json,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+s}}}),
  interpret:(st,b)=>byStatus(st,b,x=>isObject(x)&&typeof x.login==='string','GitHub')},
 {id:'linear',name:'Linear',category:'projects',secretEnv:['WARLIKE_LINEAR_API_KEY'],proves:'La clé répond à la requête GraphQL viewer.',
  request:s=>({url:'https://api.linear.app/graphql',init:{method:'POST',headers:{...json,'Content-Type':'application/json',Authorization:s},body:JSON.stringify({query:'{ viewer { id } }'})}}),
  interpret:(st,b)=>{
   if(st>=200&&st<300&&isObject(b)&&Array.isArray(b.errors)){const auth=JSON.stringify(b.errors).toLowerCase().includes('authentic');return {state:auth?'revoked':'degraded',httpStatus:st,detail:'Linear : '+(auth?'clé refusée.':'erreur GraphQL.')}}
   return byStatus(st,b,x=>isObject(x)&&isObject(x.data)&&isObject(x.data.viewer),'Linear')}},
 {id:'slack',name:'Slack',category:'communication',secretEnv:['WARLIKE_SLACK_BOT_TOKEN'],proves:'Le jeton est accepté par auth.test.',
  request:s=>({url:'https://slack.com/api/auth.test',init:{method:'POST',headers:{...json,Authorization:'Bearer '+s}}}),
  interpret:(st,b)=>{
   if(st>=200&&st<300&&isObject(b)&&b.ok===false){const e=String(b.error||'');const revoked=['invalid_auth','token_revoked','token_expired','account_inactive','not_authed'].includes(e);return {state:revoked?'revoked':'degraded',httpStatus:st,detail:'Slack : '+scrub(e||'erreur').slice(0,60)}}
   return byStatus(st,b,x=>isObject(x)&&x.ok===true,'Slack')}},
 {id:'cloudflare',name:'Cloudflare',category:'infrastructure',secretEnv:['WARLIKE_CLOUDFLARE_API_TOKEN'],proves:'Le jeton utilisateur est actif (tokens/verify).',
  request:s=>({url:'https://api.cloudflare.com/client/v4/user/tokens/verify',init:{headers:{...json,Authorization:'Bearer '+s}}}),
  interpret:(st,b)=>{
   if(st>=200&&st<300&&isObject(b)&&isObject(b.result)&&b.result.status!=='active')return {state:'revoked',httpStatus:st,detail:'Cloudflare : jeton '+String(b.result.status).slice(0,20)+'.'};
   return byStatus(st,b,x=>isObject(x)&&x.success===true,'Cloudflare')}},
 {id:'openai',name:'OpenAI / ChatGPT',category:'ai',secretEnv:['WARLIKE_OPENAI_API_KEY'],proves:'La clé liste les modèles (GET /v1/models, sans coût).',
  request:s=>({url:'https://api.openai.com/v1/models',init:{headers:{...json,Authorization:'Bearer '+s}}}),
  interpret:(st,b)=>byStatus(st,b,x=>isObject(x)&&Array.isArray(x.data),'OpenAI')},
 {id:'anthropic',name:'Anthropic / Claude',category:'ai',secretEnv:['WARLIKE_ANTHROPIC_API_KEY'],proves:'La clé liste les modèles (GET /v1/models, sans coût).',
  request:s=>({url:'https://api.anthropic.com/v1/models',init:{headers:{...json,'x-api-key':s,'anthropic-version':'2023-06-01'}}}),
  interpret:(st,b)=>byStatus(st,b,x=>isObject(x)&&Array.isArray(x.data),'Anthropic')},
 {id:'meshy',name:'Meshy',category:'3d',secretEnv:['WARLIKE_MESHY_API_KEY'],proves:'La clé lit le solde de crédits (GET /openapi/v2/balance, gratuit).',
  request:s=>({url:'https://api.meshy.ai/openapi/v2/balance',init:{headers:{...json,Authorization:'Bearer '+s}}}),
  interpret:(st,b)=>byStatus(st,b,x=>isObject(x)&&typeof x.balance==='number','Meshy')},
];
const registryById=new Map(connectorRegistry.map(c=>[c.id,c]));
export const connectorById=(id:unknown)=>typeof id==='string'?registryById.get(id):undefined;

function secretOf(def:ConnectorDefinition,env:Record<string,unknown>):string|null{
 for(const name of def.secretEnv){const v=env[name];if(typeof v==='string'&&v.trim().length>=8)return v.trim()}
 return null;
}
/** Server-side only: the configured secret of a connector, for server adapters. */
export function connectorSecret(id:string,env:Record<string,unknown>):string|null{const def=connectorById(id);return def?secretOf(def,env):null}
const fingerprint=async(secret:string)=>(await sha256('warlike-control-connector:'+secret)).slice(0,16);
type CheckRow={connector_id:string;state:CheckedState;secret_fingerprint:string;http_status:number|null;latency_ms:number|null;detail:string;attempts:number;consecutive_failures:number;checked_at:number;checked_by:string};

/** Derives the displayed state: configuration first, then a fresh proof for the current secret. */
export async function connectorStatus(def:ConnectorDefinition,env:Record<string,unknown>,row:CheckRow|null,now=Date.now()){
 const secret=secretOf(def,env);
 const base={id:def.id,name:def.name,category:def.category,proves:def.proves,configured:!!secret};
 if(!secret)return {...base,state:'not_configured' as ConnectorState,reason:'Aucun secret serveur configuré ('+def.secretEnv.join(' ou ')+').',lastCheck:null};
 const last=row?{state:row.state,httpStatus:row.http_status,latencyMs:row.latency_ms,detail:row.detail,attempts:row.attempts,consecutiveFailures:row.consecutive_failures,checkedAt:row.checked_at}:null;
 if(!row)return {...base,state:'unverified' as ConnectorState,reason:'Jamais vérifié avec une requête réelle.',lastCheck:null};
 if(row.secret_fingerprint!==await fingerprint(secret))return {...base,state:'unverified' as ConnectorState,reason:'Le secret a changé depuis la dernière vérification.',lastCheck:last};
 if(row.state==='operational'&&now-row.checked_at>FRESHNESS_MS)return {...base,state:'unverified' as ConnectorState,reason:'Dernière preuve trop ancienne (plus d’une heure).',lastCheck:last};
 return {...base,state:row.state as ConnectorState,reason:row.detail,lastCheck:last};
}
export async function listConnectors(db:D1Database,env:Record<string,unknown>,now=Date.now()){
 const rows=new Map((await db.prepare('SELECT * FROM control_connector_checks').all<CheckRow>()).results.map(r=>[r.connector_id,r]));
 return Promise.all(connectorRegistry.map(def=>connectorStatus(def,env,rows.get(def.id)??null,now)));
}

/** Real verification. Rate-limited per connector and per user, audited without secrets. */
export async function verifyConnector(db:D1Database,env:Record<string,unknown>,user:ControlPrincipal,id:unknown,options:OutboundOptions={},now=Date.now()){
 const def=connectorById(id);if(!def)throw new HttpError(404,'Connecteur inconnu.');
 await rateLimit(db,user.id,'control-connector-verify',20,600,now);
 await rateLimit(db,def.id,'control-connector-verify-target',6,600,now);
 const secret=secretOf(def,env);
 if(!secret){await controlAudit(db,user.id,'connectors.verify','denied',{targetId:def.id,detail:'non configuré'},now).run();return connectorStatus(def,env,null,now)}
 const {url,init}=def.request(secret);
 const result=await boundedFetch(url,init,options);
 let outcome:ProbeOutcome;
 if(!result.response)outcome={state:'unavailable',httpStatus:null,detail:def.name+' : '+(result.error??'erreur réseau')+'.'};
 else if(result.response.status>=300&&result.response.status<400){await result.response.body?.cancel().catch(()=>{});outcome={state:'degraded',httpStatus:result.response.status,detail:def.name+' : redirection inattendue, non suivie.'}}
 else outcome=def.interpret(result.response.status,await boundedJson(result.response,256_000));
 const detail=scrub(outcome.detail).slice(0,300),fp=await fingerprint(secret);
 await db.batch([
  db.prepare(`INSERT INTO control_connector_checks(connector_id,state,secret_fingerprint,http_status,latency_ms,detail,attempts,consecutive_failures,checked_at,checked_by)
   VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(connector_id) DO UPDATE SET state=excluded.state,secret_fingerprint=excluded.secret_fingerprint,
   http_status=excluded.http_status,latency_ms=excluded.latency_ms,detail=excluded.detail,attempts=excluded.attempts,
   consecutive_failures=CASE WHEN excluded.state='operational' THEN 0 ELSE control_connector_checks.consecutive_failures+1 END,
   checked_at=excluded.checked_at,checked_by=excluded.checked_by`)
   .bind(def.id,outcome.state,fp,outcome.httpStatus,result.latencyMs,detail,Math.min(result.attempts,5),outcome.state==='operational'?0:1,now,user.id),
  controlAudit(db,user.id,'connectors.verify',outcome.state==='operational'?'allowed':'error',{targetId:def.id,detail:`${outcome.state} http=${outcome.httpStatus??'-'} tentatives=${result.attempts}`},now),
 ]);
 const row=await db.prepare('SELECT * FROM control_connector_checks WHERE connector_id=?').bind(def.id).first<CheckRow>();
 return connectorStatus(def,env,row,now);
}
