import test from 'node:test';
import assert from 'node:assert/strict';
import {matchStudioTitles} from '../lib/studio-artist-library.ts';
test('match exact normalized titles and flag missing or ambiguous entries',()=>{
 const rows=[{id:'a',name:'  ODDITY ',revision:1},{id:'b',name:'Hexed',revision:2},{id:'c',name:'HEXED',revision:3}];
 const matches=matchStudioTitles(rows,['oddity','HEXED','REDEMPTION']);
 assert.deepEqual(matches.map(m=>m.status),['matched','ambiguous','missing']);
 assert.equal(matches[0].matches[0].id,'a');
 assert.equal(matches[1].matches.length,2);
});
test('reject duplicate and invalid requested titles',()=>{
 assert.throws(()=>matchStudioTitles([],['A',' a ']));
 assert.throws(()=>matchStudioTitles([],['']));
 assert.throws(()=>matchStudioTitles([],[]));
 assert.throws(()=>matchStudioTitles([],[123]));
});
