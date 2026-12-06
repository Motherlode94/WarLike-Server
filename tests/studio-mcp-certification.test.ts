import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mailDatabase} from './mail-database.ts';
import {studioAudioPrincipal} from '../lib/studio-audio-access.ts';
import {CLIENT,REDIRECT,RESOURCE,issueCode,redeemCode,validAuthorization,parseStudioScopes,refreshStudioToken,revokeStudioOAuth} from '../lib/studio-oauth.ts';
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const challenge=async(s:string)=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
test('audio permissions remain separate, expire and revoke',async()=>{
 const {db,sql,alice}=mailDatabase();
 try{
  const token='wls_'+'A'.repeat(43),h=await hash(token),req=new Request(RESOURCE,{headers:{Authorization:'Bearer '+token}});
  assert.equal(await studioAudioPrincipal(db,req),null);
  assert.equal(await studioAudioPrincipal(db,req,'write'),null);
  await db.prepare('INSERT INTO studio_mcp_tokens(token_hash,member_id,expires_at) VALUES(?,?,?)').bind(h,alice.id,Date.now()+60000).run();
  assert.equal(await studioAudioPrincipal(db,req),null);
  await db.prepare('INSERT INTO studio_mcp_audio_grants(token_hash,member_id) VALUES(?,?)').bind(h,alice.id).run();
  assert.equal((await studioAudioPrincipal(db,req))?.member_id,alice.id);
  assert.equal(await studioAudioPrincipal(db,req,'write'),null);
  await db.prepare('INSERT INTO studio_mcp_audio_write_grants(token_hash,member_id) VALUES(?,?)').bind(h,alice.id).run();
  assert.equal((await studioAudioPrincipal(db,req,'write'))?.member_id,alice.id);
  await db.prepare('UPDATE studio_mcp_tokens SET expires_at=? WHERE token_hash=?').bind(Date.now()-1000,h).run();
  assert.equal(await studioAudioPrincipal(db,req),null);
  await db.prepare('UPDATE studio_mcp_tokens SET expires_at=?,revoked_at=? WHERE token_hash=?').bind(Date.now()+60000,Date.now(),h).run();
  assert.equal(await studioAudioPrincipal(db,req,'write'),null);
 }finally{sql.close();}
});
test('OAuth PKCE rejects wrong verifier, consumes code once, and grants no audio',async()=>{
 const {db,sql,alice}=mailDatabase();
 try{
  const verifier='V'.repeat(43),c=await challenge(verifier);
  const authorization=new URLSearchParams({client_id:CLIENT,redirect_uri:REDIRECT,resource:RESOURCE,scope:'studio:projects:read',response_type:'code',code_challenge:c,code_challenge_method:'S256',state:'test-state'});
  assert.equal(validAuthorization(authorization),true);
  authorization.set('redirect_uri','https://example.test/invalid');
  assert.equal(validAuthorization(authorization),false);
  const code=await issueCode(db,alice.id,c);
  const request=new URLSearchParams({grant_type:'authorization_code',client_id:CLIENT,redirect_uri:REDIRECT,resource:RESOURCE,code,code_verifier:'X'.repeat(43)});
  assert.equal(await redeemCode(db,request),null);
  request.set('code_verifier',verifier);
  const result=await redeemCode(db,request);
  assert.ok(result);assert.equal(result.scope,'studio:projects:read');
  assert.equal(await redeemCode(db,request),null);
  const req=new Request(RESOURCE,{headers:{Authorization:'Bearer '+result.access_token}});
  assert.equal(await studioAudioPrincipal(db,req),null);
  assert.equal(await studioAudioPrincipal(db,req,'write'),null);
 }finally{sql.close();}
});

test('OAuth selected scopes yield only matching grants and cannot be escalated at redemption',async()=>{
 const {db,sql,alice}=mailDatabase();
 try{
  const verifier='Q'.repeat(43),c=await challenge(verifier);
  assert.equal(parseStudioScopes('studio:projects:read unknown'),null);
  assert.equal(parseStudioScopes('studio:projects:mix'),null);
  assert.equal(parseStudioScopes('studio:projects:read studio:projects:read'),null);
  const scope='studio:projects:read studio:projects:mix studio:assets:read';
  const code=await issueCode(db,alice.id,c,scope);
  const p=new URLSearchParams({grant_type:'authorization_code',client_id:CLIENT,redirect_uri:REDIRECT,resource:RESOURCE,code,code_verifier:verifier,scope:'studio:projects:read studio:assets:write'});
  const result=await redeemCode(db,p);assert.ok(result);assert.equal(result.scope,scope);
  const req=new Request(RESOURCE,{headers:{Authorization:'Bearer '+result.access_token}});
  assert.equal((await studioAudioPrincipal(db,req))?.member_id,alice.id);
  assert.equal(await studioAudioPrincipal(db,req,'write'),null);
  const tokenHash=await hash(result.access_token);
  assert.equal((await db.prepare('SELECT member_id FROM studio_mcp_mix_grants WHERE token_hash=?').bind(tokenHash).first<{member_id:string}>())?.member_id,alice.id);
  assert.equal(await db.prepare('SELECT member_id FROM studio_mcp_create_grants WHERE token_hash=?').bind(tokenHash).first(),null);
  assert.equal(await redeemCode(db,p),null);
 }finally{sql.close();}
});

test('refresh rotates tokens, narrows scopes and revokes family on replay',async()=>{
 const {db,sql,alice}=mailDatabase();
 try{
  const verifier='R'.repeat(43),code=await issueCode(db,alice.id,await challenge(verifier),'studio:projects:read studio:assets:read');
  const initial=await redeemCode(db,new URLSearchParams({grant_type:'authorization_code',client_id:CLIENT,redirect_uri:REDIRECT,resource:RESOURCE,code,code_verifier:verifier}));
  assert.ok(initial);assert.ok(initial.refresh_token);
  const p=new URLSearchParams({grant_type:'refresh_token',client_id:CLIENT,refresh_token:initial.refresh_token,scope:'studio:projects:read studio:assets:write'});
  assert.equal(await refreshStudioToken(db,p),null);
  p.set('scope','studio:projects:read studio:assets:read');
  const next=await refreshStudioToken(db,p);assert.ok(next);assert.notEqual(next.refresh_token,initial.refresh_token);
  const req=(token:string)=>new Request(RESOURCE,{headers:{Authorization:'Bearer '+token}});
  assert.equal(await studioAudioPrincipal(db,req(initial.access_token)),null);
  assert.equal((await studioAudioPrincipal(db,req(next.access_token)))?.member_id,alice.id);
  assert.equal(await refreshStudioToken(db,p),null);
  assert.equal(await studioAudioPrincipal(db,req(next.access_token)),null);
  p.set('refresh_token',next.refresh_token);assert.equal(await refreshStudioToken(db,p),null);
 }finally{sql.close();}
});
test('account revocation prevents refresh and pending code redemption',async()=>{
 const {db,sql,alice}=mailDatabase();
 try{
  const verifier='S'.repeat(43),c=await challenge(verifier);
  const params=(code:string)=>new URLSearchParams({grant_type:'authorization_code',client_id:CLIENT,redirect_uri:REDIRECT,resource:RESOURCE,code,code_verifier:verifier});
  const first=await redeemCode(db,params(await issueCode(db,alice.id,c)));assert.ok(first);
  const pending=await issueCode(db,alice.id,c);
  await revokeStudioOAuth(db,alice.id);
  assert.equal(await refreshStudioToken(db,new URLSearchParams({grant_type:'refresh_token',client_id:CLIENT,refresh_token:first.refresh_token})),null);
  assert.equal(await redeemCode(db,params(pending)),null);
 }finally{sql.close();}
});
