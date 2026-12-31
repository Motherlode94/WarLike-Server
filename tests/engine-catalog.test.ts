import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {catalogChange,catalogUpsert} from '../lib/engine-catalog.ts';
import type {Principal} from '../lib/policy.ts';
const principal=(role:Principal['role'])=>({id:'owner-id',email:'fake@example.test',name:'Test',role} as Principal);
test('only owner can modify common catalog; untrusted role in payload ignored',()=>{
 for(const role of ['member','referent'] as const)assert.throws(()=>catalogChange(principal(role),{assetIds:['model'],retired:true,role:'owner'}),{status:403});
 assert.deepEqual(catalogChange(principal('owner'),{assetIds:['model','model'],retired:true}),{ids:['model'],retired:true});
});
test('mutation rejects malformed, oversized and path-like identifiers',()=>{
 for(const body of [{assetIds:[],retired:true},{assetIds:['../file'],retired:true},{assetIds:['a'],retired:'true'},{assetIds:Array(13).fill('a'),retired:true}])assert.throws(()=>catalogChange(principal('owner'),body),{status:400});
});
test('additive D1 migration idempotent and global withdrawal reversible',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE members(id TEXT PRIMARY KEY); INSERT INTO members VALUES ('owner-id'); CREATE TABLE engine_projects(id TEXT PRIMARY KEY, model_id TEXT); INSERT INTO engine_projects VALUES ('old','model');");
 const migration=readFileSync(new URL('../drizzle/0021_engine_catalog_visibility.sql',import.meta.url),'utf8');
 db.exec(migration);db.exec(migration);
 const update=db.prepare(catalogUpsert);
 update.run('model',1,'owner-id',1);update.run('model',1,'owner-id',2);
 assert.equal(db.prepare('SELECT count(*) AS n FROM engine_catalog_visibility WHERE retired=1').get()?.n,1);
 update.run('model',0,'owner-id',3);
 assert.equal(db.prepare('SELECT count(*) AS n FROM engine_catalog_visibility WHERE retired=1').get()?.n,0);
 assert.equal(db.prepare('SELECT model_id FROM engine_projects').get()?.model_id,'model');
 db.close();
});
