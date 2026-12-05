import test from 'node:test';
import assert from 'node:assert/strict';
import {placeAudioClip} from '../lib/studio-audio-timeline.ts';
const asset={id:'remote-asset',filename:'ODDITY.mp3'};
const project=()=>({version:1,bpm:120,bars:4,__cloudAssets:{old:'existing'},tracks:[{id:'audio1',type:'audio',clips:[],activePlaylist:'take1',playlists:[{id:'take1',clips:[]}]}]});
test('place clip with native cloud mapping and playlist',()=>{
 const p=project(),result=placeAudioClip(p,'audio1',asset,{start:3,length:2,gainDb:-6,fadeIn:.05,fadeOut:.1});
 assert.equal(result.bars,5);assert.equal(result.clip.name,'ODDITY');assert.equal(p.__cloudAssets.old,'existing');
 assert.equal((p.__cloudAssets as Record<string,string>)[result.clip.audioId],asset.id);
 assert.deepEqual(p.tracks[0].clips,p.tracks[0].playlists[0].clips);
});
test('reject invalid placement atomically',()=>{
 const p=project(),before=structuredClone(p);
 assert.throws(()=>placeAudioClip(p,'audio1',asset,{start:0,length:1,gainDb:40}));
 assert.throws(()=>placeAudioClip(p,'audio1',asset,{start:0,length:1,fadeIn:3}));
 assert.throws(()=>placeAudioClip(p,'missing',asset,{start:0,length:1}));
 assert.deepEqual(p,before);
});
