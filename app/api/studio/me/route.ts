import {identity} from '@/lib/mail';
import {studioIdentity} from '@/lib/studio-read';
import {errorResponse} from '@/lib/security';
export const dynamic='force-dynamic';
export async function GET(){
 try {
  const user=await identity();
  if(!user)return Response.json({error:'Connexion WarLike requise'},{status:401,headers:{'Cache-Control':'no-store'}});
  return studioIdentity(user);
 }catch(e){return errorResponse(e);}
}
