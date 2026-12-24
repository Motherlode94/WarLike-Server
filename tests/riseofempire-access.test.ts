import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mailDatabase} from './mail-database.ts';
import {sha256} from '../lib/heart-pairing.ts';
import {digest} from '../lib/security-store.ts';
import {suiteApplications,isSuiteApp,isGameApp,allowedAppRole,validAppReturn,type SuiteApp} from '../lib/app-contract.ts';
import {issueAppCode,exchangeAppCode,appPrincipal,setAppMembership} from '../lib/app-sessions.ts';
import {guardRequest} from '../lib/request-guard.ts';
import {setCredential} from '../lib/warlike-auth.ts';
import {protectedPage} from '../lib/application-access.ts';
// Rise of Empire (ROE.05-INT.04): identity only, on its own additive game_* tables.
const origin='https://server.test',game=suiteApplications.riseofempire.origin,env=(db:D1Database)=>({DB:db,WARLIKE_AUTH_ENABLED:'true'});
function fixture(){
 const q=mailDatabase();for(const [index,user] of [q.owner,q.alice,q.bob,q.eve,q.referent].entries())q.sql.prepare('INSERT INTO warlike_credentials(member_id,login,salt,verifier,iterations,version,must_change,updated_at) VALUES(?,?,?,?,16384,1,0,?)').run(user.id,'native-'+index,'AA==','AA==',Date.now());return q;
}
type Q=ReturnType<typeof fixture>;
const count=(q:Q,table:string)=>Number(q.sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n);
async function grant(q:Q,app:SuiteApp,user=q.alice,role=isGameApp(app)?'player':app==='academy'?'student':'member'){await setAppMembership(q.db,q.owner,app,user.id,role,true)}
async function appToken(q:Q,app:SuiteApp,user=q.alice){const verifier='v'.repeat(43),code=await issueAppCode(q.db,app,user,await sha256(verifier)),issued=await exchangeAppCode(q.db,app,code,verifier);assert.ok(issued);return issued.token}
async function cookie(q:Q,user=q.owner){const token=crypto.randomUUID().replaceAll('-','')+'01234567890';await q.db.prepare('INSERT INTO warlike_sessions(token_hash,member_id,credential_version,expires_at,created_at) VALUES(?,?,1,?,?)').bind(await digest(token),user.id,Date.now()+3600000,Date.now()).run();return '__Host-warlike_session='+token}
async function call(q:Q,path:string,{method='GET',token,body,headers={}}:{method?:string;token?:string;body?:unknown;headers?:Record<string,string>}={}){
 const request=new Request(origin+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return guardRequest(request,env(q.db),()=>{throw Error('The app API must not fall through to framework identity headers')});
}

test('migration 0020 is repeatable, additive, and leaves accounts and existing app rights untouched',async()=>{
 const q=fixture();try{
  await grant(q,'academy');const academy=await appToken(q,'academy');
  const before={members:q.sql.prepare('SELECT * FROM members ORDER BY id').all(),access:q.sql.prepare('SELECT * FROM app_memberships').all(),sessions:q.sql.prepare('SELECT * FROM app_access_sessions').all(),schema:q.sql.prepare("SELECT name,sql FROM sqlite_master WHERE name NOT LIKE 'game_%' ORDER BY name").all()};
  const migration=readFileSync(new URL('../drizzle/0020_riseofempire_access.sql',import.meta.url),'utf8');
  assert.ok(!/\b(?:DROP|ALTER|DELETE|UPDATE|INSERT|REPLACE)\b/i.test(migration.replace(/^--.*$/gm,'')),'only CREATE ... IF NOT EXISTS statements');
  q.sql.exec(migration);q.sql.exec(migration);
  assert.deepEqual(q.sql.prepare('SELECT * FROM members ORDER BY id').all(),before.members);assert.deepEqual(q.sql.prepare('SELECT * FROM app_memberships').all(),before.access);
  assert.deepEqual(q.sql.prepare('SELECT * FROM app_access_sessions').all(),before.sessions);assert.deepEqual(q.sql.prepare("SELECT name,sql FROM sqlite_master WHERE name NOT LIKE 'game_%' ORDER BY name").all(),before.schema);
  assert.equal((await appPrincipal(q.db,'academy',academy))?.id,q.alice.id);
  // The schema is shared by every WarLike game: a later game needs no migration; the list of games is the code contract.
  q.sql.prepare("INSERT INTO game_memberships(app_id,member_id,role,status,updated_at,updated_by) VALUES('anothergame',?,'player','active',1,?)").run(q.bob.id,q.owner.id);
  assert.throws(()=>q.sql.prepare("INSERT INTO game_memberships(app_id,member_id,role,status,updated_at,updated_by) VALUES('x',?,'player','active',1,?)").run(q.alice.id,q.owner.id));
  assert.throws(()=>q.sql.prepare("INSERT INTO game_memberships(app_id,member_id,role,status,updated_at,updated_by) VALUES('riseofempire',?,'editor','active',1,?)").run(q.alice.id,q.owner.id));
 }finally{q.sql.close()}
});
test('the contract knows the game with one exact origin and the single player role',()=>{
 assert.equal(isSuiteApp('riseofempire'),true);assert.equal(isGameApp('riseofempire'),true);assert.equal(isGameApp('academy'),false);assert.equal(isGameApp('business'),false);
 for(const forged of ['anothergame','constructor','toString','__proto__','hasOwnProperty',''])assert.equal(isSuiteApp(forged),false,'an id outside the contract is not an application: '+forged);
 assert.equal(validAppReturn('/connect/anothergame?state=abc'),false);assert.equal(validAppReturn('/connect/academy?state=abc'),true);assert.equal(validAppReturn('/connect/heart?state=abc'),true);assert.equal(game,'https://warlike-riseofempire.pages.dev');assert.equal(isSuiteApp('rise-of-empire'),false);
 assert.equal(allowedAppRole('riseofempire','player'),true);for(const role of ['student','editor','member','owner',''])assert.equal(allowedAppRole('riseofempire',role),false);
 assert.equal(allowedAppRole('academy','player'),false);assert.equal(allowedAppRole('business','player'),false);
 assert.equal(validAppReturn('/connect/riseofempire?state=abc'),true);assert.equal(validAppReturn('/connect/riseofempire\\?a'),false);assert.equal(protectedPage('/connect/riseofempire'),false);
});
test('game access is denied by default, granted only by the owner, and stored only in game tables',async()=>{
 const q=fixture();try{
  const verifier='v'.repeat(43),challenge=await sha256(verifier);
  await assert.rejects(issueAppCode(q.db,'riseofempire',q.alice,challenge),{status:403});
  await assert.rejects(setAppMembership(q.db,q.alice,'riseofempire',q.bob.id,'player',true),{status:403});
  await assert.rejects(setAppMembership(q.db,q.owner,'riseofempire',q.alice.id,'editor',true),{status:400});
  await grant(q,'riseofempire');
  assert.equal(count(q,'game_memberships'),1);assert.equal(count(q,'app_memberships'),0);
  const token=await appToken(q,'riseofempire'),me=await appPrincipal(q.db,'riseofempire',token);
  assert.equal(me?.id,q.alice.id);assert.equal(me?.appRole,'player');
  assert.equal(count(q,'game_access_sessions'),1);assert.equal(count(q,'app_access_sessions'),0);assert.equal(count(q,'app_pair_codes'),0);
  assert.equal(q.sql.prepare('SELECT token_hash FROM game_access_sessions').get()?.token_hash,await sha256(token),'only the hash of the bearer is stored');
  assert.equal((await appPrincipal(q.db,'riseofempire',await appToken(q,'riseofempire',q.owner)))?.appRole,'player','the owner plays without an explicit grant');
 }finally{q.sql.close()}
});
test('bearers and codes never cross between the game and the other applications',async()=>{
 const q=fixture();try{
  await grant(q,'riseofempire');await grant(q,'academy');await grant(q,'business');
  const gameToken=await appToken(q,'riseofempire'),academy=await appToken(q,'academy'),business=await appToken(q,'business');
  for(const app of ['academy','business'] as const)assert.equal(await appPrincipal(q.db,app,gameToken),null);
  assert.equal(await appPrincipal(q.db,'riseofempire',academy),null);assert.equal(await appPrincipal(q.db,'riseofempire',business),null);
  const verifier='v'.repeat(43),code=await issueAppCode(q.db,'riseofempire',q.alice,await sha256(verifier));
  assert.equal(await exchangeAppCode(q.db,'academy',code,verifier),null);assert.equal(await exchangeAppCode(q.db,'riseofempire',code,'x'.repeat(43)),null);
  assert.ok(await exchangeAppCode(q.db,'riseofempire',code,verifier));assert.equal(await exchangeAppCode(q.db,'riseofempire',code,verifier),null,'single use');
  const academyCode=await issueAppCode(q.db,'academy',q.alice,await sha256(verifier));assert.equal(await exchangeAppCode(q.db,'riseofempire',academyCode,verifier),null);
 }finally{q.sql.close()}
});
test('revoking the game right, suspension, hub status and credential changes end game sessions; other apps keep theirs',async()=>{
 const q=fixture();try{
  await grant(q,'riseofempire');await grant(q,'academy');let token=await appToken(q,'riseofempire');const academy=await appToken(q,'academy');
  await setAppMembership(q.db,q.owner,'riseofempire',q.alice.id,'player',false);
  assert.equal(await appPrincipal(q.db,'riseofempire',token),null);assert.ok(await appPrincipal(q.db,'academy',academy),'the Academy session is untouched');
  await assert.rejects(issueAppCode(q.db,'riseofempire',q.alice,await sha256('v'.repeat(43))),{status:403});
  await grant(q,'riseofempire');assert.equal(await appPrincipal(q.db,'riseofempire',token),null,'a re-grant does not revive an old bearer');token=await appToken(q,'riseofempire');
  q.sql.prepare("UPDATE hub_memberships SET status='declined' WHERE member_id=?").run(q.alice.id);assert.equal(await appPrincipal(q.db,'riseofempire',token),null);q.sql.prepare("UPDATE hub_memberships SET status='active' WHERE member_id=?").run(q.alice.id);
  q.sql.prepare("INSERT INTO member_controls(member_id,status,updated_at,updated_by) VALUES(?,'suspended',1,?)").run(q.alice.id,q.owner.id);assert.equal(await appPrincipal(q.db,'riseofempire',token),null);q.sql.prepare("UPDATE member_controls SET status='active' WHERE member_id=?").run(q.alice.id);
  assert.ok(await appPrincipal(q.db,'riseofempire',token));
  await setCredential(q.db,q.owner,q.alice.id,'alice.native','temporary-password-0123456789');
  assert.equal(await appPrincipal(q.db,'riseofempire',token),null);assert.equal(count(q,'game_access_sessions'),0,'a credential change deletes the game sessions of that member');
 }finally{q.sql.close()}
});
test('HTTP contract: consent needs the Server cookie and origin, CORS is the exact game origin, a trusted proxy reads /me without Origin',async()=>{
 const q=fixture();try{
  await grant(q,'riseofempire');const c=await cookie(q,q.alice),verifier='v'.repeat(43),body={challenge:await sha256(verifier),state:'s'.repeat(32)};
  assert.equal((await call(q,'/api/riseofempire/authorize',{method:'POST',body,headers:{Origin:origin}})).status,401);
  assert.equal((await call(q,'/api/riseofempire/authorize',{method:'POST',body,headers:{Cookie:c,Origin:game}})).status,403);
  const approved=await call(q,'/api/riseofempire/authorize',{method:'POST',body:{...body,redirectUri:'https://evil.test'},headers:{Cookie:c,Origin:origin}});assert.equal(approved.status,200);
  const redirect=(await approved.json() as {redirect:string}).redirect;assert.ok(redirect.startsWith(game+'/#warlike_app_code='));assert.ok(redirect.endsWith('&app=riseofempire'));
  const code=new URLSearchParams(new URL(redirect).hash.slice(1)).get('warlike_app_code');
  assert.equal((await call(q,'/api/academy/exchange',{method:'POST',body:{code,verifier},headers:{Origin:suiteApplications.academy.origin}})).status,401);
  const exchanged=await call(q,'/api/riseofempire/exchange',{method:'POST',body:{code,verifier},headers:{Origin:game}});assert.equal(exchanged.status,200);assert.equal(exchanged.headers.get('Access-Control-Allow-Origin'),game);
  const token=(await exchanged.json() as {token:string}).token;
  const me=await call(q,'/api/riseofempire/me',{token,headers:{Origin:game}});assert.equal(me.status,200);
  assert.deepEqual(await me.json(),{userId:q.alice.id,displayName:q.alice.name,app:'riseofempire',role:'player',scope:'personal'});
  const proxy=await call(q,'/api/riseofempire/me',{token});assert.equal(proxy.status,200);assert.equal(proxy.headers.get('Access-Control-Allow-Origin'),null);
  assert.equal((await call(q,'/api/riseofempire/me',{token,headers:{Origin:'https://evil.test'}})).status,403);assert.equal((await call(q,'/api/riseofempire/me',{token,headers:{Origin:suiteApplications.academy.origin}})).status,403);
  assert.equal((await call(q,'/api/riseofempire/me',{headers:{Cookie:c}})).status,401,'the Server cookie is not a game bearer');
  assert.equal((await call(q,'/api/riseofempire/me',{headers:{'oai-authenticated-user-id':q.owner.id,'oai-authenticated-user-email':q.owner.email}})).status,401);
  assert.equal((await call(q,'/api/academy/me',{token})).status,401);assert.equal((await call(q,'/api/business/me',{token})).status,401);
  for(const path of ['/api/anothergame/me','/api/constructor/me'])assert.notEqual((await call(q,path,{token}).catch(()=>new Response(null,{status:599}))).status,200,'a game outside the contract has no API');
  for(const path of ['/api/riseofempire/drafts','/api/riseofempire/organizations','/api/riseofempire/kingdom'])assert.equal((await call(q,path,{token})).status,404,'no data route exists for the game');
  assert.equal((await call(q,'/api/riseofempire/drafts',{method:'POST',token,body:{title:'x',payload:{}}})).status,404);assert.equal(count(q,'app_drafts'),0);
  assert.equal((await call(q,'/api/riseofempire/me',{method:'OPTIONS',headers:{Origin:game}})).status,204);assert.equal((await call(q,'/api/riseofempire/me',{method:'OPTIONS',headers:{Origin:'https://evil.test'}})).status,403);
  assert.equal((await call(q,'/api/riseofempire/revoke',{method:'POST',token,body:{}})).status,200);assert.equal((await call(q,'/api/riseofempire/me',{token})).status,401);
 }finally{q.sql.close()}
});
test('the owner console lists and changes game rights through /api/apps/access only',async()=>{
 const q=fixture();try{
  const c=await cookie(q),member=await cookie(q,q.alice),body={app:'riseofempire',memberId:q.alice.id,role:'player',enabled:true};
  assert.equal((await call(q,'/api/apps/access',{method:'POST',body,headers:{Cookie:member,Origin:origin}})).status,403);
  assert.equal((await call(q,'/api/apps/access',{method:'POST',body:{...body,role:'editor'},headers:{Cookie:c,Origin:origin}})).status,400);
  assert.equal((await call(q,'/api/apps/access',{method:'POST',body,headers:{Cookie:c,Origin:origin}})).status,200);await grant(q,'academy',q.bob);
  const list=await (await call(q,'/api/apps/access',{headers:{Cookie:c}})).json() as {access:{app_id:string;member_id:string;role:string;status:string}[]};
  assert.deepEqual(list.access.map(a=>[a.app_id,a.member_id,a.role,a.status]).sort(),[['academy',q.bob.id,'student','active'],['riseofempire',q.alice.id,'player','active']]);
  assert.equal(q.sql.prepare('SELECT role FROM members WHERE id=?').get(q.alice.id)?.role,'member','the global role is unchanged');
 }finally{q.sql.close()}
});
test('without the game tables (migration not applied, or schema rolled back) every existing application keeps working',async()=>{
 const q=fixture();try{
  for(const table of ['game_access_sessions','game_pair_codes','game_memberships'])q.sql.exec('DROP TABLE '+table);
  await grant(q,'academy');await grant(q,'business',q.bob);const academy=await appToken(q,'academy'),business=await appToken(q,'business',q.bob);
  assert.equal((await appPrincipal(q.db,'academy',academy))?.appRole,'student');assert.equal((await appPrincipal(q.db,'business',business))?.appRole,'member');
  assert.equal((await call(q,'/api/academy/me',{token:academy,headers:{Origin:suiteApplications.academy.origin}})).status,200);
  assert.equal((await call(q,'/api/business/me',{token:business,headers:{Origin:suiteApplications.business.origin}})).status,200);
  const c=await cookie(q),list=await call(q,'/api/apps/access',{headers:{Cookie:c}});assert.equal(list.status,200,'the owner console still lists rights');
  assert.deepEqual((await list.json() as {access:{app_id:string}[]}).access.map(a=>a.app_id).sort(),['academy','business']);
  assert.equal((await call(q,'/api/apps/access',{method:'POST',body:{app:'academy',memberId:q.eve.id,role:'student',enabled:true},headers:{Cookie:c,Origin:origin}})).status,200);
  await setCredential(q.db,q.owner,q.alice.id,'alice.native','temporary-password-0123456789');assert.equal(await appPrincipal(q.db,'academy',academy),null,'credential changes still revoke sessions');
  assert.ok(await appPrincipal(q.db,'business',business));
  const denied=await call(q,'/api/riseofempire/me',{token:academy}).catch(()=>new Response(null,{status:500}));assert.notEqual(denied.status,200,'the game stays closed, it never falls back to another table');
 }finally{q.sql.close()}
});
