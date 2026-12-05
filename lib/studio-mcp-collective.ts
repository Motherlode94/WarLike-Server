type Track={id:string;type:string;name:string;volume?:number;mute?:boolean;solo?:boolean;vca?:string;trim?:number};
type Group={id:string;letter:string;name:string;active:boolean;attrs:Record<string,boolean>;members:string[]};
type Vca={id:string;name:string;volume:number;mute:boolean;color:string};
type Project={tracks:Track[];groups?:Group[];vcas?:Vca[]};
const attrs=['volume','mute','solo','automation'];
function nameOf(value:unknown){if(typeof value!=='string'||!value.trim()||value.trim().length>40)throw Error('Nom invalide.');return value.trim();}
function level(value:unknown,min:number,max:number){if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw Error('Niveau hors limites.');return value;}
function flag(value:unknown){if(typeof value!=='boolean')throw Error('Valeur booléenne requise.');return value;}
function membersOf(project:Project,value:unknown){if(!Array.isArray(value)||value.length<2||value.length>64||new Set(value).size!==value.length||value.some(id=>typeof id!=='string'||!project.tracks.some(t=>t.id===id)))throw Error('Sélection de pistes invalide.');return value as string[];}
function attrsOf(value:unknown){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!attrs.includes(k)))throw Error('Attributs invalides.');const input=value as Record<string,unknown>;return Object.fromEntries(attrs.map(k=>[k,input[k]===undefined?true:flag(input[k])]));}
export function editCollective(project:Project,args:Record<string,unknown>){
 if(!Array.isArray(project.tracks)||project.tracks.length>64||new Set(project.tracks.map(t=>t.id)).size!==project.tracks.length)throw Error('Pistes invalides.');
 const groups=project.groups??[],vcas=project.vcas??[];
 if(!Array.isArray(groups)||!Array.isArray(vcas)||groups.length>26||vcas.length>16||new Set(groups.map(g=>g.id)).size!==groups.length||new Set(vcas.map(v=>v.id)).size!==vcas.length)throw Error('Groupes ou VCA invalides.');
 switch(args.action){
 case 'create_group':{
  if(groups.length>=26)throw Error('26 groupes maximum.');
  const letter=Array.from({length:26},(_,i)=>String.fromCharCode(97+i)).find(l=>!groups.some(g=>g.letter===l));if(!letter)throw Error('Aucune lettre libre.');
  const group={id:crypto.randomUUID(),letter,name:nameOf(args.name),active:true,attrs:attrsOf(args.attrs??{}),members:membersOf(project,args.members)};
  project.groups=[...groups,group];return {group};
 }
 case 'update_group':{
  const group=groups.find(g=>g.id===args.groupId);if(!group)throw Error('Groupe introuvable.');
  const patch:Partial<Group>={};if(args.name!==undefined)patch.name=nameOf(args.name);if(args.active!==undefined)patch.active=flag(args.active);if(args.members!==undefined)patch.members=membersOf(project,args.members);if(args.attrs!==undefined)patch.attrs=attrsOf(args.attrs);
  if(!Object.keys(patch).length)throw Error('Paramètres requis.');Object.assign(group,patch);return {group};
 }
 case 'remove_group':{
  if(!groups.some(g=>g.id===args.groupId))throw Error('Groupe introuvable.');
  project.groups=groups.filter(g=>g.id!==args.groupId);if(!project.groups.length)delete project.groups;return {removed:args.groupId};
 }
 case 'create_vca':{
  if(vcas.length>=16)throw Error('16 VCA maximum.');
  const vca={id:crypto.randomUUID(),name:nameOf(args.name),volume:0,mute:false,color:'#7d8a96'};project.vcas=[...vcas,vca];return {vca};
 }
 case 'update_vca':{
  const vca=vcas.find(v=>v.id===args.vcaId);if(!vca)throw Error('VCA introuvable.');
  const patch:Partial<Vca>={};if(args.name!==undefined)patch.name=nameOf(args.name);if(args.volume!==undefined)patch.volume=level(args.volume,-48,12);if(args.mute!==undefined)patch.mute=flag(args.mute);
  if(!Object.keys(patch).length)throw Error('Paramètres requis.');Object.assign(vca,patch);return {vca};
 }
 case 'assign_vca':{
  const track=project.tracks.find(t=>t.id===args.trackId);if(!track||track.type==='vca')throw Error('Piste introuvable ou incompatible.');
  if(args.vcaId===null)delete track.vca;else{if(typeof args.vcaId!=='string'||!vcas.some(v=>v.id===args.vcaId))throw Error('VCA introuvable.');track.vca=args.vcaId;}return {trackId:track.id,vcaId:track.vca??null};
 }
 case 'remove_vca':{
  if(!vcas.some(v=>v.id===args.vcaId))throw Error('VCA introuvable.');
  project.vcas=vcas.filter(v=>v.id!==args.vcaId);if(!project.vcas.length)delete project.vcas;for(const t of project.tracks)if(t.vca===args.vcaId)delete t.vca;return {removed:args.vcaId};
 }
 case 'trim':{
  const track=project.tracks.find(t=>t.id===args.trackId);if(!track)throw Error('Piste introuvable.');const trim=level(args.volume,-24,12);if(trim)track.trim=trim;else delete track.trim;return {trackId:track.id,trim};
 }
 default:throw Error('Action invalide.');
 }
}
