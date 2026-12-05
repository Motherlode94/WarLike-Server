// Native timeline units: zero-based bars, gain in dB, fades in seconds.
export function placeAudioClip(project:any,trackId:string,asset:{id:string;filename:string},args:Record<string,unknown>){
 if(!project||project.version!==1||project.__cloudUploadPending||!Array.isArray(project.tracks)||!Number.isFinite(project.bpm)||project.bpm<40||project.bpm>240||!Number.isInteger(project.bars)||project.bars<1||project.bars>2048)throw Error('Projet invalide ou transfert incomplet.');
 if(Object.keys(args).some(k=>!['start','length','gainDb','fadeIn','fadeOut','name'].includes(k)))throw Error('Paramètre inconnu.');
 const tracks=project.tracks.filter((t:any)=>t.id===trackId);
 if(tracks.length!==1||tracks[0].type!=='audio'||!Array.isArray(tracks[0].clips)||tracks[0].clips.length>=512)throw Error('Piste audio indisponible.');
 const t=tracks[0];
 if(t.frozenTrack||t.frozen)throw Error('Piste gelée.');
 const {start,length}=args;
 const gainDb=args.gainDb??0,fadeIn=args.fadeIn??.005,fadeOut=args.fadeOut??.005;
 if(typeof start!=='number'||typeof length!=='number'||!Number.isFinite(start)||!Number.isFinite(length)||start<0||length<=0||start+length>2048)throw Error('Position ou durée invalide.');
 if(typeof gainDb!=='number'||!Number.isFinite(gainDb)||gainDb< -24||gainDb>36||typeof fadeIn!=='number'||typeof fadeOut!=='number'||!Number.isFinite(fadeIn)||!Number.isFinite(fadeOut)||fadeIn<0||fadeOut<0||fadeIn>60||fadeOut>60||fadeIn+fadeOut>length*240/project.bpm)throw Error('Gain ou fondus invalides.');
 const name=args.name??asset.filename.replace(/\.[^.]+$/,'');
 if(typeof name!=='string'||!name.trim()||name.length>100)throw Error('Nom invalide.');
 const mapping=project.__cloudAssets??{};
 if(typeof mapping!=='object'||Array.isArray(mapping))throw Error('Correspondance audio invalide.');
 const playlist=t.activePlaylist?t.playlists?.find((p:any)=>p.id===t.activePlaylist):null;
 if(t.activePlaylist&&(!playlist||!Array.isArray(playlist.clips)))throw Error('Playlist active invalide.');
 const audioId=crypto.randomUUID().replaceAll('-',''),id=crypto.randomUUID().replaceAll('-','');
 const clip={id,audioId,name:name.trim(),start,length,gainDb,fadeIn,fadeOut,fadeCurve:'linear',sourceOffset:0};
 project.__cloudAssets={...mapping,[audioId]:asset.id};
 t.clips.push(clip);
 if(playlist)playlist.clips=structuredClone(t.clips);
 project.bars=Math.max(project.bars,Math.ceil(start+length));
 return {clip,bars:project.bars};
}
