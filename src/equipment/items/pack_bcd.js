// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const pack_bcd = {
  "id": "pack.bcd",
  "slot": "pack",
  "key": "bcd",
  "label": "BCD 与气瓶",
  "category": "背负",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/dive.js",
    "asset": "assets/models/SAS.glb"
  },
  "anchors": [
    "Back"
  ],
  "compatibility": {},
  "defaults": {
    "scale": 100,
    "offset": [
      0,
      0,
      0
    ],
    "rotation": [
      0,
      0,
      0
    ]
  },
  "selection": {
    "root": "BACK_SCBA",
    "excludeRoots": [
      "LDV"
    ]
  },
  "thumbnail": null
};
