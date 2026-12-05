import {database,identity} from '@/lib/mail';
import {mustChange} from '@/lib/warlike-auth';
import {validAuthorization,issueCode,ISSUER,REDIRECT,parseStudioScopes} from '@/lib/studio-oauth';
import {readJsonObject,errorResponse} from '@/lib/security';
export const dynamic='force-dynamic';
export async function POST(request:Request){
 try{
  if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Origine refusée'},{status:403});
  const body=await readJsonObject(request,8192);
  if(typeof body.query!=='string'||body.query.length>4096)return Response.json({error:'Demande invalide'},{status:400});
  const p=new URLSearchParams(body.query);
  if(!validAuthorization(p))return Response.json({error:'Client ou paramètres invalides'},{status:400});
  const user=await identity();if(!user)return Response.json({error:'Connexion requise'},{status:401});
  const db=database();if(await mustChange(db,user.id))return Response.json({error:'Mot de passe à remplacer'},{status:403});
  const redirect=new URL(REDIRECT);redirect.searchParams.set('state',p.get('state')!);redirect.searchParams.set('iss',ISSUER);
  if(body.approve===true){
   const requested=parseStudioScopes(p.get('scope'))!;
   const selected=parseStudioScopes(body.scope);
   if(!selected||selected.some(scope=>!requested.includes(scope)))return Response.json({error:'Permissions invalides'},{status:400});
   redirect.searchParams.set('code',await issueCode(db,user.id,p.get('code_challenge')!,selected.join(' ')));
  }
  else if(body.approve===false)redirect.searchParams.set('error','access_denied');
  else return Response.json({error:'Consentement requis'},{status:400});
  return Response.json({redirect:redirect.href},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e);}
}
