import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mailDatabase} from './mail-database.ts';
import {sha256} from '../lib/heart-pairing.ts';
import {digest} from '../lib/security-store.ts';
import {guardRequest} from '../lib/request-guard.ts';
import {setCredential} from '../lib/warlike-auth.ts';
import {DESKTOP_ORIGIN,DESKTOP_QUOTA,desktopPairing,validPath,writeFile,readFile,deleteFile,listFiles,writePrefs,readPrefs,setDesktopAccess,usage} from '../lib/desktop-sync.ts';
import {issueControlCode,exchangeControlCode} from '../lib/control-sessions.ts';
import {setControlMembership} from '../lib/control-access.ts';

const server='https://server.test';
function fixture(){
 const q=mailDatabase();
 for(const [i,u] of [q.owner,q.alice,q.bob,q.eve,q.referent].entries())q.sql.prepare('INSERT INTO warlike_credentials(member_id,login,salt,verifier,iterations,version,must_change,updated_at) VALUES(?,?,?,?,16384,1,0,?)').run(u.id,'native-'+i,'AA==','AA==',Date.now());
 return q;
}
function bucket(){
 const store=new Map<string,Uint8Array>();
 return {store,r2:{async put(k:string,v:Uint8Array){store.set(k,new Uint8Array(v))},async get(k:string){const v=store.get(k);return v?{body:new Response(v as Uint8Array<ArrayBuffer>).body}:null},async delete(k:string){store.delete(k)}} as unknown as R2Bucket};
}
type Q=ReturnType<typeof fixture>;
const bytes=(s:string)=>new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
async function token(q:Q,user:{id:string;email:string;name:string;role:string}){const v='v'.repeat(43),code=await desktopPairing.issue(q.db,user,await sha256(v)),issued=await desktopPairing.exchange(q.db,code,v);assert.ok(issued);return issued.token}
function call(q:Q,r2:R2Bucket,path:string,{method='GET',bearer,body,headers={},type}:{method?:string;bearer?:string;body?:BodyInit;headers?:Record<string,string>;type?:string}={}){
 const request=new Request(server+path,{method,headers:{...(bearer?{Authorization:'Bearer '+bearer}:{}),...(type?{'Content-Type':type}:{}),...headers},...(body===undefined?{}:{body})});
 return guardRequest(request,{DB:q.db,WARLIKE_AUTH_ENABLED:'true',BUCKET:r2} as never,()=>{throw Error('Desktop API must never fall through')});
}
const console_={Origin:DESKTOP_ORIGIN};

test('migration 0019 is additive and repeatable, and leaves existing tables untouched',()=>{
 const q=fixture();try{
  const schema=()=>q.sql.prepare("SELECT name,sql FROM sqlite_master WHERE name NOT LIKE 'desktop_%' ORDER BY name").all();
  const before=schema(),m=readFileSync(new URL('../drizzle/0019_desktop_sync.sql',import.meta.url),'utf8');
  assert.doesNotMatch(m.replace(/--[^\n]*/g,''),/\b(DROP|ALTER|DELETE|UPDATE|INSERT)\b/i);
  q.sql.exec(m);q.sql.exec(m);assert.deepEqual(schema(),before);
 }finally{q.sql.close()}
});
test('paths follow the desktop rules',()=>{
 for(const ok of ['Documents/note.txt','Bureau/Photo été.png','.corbeille/abc/x.txt','a'.repeat(120)])assert.ok(validPath(ok),ok);
 for(const bad of ['','/x','x/','a//b','../x','a/../b','./a','a\\b','a\u0000b',' a','a/ b','a'.repeat(121),'e\u0301te',5,null])assert.ok(!validPath(bad),String(bad));
});
test('every active Hub member may pair; pending, suspended and owner-revoked members may not',async()=>{
 const q=fixture();try{
  const v=await sha256('v'.repeat(43));
  await desktopPairing.issue(q.db,q.alice,v);await desktopPairing.issue(q.db,q.owner,v);
  await assert.rejects(desktopPairing.issue(q.db,q.eve,v),{status:403},'pending hub membership');
  const t=await token(q,q.alice);assert.equal((await desktopPairing.principal<{id:string}>(q.db,t))?.id,q.alice.id);
  await assert.rejects(setDesktopAccess(q.db,q.alice,q.bob.id,false),{status:403});
  await assert.rejects(setDesktopAccess(q.db,q.owner,q.owner.id,false),{status:403});
  assert.throws(()=>q.sql.prepare("INSERT INTO desktop_access(member_id,status,updated_at,updated_by) VALUES(?,?,?,?)").run(q.bob.id,'active',1,q.bob.id),/CHECK/);
  await setDesktopAccess(q.db,q.owner,q.alice.id,false);
  assert.equal(await desktopPairing.principal(q.db,t),null,'revocation ends sessions');
  await assert.rejects(desktopPairing.issue(q.db,q.alice,v),{status:403});
  await setDesktopAccess(q.db,q.owner,q.alice.id,true);const t2=await token(q,q.alice);
  await setCredential(q.db,q.owner,q.alice.id,'alice.native','new-password-long-enough');
  assert.equal(await desktopPairing.principal(q.db,t2),null,'credential reset ends sessions');
 }finally{q.sql.close()}
});
test('files: revisions, conflicts, tombstones, quota and isolation between accounts',async()=>{
 const q=fixture(),{store,r2}=bucket();try{
  const a=q.alice.id,b=q.bob.id;
  const w1=await writeFile(q.db,r2,a,'Documents/note.txt','0',bytes('un'),'text/plain',1000);
  assert.equal(w1.revision,1);assert.match(w1.sha256,/^[0-9a-f]{64}$/);
  await assert.rejects(writeFile(q.db,r2,a,'Documents/note.txt','0',bytes('x'),null),{status:409},'create over existing');
  await assert.rejects(writeFile(q.db,r2,a,'Documents/note.txt','7',bytes('x'),null),{status:409},'stale revision');
  const w2=await writeFile(q.db,r2,a,'Documents/note.txt','1',bytes('deux'),'text/plain',2000);assert.equal(w2.revision,2);
  assert.equal(store.size,1,'the replaced object is removed from R2');
  const r=await readFile(q.db,r2,a,'Documents/note.txt');assert.equal(await new Response(r.body).text(),'deux');assert.equal(r.contentType,'text/plain');
  await assert.rejects(readFile(q.db,r2,b,'Documents/note.txt'),{status:404},'another account cannot read it');
  const listed=await listFiles(q.db,a,'1500',3000);assert.deepEqual(listed.files.map(f=>[f.path,f.revision,f.deleted]),[['Documents/note.txt',2,false]]);
  assert.equal((await listFiles(q.db,a,'2500',3000)).files.length,0,'incremental listing');
  await assert.rejects(deleteFile(q.db,r2,a,'Documents/note.txt','1'),{status:409});
  await deleteFile(q.db,r2,a,'Documents/note.txt','2',4000);assert.equal(store.size,0);
  assert.deepEqual((await listFiles(q.db,a,'3500',5000)).files.map(f=>[f.path,f.revision,f.deleted]),[['Documents/note.txt',3,true]],'tombstone');
  assert.equal((await writeFile(q.db,r2,a,'Documents/note.txt','0',bytes('trois'),null,6000)).revision,4,'revive after deletion');
  assert.equal((await listFiles(q.db,a,'0',6000+31*86400_000)).files.length,1);
  q.sql.prepare('UPDATE desktop_files SET size=? WHERE member_id=?').run(DESKTOP_QUOTA-2,a);
  await assert.rejects(writeFile(q.db,r2,a,'big.bin','0',bytes('xyz'),null),{status:507},'quota');
  assert.equal((await usage(q.db,b)).used,0);await assert.rejects(writeFile(q.db,r2,a,'../x','0',bytes('x'),null),{status:400});
 }finally{q.sql.close()}
});
test('preferences: allow-listed keys only, optimistic revisions',async()=>{
 const q=fixture();try{
  assert.deepEqual(await readPrefs(q.db,q.alice.id),{prefs:{},revision:0,updatedAt:null});
  await writePrefs(q.db,q.alice.id,{'wl.theme':'light','wl.accent':'#6b4fb3'},0,10);
  await assert.rejects(writePrefs(q.db,q.alice.id,{'wl.theme':'dark'},0),{status:409});
  await assert.rejects(writePrefs(q.db,q.alice.id,{'wl.browser.history':'[]'},1),{status:400},'history stays on the device');
  await assert.rejects(writePrefs(q.db,q.alice.id,{'wl.theme':5},1),{status:400});
  assert.equal((await writePrefs(q.db,q.alice.id,{'wl.theme':'dark'},1,20)).revision,2);
  assert.deepEqual((await readPrefs(q.db,q.alice.id)).prefs,{'wl.theme':'dark'});
 }finally{q.sql.close()}
});
test('HTTP: pairing on Server origin, exact CORS, bearer-only access, binary uploads',async()=>{
 const q=fixture(),{r2}=bucket();try{
  const cookieToken=crypto.randomUUID().replaceAll('-','')+'01234567890';
  await q.db.prepare('INSERT INTO warlike_sessions(token_hash,member_id,credential_version,expires_at,created_at) VALUES(?,?,1,?,?)').bind(await digest(cookieToken),q.alice.id,Date.now()+3600000,Date.now()).run();
  const cookie='__Host-warlike_session='+cookieToken,body=JSON.stringify({challenge:await sha256('v'.repeat(43)),state:'s'.repeat(32)});
  const status=(p:Promise<Response>)=>p.then(r=>r.status,(e:{status?:number})=>e.status);
  assert.equal(await status(call(q,r2,'/api/desktop/authorize',{method:'POST',body,type:'application/json',headers:{Cookie:cookie,Origin:DESKTOP_ORIGIN}})),403);
  const ok=await call(q,r2,'/api/desktop/authorize',{method:'POST',body,type:'application/json',headers:{Cookie:cookie,Origin:server}});assert.equal(ok.status,200);
  const code=new URLSearchParams(new URL((await ok.json() as {redirect:string}).redirect).hash.slice(1)).get('warlike_desktop_code');
  const ex=JSON.stringify({code,verifier:'v'.repeat(43)});
  assert.equal(await status(call(q,r2,'/api/desktop/exchange',{method:'POST',body:ex,type:'application/json',headers:{Origin:'https://evil.test'}})),403);
  const issued=await call(q,r2,'/api/desktop/exchange',{method:'POST',body:ex,type:'application/json',headers:console_});assert.equal(issued.status,200);
  assert.equal(issued.headers.get('Access-Control-Allow-Origin'),DESKTOP_ORIGIN);assert.equal(issued.headers.get('Access-Control-Allow-Credentials'),null);
  const t=(await issued.json() as {token:string}).token;
  assert.equal(await status(call(q,r2,'/api/desktop/me',{headers:{Cookie:cookie,...console_}})),401,'cookie is not a desktop credential');
  const me=await call(q,r2,'/api/desktop/me',{bearer:t,headers:console_});assert.equal(me.status,200);assert.equal((await me.json() as {storage:{limit:number}}).storage.limit,DESKTOP_QUOTA);
  assert.equal(await status(call(q,r2,'/api/desktop/files/content?path=a.txt&expectedRevision=0',{method:'PUT',bearer:t,body:'x',type:'text/plain',headers:console_})),415);
  const put=await call(q,r2,'/api/desktop/files/content?path=Bureau%2Fa.txt&expectedRevision=0',{method:'PUT',bearer:t,body:'bonjour',type:'application/octet-stream',headers:{...console_,'X-Desktop-Content-Type':'text/plain'}});
  assert.equal(put.status,200);
  const got=await call(q,r2,'/api/desktop/files/content?path=Bureau%2Fa.txt',{bearer:t,headers:console_});
  assert.equal(await got.text(),'bonjour');assert.equal(got.headers.get('X-Desktop-Content-Type'),'text/plain');assert.equal(got.headers.get('Content-Type'),'application/octet-stream');
  assert.match(got.headers.get('Access-Control-Expose-Headers')||'',/X-Desktop-Revision/);
  const v='v'.repeat(43);await setControlMembership(q.db,q.owner,q.alice.id,'viewer',['*'],true);
  const control=(await exchangeControlCode(q.db,await issueControlCode(q.db,q.alice,await sha256(v)),v))!.token;
  assert.equal(await status(call(q,r2,'/api/desktop/me',{bearer:control,headers:console_})),401,'a Control bearer is not a desktop bearer');
  assert.equal(await status(call(q,r2,'/api/desktop/me',{method:'OPTIONS',headers:{Origin:'https://evil.test'}})),403);
  assert.equal(await status(call(q,r2,'/api/desktop/revoke',{method:'POST',bearer:t,body:'{}',type:'application/json',headers:console_})),200);
  assert.equal(await status(call(q,r2,'/api/desktop/me',{bearer:t,headers:console_})),401);
 }finally{q.sql.close()}
});
