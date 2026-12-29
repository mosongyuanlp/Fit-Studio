// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const air_sas = {
  "id": "air.sas",
  "slot": "air",
  "key": "sas",
  "label": "SAS 二级头",
  "category": "呼吸",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/dive.js",
    "asset": "assets/models/SAS.glb"
  },
  "anchors": [
    "Socket"
  ],
  "compatibility": {
    "mask": [
      "none",
      "sakura",
      "twin"
    ]
  },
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
    "root": "Primary"
  },
  "thumbnail": null
};
