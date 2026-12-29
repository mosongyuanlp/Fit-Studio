// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const air_ldv = {
  "id": "air.ldv",
  "slot": "air",
  "key": "ldv",
  "label": "SCBA 调节器",
  "category": "呼吸",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/respirator.js"
  },
  "anchors": [
    "Socket"
  ],
  "compatibility": {
    "mask": [
      "pro"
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
    "root": "LDV"
  },
  "thumbnail": null
};
