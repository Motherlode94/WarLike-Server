import {env} from 'cloudflare:workers';
import {database,identity} from '@/lib/mail';
import {studioAsset} from '@/lib/studio-read';
import {errorResponse} from '@/lib/security';
export const dynamic='force-dynamic';
type Context={params:Promise<{id:string;assetId:string}>};
export async function GET(_request:Request,ctx:Context){
 try{
  const user=await identity();
  if(!user)return Response.json({error:'Connexion requise.'},{status:401,headers:{'Cache-Control':'no-store'}});
  const {id,assetId}=await ctx.params;
  if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[0-9a-f-]{36}$/i.test(assetId))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  return studioAsset(database(),env.BUCKET,user.id,id,assetId);
 }catch(e){return errorResponse(e);}
}
