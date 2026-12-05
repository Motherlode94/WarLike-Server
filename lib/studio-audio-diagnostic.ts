// Advisory only. Raw asset metrics do not describe the rendered project.
type Metrics={samplePeakDbfs:number|null;rmsDbfs:number|null;clippedSamples:number;crestFactorDb:number|null;loudness?:{integratedLufs:number|null;estimatedTruePeakDbtp:number|null;certified?:boolean}};
type Advice={code:string;severity:'info'|'warning';message:string};
export function diagnoseAsset(metrics:Metrics,options:{targetLufs?:number;ceilingDb?:number}={}){
 const {targetLufs,ceilingDb=-1}=options;
 if(targetLufs!==undefined&&(!Number.isFinite(targetLufs)||targetLufs< -30||targetLufs> -6))throw Error('Cible LUFS invalide.');
 if(!Number.isFinite(ceilingDb)||ceilingDb< -12||ceilingDb> -.1)throw Error('Plafond invalide.');
 const findings:Advice[]=[];
 const peak=metrics.samplePeakDbfs,rms=metrics.rmsDbfs,loud=metrics.loudness?.integratedLufs??null,tp=metrics.loudness?.estimatedTruePeakDbtp??null;
 if([peak,rms,loud,tp,metrics.crestFactorDb].some(x=>x!==null&&!Number.isFinite(x))||!Number.isSafeInteger(metrics.clippedSamples)||metrics.clippedSamples<0)throw Error('Mesures invalides.');
 if(peak===null&&rms===null)findings.push({code:'silence',severity:'warning',message:'Signal silencieux : vérifier la source avant tout réglage.'});
 if(metrics.clippedSamples>0)findings.push({code:'full_scale_samples',severity:'warning',message:'Échantillons à pleine échelle : vérifier une éventuelle saturation dans la source; réduire le gain ne restaure pas les crêtes perdues.'});
 const observedPeak=tp===null?peak:peak===null?tp:Math.max(peak,tp);
 if(observedPeak!==null&&observedPeak>ceilingDb)findings.push({code:'peak_above_ceiling',severity:'warning',message:'Crête observée au-dessus du plafond choisi; vérifier la marge avant export.'});
 if(targetLufs!==undefined&&loud===null)findings.push({code:'missing_loudness',severity:'info',message:'Mesure LUFS nécessaire avant comparaison avec la cible.'});
 const requestedGainDb=targetLufs!==undefined&&loud!==null?targetLufs-loud:null;
 const peakLimitedGainDb=observedPeak!==null?ceilingDb-observedPeak:null;
 const candidateGainDb=requestedGainDb!==null&&peakLimitedGainDb!==null?Math.min(requestedGainDb,peakLimitedGainDb):null;
 if(requestedGainDb!==null&&peakLimitedGainDb!==null&&requestedGainDb>peakLimitedGainDb)findings.push({code:'target_requires_dynamics',severity:'info',message:'Le gain seul ne permet pas de viser cette cible tout en conservant la marge mesurée. Écouter et évaluer la dynamique avant de compresser.'});
 return {source:'stored_audio_asset',findings,targetLufs:targetLufs??null,ceilingDb,requestedGainDb,peakLimitedGainDb,candidateGainDb:metrics.clippedSamples>0?null:candidateGainDb,peakBasis:tp===null?'sample_peak':'estimated_intersample_peak',automaticChanges:false,limitations:['Mesures de la source, pas du mix rendu.','Aucun défaut EQ déduit du spectre seul.','Mesure et gain proposés non certifiés; vérifier après rendu.']};
}
