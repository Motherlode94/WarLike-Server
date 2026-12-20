import {identity} from '@/lib/mail';
import {CONTROL_ORIGIN} from '@/lib/control-contract';
import {validChallenge,validState} from '@/lib/heart-pairing';
import Approve from './view';
export const dynamic='force-dynamic';
export default async function ControlConnect({searchParams}:{searchParams:Promise<{challenge?:string;state?:string}>}){
 const {challenge,state}=await searchParams;
 if(!validChallenge(challenge)||!validState(state))return <main>Demande d’association invalide. Reviens dans le Control Center pour recommencer.</main>;
 let user=null;try{user=await identity()}catch{}
 const back='/connect/control?challenge='+encodeURIComponent(challenge)+'&state='+encodeURIComponent(state);
 return <main style={{background:'#101521',color:'#f7f2ff',minHeight:'100vh',padding:'10vh 24px',fontFamily:'system-ui'}}><section style={{maxWidth:620,margin:'auto'}}>
 <p style={{color:'#68e2be'}}>WARLIKE / CONNEXION COMMUNE</p><h1>Autoriser WarLike Control Center</h1>
 <p>La console pourra lire les informations des projets auxquels ton rôle Control Center donne accès. Elle n’obtient aucun secret de fournisseur, et toute action sensible exige une approbation nominative distincte.</p>
 <p>Ton mot de passe reste dans WarLike Server. La session expire après huit heures et peut être révoquée. Les droits sont vérifiés à chaque requête.</p>
 {user?<><p>Compte : <strong>{user.name}</strong></p><Approve challenge={challenge} state={state}/></>:<a style={{color:'#68e2be'}} href={'/connexion?return_to='+encodeURIComponent(back)}>Se connecter avec mon compte WarLike</a>}
 <p><a style={{color:'#b9c8e8'}} href={CONTROL_ORIGIN}>Annuler et retourner dans le Control Center</a></p>
 </section></main>;
}
