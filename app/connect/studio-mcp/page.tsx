import {identity} from '@/lib/mail';
import Consent from './view';
export const dynamic='force-dynamic';
export default async function StudioMcpConnect(){
 let user=null;try{user=await identity();}catch{}
 return <main style={{background:'#101521',color:'#f7f2ff',minHeight:'100vh',padding:'12vh 24px',fontFamily:'system-ui'}}><section style={{maxWidth:620,margin:'auto'}}>
 <h1>WarLike Studio MCP</h1><p>Autorise un client MCP compatible à consulter uniquement les noms, identifiants, révisions et dates de tes projets cloud. Les fichiers audio restent privés sauf autorisation audio distincte. L'ajout de fichiers nécessite une permission supplémentaire. Les réglages de mixage restent privés sauf autorisation distincte. Par défaut, aucune écriture n’est autorisée. Tu peux autoriser séparément la création de nouvelles sessions vides, sans modifier les projets existants, et autoriser indépendamment leur renommage et le contrôle des faders, panoramiques, mute et solo.</p>
 {user?<><p>Compte : {user.name}</p><Consent/></>:<a href="/connexion?return_to=%2Fconnect%2Fstudio-mcp" style={{color:'#d2b0ff'}}>Se connecter à WarLike Server</a>}
 </section></main>;
}
