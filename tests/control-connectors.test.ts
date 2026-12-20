import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mailDatabase} from './mail-database.ts';
import {sha256} from '../lib/heart-pairing.ts';
import {guardRequest} from '../lib/request-guard.ts';
import {CONTROL_ORIGIN} from '../lib/control-contract.ts';
import {issueControlCode,exchangeControlCode,controlMember} from '../lib/control-sessions.ts';
import {setControlMembership} from '../lib/control-access.ts';
import {connectorRegistry,listConnectors,verifyConnector,FRESHNESS_MS,connectorStates} from '../lib/control-connectors.ts';
import {boundedFetch} from '../lib/control-outbound.ts';

const SECRET='ghp_'+'S'.repeat(36),LINEAR='lin_api_'+'L'.repeat(32);
function fixture(){
 const q=mailDatabase();
 for(const [i,u] of [q.owner,q.alice,q.bob,q.eve,q.referent].entries())q.sql.prepare('INSERT INTO warlike_credentials(member_id,login,salt,verifier,iterations,version,must_change,updated_at) VALUES(?,?,?,?,16384,1,0,?)').run(u.id,'native-'+i,'AA==','AA==',Date.now());
 return q;
}
type Q=ReturnType<typeof fixture>;
const reply=(status:number,body:unknown,headers:Record<string,string>={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json',...headers}});
const noSleep=async()=>{};
async function operator(q:Q){await setControlMembership(q.db,q.owner,q.alice.id,'operator',['*'],true);const p=await controlMember(q.db,q.alice.id);assert.ok(p);return p}

test('migration 0017 is additive and repeatable',()=>{
 const q=fixture();try{const m=readFileSync(new URL('../drizzle/0017_control_connectors.sql',import.meta.url),'utf8');const s=m.replace(/--[^\n]*/g,'');
  assert.doesNotMatch(s,/\b(DROP|ALTER|DELETE|UPDATE|INSERT)\b/i);q.sql.exec(m);q.sql.exec(m);assert.ok(q.sql.prepare("SELECT 1 FROM sqlite_master WHERE name='control_connector_checks'").get())}finally{q.sql.close()}
});
test('registry covers the seven providers with explicit states and server-side secret names only',()=>{
 assert.deepEqual(connectorRegistry.map(c=>c.id),['github','linear','slack','cloudflare','openai','anthropic','meshy']);
 assert.deepEqual(connectorStates,['not_configured','unverified','operational','degraded','unavailable','revoked']);
 for(const c of connectorRegistry){assert.ok(c.secretEnv.every(n=>/^WARLIKE_[A-Z_]+$/.test(n)));const {url}=c.request('x'.repeat(20));assert.ok(url.startsWith('https://'),c.id)}
});
test('nothing is operational without a real, fresh proof made with the current secret',async()=>{
 const q=fixture();try{
  const user=await operator(q);
  let list=await listConnectors(q.db,{});assert.ok(list.every(c=>c.state==='not_configured'&&!c.configured));
  list=await listConnectors(q.db,{WARLIKE_GITHUB_READ_TOKEN:SECRET});assert.equal(list.find(c=>c.id==='github')?.state,'unverified');
  const now=Date.now(),calls:{url:string;init?:RequestInit}[]=[];
  const ok=await verifyConnector(q.db,{WARLIKE_GITHUB_READ_TOKEN:SECRET},user,'github',{fetchImpl:async(url,init)=>{calls.push({url,init});return reply(200,{login:'motherlode94'})},sleep:noSleep},now);
  assert.equal(ok.state,'operational');assert.equal(calls[0].url,'https://api.github.com/user');assert.equal(calls[0].init?.redirect,'manual');assert.ok(calls[0].init?.signal);
  assert.equal((await listConnectors(q.db,{WARLIKE_GITHUB_READ_TOKEN:SECRET+'X'},now)).find(c=>c.id==='github')?.state,'unverified','rotated secret');
  assert.equal((await listConnectors(q.db,{WARLIKE_GITHUB_READ_TOKEN:SECRET},now+FRESHNESS_MS+1)).find(c=>c.id==='github')?.state,'unverified','stale proof');
  const dump=JSON.stringify(q.sql.prepare('SELECT * FROM control_connector_checks').all())+JSON.stringify(q.sql.prepare('SELECT * FROM control_audit').all())+JSON.stringify(list);
  assert.ok(!dump.includes(SECRET)&&!dump.includes('SSSSSSSSSS'),'no secret persisted or returned');
 }finally{q.sql.close()}
});
test('probe outcomes map to revoked, degraded and unavailable states',async()=>{
 const q=fixture();try{
  const user=await operator(q),env={WARLIKE_GITHUB_READ_TOKEN:SECRET,WARLIKE_LINEAR_API_KEY:LINEAR,WARLIKE_SLACK_BOT_TOKEN:'xoxb-'+'1'.repeat(20),WARLIKE_CLOUDFLARE_API_TOKEN:'c'.repeat(40),WARLIKE_MESHY_API_KEY:'msy_'+'m'.repeat(20)};
  const run=(id:string,f:()=>Response|Promise<Response>)=>verifyConnector(q.db,env,user,id,{fetchImpl:async()=>f(),sleep:noSleep});
  assert.equal((await run('github',()=>reply(401,{message:'Bad credentials'}))).state,'revoked');
  assert.equal((await run('github',()=>reply(403,{}))).state,'degraded');
  assert.equal((await run('linear',()=>reply(200,{errors:[{message:'Authentication required'}]}))).state,'revoked');
  assert.equal((await run('linear',()=>reply(200,{data:{viewer:{id:'u'}}}))).state,'operational');
  assert.equal((await run('slack',()=>reply(200,{ok:false,error:'token_revoked'}))).state,'revoked');
  assert.equal((await run('cloudflare',()=>reply(200,{success:true,result:{status:'disabled'}}))).state,'revoked');
  assert.equal((await run('meshy',()=>reply(402,{}))).state,'degraded');
  assert.equal((await run('meshy',()=>reply(302,{},{Location:'https://evil.test'}))).state,'degraded','redirect not followed');
  assert.equal((await run('slack',()=>{throw new TypeError('network')})).state,'unavailable');
  await assert.rejects(verifyConnector(q.db,env,user,'unknown'),{status:404});
  const audit=JSON.stringify(q.sql.prepare('SELECT * FROM control_audit').all());for(const v of Object.values(env))assert.ok(!audit.includes(v));
  assert.equal(q.sql.prepare("SELECT consecutive_failures AS n FROM control_connector_checks WHERE connector_id='slack'").get()?.n,2);
 }finally{q.sql.close()}
});
test('bounded fetch: retries only transient failures, honours a capped Retry-After and times out',async()=>{
 let n=0;const waits:number[]=[];
 const r=await boundedFetch('https://x.test',{},{fetchImpl:async()=>{n++;return n<3?reply(503,{},{'Retry-After':'120'}):reply(200,{})},sleep:async ms=>{waits.push(ms)},maxBackoffMs:2000});
 assert.equal(r.response?.status,200);assert.equal(r.attempts,3);assert.deepEqual(waits,[2000,2000]);
 n=0;const auth=await boundedFetch('https://x.test',{},{fetchImpl:async()=>{n++;return reply(401,{})},sleep:noSleep});assert.equal(auth.attempts,1,'401 is not retried');
 const slow=await boundedFetch('https://x.test',{},{timeoutMs:500,retries:0,fetchImpl:(_u,init)=>new Promise((_,reject)=>{const keep=setTimeout(()=>{},5000);init?.signal?.addEventListener('abort',()=>{clearTimeout(keep);reject(Object.assign(Error('t'),{name:'TimeoutError'}))})})});
 assert.equal(slow.response,null);assert.equal(slow.error,'délai dépassé');
 const capped=await boundedFetch('https://x.test',{},{retries:9,fetchImpl:async()=>reply(503,{}),sleep:noSleep});assert.equal(capped.attempts,4,'retries capped at 3');
});
test('verification is rate-limited per connector',async()=>{
 const q=fixture();try{const user=await operator(q),env={WARLIKE_OPENAI_API_KEY:'sk-'+'o'.repeat(30)};
  for(let i=0;i<6;i++)await verifyConnector(q.db,env,user,'openai',{fetchImpl:async()=>reply(200,{data:[]}),sleep:noSleep});
  await assert.rejects(verifyConnector(q.db,env,user,'openai',{fetchImpl:async()=>reply(200,{data:[]}),sleep:noSleep}),{status:429});
 }finally{q.sql.close()}
});
test('HTTP: viewers read, only operators verify, and no secret is ever returned',async()=>{
 const q=fixture();try{
  await setControlMembership(q.db,q.owner,q.bob.id,'viewer',['*'],true);
  const v='v'.repeat(43),code=await issueControlCode(q.db,q.bob,await sha256(v)),t=(await exchangeControlCode(q.db,code,v))!.token;
  const env={DB:q.db,WARLIKE_AUTH_ENABLED:'true',WARLIKE_ANTHROPIC_API_KEY:'sk-ant-'+'a'.repeat(30)};
  const call=(path:string,method='GET')=>guardRequest(new Request('https://server.test'+path,{method,headers:{Authorization:'Bearer '+t,Origin:CONTROL_ORIGIN,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{})}),env,()=>{throw Error('no fall-through')});
  const list=await call('/api/control/connectors');assert.equal(list.status,200);const text=await list.text();
  assert.ok(!text.includes('sk-ant-'));const body=JSON.parse(text) as {connectors:{id:string;state:string}[]};
  assert.equal(body.connectors.find(c=>c.id==='anthropic')?.state,'unverified');assert.equal(body.connectors.find(c=>c.id==='meshy')?.state,'not_configured');
  assert.equal((await call('/api/control/connectors/anthropic/verify','POST')).status,403,'viewer cannot verify');
 }finally{q.sql.close()}
});
