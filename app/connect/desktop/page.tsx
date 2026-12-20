import {identity} from '@/lib/mail';
import {DESKTOP_ORIGIN} from '@/lib/desktop-sync';
import {validChallenge,validState} from '@/lib/heart-pairing';
import Approve from './view';
export const dynamic='force-dynamic';
export default async function DesktopConnect({searchParams}:{searchParams:Promise<{challenge?:string;state?:string}>}){
 const {challenge,state}=await searchParams;
 if(!validChallenge(challenge)||!validState(state))return <main>Demande d’association invalide. Reviens dans le PC WarLike pour recommencer.</main>;
 let user=null;try{user=await identity()}catch{}
 const back='/connect/desktop?challenge='+encodeURIComponent(challenge)+'&state='+encodeURIComponent(state);
 return <main style={{background:'#101521',color:'#f7f2ff',minHeight:'100vh',padding:'10vh 24px',fontFamily:'system-ui'}}><section style={{maxWidth:620,margin:'auto'}}>
 <p style={{color:'#68e2be'}}>WARLIKE / CONNEXION COMMUNE</p><h1>Synchroniser ton PC WarLike</h1>
 <p>Ton PC WarLike pourra enregistrer tes fichiers (500 Mo, 50 Mo par fichier) et tes préférences d’affichage dans ton compte, pour les retrouver sur un autre appareil. L’historique de navigation et les fenêtres ouvertes restent sur l’appareil.</p>
 <p>Ton mot de passe reste dans WarLike Server. La session expire après huit heures et peut être révoquée. Les droits sont vérifiés à chaque requête.</p>
 {user?<><p>Compte : <strong>{user.name}</strong></p><Approve challenge={challenge} state={state}/></>:<a style={{color:'#68e2be'}} href={'/connexion?return_to='+encodeURIComponent(back)}>Se connecter avec mon compte WarLike</a>}
 <p><a style={{color:'#b9c8e8'}} href={DESKTOP_ORIGIN}>Annuler et retourner dans le PC WarLike</a></p>
 </section></main>;
}
