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

export const INSERT_PRESETS:Record<string,{name:string;values:Record<string,number>}[]>={
 "phase": [
  {
   "name": "Slow Keys",
   "values": {
    "rate": 0.15,
    "frequency": 500,
    "depth": 0.5,
    "mix": 0.5
   }
  },
  {
   "name": "Wide Sweep",
   "values": {
    "rate": 0.4,
    "frequency": 800,
    "depth": 1,
    "mix": 0.5
   }
  },
  {
   "name": "Gentle Guitar",
   "values": {
    "rate": 0.2,
    "frequency": 400,
    "depth": 0.35,
    "mix": 0.35
   }
  },
  {
   "name": "Fast Motion",
   "values": {
    "rate": 2,
    "frequency": 1000,
    "depth": 0.7,
    "mix": 0.5
   }
  },
  {
   "name": "Fixed Color",
   "values": {
    "rate": 0.05,
    "frequency": 1200,
    "depth": 0,
    "mix": 0.5
   }
  },
  {
   "name": "Velvet R&B Keys",
   "values": {
    "rate": 0.1,
    "frequency": 300,
    "depth": 0.25,
    "mix": 0.3
   }
  },
  {
   "name": "Afro Guitar Dance",
   "values": {
    "rate": 1.35,
    "frequency": 720,
    "depth": 0.55,
    "mix": 0.4
   }
  },
  {
   "name": "Slow Cinematic Pad",
   "values": {
    "rate": 0.05,
    "frequency": 1100,
    "depth": 0.9,
    "mix": 0.5
   }
  },
  {
   "name": "Drum Swirl",
   "values": {
    "rate": 3.5,
    "frequency": 1600,
    "depth": 0.8,
    "mix": 0.45
   }
  },
  {
   "name": "Soft Vocal Halo",
   "values": {
    "rate": 0.25,
    "frequency": 1400,
    "depth": 0.2,
    "mix": 0.15
   }
  }
 ],
 "ring": [
  {
   "name": "Robot Voice",
   "values": {
    "frequency": 70,
    "mix": 0.45,
    "output": 0
   }
  },
  {
   "name": "Metal Bells",
   "values": {
    "frequency": 440,
    "mix": 0.65,
    "output": -3
   }
  },
  {
   "name": "Bass Texture",
   "values": {
    "frequency": 30,
    "mix": 0.2,
    "output": 0
   }
  },
  {
   "name": "Alien Percussion",
   "values": {
    "frequency": 310,
    "mix": 0.7,
    "output": -2
   }
  },
  {
   "name": "Radio Edge",
   "values": {
    "frequency": 900,
    "mix": 0.3,
    "output": -3
   }
  },
  {
   "name": "Subtle Vocal Grain",
   "values": {
    "frequency": 45,
    "mix": 0.1,
    "output": -2
   }
  },
  {
   "name": "Trap 808 Chrome",
   "values": {
    "frequency": 55,
    "mix": 0.18,
    "output": -3
   }
  },
  {
   "name": "Broken Music Box",
   "values": {
    "frequency": 660,
    "mix": 0.55,
    "output": -4
   }
  },
  {
   "name": "Industrial Snare",
   "values": {
    "frequency": 180,
    "mix": 0.85,
    "output": -5
   }
  },
  {
   "name": "Sci-Fi Transmission",
   "values": {
    "frequency": 1150,
    "mix": 1,
    "output": -6
   }
  }
 ],
 "hush": [
  {
   "name": "Room Soft",
   "values": {
    "threshold": -50,
    "range": 18,
    "response": 25
   }
  },
  {
   "name": "Rap Gaps",
   "values": {
    "threshold": -42,
    "range": 36,
    "response": 12
   }
  },
  {
   "name": "Breath Keep",
   "values": {
    "threshold": -58,
    "range": 12,
    "response": 35
   }
  },
  {
   "name": "Tight Drums",
   "values": {
    "threshold": -35,
    "range": 48,
    "response": 6
   }
  },
  {
   "name": "Gentle Space",
   "values": {
    "threshold": -46,
    "range": 24,
    "response": 60
   }
  }
 ],
 "sibil": [
  {
   "name": "Soft Ess",
   "values": {
    "frequency": 6500,
    "threshold": -24,
    "range": 6
   }
  },
  {
   "name": "Rap Bright",
   "values": {
    "frequency": 7000,
    "threshold": -28,
    "range": 9
   }
  },
  {
   "name": "Low Sibilance",
   "values": {
    "frequency": 4500,
    "threshold": -26,
    "range": 7
   }
  },
  {
   "name": "Air Guard",
   "values": {
    "frequency": 8500,
    "threshold": -22,
    "range": 5
   }
  },
  {
   "name": "Strong Ess",
   "values": {
    "frequency": 6000,
    "threshold": -32,
    "range": 12
   }
  }
 ],
 "ember": [
  {
   "name": "Warm Console",
   "values": {
    "drive": 4,
    "character": 0.15,
    "tone": 14000,
    "mix": 0.35,
    "output": -2
   }
  },
  {
   "name": "Sand Drive",
   "values": {
    "drive": 15,
    "character": 0.5,
    "tone": 8500,
    "mix": 0.65,
    "output": -5
   }
  },
  {
   "name": "Dark Tape",
   "values": {
    "drive": 8,
    "character": 0.3,
    "tone": 4200,
    "mix": 0.55,
    "output": -3
   }
  },
  {
   "name": "Drum Heat",
   "values": {
    "drive": 20,
    "character": 0.65,
    "tone": 12000,
    "mix": 0.45,
    "output": -5
   }
  },
  {
   "name": "Fragile Tube",
   "values": {
    "drive": 6,
    "character": 0.8,
    "tone": 10000,
    "mix": 0.4,
    "output": -3
   }
  }
 ],
 "orbit": [
  {
   "name": "Vocal Width",
   "values": {
    "rate": 0.25,
    "depth": 0.25,
    "width": 1,
    "mix": 0.25
   }
  },
  {
   "name": "Slow Cloud",
   "values": {
    "rate": 0.1,
    "depth": 0.65,
    "width": 1,
    "mix": 0.4
   }
  },
  {
   "name": "Glass Chorus",
   "values": {
    "rate": 1.2,
    "depth": 0.35,
    "width": 0.8,
    "mix": 0.35
   }
  },
  {
   "name": "Tape Swim",
   "values": {
    "rate": 0.7,
    "depth": 0.85,
    "width": 0.6,
    "mix": 0.55
   }
  },
  {
   "name": "Narrow Double",
   "values": {
    "rate": 0.35,
    "depth": 0.15,
    "width": 0.35,
    "mix": 0.2
   }
  }
 ],
 "sway": [
  {
   "name": "Slow Pan",
   "values": {
    "rate": 0.4,
    "depth": 0,
    "pan": 0.8,
    "mix": 1
   }
  },
  {
   "name": "Pulse Two",
   "values": {
    "rate": 2,
    "depth": 0.65,
    "pan": 0,
    "mix": 1
   }
  },
  {
   "name": "Orbit Rhythm",
   "values": {
    "rate": 1.2,
    "depth": 0.35,
    "pan": 0.7,
    "mix": 0.8
   }
  },
  {
   "name": "Chop Eight",
   "values": {
    "rate": 8,
    "depth": 1,
    "pan": 0.2,
    "mix": 1
   }
  },
  {
   "name": "Gentle Motion",
   "values": {
    "rate": 0.6,
    "depth": 0.2,
    "pan": 0.35,
    "mix": 0.6
   }
  }
 ],
 "tilteq": [
  {
   "name": "Vocal Air",
   "values": {
    "tilt": 3,
    "pivot": 1300,
    "mix": 1
   }
  },
  {
   "name": "Warm Mix",
   "values": {
    "tilt": -2.5,
    "pivot": 900,
    "mix": 1
   }
  },
  {
   "name": "Dark Pad",
   "values": {
    "tilt": -5,
    "pivot": 700,
    "mix": 0.8
   }
  },
  {
   "name": "Bright Guitar",
   "values": {
    "tilt": 4,
    "pivot": 1200,
    "mix": 0.9
   }
  },
  {
   "name": "Mix Clarity",
   "values": {
    "tilt": 1.5,
    "pivot": 1700,
    "mix": 0.65
   }
  }
 ],
 "notch": [
  {
   "name": "Hum Guard",
   "values": {
    "frequency": 50,
    "q": 15,
    "mix": 1
   }
  },
  {
   "name": "Boxy Voice",
   "values": {
    "frequency": 450,
    "q": 5,
    "mix": 0.9
   }
  },
  {
   "name": "Nasal Cut",
   "values": {
    "frequency": 1100,
    "q": 8,
    "mix": 1
   }
  },
  {
   "name": "Ring Control",
   "values": {
    "frequency": 3200,
    "q": 12,
    "mix": 1
   }
  },
  {
   "name": "Harsh Sibilance",
   "values": {
    "frequency": 7200,
    "q": 10,
    "mix": 0.7
   }
  }
 ],
 "slap": [
  {
   "name": "Rap Double",
   "values": {
    "time": 85,
    "feedback": 0.1,
    "tone": 7000,
    "mix": 0.19
   }
  },
  {
   "name": "Rock Vocal",
   "values": {
    "time": 120,
    "feedback": 0.16,
    "tone": 4900,
    "mix": 0.23
   }
  },
  {
   "name": "Wide Guitar",
   "values": {
    "time": 160,
    "feedback": 0.23,
    "tone": 8500,
    "mix": 0.28
   }
  },
  {
   "name": "Subtle Room",
   "values": {
    "time": 52,
    "feedback": 0.05,
    "tone": 6000,
    "mix": 0.1
   }
  },
  {
   "name": "Old School Throw",
   "values": {
    "time": 185,
    "feedback": 0.32,
    "tone": 3800,
    "mix": 0.32
   }
  }
 ],
 "relay": [
  {
   "name": "Vocal Throw",
   "values": {
    "beats": 0.75,
    "feedback": 0.35,
    "tone": 6000,
    "mix": 0.22
   }
  },
  {
   "name": "Dub Room",
   "values": {
    "beats": 1,
    "feedback": 0.62,
    "tone": 2800,
    "mix": 0.4
   }
  },
  {
   "name": "Wide Slap",
   "values": {
    "beats": 0.125,
    "feedback": 0.08,
    "tone": 11000,
    "mix": 0.25
   }
  },
  {
   "name": "Floating Dots",
   "values": {
    "beats": 0.5,
    "feedback": 0.5,
    "tone": 8500,
    "mix": 0.3
   }
  },
  {
   "name": "Dark Trails",
   "values": {
    "beats": 1.5,
    "feedback": 0.55,
    "tone": 1800,
    "mix": 0.35
   }
  }
 ]
};
export function editInsert(track:any,action:unknown,slot:unknown,targetSlot:unknown,type:unknown,preset:unknown){
 if(!Array.isArray(track?.inserts)||track.inserts.length!==12||!track.effects||typeof track.effects!=='object'||Array.isArray(track.effects))throw Error('Rack non normalisé.');
 if(typeof slot!=='number'||!Number.isInteger(slot)||slot<0||slot>=12)throw Error('Slot invalide.');
 const id=track.inserts[slot];
 if(action==='add'){
  if(id!==null||typeof type!=='string'||!Object.hasOwn(INSERT_CONTROLS,type))throw Error('Slot occupé ou effet non pris en charge.');
  const newId=type+'__'+crypto.randomUUID().replaceAll('-','');
  track.effects[newId]={enabled:false,...Object.fromEntries(Object.entries(INSERT_CONTROLS[type]).map(([k,v])=>[k,v[2]]))};
  track.inserts[slot]=newId;return {insertId:newId,slot};
 }
 if(typeof id!=='string'||!Object.hasOwn(track.effects,id)||track.inserts.filter((x:unknown)=>x===id).length!==1)throw Error('Insert absent ou ambigu.');
 if(action==='remove'){
  track.inserts[slot]=null;track.effects[id].enabled=false;return {insertId:id,slot};
 }
 if(action==='move'){
  if(typeof targetSlot!=='number'||!Number.isInteger(targetSlot)||targetSlot<0||targetSlot>=12||targetSlot===slot)throw Error('Destination invalide.');
  [track.inserts[slot],track.inserts[targetSlot]]=[track.inserts[targetSlot],id];return {insertId:id,slot:targetSlot};
 }
 if(action==='preset'){
  const kind=id.split('__')[0];
  const selected=Object.hasOwn(INSERT_PRESETS,kind)?INSERT_PRESETS[kind].find(p=>p.name===preset):undefined;
  if(!selected)throw Error('Preset natif introuvable.');
  return {insertId:id,slot,changes:patchInsert(track,id,selected.values)};
 }
 throw Error('Action invalide.');
}
