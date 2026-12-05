// Snapshot of explicitly parsed native control definitions and numeric presets from WarLike Studio.
// Bounds are [min,max,default]. Unsupported definitions are not silently accepted.
export const PACK_INSERT_CONTROLS:Record<string,Record<string,readonly [number,number,number]>>={
  "phase": {
    "rate": [
      0.05,
      5,
      0.3
    ],
    "frequency": [
      100,
      2000,
      600
    ],
    "depth": [
      0,
      1,
      0.6
    ],
    "mix": [
      0,
      1,
      0.5
    ],
    "resonance": [
      0.2,
      4,
      0.7
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "ring": {
    "frequency": [
      20,
      1200,
      80
    ],
    "mix": [
      0,
      1,
      0.25
    ],
    "output": [
      -18,
      6,
      0
    ],
    "tone": [
      1000,
      20000,
      20000
    ],
    "shape": [
      0,
      2,
      0
    ]
  },
  "hush": {
    "threshold": [
      -70,
      -15,
      -45
    ],
    "range": [
      0,
      60,
      30
    ],
    "response": [
      5,
      100,
      18
    ],
    "keyFilter": [
      20,
      2000,
      20
    ]
  },
  "sibil": {
    "frequency": [
      3000,
      10000,
      6500
    ],
    "threshold": [
      -48,
      -6,
      -24
    ],
    "range": [
      0,
      18,
      8
    ],
    "mix": [
      0,
      1,
      1
    ]
  },
  "ember": {
    "drive": [
      0,
      24,
      6
    ],
    "character": [
      0,
      1,
      0.2
    ],
    "tone": [
      800,
      18000,
      10000
    ],
    "mix": [
      0,
      1,
      0.5
    ],
    "output": [
      -18,
      6,
      -2
    ]
  },
  "orbit": {
    "rate": [
      0.05,
      4,
      0.35
    ],
    "depth": [
      0,
      1,
      0.35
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
    ],
    "feedback": [
      0,
      0.6,
      0
    ],
    "delay": [
      5,
      30,
      16
    ]
  },
  "sway": {
    "rate": [
      0.1,
      12,
      2
    ],
    "depth": [
      0,
      1,
      0.5
    ],
    "pan": [
      0,
      1,
      0.6
    ],
    "mix": [
      0,
      1,
      1
    ],
    "shape": [
      0,
      2,
      0
    ],
    "output": [
      -12,
      6,
      0
    ]
  },
  "tilteq": {
    "tilt": [
      -12,
      12,
      0
    ],
    "pivot": [
      250,
      3000,
      1000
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
  "notch": {
    "frequency": [
      40,
      12000,
      1200
    ],
    "q": [
      0.25,
      24,
      6
    ],
    "mix": [
      0,
      1,
      1
    ],
    "sweep": [
      0.05,
      8,
      1
    ],
    "sweepDepth": [
      0,
      1,
      0
    ]
  },
  "slap": {
    "time": [
      30,
      240,
      95
    ],
    "feedback": [
      0,
      0.6,
      0.12
    ],
    "tone": [
      800,
      14000,
      6500
    ],
    "mix": [
      0,
      0.65,
      0.18
    ],
    "lowcut": [
      20,
      1000,
      20
    ]
  },
  "relay": {
    "beats": [
      0.125,
      2,
      0.5
    ],
    "feedback": [
      0,
      0.7,
      0.35
    ],
    "tone": [
      800,
      16000,
      6000
    ],
    "mix": [
      0,
      1,
      0.25
    ]
  },
  "exostrip": {
    "highpass": [
      20,
      400,
      75
    ],
    "body": [
      -12,
      12,
      0
    ],
    "presence": [
      -12,
      12,
      1.5
    ],
    "air": [
      -12,
      12,
      1
    ],
    "threshold": [
      -48,
      0,
      -20
    ],
    "ratio": [
      1,
      8,
      3
    ],
    "attack": [
      1,
      80,
      12
    ],
    "release": [
      30,
      800,
      160
    ],
    "mix": [
      0,
      1,
      1
    ],
    "output": [
      -18,
      12,
      0
    ]
  },
  "exofocus": {
    "frequency": [
      120,
      12000,
      2800
    ],
    "q": [
      0.3,
      8,
      1.2
    ],
    "threshold": [
      -48,
      -3,
      -22
    ],
    "range": [
      0,
      18,
      6
    ],
    "response": [
      5,
      100,
      18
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
  "exoair": {
    "frequency": [
      1500,
      10000,
      4500
    ],
    "drive": [
      0,
      18,
      5
    ],
    "mix": [
      0,
      1,
      0.18
    ],
    "output": [
      -18,
      6,
      0
    ]
  },
  "exospace": {
    "predelay": [
      0,
      150,
      25
    ],
    "decay": [
      0.3,
      6,
      1.8
    ],
    "damping": [
      800,
      16000,
      6500
    ],
    "width": [
      0,
      1,
      0.85
    ],
    "mix": [
      0,
      1,
      0.2
    ],
    "output": [
      -18,
      6,
      0
    ]
  },
  "hardivoice": {
    "highpass": [
      40,
      350,
      85
    ],
    "body": [
      -9,
      9,
      0
    ],
    "presence": [
      -9,
      9,
      1.5
    ],
    "air": [
      -9,
      9,
      1
    ],
    "mix": [
      0,
      1,
      1
    ]
  },
  "hardivocalcomp": {
    "threshold": [
      -50,
      0,
      -22
    ],
    "ratio": [
      1,
      10,
      3
    ],
    "attack": [
      1,
      80,
      12
    ],
    "release": [
      30,
      600,
      130
    ],
    "mix": [
      0,
      1,
      0.75
    ],
    "output": [
      -12,
      9,
      0
    ],
    "character": [
      0,
      2,
      0
    ]
  },
  "hardideess": {
    "frequency": [
      3500,
      10500,
      6500
    ],
    "threshold": [
      -50,
      -6,
      -24
    ],
    "ratio": [
      1,
      12,
      5
    ],
    "mix": [
      0,
      1,
      0.7
    ]
  },
  "hardidoubler": {
    "detune": [
      0,
      1,
      0
    ],
    "delay": [
      12,
      55,
      28
    ],
    "width": [
      0,
      1,
      0.7
    ],
    "mix": [
      0,
      1,
      0.18
    ],
    "tone": [
      1400,
      12000,
      7000
    ]
  },
  "elianaveil": {
    "lowcut": [
      20,
      240,
      70
    ],
    "warmth": [
      -3,
      4,
      1
    ],
    "air": [
      -4,
      3,
      -0.5
    ],
    "mix": [
      0,
      1,
      0.65
    ]
  },
  "elianaembrace": {
    "threshold": [
      -36,
      -4,
      -19
    ],
    "ratio": [
      1,
      4,
      1.7
    ],
    "attack": [
      5,
      80,
      32
    ],
    "release": [
      80,
      650,
      240
    ],
    "mix": [
      0,
      1,
      0.45
    ],
    "output": [
      -6,
      6,
      0
    ]
  },
  "eliananest": {
    "lowcut": [
      20,
      600,
      20
    ],
    "size": [
      25,
      125,
      70
    ],
    "feedback": [
      0,
      0.48,
      0.2
    ],
    "tone": [
      700,
      10000,
      3800
    ],
    "mix": [
      0,
      0.5,
      0.13
    ]
  },
  "elianaguard": {
    "threshold": [
      -18,
      -1,
      -6
    ],
    "ratio": [
      2,
      15,
      8
    ],
    "attack": [
      1,
      15,
      3
    ],
    "release": [
      40,
      350,
      130
    ],
    "mix": [
      0,
      1,
      1
    ],
    "ceiling": [
      -6,
      -0.1,
      -1
    ]
  },
  "harditilt": {
    "lowcut": [
      20,
      300,
      20
    ],
    "highcut": [
      4000,
      20000,
      20000
    ],
    "tilt": [
      -6,
      6,
      0
    ],
    "pivot": [
      350,
      4000,
      1200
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
  "hardibus": {
    "threshold": [
      -40,
      0,
      -18
    ],
    "ratio": [
      1,
      8,
      2
    ],
    "attack": [
      1,
      100,
      30
    ],
    "release": [
      30,
      900,
      180
    ],
    "mix": [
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
  "hardistage": {
    "balance": [
      -1,
      1,
      0
    ],
    "width": [
      0,
      1.5,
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
  "harditape": {
    "bump": [
      0,
      4,
      0
    ],
    "drive": [
      0,
      18,
      3
    ],
    "tone": [
      1200,
      18000,
      10000
    ],
    "mix": [
      0,
      1,
      0.3
    ],
    "output": [
      -12,
      6,
      -1
    ]
  }
};
export const PACK_INSERT_PRESETS:Record<string,{name:string;values:Record<string,number>}[]>={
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
  ],
  "exostrip": [
    {
      "name": "Clean Lead",
      "values": {
        "highpass": 85,
        "body": -1,
        "presence": 2,
        "air": 1.5,
        "threshold": -22,
        "ratio": 3,
        "attack": 10,
        "release": 160,
        "output": 2
      }
    },
    {
      "name": "Soft Soul",
      "values": {
        "highpass": 65,
        "body": 1.5,
        "presence": 0.5,
        "air": 1,
        "threshold": -18,
        "ratio": 2,
        "attack": 30,
        "release": 280,
        "output": 1
      }
    },
    {
      "name": "Forward Rap",
      "values": {
        "highpass": 95,
        "body": -2,
        "presence": 3,
        "air": 2,
        "threshold": -26,
        "ratio": 4,
        "attack": 5,
        "release": 90,
        "output": 3
      }
    },
    {
      "name": "Backs Tidy",
      "values": {
        "highpass": 160,
        "body": -3,
        "presence": -1,
        "air": 1,
        "threshold": -24,
        "ratio": 4,
        "attack": 15,
        "release": 180,
        "output": 1
      }
    },
    {
      "name": "Parallel Lift",
      "values": {
        "highpass": 70,
        "presence": 1.5,
        "threshold": -32,
        "ratio": 6,
        "attack": 25,
        "release": 120,
        "mix": 0.35,
        "output": 0
      }
    }
  ],
  "exofocus": [
    {
      "name": "Low Mid Clear",
      "values": {
        "frequency": 320,
        "q": 0.9,
        "threshold": -28,
        "range": 7,
        "response": 30
      }
    },
    {
      "name": "Harshness Tame",
      "values": {
        "frequency": 3200,
        "q": 1.5,
        "threshold": -24,
        "range": 6,
        "response": 12
      }
    },
    {
      "name": "Nasal Control",
      "values": {
        "frequency": 1100,
        "q": 2.8,
        "threshold": -26,
        "range": 5,
        "response": 18
      }
    },
    {
      "name": "Bright Guard",
      "values": {
        "frequency": 7200,
        "q": 1.1,
        "threshold": -25,
        "range": 8,
        "response": 8
      }
    },
    {
      "name": "Bass Room",
      "values": {
        "frequency": 180,
        "q": 1.2,
        "threshold": -30,
        "range": 6,
        "response": 50
      }
    }
  ],
  "exoair": [
    {
      "name": "Vocal Silk",
      "values": {
        "frequency": 5500,
        "drive": 4,
        "mix": 0.15,
        "output": 0
      }
    },
    {
      "name": "Open Top",
      "values": {
        "frequency": 3500,
        "drive": 7,
        "mix": 0.22,
        "output": -1
      }
    },
    {
      "name": "Drum Spark",
      "values": {
        "frequency": 4000,
        "drive": 10,
        "mix": 0.3,
        "output": -2
      }
    },
    {
      "name": "Gentle Detail",
      "values": {
        "frequency": 7000,
        "drive": 2,
        "mix": 0.1,
        "output": 0
      }
    },
    {
      "name": "Digital Edge",
      "values": {
        "frequency": 2000,
        "drive": 15,
        "mix": 0.4,
        "output": -3
      }
    }
  ],
  "exospace": [
    {
      "name": "Close Booth",
      "values": {
        "predelay": 8,
        "decay": 0.5,
        "damping": 4200,
        "width": 0.5,
        "mix": 0.12
      }
    },
    {
      "name": "Vocal Hall",
      "values": {
        "predelay": 45,
        "decay": 2.4,
        "damping": 6500,
        "width": 0.9,
        "mix": 0.2
      }
    },
    {
      "name": "Wide Plate",
      "values": {
        "predelay": 20,
        "decay": 1.5,
        "damping": 9500,
        "width": 1,
        "mix": 0.25
      }
    },
    {
      "name": "Dark Cloud",
      "values": {
        "predelay": 70,
        "decay": 5,
        "damping": 2200,
        "width": 1,
        "mix": 0.4
      }
    },
    {
      "name": "Short Room",
      "values": {
        "predelay": 12,
        "decay": 0.8,
        "damping": 8000,
        "width": 0.75,
        "mix": 0.18
      }
    }
  ],
  "hardivoice": [
    {
      "name": "Clarté R&B",
      "values": {
        "highpass": 90,
        "body": 0.5,
        "presence": 1.5,
        "air": 2,
        "mix": 0.85
      }
    },
    {
      "name": "Chant intime",
      "values": {
        "highpass": 70,
        "body": 1.5,
        "presence": 0,
        "air": 0.5,
        "mix": 0.7
      }
    },
    {
      "name": "Pop scintillante",
      "values": {
        "highpass": 110,
        "body": -1,
        "presence": 2,
        "air": 3,
        "mix": 0.75
      }
    }
  ],
  "hardivocalcomp": [
    {
      "name": "Lead stable",
      "values": {
        "threshold": -22,
        "ratio": 2.5,
        "attack": 15,
        "release": 150,
        "mix": 0.7
      }
    },
    {
      "name": "Refrain large",
      "values": {
        "threshold": -20,
        "ratio": 3.2,
        "attack": 9,
        "release": 100,
        "mix": 0.6
      }
    },
    {
      "name": "Rap doux",
      "values": {
        "threshold": -27,
        "ratio": 3.8,
        "attack": 5,
        "release": 85,
        "mix": 0.65
      }
    }
  ],
  "hardideess": [
    {
      "name": "S doux",
      "values": {
        "frequency": 6500,
        "threshold": -25,
        "ratio": 4,
        "mix": 0.6
      }
    },
    {
      "name": "Voix brillante",
      "values": {
        "frequency": 8000,
        "threshold": -22,
        "ratio": 5,
        "mix": 0.7
      }
    },
    {
      "name": "Sifflantes fortes",
      "values": {
        "frequency": 5500,
        "threshold": -30,
        "ratio": 8,
        "mix": 0.85
      }
    }
  ],
  "hardidoubler": [
    {
      "name": "Doux stéréo",
      "values": {
        "delay": 24,
        "width": 0.65,
        "mix": 0.14,
        "tone": 8000
      }
    },
    {
      "name": "Refrain aérien",
      "values": {
        "delay": 36,
        "width": 0.95,
        "mix": 0.25,
        "tone": 9500
      }
    },
    {
      "name": "Écho court",
      "values": {
        "delay": 44,
        "width": 0.35,
        "mix": 0.22,
        "tone": 4800
      }
    }
  ],
  "elianaveil": [
    {
      "name": "Berceuse",
      "values": {
        "lowcut": 65,
        "warmth": 1.5,
        "air": -1,
        "mix": 0.7
      }
    },
    {
      "name": "Voix de velours",
      "values": {
        "lowcut": 80,
        "warmth": 2,
        "air": -0.25,
        "mix": 0.55
      }
    },
    {
      "name": "Piano tendre",
      "values": {
        "lowcut": 45,
        "warmth": 0.5,
        "air": -1.5,
        "mix": 0.5
      }
    }
  ],
  "elianaembrace": [
    {
      "name": "Parole douce",
      "values": {
        "threshold": -19,
        "ratio": 1.6,
        "attack": 38,
        "release": 260,
        "mix": 0.4
      }
    },
    {
      "name": "Chant protecteur",
      "values": {
        "threshold": -23,
        "ratio": 2,
        "attack": 28,
        "release": 190,
        "mix": 0.55
      }
    },
    {
      "name": "Cordes délicates",
      "values": {
        "threshold": -16,
        "ratio": 1.4,
        "attack": 45,
        "release": 340,
        "mix": 0.35
      }
    }
  ],
  "eliananest": [
    {
      "name": "Petit cocon",
      "values": {
        "size": 60,
        "feedback": 0.16,
        "tone": 3600,
        "mix": 0.12
      }
    },
    {
      "name": "Nuage tendre",
      "values": {
        "size": 115,
        "feedback": 0.3,
        "tone": 5100,
        "mix": 0.2
      }
    },
    {
      "name": "Chambre intime",
      "values": {
        "size": 35,
        "feedback": 0.1,
        "tone": 2900,
        "mix": 0.08
      }
    }
  ],
  "elianaguard": [
    {
      "name": "Protection légère",
      "values": {
        "threshold": -5,
        "ratio": 6,
        "attack": 5,
        "release": 150,
        "mix": 0.8,
        "ceiling": -1
      }
    },
    {
      "name": "Voix protégée",
      "values": {
        "threshold": -7,
        "ratio": 9,
        "attack": 3,
        "release": 110,
        "mix": 1,
        "ceiling": -1.5
      }
    },
    {
      "name": "Bus doux",
      "values": {
        "threshold": -9,
        "ratio": 4,
        "attack": 10,
        "release": 220,
        "mix": 0.65,
        "ceiling": -2
      }
    }
  ]
};
