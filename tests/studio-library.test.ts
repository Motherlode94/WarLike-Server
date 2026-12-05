import test from 'node:test';
import assert from 'node:assert/strict';
import {searchLibrary,matchLibraryTitles} from '../lib/studio-library.ts';
const rows=[{id:'a',name:'RéDEMPTION',revision:1,created_at:1,updated_at:3},{id:'b',name:'HEXED',revision:2,created_at:1,updated_at:2},{id:'c',name:'Hexed',revision:1,created_at:1,updated_at:1}];
test('search is accent insensitive and paginated',()=>{
 const first=searchLibrary(rows,'hex',1,0);assert.equal(first.total,2);assert.equal(first.nextOffset,1);assert.equal(first.projects[0].id,'b');
 assert.equal(searchLibrary(rows,'redemption').projects[0].id,'a');assert.equal(searchLibrary(rows,'hex',1,1).nextOffset,null);
 assert.throws(()=>searchLibrary(rows,'',101));assert.throws(()=>searchLibrary(rows,'',1,-1));
});
test('exact titles distinguish found missing and ambiguous',()=>{
 const report=matchLibraryTitles(rows,['redemption','HEXED','ODDITY']);
 assert.deepEqual(report.map(x=>x.status),['found','ambiguous','missing']);
 assert.equal(report[1].matches.length,2);
 assert.throws(()=>matchLibraryTitles(rows,[]));
});
