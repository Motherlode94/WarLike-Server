import {test} from 'node:test';import assert from 'node:assert/strict';
import {mailDatabase} from './mail-database.ts';import {studioDirectRead} from '../lib/studio-read.ts';
import {guardRequest} from '../lib/request-guard.ts';
const origin='https://warlike-server.pages.dev';
async function setup(){
 const base=mailDatabase(),{db,alice}=base,id=crypto.randomUUID(),asset=crypto.randomUUID(),key='studio/a/'+asset,now=Date.now(),reads:string[]=[];
 await db.prepare('INSERT INTO studio_projects(id,owner_id,name,project_json,revision,created_at,updated_at) VALUES(?,?,?,?,3,?,?)').bind(id,alice.id,'Morceau é "A"',JSON.stringify({name:'Morceau é "A"',tracks:[],__cloudAssets:{x:asset}}),now,now).run();
 await db.prepare('INSERT INTO studio_project_assets(id,project_id,owner_id,object_key,filename,mime_type,byte_length,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(asset,id,alice.id,key,'voix.wav','audio/wav',4,now).run();
 const BUCKET={get:async(k:string)=>{reads.push(k);return k===key?{body:new Blob([new Uint8Array([1,2,3,4])]).stream()}:null}} as unknown as R2Bucket;
 return {...base,id,asset,reads,env:{DB:db,BUCKET}};
}
const get=(path:string,init:RequestInit={})=>new Request(origin+path,init);
test('direct reads return the same data to the owner and nothing to anyone else',async()=>{
 const {sql,alice,bob,id,asset,env,reads}=await setup();try{
  const as=async(user:typeof alice,path:string)=>(await studioDirectRead(env,user,get(path)))!;
  assert.deepEqual(await (await as(alice,'/api/studio/me')).json(),{userId:alice.id,studioAccess:true,displayName:alice.name||''});
  const list=await (await as(alice,'/api/studio/projects')).json() as {projects:{id:string}[]};assert.deepEqual(list.projects.map(p=>p.id),[id]);
  const project=await (await as(alice,'/api/studio/projects/'+id)).json() as {id:string;revision:number;project:{name:string};pendingAssets?:unknown};
  assert.equal(project.project.name,'Morceau é "A"');assert.equal(project.revision,3);assert.equal('pendingAssets' in project,false);
  const file=await as(alice,'/api/studio/projects/'+id+'/assets/'+asset);assert.equal(file.headers.get('content-type'),'audio/wav');assert.equal(file.headers.get('cache-control'),'private, no-store');assert.deepEqual([...new Uint8Array(await file.arrayBuffer())],[1,2,3,4]);
  reads.length=0;
  assert.deepEqual(await (await as(bob,'/api/studio/projects')).json(),{projects:[]});
  assert.equal((await as(bob,'/api/studio/projects/'+id)).status,404);assert.equal((await as(bob,'/api/studio/projects/'+id+'/assets/'+asset)).status,404);
  assert.equal((await as(alice,'/api/studio/projects/'+crypto.randomUUID()+'/assets/'+asset)).status,404);assert.deepEqual(reads,[],'storage is not touched for a refused file');
  await env.DB.prepare('UPDATE studio_projects SET deleted_at=1 WHERE id=?').bind(id).run();
  assert.equal((await as(alice,'/api/studio/projects/'+id)).status,404);assert.equal((await as(alice,'/api/studio/projects/'+id+'/assets/'+asset)).status,404);
 }finally{sql.close();}
});
test('writes and other routes keep going through the application',async()=>{
 const {sql,alice,id,env}=await setup();try{
  for(const request of [get('/api/studio/projects',{method:'POST',body:'{}'}),get('/api/studio/projects/'+id,{method:'DELETE',body:'{}'}),get('/api/studio/publish'),get('/api/studio/projects/not-an-id'),get('/api/studio/mcp-audio/'+id)])assert.equal(await studioDirectRead(env,alice,request),null);
 }finally{sql.close();}
});
test('an invalid Studio credential never reaches the direct reads',async()=>{
 const {sql,id,asset,env,reads}=await setup();try{
  await assert.rejects(guardRequest(get('/api/studio/projects/'+id+'/assets/'+asset,{headers:{Authorization:'Bearer '+'A'.repeat(43)}}),env as never,()=>{throw Error('not reached')}),{status:401});assert.deepEqual(reads,[]);
 }finally{sql.close();}
});
