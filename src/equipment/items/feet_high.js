// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const feet_high = {
  "id": "feet.high",
  "slot": "feet",
  "key": "high",
  "label": "高筒胶靴",
  "category": "鞋靴",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/clothes.js"
  },
  "anchors": [
    "Ankle_L"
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
    "prefixes": [
      "Foot_",
      "Knee_"
    ],
    "kneeMat": "FootRubber"
  },
  "thumbnail": null
};
