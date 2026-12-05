// Initial, explicitly supported subset of Studio's native EFFECTS registry.
export const INSERT_CONTROLS:Record<string,Record<string,readonly [number,number,number]>>={
 color:{drive:[0,1,.12],mix:[0,1,1],output:[-18,6,0],tone:[1500,20000,20000]},
 sculpt:{highpass:[20,1000,20],cutoff:[300,20000,18000],resonance:[.5,12,.5]},
 echo:{mix:[0,.65,0],feedback:[.05,.75,.3],division:[.25,2,.75],tone:[1000,20000,20000]},
 aura:{mix:[0,.7,0],preDelay:[0,200,0],decay:[.4,6,1.8],tone:[1500,20000,20000]},
 prism:{low:[-18,18,0],mid:[-18,18,0],high:[-18,18,0],lowFreq:[40,400,120],midFreq:[200,6000,1500],highFreq:[2000,16000,8000],q:[.2,8,.8]},
 glue:{threshold:[-60,0,-18],ratio:[1,12,3],attack:[1,100,12],release:[20,1000,180],makeup:[0,18,0],knee:[0,30,6],mix:[0,1,1],keyHpf:[20,2000,20],keyLpf:[500,20000,20000]},
 phase:{"rate":[0.05,5,0.3],"frequency":[100,2000,600],"depth":[0,1,0.6],"mix":[0,1,0.5],"resonance":[0.2,4,0.7],"output":[-12,6,0]},
 ring:{"frequency":[20,1200,80],"mix":[0,1,0.25],"output":[-18,6,0],"tone":[1000,20000,20000],"shape":[0,2,0]},
 hush:{"threshold":[-70,-15,-45],"range":[0,60,30],"response":[5,100,18],"keyFilter":[20,2000,20]},
 sibil:{"frequency":[3000,10000,6500],"threshold":[-48,-6,-24],"range":[0,18,8],"mix":[0,1,1]},
 ember:{"drive":[0,24,6],"character":[0,1,0.2],"tone":[800,18000,10000],"mix":[0,1,0.5],"output":[-18,6,-2]},
 orbit:{"rate":[0.05,4,0.35],"depth":[0,1,0.35],"width":[0,1,1],"mix":[0,1,0.3],"feedback":[0,0.6,0],"delay":[5,30,16]},
 sway:{"rate":[0.1,12,2],"depth":[0,1,0.5],"pan":[0,1,0.6],"mix":[0,1,1],"shape":[0,2,0],"output":[-12,6,0]},
 tilteq:{"tilt":[-12,12,0],"pivot":[250,3000,1000],"mix":[0,1,1],"output":[-12,12,0]},
 notch:{"frequency":[40,12000,1200],"q":[0.25,24,6],"mix":[0,1,1],"sweep":[0.05,8,1],"sweepDepth":[0,1,0]},
 slap:{"time":[30,240,95],"feedback":[0,0.6,0.12],"tone":[800,14000,6500],"mix":[0,0.65,0.18],"lowcut":[20,1000,20]},
 relay:{"beats":[0.125,2,0.5],"feedback":[0,0.7,0.35],"tone":[800,16000,6000],"mix":[0,1,0.25]}
};
export function patchInsert(track:any,id:string,params:unknown){
 if(!Array.isArray(track?.inserts)||!track.inserts.includes(id)||!track.effects||!Object.hasOwn(track.effects,id))throw Error('Insert introuvable.');
 const type=id.split('__')[0],state=track.effects[id];
 if(!Object.hasOwn(INSERT_CONTROLS,type)||!state||typeof state!=='object'||Array.isArray(state))throw Error('Insert non pris en charge.');
 if(!params||typeof params!=='object'||Array.isArray(params)||!Object.keys(params).length)throw Error('Paramètres requis.');
 const controls=INSERT_CONTROLS[type],patch:Record<string,number|boolean>={};
 for(const [key,value] of Object.entries(params)){
  if(key==='enabled'){if(typeof value!=='boolean')throw Error('Bypass invalide.');patch[key]=value;continue;}
  if(!Object.hasOwn(controls,key)||typeof value!=='number'||!Number.isFinite(value)||value<controls[key][0]||value>controls[key][1])throw Error('Paramètre hors limites : '+key);
  patch[key]=value;
 }
 Object.assign(state,patch);return patch;
}
