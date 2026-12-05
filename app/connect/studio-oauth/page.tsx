import {identity} from '@/lib/mail';
import {validAuthorization,parseStudioScopes} from '@/lib/studio-oauth';
import Consent from './view';
export const dynamic='force-dynamic';
export default async function StudioAuthorize({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const p=new URLSearchParams();for(const [k,v] of Object.entries(await searchParams)){if(Array.isArray(v))for(const x of v)p.append(k,x);else if(typeof v==='string')p.append(k,v);}
 if(!validAuthorization(p))return <main>Demande OAuth invalide.</main>;
 let user=null;try{user=await identity();}catch{}
 const back='/connect/studio-oauth?'+p.toString();
 return <main><h1>Autoriser ChatGPT à consulter WarLike Studio</h1><p>Lecture des métadonnées des projets cloud par défaut. Les permissions supplémentaires doivent être choisies explicitement. Jeton d’accès valable une heure, renouvelable pendant 30 jours maximum. Révocation possible depuis les autorisations Studio MCP.</p>{user?<><p>Compte : {user.name}</p><Consent query={p.toString()} requested={parseStudioScopes(p.get('scope'))!}/></>:<a href={'/connexion?return_to='+encodeURIComponent(back)}>Se connecter</a>}</main>;
}
