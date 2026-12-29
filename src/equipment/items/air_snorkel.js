// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const air_snorkel = {
  "id": "air.snorkel",
  "slot": "air",
  "key": "snorkel",
  "label": "浮潜呼吸管",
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
    "root": "Snorkel"
  },
  "thumbnail": null
};
