import test from 'node:test';
import assert from 'node:assert/strict';
import {readMaster,patchMaster} from '../lib/studio-master-controls.ts';
test('master bypass preserves chain',()=>{
 const project={mastering:{inserts:['peak'],bypass:false,peak:{enabled:true,drive:1,ceiling:-1,release:120}}};
 patchMaster(project,{action:'bypass',bypass:true});
 assert.equal(readMaster(project).bypass,true);
 assert.equal(project.mastering.peak.drive,1);
 assert.deepEqual(project.mastering.inserts,['peak']);
});
test('module patch validates bounds atomically',()=>{
 const project={mastering:{inserts:['press'],press:{enabled:true,threshold:-18,ratio:2,attack:30,release:250,makeup:0}}};
 assert.throws(()=>patchMaster(project,{action:'module',moduleId:'press',parameters:{ratio:3,attack:200}}));
 assert.equal(project.mastering.press.ratio,2);
 patchMaster(project,{action:'module',moduleId:'press',parameters:{ratio:1.5}});
 assert.equal(project.mastering.press.ratio,1.5);
 assert.throws(()=>patchMaster(project,{action:'module',moduleId:'peak',parameters:{drive:1}}));
});
test('do not override macro-owned parameters',()=>{
 const project={mastering:{rackVersion:2,inserts:['peak'],peak:{enabled:true,drive:1,ceiling:-1,release:120},macros:[{targets:[{moduleId:'peak',key:'drive'}]}]}};
 assert.throws(()=>patchMaster(project,{action:'module',moduleId:'peak',parameters:{drive:2}}));
 assert.equal(project.mastering.peak.drive,1);
});
