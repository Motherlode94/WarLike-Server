// Match the native Studio routing model: bus destinations and up to eight sends.
type Send={id:string;target:string;level:number;pre:boolean;enabled:boolean};
type Track={id:string;type:string;name?:string;output?:string;sends?:Send[]};
function checkTracks(tracks:Track[]){
 if(!Array.isArray(tracks)||tracks.length>64||tracks.some(t=>!t||typeof t.id!=='string'||t.id==='master')||new Set(tracks.map(t=>t.id)).size!==tracks.length)throw Error('Pistes invalides.');
}
function targetAllowed(tracks:Track[],from:string,to:string){
 if(to==='master')return true;
 if(!tracks.some(t=>t.id===to&&t.type==='bus'))return false;
 const seen=new Set<string>();
 function reaches(id:string):boolean{
  if(id===from)return true;if(seen.has(id))return false;seen.add(id);
  const t=tracks.find(t=>t.id===id);if(!t)return false;
  return [t.output||'master',...(t.sends||[]).map(s=>s.target)].filter(k=>k!=='master').some(reaches);
 }
 return !reaches(to);
}
export function readRouting(tracks:Track[]){
 checkTracks(tracks);return tracks.map(t=>({id:t.id,name:t.name,type:t.type,output:t.output||'master',sends:(t.sends||[]).map(s=>({id:s.id,target:s.target,level:s.level,pre:s.pre,enabled:s.enabled}))}));
}
export function patchRouting(tracks:Track[],trackId:string,args:Record<string,unknown>){
 checkTracks(tracks);const t=tracks.find(t=>t.id===trackId);if(!t)throw Error('Piste introuvable.');
 const action=args.action;
 if(action==='output'){
  if(Object.keys(args).some(k=>!['action','target'].includes(k))||typeof args.target!=='string'||!targetAllowed(tracks,trackId,args.target))throw Error('Destination invalide ou boucle de routage.');
  t.output=args.target;return {output:t.output};
 }
 const sends=t.sends??[];
 if(!Array.isArray(sends)||sends.length>8||sends.some(s=>!s||typeof s.id!=='string')||new Set(sends.map(s=>s.id)).size!==sends.length)throw Error('Sends invalides.');
 if(action==='remove'){
  if(Object.keys(args).some(k=>!['action','sendId'].includes(k))||typeof args.sendId!=='string'||!sends.some(s=>s.id===args.sendId))throw Error('Send introuvable.');
  t.sends=sends.filter(s=>s.id!==args.sendId);return {removed:args.sendId};
 }
 if(action!=='add'&&action!=='update')throw Error('Action invalide.');
 if(Object.keys(args).some(k=>!['action','sendId','target','level','pre','enabled'].includes(k))||action==='add'&&('sendId'in args||sends.length>=8))throw Error('Paramètres invalides.');
 const prior=action==='update'?sends.find(s=>s.id===args.sendId):undefined;
 if(action==='update'&&!prior)throw Error('Send introuvable.');
 const target=args.target??prior?.target,level=args.level??prior?.level??-12,pre=args.pre??prior?.pre??false,enabled=args.enabled??prior?.enabled??false;
 if(typeof target!=='string'||target==='master'||!targetAllowed(tracks,trackId,target)||typeof level!=='number'||!Number.isFinite(level)||level< -60||level>12||typeof pre!=='boolean'||typeof enabled!=='boolean')throw Error('Send invalide ou boucle de routage.');
 const send:Send={id:prior?.id??crypto.randomUUID(),target,level,pre,enabled};
 t.sends=prior?sends.map(s=>s.id===prior.id?send:s):[...sends,send];return {send};
}
