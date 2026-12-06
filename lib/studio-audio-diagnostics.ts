import type {analyzeWav} from './studio-wav-analysis.ts';
type Metrics=ReturnType<typeof analyzeWav>;
type Role='unknown'|'vocal'|'instrumental'|'stem'|'premaster'|'master';
type Finding={code:string;severity:'info'|'warning';observation:string;recommendation:string;measured?:number};
export function diagnoseAudio(metrics:Metrics,role:unknown='unknown',targetLufs?:unknown){
 if(typeof role!=='string'||!['unknown','vocal','instrumental','stem','premaster','master'].includes(role))throw Error('Rôle audio inconnu.');
 if(targetLufs!==undefined&&(role!=='master'||typeof targetLufs!=='number'||!Number.isFinite(targetLufs)||targetLufs< -30||targetLufs> -5))throw Error('Cible LUFS réservée au master (-30 à -5).');
 const findings:Finding[]=[];
 const add=(code:string,severity:Finding['severity'],observation:string,recommendation:string,measured?:number)=>findings.push({code,severity,observation,recommendation,...(measured===undefined?{}:{measured})});
 const peak=metrics.samplePeakDbfs,rms=metrics.rmsDbfs;
 if(peak===null){add('silence','warning','Aucun signal non nul mesuré.','Vérifier la source et les limites du fichier avant de régler le mix.');return {role:role as Role,findings,automaticEdits:false};}
 if(metrics.clippedSamples>0)add('full_scale_samples','warning','Des échantillons atteignent ou dépassent la pleine échelle.','Vérifier la prise ou le rendu original. Une baisse de gain ne restaure pas une saturation déjà imprimée.',metrics.clippedSamples);
 if(peak> -1&&metrics.clippedSamples===0)add('low_headroom','info','Crête échantillon proche de 0 dBFS.','Contrôler le niveau de la chaîne suivante et les crêtes interéchantillons.',peak);
 if(role==='premaster'&&peak> -3)add('premaster_headroom','info','Marge de crête inférieure à 3 dB.','Si nécessaire, réduire le gain global proprement avant traitement; aucune marge fixe obligatoire.',peak);
 if(rms!==null&&rms< -45)add('low_rms','info','Niveau RMS global faible.','Vérifier si les silences ou la nature de la piste expliquent le niveau avant toute amplification.',rms);
 if(metrics.crestFactorDb!==null&&metrics.crestFactorDb<4)add('low_crest','info','Écart faible entre crête et RMS.','Écouter la dynamique et vérifier la compression; un signal soutenu peut être normal.',metrics.crestFactorDb);
 if(metrics.channels===2){const [l,r]=metrics.perChannel;const a=l.rmsDbfs,b=r.rmsDbfs;
  if((a===null)!==(b===null))add('silent_channel','warning','Un canal stéréo est silencieux.','Vérifier le routage et déterminer si la source est volontairement mono sur un seul canal.');
  else if(a!==null&&b!==null&&Math.abs(a-b)>6)add('channel_imbalance','info','Différence RMS entre les canaux supérieure à 6 dB.','Vérifier la balance à l’écoute; ne pas recentrer automatiquement une prise panoramiquée.',Math.abs(a-b));
 }
 if(metrics.spectrum){const spec=metrics.spectrum;
  if(spec.coverage<.5)add('spectral_coverage','info','Le spectre couvre moins de la moitié du fichier.','Vérifier les autres passages avant toute correction EQ.',spec.coverage);
  const dominant=spec.bands.filter(b=>b.available&&b.sharePercent!==null).sort((a,b)=>b.sharePercent!-a.sharePercent!)[0];
  if(dominant)add('dominant_band','info','Bande énergétique dominante : '+dominant.name+'.','Comparer au rôle de la source et à une référence de même style; cette dominance seule ne constitue pas un défaut.',dominant.sharePercent!);
 }
 const loud=metrics.loudness;
 if(loud?.estimatedTruePeakDbtp!=null&&loud.estimatedTruePeakDbtp> -1)add('estimated_intersample_peak','info','Estimation de crête interéchantillon supérieure à -1 dBTP.','Pour une livraison master, contrôler avec un true-peak meter certifié et choisir le plafond adapté.',loud.estimatedTruePeakDbtp);
 if(typeof targetLufs==='number'){
  if(loud?.integratedLufs==null)add('loudness_unavailable','info','LUFS intégré indisponible.','Mesurer le master complet avant de comparer à la cible.');
  else {const delta=targetLufs-loud.integratedLufs;add('loudness_target_delta','info','Écart entre la cible choisie et la mesure du fichier.','Ne pas appliquer ce gain aveuglément : vérifier crêtes, dynamique et mesure du rendu complet.',delta);}
 }
 if(!findings.length)add('no_flags','info','Aucun seuil heuristique déclenché.','Écouter dans le contexte du mix; cela ne certifie pas la qualité du fichier.');
 return {role:role as Role,findings,automaticEdits:false};
}
