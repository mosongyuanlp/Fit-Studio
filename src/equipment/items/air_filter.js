// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const air_filter = {
  "id": "air.filter",
  "slot": "air",
  "key": "filter",
  "label": "侧置滤毒罐",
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
    "root": "FILTER"
  },
  "thumbnail": null
};
