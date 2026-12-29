// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const air_none = {
  "id": "air.none",
  "slot": "air",
  "key": "none",
  "label": "无配件",
  "category": "呼吸",
  "version": 1,
  "empty": true,
  "source": {
    "type": "procedural",
    "module": "src/equipment/respirator.js"
  },
  "anchors": [
    "Socket"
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
  "selection": {},
  "thumbnail": null
};
