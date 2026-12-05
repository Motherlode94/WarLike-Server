import {env} from 'cloudflare:workers';
import {database} from '@/lib/mail';
import {errorResponse} from '@/lib/security';
import {studioAudioPrincipal} from '@/lib/studio-audio-access';
export const dynamic='force-dynamic';
type Context={params:Promise<{id:string;assetId:string}>};
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request,ctx:Context){
 try{
  const db=database(),principal=await studioAudioPrincipal(db,request);
  if(!principal)return new Response(null,{status:401,headers});
  const {id,assetId}=await ctx.params;
  if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[0-9a-f-]{36}$/i.test(assetId))return new Response(null,{status:404,headers});
  const row=await db.prepare('SELECT a.object_key,a.mime_type,a.byte_length FROM studio_project_assets a JOIN studio_projects p ON p.id=a.project_id AND p.owner_id=a.owner_id WHERE a.id=? AND a.project_id=? AND a.owner_id=? AND p.deleted_at IS NULL').bind(assetId,id,principal.member_id).first<{object_key:string;mime_type:string;byte_length:number}>();
  if(!row||!env.BUCKET||!['audio/wav','audio/ogg','audio/mpeg'].includes(row.mime_type)||row.byte_length>12*1024*1024)return new Response(null,{status:404,headers});
  const object=await env.BUCKET.get(row.object_key);
  if(!object||object.size!==row.byte_length)return new Response(null,{status:404,headers});
  return new Response(object.body,{headers:{...headers,'Content-Type':row.mime_type,'Content-Length':String(object.size),'Content-Disposition':'attachment; filename="studio-audio"'}});
 }catch(e){return errorResponse(e);}
}
