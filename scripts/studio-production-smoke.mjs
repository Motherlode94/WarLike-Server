// Production smoke test: no credentials, no private reads, no mutations.
import assert from 'node:assert/strict';
const origin='https://warlike-server.pages.dev',resource=origin+'/api/mcp';
const project='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',asset='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const invalid='wls_'+'A'.repeat(43);
const rpc=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}});
const headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
let failures=0;
async function check(name,path,options,verify){
 try{
  const r=await fetch(origin+path,{...options,redirect:'manual',signal:AbortSignal.timeout(20000)});
  await verify(r);console.log('PASS '+name+' HTTP '+r.status);
 }catch(e){failures++;console.error('FAIL '+name+': '+e.message);}
}
await check('protected resource metadata','/.well-known/oauth-protected-resource/api/mcp',{},async r=>{
 assert.equal(r.status,200);const j=await r.json();assert.equal(j.resource,resource);assert.ok(j.authorization_servers.includes(origin));assert.ok(j.scopes_supported.includes('studio:projects:read'));
});
await check('authorization metadata','/.well-known/oauth-authorization-server',{},async r=>{
 assert.equal(r.status,200);const j=await r.json();assert.equal(j.issuer,origin);assert.equal(j.authorization_endpoint,origin+'/connect/studio-oauth');assert.equal(j.token_endpoint,origin+'/oauth/studio/token');assert.ok(j.code_challenge_methods_supported.includes('S256'));
});
await check('MCP anonymous challenge','/api/mcp',{method:'POST',headers,body:rpc},r=>{
 assert.equal(r.status,401);assert.match(r.headers.get('www-authenticate')||'',/resource_metadata=/);assert.ok((r.headers.get('www-authenticate')||'').includes(origin+'/.well-known/oauth-protected-resource/api/mcp'));
});
await check('MCP invalid bearer','/api/mcp',{method:'POST',headers:{...headers,Authorization:'Bearer '+invalid},body:rpc},r=>assert.equal(r.status,401));
await check('invalid OAuth exchange','/oauth/studio/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code:'invalid'})},async r=>{
 assert.equal(r.status,400);assert.equal((await r.json()).error,'invalid_grant');assert.match(r.headers.get('cache-control')||'',/no-store/);
});
await check('anonymous private audio download','/api/studio/mcp-audio/'+project+'/'+asset,{},r=>assert.equal(r.status,401));
await check('invalid bearer private audio download','/api/studio/mcp-audio/'+project+'/'+asset,{headers:{Authorization:'Bearer '+invalid}},r=>assert.equal(r.status,401));
await check('anonymous private audio upload','/api/studio/mcp-audio/'+project,{method:'POST',body:new FormData()},r=>assert.equal(r.status,401));
if(failures)process.exitCode=1;
