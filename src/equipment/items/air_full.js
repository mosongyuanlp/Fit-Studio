// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const air_full = {
  "id": "air.full",
  "slot": "air",
  "key": "full",
  "label": "全面罩供气阀",
  "category": "呼吸",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/dive.js"
  },
  "anchors": [
    "Socket"
  ],
  "compatibility": {
    "mask": [
      "ocean"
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
