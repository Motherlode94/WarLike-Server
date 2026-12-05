import test from 'node:test';
import assert from 'node:assert/strict';
import {readMaster,patchMaster,MASTER_PRESETS,applyMasterPresetSafe,setMasterMode} from '../lib/studio-master-controls.ts';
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

test('native master presets preserve bypass and refuse to replace a rack',()=>{
 const project:any={mastering:{inserts:[],bypass:true}};
 applyMasterPresetSafe(project,'R&B Silk');
 assert.deepEqual(project.mastering.inserts.slice(0,3),['balance','press','peak']);
 assert.equal(project.mastering.peak.ceiling,-1.5);
 assert.equal(project.mastering.bypass,true);
 assert.throws(()=>applyMasterPresetSafe(project,'Trap Focus'));
 assert.equal(project.mastering.peak.ceiling,-1.5);
});
test('all native presets are bounded and advanced racks are preserved',()=>{
 for(const preset of MASTER_PRESETS){
  const project:any={mastering:{inserts:[],bypass:true}};
  applyMasterPresetSafe(project,preset.name);
  for(const [id,parameters] of Object.entries(preset.settings))assert.doesNotThrow(()=>patchMaster(project,{action:'module',moduleId:id,parameters}));
 }
 const advanced={mastering:{rackVersion:2,inserts:[],bypass:true}};
 assert.throws(()=>applyMasterPresetSafe(advanced,'R&B Silk'));
});

test('REC bypasses existing master without changing its modules',()=>{
 const project={mastering:{inserts:['peak'],bypass:false,peak:{enabled:true,drive:1,ceiling:-1,release:120}}};
 setMasterMode(project,'REC');
 assert.equal(project.mastering.bypass,true);
 assert.equal(project.mastering.peak.drive,1);
 setMasterMode(project,'MASTER');
 assert.equal(project.mastering.bypass,false);
});
test('MASTER can atomically prepare a native preset in an empty rack',()=>{
 const project:any={mastering:{inserts:[],bypass:true},tracks:[{id:'audio'}]};
 setMasterMode(project,'MASTER','R&B Silk');
 assert.equal(project.mastering.bypass,false);
 assert.equal(project.mastering.peak.ceiling,-1.5);
 assert.equal(project.tracks[0].id,'audio');
 const before=JSON.stringify(project);
 assert.throws(()=>setMasterMode(project,'MASTER','Trap Focus'));
 assert.equal(JSON.stringify(project),before);
});
test('reject empty MASTER and REC preset without mutations',()=>{
 const project={mastering:{inserts:[],bypass:true}};
 const before=JSON.stringify(project);
 assert.throws(()=>setMasterMode(project,'MASTER'));
 assert.throws(()=>setMasterMode(project,'REC','R&B Silk'));
 assert.equal(JSON.stringify(project),before);
});
