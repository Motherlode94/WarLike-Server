import {identity} from '@/lib/mail';
import {validAuthorization} from '@/lib/studio-oauth';
import Consent from './view';
export const dynamic='force-dynamic';
export default async function StudioAuthorize({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const p=new URLSearchParams();for(const [k,v] of Object.entries(await searchParams)){if(Array.isArray(v))for(const x of v)p.append(k,x);else if(typeof v==='string')p.append(k,v);}
 if(!validAuthorization(p))return <main>Demande OAuth invalide.</main>;
 let user=null;try{user=await identity();}catch{}
 const back='/connect/studio-oauth?'+p.toString();
 return <main><h1>Autoriser ChatGPT à consulter WarLike Studio</h1><p>Lecture seule des noms, identifiants et révisions des projets cloud. Aucun audio, aucune modification. Autorisation valable une heure.</p>{user?<><p>Compte : {user.name}</p><Consent query={p.toString()}/></>:<a href={'/connexion?return_to='+encodeURIComponent(back)}>Se connecter</a>}</main>;
}
