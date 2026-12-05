import {env} from 'cloudflare:workers';
import {database} from '@/lib/mail';
import {errorResponse,HttpError} from '@/lib/security';
import {detectedMedia} from '@/lib/community-policy';
import {studioAudioPrincipal} from '@/lib/studio-audio-access';
export const dynamic='force-dynamic';
type Context={params:Promise<{id:string}>};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request,ctx:Context){
 try{
  const db=database(),principal=await studioAudioPrincipal(db,request,'write');
  if(!principal)return json({error:'Autorisation d’ajout audio requise.'},401);
  const {id}=await ctx.params;
  if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:'Projet introuvable.'},404);
  const project=await db.prepare('SELECT id FROM studio_projects WHERE id=? AND owner_id=? AND deleted_at IS NULL').bind(id,principal.member_id).first();
  if(!project)return json({error:'Projet introuvable.'},404);
  if(!env.BUCKET)throw new HttpError(503,'Stockage média indisponible.');
  if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))return json({error:'Multipart requis.'},415);
  const form=await request.formData(),file=form.get('file');
  if(!(file instanceof File)||!file.size||file.size>12*1024*1024||form.getAll('file').length!==1)throw new HttpError(413,'Un seul fichier, limité à 12 Mio.');
  const bytes=new Uint8Array(await file.arrayBuffer()),type=detectedMedia(bytes);
  if(!type||!['audio/wav','audio/ogg','audio/mpeg'].includes(type))return json({error:'Audio WAV, OGG ou MP3 requis.'},415);
  const assetId=crypto.randomUUID(),key='studio/'+encodeURIComponent(principal.member_id)+'/'+id+'/'+assetId,now=Date.now(),filename=file.name.slice(0,180);
  await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:type}});
  try{
   const stored=await db.prepare('INSERT INTO studio_project_assets (id,project_id,owner_id,object_key,filename,mime_type,byte_length,created_at) SELECT ?,p.id,p.owner_id,?,?,?,?,? FROM studio_projects p WHERE p.id=? AND p.owner_id=? AND p.deleted_at IS NULL').bind(assetId,key,filename,type,bytes.byteLength,now,id,principal.member_id).run();
   if(!stored.meta.changes)throw new HttpError(404,'Projet introuvable.');
  }catch(error){await env.BUCKET.delete(key);throw error;}
  return json({id:assetId,projectId:id,name:filename,type,size:bytes.byteLength,placedOnTimeline:false},201);
 }catch(e){return errorResponse(e);}
}
