// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const feet_boots = {
  "id": "feet.boots",
  "slot": "feet",
  "key": "boots",
  "label": "训练鞋",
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
