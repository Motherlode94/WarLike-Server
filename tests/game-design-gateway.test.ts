import test from 'node:test';
import assert from 'node:assert/strict';
import {mailDatabase} from './mail-database.ts';
import {setCredential,login,logout} from '../lib/warlike-auth.ts';
import {guardRequest} from '../lib/request-guard.ts';
import {validAppReturn} from '../lib/app-contract.ts';
const origin='https://warlike-server.pages.dev';
const unexpected=()=>{throw Error('Private design request escaped gateway');};
test('Game Design requires the existing native owner session, strips credentials and rejects cross-origin writes',async()=>{
 const {db,sql,owner,alice}=mailDatabase();
 try{
  await setCredential(db,owner,owner.id,'design-owner','owner-test-password-2026');
  await setCredential(db,owner,alice.id,'design-member','member-test-password-2026');
  sql.prepare('UPDATE warlike_credentials SET must_change=0').run();
  const a=await login(db,'design-owner','owner-test-password-2026','owner-ip'),b=await login(db,'design-member','member-test-password-2026','member-ip');
  let calls=0,last:Request|undefined;
  const env={DB:db,WARLIKE_AUTH_ENABLED:'true',WARLIKE_OWNER_EMAIL:owner.email,GAME_DESIGN:{async fetch(req:Request){calls++;last=req;return Response.json([{title:'Private fixture'}],{headers:{'Cache-Control':'public, max-age=100','Set-Cookie':'bad=1'}});}}};
  const cookie=(token:string)=>({cookie:'__Host-warlike_session='+token});
  const anon=await guardRequest(new Request(origin+'/game-design/'),env,unexpected);assert.equal(anon.status,303);assert.match(anon.headers.get('Location')||'',/return_to=/);
  await assert.rejects(guardRequest(new Request(origin+'/game-design/api/games',{headers:{'x-role':'owner','oai-authenticated-user-email':owner.email}}),env,unexpected),{status:401});
  await assert.rejects(guardRequest(new Request(origin+'/game-design/api/games',{headers:cookie(b.token)}),env,unexpected),{status:403});
  assert.equal(calls,0);
  const ok=await guardRequest(new Request(origin+'/game-design/api/games',{headers:{...cookie(a.token),authorization:'Bearer forged'}}),env,unexpected);
  assert.equal(ok.status,200);assert.equal(last?.url,origin+'/api/games');assert.equal(last?.headers.has('cookie'),false);assert.equal(last?.headers.has('authorization'),false);assert.equal(ok.headers.get('Cache-Control'),'private, no-store');assert.equal(ok.headers.has('Set-Cookie'),false);
  await assert.rejects(guardRequest(new Request(origin+'/game-design/api/games',{method:'POST',headers:{...cookie(a.token),origin:'https://evil.example','content-type':'application/json'},body:'{}'}),env,unexpected),{status:403});
  const write=await guardRequest(new Request(origin+'/game-design/api/games',{method:'POST',headers:{...cookie(a.token),origin,'content-type':'application/json'},body:'{"title":"Test"}'}),env,unexpected);assert.equal(write.status,200);assert.deepEqual(await last!.json(),{title:'Test'});
  await assert.rejects(guardRequest(new Request('https://evil.example/game-design/api/games',{headers:cookie(a.token)}),env,unexpected),{status:403});
  assert.equal((await guardRequest(new Request(origin+'/game-design/api/games',{headers:cookie(a.token)}),{...env,GAME_DESIGN:undefined},unexpected)).status,503);
  await logout(db,a.token);await assert.rejects(guardRequest(new Request(origin+'/game-design/api/games',{headers:cookie(a.token)}),env,unexpected),{status:401});
  assert.equal(calls,2);
 }finally{sql.close();}
});
test('native login accepts only fixed internal Game Design return path',()=>{
 assert.equal(validAppReturn('/game-design/'),true);for(const path of ['/game-design/other','//attacker.example','https://evil.example/game-design/','/game-design/?next=evil'])assert.equal(validAppReturn(path),false);
});
