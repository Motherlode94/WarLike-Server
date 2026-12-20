import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mailDatabase} from './mail-database.ts';
import {sha256} from '../lib/heart-pairing.ts';
import {digest} from '../lib/security-store.ts';
import {guardRequest} from '../lib/request-guard.ts';
import {setCredential} from '../lib/warlike-auth.ts';
import {setAppMembership,issueAppCode,exchangeAppCode,appPrincipal} from '../lib/app-sessions.ts';
import {CONTROL_ORIGIN,CONTROL_CODE_TTL,CONTROL_SESSION_TTL,APPROVAL_USE_TTL,can,normalizedProject} from '../lib/control-contract.ts';
import {issueControlCode,exchangeControlCode,controlPrincipal,controlMember} from '../lib/control-sessions.ts';
import {setControlMembership} from '../lib/control-access.ts';
import {requestApproval,decideApproval,consumeApproval,authorizeControlAction} from '../lib/control-approvals.ts';

const server='https://server.test',env=(db:D1Database)=>({DB:db,WARLIKE_AUTH_ENABLED:'true'});
const GH='github:motherlode94/warlike-server',OTHER='github:motherlode94/warlike-engine';
function fixture(){
 const q=mailDatabase();
 for(const [i,u] of [q.owner,q.alice,q.bob,q.eve,q.referent].entries())q.sql.prepare('INSERT INTO warlike_credentials(member_id,login,salt,verifier,iterations,version,must_change,updated_at) VALUES(?,?,?,?,16384,1,0,?)').run(u.id,'native-'+i,'AA==','AA==',Date.now());
 return q;
}
type Q=ReturnType<typeof fixture>;
const grant=(q:Q,user:{id:string},role:string,projects:string[]=[GH],enabled=true)=>setControlMembership(q.db,q.owner,user.id,role,projects,enabled);
async function token(q:Q,user:{id:string;email:string;name:string;role:string}){const v='v'.repeat(43),code=await issueControlCode(q.db,user,await sha256(v)),issued=await exchangeControlCode(q.db,code,v);assert.ok(issued);return issued.token}
async function principal(q:Q,user:{id:string}){const p=await controlMember(q.db,user.id);assert.ok(p);return p}
async function cookie(q:Q,user:{id:string}){const t=crypto.randomUUID().replaceAll('-','')+'01234567890';await q.db.prepare('INSERT INTO warlike_sessions(token_hash,member_id,credential_version,expires_at,created_at) VALUES(?,?,1,?,?)').bind(await digest(t),user.id,Date.now()+3600000,Date.now()).run();return {cookie:'__Host-warlike_session='+t,raw:t}}
function call(q:Q,path:string,{method='GET',bearer,body,headers={}}:{method?:string;bearer?:string;body?:unknown;headers?:Record<string,string>}={}){
 const request=new Request(server+path,{method,headers:{...(bearer?{Authorization:'Bearer '+bearer}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return guardRequest(request,env(q.db),()=>{throw Error('Control API must never fall through to the framework')});
}
const fromConsole={Origin:CONTROL_ORIGIN};

test('migration 0016 is additive, repeatable and leaves app_* tables and existing data intact',()=>{
 const q=fixture();try{
  const schema=()=>q.sql.prepare("SELECT name,sql FROM sqlite_master WHERE name LIKE 'app_%' OR name IN ('members','warlike_credentials','studio_projects') ORDER BY name").all();
  const before=schema(),members=q.sql.prepare('SELECT * FROM members ORDER BY id').all(),creds=q.sql.prepare('SELECT * FROM warlike_credentials ORDER BY member_id').all();
  const migration=readFileSync(new URL('../drizzle/0016_control_access.sql',import.meta.url),'utf8');
  const statements=migration.replace(/--[^\n]*/g,"");assert.doesNotMatch(statements,/\b(DROP|ALTER|DELETE|UPDATE|INSERT)\b/i);assert.doesNotMatch(statements,/\bapp_/);
  q.sql.exec(migration);q.sql.exec(migration);
  assert.deepEqual(schema(),before);assert.deepEqual(q.sql.prepare('SELECT * FROM members ORDER BY id').all(),members);assert.deepEqual(q.sql.prepare('SELECT * FROM warlike_credentials ORDER BY member_id').all(),creds);
  for(const t of ['control_memberships','control_pair_codes','control_sessions','control_approvals','control_audit'])assert.ok(q.sql.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t),t);
 }finally{q.sql.close()}
});
test('Academy and Business pairing keep working unchanged next to Control Center',async()=>{
 const q=fixture();try{
  await setAppMembership(q.db,q.owner,'academy',q.alice.id,'student',true);await grant(q,q.alice,'viewer');
  const v='v'.repeat(43),code=await issueAppCode(q.db,'academy',q.alice,await sha256(v)),issued=await exchangeAppCode(q.db,'academy',code,v);assert.ok(issued);
  assert.equal((await appPrincipal(q.db,'academy',issued.token))?.id,q.alice.id);
  assert.equal(await controlPrincipal(q.db,issued.token),null,'an Academy bearer is not a Control bearer');
  const c=await token(q,q.alice);assert.equal(await appPrincipal(q.db,'academy',c),null,'a Control bearer is not an Academy bearer');
 }finally{q.sql.close()}
});
test('access is denied by default and only the owner grants, never to oneself or to the owner',async()=>{
 const q=fixture();try{
  await assert.rejects(issueControlCode(q.db,q.alice,await sha256('v'.repeat(43))),{status:403});
  await assert.rejects(setControlMembership(q.db,q.referent,q.alice.id,'approver',['*'],true),{status:403});
  await grant(q,q.referent,'approver',['*']);const ref=await principal(q,q.referent);assert.equal(ref.controlRole,'approver');
  await assert.rejects(setControlMembership(q.db,ref,q.referent.id,'approver',['*'],true),{status:403},'self-grant');
  await assert.rejects(setControlMembership(q.db,q.owner,q.owner.id,'viewer',['*'],true),{status:403},'owner self-grant');
  assert.throws(()=>q.sql.prepare("INSERT INTO control_memberships(member_id,role,projects_json,status,updated_at,updated_by) VALUES(?,?,?,?,?,?)").run(q.bob.id,'approver','["*"]','active',1,q.bob.id),/CHECK/,'DB forbids self-grant too');
  await assert.rejects(grant(q,q.alice,'admin'),{status:400});await assert.rejects(grant(q,q.alice,'viewer',['../etc']),{status:400});await assert.rejects(grant(q,q.alice,'viewer',[]),{status:400});
  await grant(q,q.eve,'viewer');assert.equal(await controlMember(q.db,q.eve.id),null,'pending hub membership stays denied');
  assert.equal((await principal(q,q.owner)).controlRole,'approver');
 }finally{q.sql.close()}
});
test('PKCE codes are hashed, single-use, expiring and bound to the verifier; parallel redemption issues one session',async()=>{
 const q=fixture();try{
  await grant(q,q.alice,'viewer');const v='v'.repeat(43),now=Date.now(),code=await issueControlCode(q.db,q.alice,await sha256(v),now);
  assert.notEqual(q.sql.prepare('SELECT code_hash FROM control_pair_codes').get()?.code_hash,code);
  assert.equal(await exchangeControlCode(q.db,code,'x'.repeat(43),now+1),null);
  const both=await Promise.all([exchangeControlCode(q.db,code,v,now+2),exchangeControlCode(q.db,code,v,now+2)]);assert.equal(both.filter(Boolean).length,1);
  assert.equal(await exchangeControlCode(q.db,code,v,now+3),null,'replay');
  const late=await issueControlCode(q.db,q.alice,await sha256(v),now);assert.equal(await exchangeControlCode(q.db,late,v,now+CONTROL_CODE_TTL+1),null,'expired code');
  const t=both.find(Boolean)!.token;assert.equal((await controlPrincipal(q.db,t,now+5))?.id,q.alice.id);assert.equal(await controlPrincipal(q.db,t,now+2+CONTROL_SESSION_TTL),null,'expired session');
  assert.equal(q.sql.prepare('SELECT COUNT(*) AS n FROM control_sessions WHERE token_hash=?').get(t)?.n,0,'bearer stored hashed only');
 }finally{q.sql.close()}
});
test('rights changes, credential reset, suspension, hub decline and temporary credentials revoke Control sessions',async()=>{
 const q=fixture();try{
  await grant(q,q.alice,'viewer');let t=await token(q,q.alice);
  await grant(q,q.alice,'operator');assert.equal(await controlPrincipal(q.db,t),null,'role change');
  t=await token(q,q.alice);await grant(q,q.alice,'operator',[GH],false);assert.equal(await controlPrincipal(q.db,t),null,'revoked membership');
  await assert.rejects(issueControlCode(q.db,q.alice,await sha256('v'.repeat(43))),{status:403});
  await grant(q,q.alice,'viewer');t=await token(q,q.alice);const v='v'.repeat(43),pending=await issueControlCode(q.db,q.alice,await sha256(v));
  await setCredential(q.db,q.owner,q.alice.id,'alice.native','new-password-long-enough');assert.equal(await controlPrincipal(q.db,t),null,'credential reset');assert.equal(await exchangeControlCode(q.db,pending,v),null);
  q.sql.prepare('UPDATE warlike_credentials SET must_change=0 WHERE member_id=?').run(q.alice.id);t=await token(q,q.alice);
  q.sql.prepare("INSERT INTO member_controls(member_id,status,updated_at,updated_by) VALUES(?,'suspended',1,?)").run(q.alice.id,q.owner.id);assert.equal(await controlPrincipal(q.db,t),null,'suspension');
  q.sql.prepare("UPDATE member_controls SET status='active' WHERE member_id=?").run(q.alice.id);assert.ok(await controlPrincipal(q.db,t));
  q.sql.prepare("UPDATE hub_memberships SET status='declined' WHERE member_id=?").run(q.alice.id);assert.equal(await controlPrincipal(q.db,t),null,'hub decline');
 }finally{q.sql.close()}
});
test('permissions: default deny, role rank and per-project scope',()=>{
 const viewer={controlRole:'viewer' as const,projects:[GH]},operator={controlRole:'operator' as const,projects:[GH]},approver={controlRole:'approver' as const,projects:['*']};
 assert.equal(can(viewer,'github.read',GH),true);assert.equal(can(viewer,'github.read',OTHER),false);assert.equal(can(viewer,'github.sync',GH),false);
 assert.equal(can(operator,'github.sync',GH),true);assert.equal(can(operator,'approvals.decide',GH),false);assert.equal(can(operator,'audit.read'),false);
 assert.equal(can(approver,'approvals.decide',OTHER),true);assert.equal(can(approver,'shell.exec',GH),false,'unknown action');assert.equal(can(approver,'__proto__',GH),false);
 assert.equal(can(viewer,'github.read','global'),false,'project-scoped action needs a project');assert.equal(can({controlRole:'root' as never,projects:['*']},'control.read'),false);
 assert.equal(normalizedProject('GitHub:Motherlode94/WarLike-Server'),GH);assert.equal(normalizedProject('github:a/../b'),null);assert.equal(normalizedProject('file:/etc'),null);
});
test('approvals are nominative, separate from the requester, bound to the exact action and single-use',async()=>{
 const q=fixture();try{
  await grant(q,q.alice,'operator');await grant(q,q.bob,'approver',[GH]);await grant(q,q.referent,'viewer');
  const alice=await principal(q,q.alice),bob=await principal(q,q.bob),viewer=await principal(q,q.referent);
  const params={pr:12,sha:'abc'};
  await assert.rejects(authorizeControlAction(q.db,alice,'github.merge',GH,{params}),{status:403},'no approval');
  await assert.rejects(requestApproval(q.db,viewer,{action:'github.merge',projectId:GH,params,summary:'x'}),{status:403},'viewer cannot request');
  await assert.rejects(requestApproval(q.db,alice,{action:'github.merge',projectId:OTHER,params,summary:'x'}),{status:403},'out of scope');
  await assert.rejects(requestApproval(q.db,alice,{action:'github.read',projectId:GH,params,summary:'x'}),{status:400},'not sensitive');
  const req=await requestApproval(q.db,alice,{action:'github.merge',projectId:GH,params,summary:'Fusion PR #12'});
  await assert.rejects(decideApproval(q.db,alice,req.id,'approved'),{status:403},'not approver');
  await grant(q,q.alice,'approver',[GH]);const aliceApprover=await principal(q,q.alice);
  const req2=await requestApproval(q.db,aliceApprover,{action:'github.merge',projectId:GH,params,summary:'Fusion'});
  await assert.rejects(decideApproval(q.db,aliceApprover,req2.id,'approved'),{status:403},'self-approval');
  // Alice's rights changed: her first pending request was expired by the access change.
  await assert.rejects(decideApproval(q.db,bob,req.id,'approved'),{status:409});
  await decideApproval(q.db,bob,req2.id,'approved');await assert.rejects(decideApproval(q.db,bob,req2.id,'refused'),{status:409});
  assert.equal(await consumeApproval(q.db,aliceApprover,{approvalId:req2.id,action:'github.merge',projectId:GH,params:{pr:13,sha:'abc'}}),false,'other params');
  assert.equal(await consumeApproval(q.db,aliceApprover,{approvalId:req2.id,action:'cloudflare.deploy',projectId:GH,params}),false,'other action');
  assert.equal(await consumeApproval(q.db,bob,{approvalId:req2.id,action:'github.merge',projectId:GH,params}),false,'other person');
  await authorizeControlAction(q.db,aliceApprover,'github.merge',GH,{approvalId:req2.id,params:{sha:'abc',pr:12}});
  await assert.rejects(authorizeControlAction(q.db,aliceApprover,'github.merge',GH,{approvalId:req2.id,params}),{status:403},'replay');
  const req3=await requestApproval(q.db,aliceApprover,{action:'github.merge',projectId:GH,params,summary:'Fusion'}),now=Date.now();await decideApproval(q.db,bob,req3.id,'approved',now);
  assert.equal(await consumeApproval(q.db,aliceApprover,{approvalId:req3.id,action:'github.merge',projectId:GH,params},now+APPROVAL_USE_TTL+1),false,'expired approval');
  const req4=await requestApproval(q.db,aliceApprover,{action:'github.merge',projectId:GH,params,summary:'Fusion'});await decideApproval(q.db,bob,req4.id,'approved');
  await grant(q,q.bob,'viewer',[GH]);assert.equal(await consumeApproval(q.db,aliceApprover,{approvalId:req4.id,action:'github.merge',projectId:GH,params}),false,'approver demoted');
  const req5=await requestApproval(q.db,aliceApprover,{action:'github.merge',projectId:GH,params,summary:'Fusion'});await decideApproval(q.db,await principal(q,q.owner),req5.id,'refused');
  assert.equal(await consumeApproval(q.db,aliceApprover,{approvalId:req5.id,action:'github.merge',projectId:GH,params}),false,'refused');
  const audit=JSON.stringify(q.sql.prepare('SELECT * FROM control_audit').all());assert.match(audit,/approval.decide/);assert.match(audit,/denied/);
 }finally{q.sql.close()}
});
test('HTTP: anonymous, forbidden origins, cookie-as-bearer, revocation and exact CORS',async()=>{
 const q=fixture();try{
  await grant(q,q.alice,'viewer');const {cookie:c,raw}=await cookie(q,q.alice),body={challenge:await sha256('v'.repeat(43)),state:'s'.repeat(32)};
  assert.equal((await call(q,'/api/control/me')).status,401);
  assert.equal((await call(q,'/api/control/me',{headers:{Cookie:c,...fromConsole}})).status,401,'cookie is not accepted');
  assert.equal((await call(q,'/api/control/me',{bearer:raw,headers:fromConsole})).status,401,'Server cookie value is not a Control bearer');
  assert.equal((await call(q,'/api/control/authorize',{method:'POST',body,headers:{Origin:server}})).status,401);
  assert.equal((await call(q,'/api/control/authorize',{method:'POST',body,headers:{Cookie:c,Origin:'https://evil.test'}})).status,403);
  assert.equal((await call(q,'/api/control/authorize',{method:'POST',body,headers:{Cookie:c,Origin:CONTROL_ORIGIN}})).status,403,'consent only on Server origin');
  const ok=await call(q,'/api/control/authorize',{method:'POST',body,headers:{Cookie:c,Origin:server}});assert.equal(ok.status,200);
  const redirect=(await ok.json() as {redirect:string}).redirect;assert.ok(redirect.startsWith(CONTROL_ORIGIN+'/#warlike_control_code='));
  const code=new URLSearchParams(new URL(redirect).hash.slice(1)).get('warlike_control_code');
  assert.equal((await call(q,'/api/control/exchange',{method:'POST',body:{code,verifier:'v'.repeat(43)},headers:{Origin:'https://evil.test'}})).status,403);
  assert.equal((await call(q,'/api/control/exchange',{method:'POST',body:{code,verifier:'v'.repeat(43)}})).status,403,'no origin');
  const ex=await call(q,'/api/control/exchange',{method:'POST',body:{code,verifier:'v'.repeat(43)},headers:fromConsole});assert.equal(ex.status,200);
  assert.equal(ex.headers.get('Access-Control-Allow-Origin'),CONTROL_ORIGIN);assert.equal(ex.headers.get('Access-Control-Allow-Credentials'),null);
  const t=(await ex.json() as {token:string}).token;
  assert.equal((await call(q,'/api/control/exchange',{method:'POST',body:{code,verifier:'v'.repeat(43)},headers:fromConsole})).status,401,'replay');
  const me=await call(q,'/api/control/me',{bearer:t,headers:fromConsole});assert.equal(me.status,200);const profile=await me.json() as {role:string;projects:string[];permissions:{action:string}[]};
  assert.equal(profile.role,'viewer');assert.deepEqual(profile.projects,[GH]);assert.ok(!profile.permissions.some(p=>p.action==='github.merge'));
  assert.equal((await call(q,'/api/control/me',{bearer:t,headers:{Origin:'https://evil.test'}})).status,403);
  assert.equal((await call(q,'/api/control/me',{method:'OPTIONS',headers:{Origin:'https://evil.test'}})).status,403);
  assert.equal((await call(q,'/api/control/me',{method:'OPTIONS',headers:fromConsole})).status,204);
  assert.equal((await call(q,'/api/control/audit',{bearer:t,headers:fromConsole})).status,403,'viewer cannot read audit');
  assert.equal((await call(q,'/api/control/unknown',{bearer:t,headers:fromConsole})).status,404);
  assert.equal((await call(q,'/api/control/revoke',{method:'POST',bearer:t,body:{},headers:fromConsole})).status,200);
  assert.equal((await call(q,'/api/control/me',{bearer:t,headers:fromConsole})).status,401,'revoked');
  const audit=JSON.stringify(q.sql.prepare('SELECT * FROM control_audit').all());assert.ok(!audit.includes(t)&&!audit.includes(code!)&&!audit.includes(raw),'no secret in audit');
 }finally{q.sql.close()}
});
test('HTTP: only the owner manages Control access, on Server origin, never for themselves',async()=>{
 const q=fixture();try{
  const owner=await cookie(q,q.owner),alice=await cookie(q,q.alice);
  assert.equal((await call(q,'/api/control/access',{headers:{Cookie:alice.cookie}})).status,403);
  assert.equal((await call(q,'/api/control/access',{method:'POST',body:{memberId:q.bob.id,role:'viewer',projects:[GH],enabled:true},headers:{Cookie:owner.cookie,Origin:CONTROL_ORIGIN}})).status,403);
  assert.equal((await call(q,'/api/control/access',{method:'POST',body:{memberId:q.owner.id,role:'viewer',projects:[GH],enabled:true},headers:{Cookie:owner.cookie,Origin:server}})).status,403);
  assert.equal((await call(q,'/api/control/access',{method:'POST',body:{memberId:q.bob.id,role:'viewer',projects:[GH],enabled:true},headers:{Cookie:owner.cookie,Origin:server}})).status,200);
  const list=await (await call(q,'/api/control/access',{headers:{Cookie:owner.cookie}})).json() as {access:{member_id:string;projects:string[]}[]};
  assert.deepEqual(list.access.find(a=>a.member_id===q.bob.id)?.projects,[GH]);
 }finally{q.sql.close()}
});
test('a Control bearer opens neither the MCP relay nor the general browser API',async()=>{
 const q=fixture();const status=(p:Promise<Response>)=>p.then(r=>r.status,(e:{status?:number})=>e.status);try{
  await grant(q,q.alice,'approver',['*']);const t=await token(q,q.alice);
  assert.equal(await status(call(q,'/api/mcp',{method:'POST',bearer:t,body:{jsonrpc:'2.0',id:1,method:'tools/list'},headers:fromConsole})),401);
  assert.equal(await status(call(q,'/api/admin',{bearer:t,headers:fromConsole})),401);
  assert.equal(await status(call(q,'/api/academy/me',{bearer:t,headers:fromConsole})),403);
 }finally{q.sql.close()}
});
