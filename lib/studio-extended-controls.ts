// Native registry numeric controls, including resolved shared definitions.
export const EXTENDED_INSERT_CONTROLS:Record<string,Record<string,readonly [number,number,number]>>={
  "voxshift": {
    "tone": [
      1500,
      20000,
      20000
    ],
    "output": [
      -12,
      6,
      0
    ],
    "semitones": [
      -12,
      12,
      4
    ],
    "mix": [
      0,
      1,
      1
    ]
  },
  "voxformant": {
    "output": [
      -12,
      6,
      0
    ],
    "shift": [
      -6,
      6,
      3
    ],
    "brightness": [
      -9,
      9,
      2
    ],
    "mix": [
      0,
      1,
      0.75
    ]
  },
  "voxaireq": {
    "highpass": [
      30,
      350,
      80
    ],
    "presenceFreq": [
      1000,
      8000,
      3500
    ],
    "presence": [
      -9,
      9,
      1.5
    ],
    "airFreq": [
      6000,
      18000,
      12000
    ],
    "air": [
      -9,
      9,
      2
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      12,
      0
    ]
  },
  "voxambience": {
    "slap": [
      70,
      130,
      105
    ],
    "feedback": [
      0,
      0.45,
      0.12
    ],
    "tone": [
      500,
      12000,
      5600
    ],
    "slapLevel": [
      0,
      1,
      0.65
    ],
    "room": [
      0,
      1,
      0.3
    ],
    "mix": [
      0,
      0.7,
      0.28
    ]
  },
  "circuiteq": {
    "lowFreq": [
      40,
      400,
      100
    ],
    "low": [
      -15,
      15,
      0
    ],
    "bodyFreq": [
      150,
      1600,
      600
    ],
    "body": [
      -15,
      15,
      0
    ],
    "presenceFreq": [
      800,
      8000,
      3000
    ],
    "presence": [
      -15,
      15,
      0
    ],
    "airFreq": [
      4000,
      16000,
      10000
    ],
    "air": [
      -15,
      15,
      0
    ],
    "output": [
      -12,
      12,
      0
    ],
    "circuit": [
      0,
      3,
      0
    ]
  },
  "circuitcolor": {
    "drive": [
      0,
      24,
      3
    ],
    "bias": [
      0,
      1,
      0.12
    ],
    "tone": [
      1000,
      20000,
      16000
    ],
    "mix": [
      0,
      1,
      0.35
    ],
    "output": [
      -18,
      6,
      -1
    ]
  },
  "alterdouble": {
    "delay": [
      5,
      45,
      18
    ],
    "depth": [
      0,
      8,
      2
    ],
    "rate": [
      0.05,
      2,
      0.23
    ],
    "focus": [
      80,
      2000,
      250
    ],
    "width": [
      0,
      1,
      1
    ],
    "mix": [
      0,
      1,
      0.3
    ]
  },
  "alterecho": {
    "beats": [
      0.125,
      2,
      0.5
    ],
    "feedback": [
      0,
      0.75,
      0.3
    ],
    "tone": [
      800,
      16000,
      5000
    ],
    "duck": [
      0,
      1,
      0.65
    ],
    "mix": [
      0,
      1,
      0.22
    ]
  },
  "alterfilter": {
    "cutoff": [
      100,
      16000,
      1800
    ],
    "q": [
      0.2,
      10,
      1.4
    ],
    "beats": [
      0.125,
      8,
      2
    ],
    "depth": [
      0,
      3600,
      1000
    ],
    "mix": [
      0,
      1,
      0.5
    ]
  },
  "vectoreq": {
    "output": [
      -12,
      12,
      0
    ],
    "f0": [
      20,
      20000,
      60
    ],
    "g0": [
      -18,
      18,
      0
    ],
    "q0": [
      0.2,
      12,
      1
    ],
    "f1": [
      20,
      20000,
      180
    ],
    "g1": [
      -18,
      18,
      0
    ],
    "q1": [
      0.2,
      12,
      1
    ],
    "f2": [
      20,
      20000,
      600
    ],
    "g2": [
      -18,
      18,
      0
    ],
    "q2": [
      0.2,
      12,
      1
    ],
    "f3": [
      20,
      20000,
      1800
    ],
    "g3": [
      -18,
      18,
      0
    ],
    "q3": [
      0.2,
      12,
      1
    ],
    "f4": [
      20,
      20000,
      5500
    ],
    "g4": [
      -18,
      18,
      0
    ],
    "q4": [
      0.2,
      12,
      1
    ],
    "f5": [
      20,
      20000,
      12000
    ],
    "g5": [
      -18,
      18,
      0
    ],
    "q5": [
      0.2,
      12,
      1
    ]
  },
  "vectorcomp": {
    "threshold": [
      -60,
      0,
      -20
    ],
    "ratio": [
      1,
      20,
      3
    ],
    "attack": [
      1,
      100,
      20
    ],
    "release": [
      20,
      1000,
      180
    ],
    "knee": [
      0,
      30,
      12
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -18,
      18,
      0
    ],
    "character": [
      0,
      2,
      0
    ]
  },
  "vectorlimit": {
    "drive": [
      0,
      24,
      0
    ],
    "ceiling": [
      -12,
      -0.1,
      -1
    ],
    "release": [
      20,
      500,
      100
    ]
  },
  "voxtune": {
    "key": [
      0,
      11,
      9
    ],
    "scale": [
      0,
      2,
      0
    ],
    "speed": [
      0,
      250,
      35
    ],
    "amount": [
      0,
      1,
      1
    ],
    "mix": [
      0,
      1,
      1
    ],
    "humanize": [
      0,
      100,
      0
    ],
    "flex": [
      0,
      100,
      0
    ],
    "range": [
      0,
      3,
      0
    ],
    "notes": [
      0,
      4095,
      0
    ],
    "reference": [
      415,
      466,
      440
    ]
  },
  "voxlevel": {
    "peakThreshold": [
      -45,
      0,
      -12
    ],
    "levelThreshold": [
      -50,
      0,
      -24
    ],
    "ratio": [
      1,
      8,
      2.5
    ],
    "release": [
      50,
      800,
      240
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      18,
      0
    ]
  },
  "voxclean": {
    "highpass": [
      40,
      350,
      80
    ],
    "frequency": [
      3000,
      10000,
      6500
    ],
    "threshold": [
      -48,
      -6,
      -25
    ],
    "range": [
      0,
      18,
      6
    ],
    "air": [
      -6,
      9,
      0
    ],
    "output": [
      -12,
      12,
      0
    ]
  },
  "circuitbus": {
    "threshold": [
      -60,
      0,
      -20
    ],
    "ratio": [
      1,
      20,
      3
    ],
    "attack": [
      1,
      100,
      20
    ],
    "release": [
      20,
      1000,
      180
    ],
    "knee": [
      0,
      30,
      6
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -18,
      18,
      0
    ]
  },
  "forgepunch": {
    "attack": [
      -15,
      15,
      0
    ],
    "sustain": [
      -24,
      24,
      0
    ],
    "output": [
      -20,
      6,
      0
    ],
    "mix": [
      0,
      1,
      1
    ]
  },
  "forgebands": {
    "lowX": [
      40,
      800,
      180
    ],
    "highX": [
      1000,
      12000,
      3200
    ],
    "lowThreshold": [
      -60,
      0,
      -18
    ],
    "lowRatio": [
      1,
      20,
      2.5
    ],
    "lowGain": [
      -12,
      12,
      0
    ],
    "midThreshold": [
      -60,
      0,
      -18
    ],
    "midRatio": [
      1,
      20,
      2
    ],
    "midGain": [
      -12,
      12,
      0
    ],
    "highThreshold": [
      -60,
      0,
      -20
    ],
    "highRatio": [
      1,
      20,
      2
    ],
    "highGain": [
      -12,
      12,
      0
    ],
    "attack": [
      0.1,
      100,
      10
    ],
    "release": [
      10,
      1000,
      150
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      12,
      0
    ]
  },
  "forgecrush": {
    "crush": [
      0,
      1,
      0.35
    ],
    "crunch": [
      0,
      1,
      0.3
    ],
    "darkness": [
      0,
      1,
      0.2
    ],
    "release": [
      0,
      1,
      0
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -24,
      6,
      -6
    ]
  },
  "forgetremor": {
    "depth": [
      0,
      1,
      0.6
    ],
    "groove": [
      -1,
      1,
      0
    ],
    "feel": [
      -20,
      20,
      0
    ],
    "accent": [
      0,
      1,
      0
    ],
    "width": [
      0,
      1,
      0
    ],
    "output": [
      -12,
      12,
      0
    ],
    "rate": [
      0,
      9,
      5
    ],
    "shape": [
      0,
      5,
      0
    ]
  },
  "forgeheat": {
    "crossover": [
      80,
      5000,
      600
    ],
    "lowStyle": [
      0,
      3,
      0
    ],
    "lowDrive": [
      0,
      30,
      6
    ],
    "lowLevel": [
      -18,
      6,
      0
    ],
    "highStyle": [
      0,
      3,
      1
    ],
    "highDrive": [
      0,
      30,
      6
    ],
    "highLevel": [
      -18,
      6,
      0
    ],
    "presence": [
      -12,
      12,
      0
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -18,
      6,
      0
    ]
  },
  "forgeshards": {
    "pitch": [
      -24,
      24,
      12
    ],
    "splice": [
      20,
      1500,
      350
    ],
    "delay": [
      0,
      2000,
      0
    ],
    "recycle": [
      0,
      0.9,
      0.25
    ],
    "reverse": [
      0,
      1,
      1
    ],
    "mix": [
      0,
      1,
      0.3
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgeride": {
    "target": [
      -40,
      0,
      -18
    ],
    "rangeUp": [
      0,
      12,
      6
    ],
    "rangeDown": [
      0,
      12,
      6
    ],
    "sensitivity": [
      -70,
      -20,
      -45
    ],
    "speed": [
      0,
      1,
      0.5
    ],
    "output": [
      -12,
      12,
      0
    ]
  },
  "forgelow": {
    "frequency": [
      40,
      250,
      90
    ],
    "harmonics": [
      -24,
      12,
      -6
    ],
    "original": [
      -24,
      6,
      0
    ],
    "character": [
      0,
      1,
      0.35
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgeclip": {
    "drive": [
      0,
      24,
      3
    ],
    "ceiling": [
      -12,
      0,
      -1
    ],
    "shape": [
      0,
      1,
      0.25
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgeclean": {
    "reduction": [
      0,
      30,
      12
    ],
    "sensitivity": [
      -6,
      12,
      3
    ],
    "smooth": [
      0,
      1,
      0.5
    ],
    "learn": [
      0,
      1,
      0
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgelofi": {
    "noise": [
      0,
      1,
      0.2
    ],
    "crackle": [
      0,
      1,
      0
    ],
    "wobble": [
      0,
      1,
      0.3
    ],
    "distort": [
      0,
      1,
      0.15
    ],
    "bits": [
      4,
      16,
      16
    ],
    "downsample": [
      1,
      16,
      1
    ],
    "tone": [
      800,
      20000,
      12000
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgeflange": {
    "rate": [
      0.02,
      10,
      0.25
    ],
    "depth": [
      0,
      1,
      0.7
    ],
    "delay": [
      0.3,
      10,
      2
    ],
    "feedback": [
      -0.95,
      0.95,
      0.5
    ],
    "spread": [
      0,
      180,
      90
    ],
    "mix": [
      0,
      1,
      0.5
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgeinflate": {
    "input": [
      -12,
      12,
      0
    ],
    "effect": [
      0,
      1,
      0.5
    ],
    "curve": [
      -50,
      50,
      0
    ],
    "clip": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      0,
      0
    ]
  },
  "forgeott": {
    "depth": [
      0,
      1,
      0.4
    ],
    "time": [
      0,
      1,
      0.3
    ],
    "upward": [
      0,
      1,
      1
    ],
    "downward": [
      0,
      1,
      1
    ],
    "lowGain": [
      -12,
      12,
      0
    ],
    "midGain": [
      -12,
      12,
      0
    ],
    "highGain": [
      -12,
      12,
      0
    ],
    "input": [
      -12,
      12,
      0
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgealter": {
    "pitch": [
      -12,
      12,
      0
    ],
    "formant": [
      -12,
      12,
      0
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "forgetune": {
    "key": [
      0,
      12,
      12
    ],
    "scale": [
      0,
      3,
      3
    ],
    "speed": [
      0,
      400,
      0
    ],
    "amount": [
      0,
      1,
      1
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "voxdoubler": {
    "voices": [
      1,
      4,
      2
    ],
    "detune": [
      0,
      30,
      8
    ],
    "delay": [
      8,
      70,
      24
    ],
    "width": [
      0,
      1,
      0.7
    ],
    "mix": [
      0,
      1,
      0.3
    ]
  },
  "voxmicmodel": {
    "source": [
      0,
      3,
      0
    ],
    "target": [
      0,
      3,
      1
    ],
    "proximity": [
      -9,
      9,
      0
    ],
    "presence": [
      -9,
      9,
      0
    ],
    "air": [
      -9,
      9,
      0
    ],
    "mix": [
      0,
      1,
      1
    ]
  },
  "voxwarm": {
    "drive": [
      0,
      18,
      3
    ],
    "bias": [
      -1,
      1,
      0.1
    ],
    "tone": [
      1500,
      18000,
      10000
    ],
    "mix": [
      0,
      1,
      0.25
    ],
    "output": [
      -18,
      6,
      -1
    ]
  }
};
