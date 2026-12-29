// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const hands_rubber = {
  "id": "hands.rubber",
  "slot": "hands",
  "key": "rubber",
  "label": "长橡胶手套",
  "category": "手套",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/clothes.js"
  },
  "anchors": [
    "Wrist_L"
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
      "Hand_",
      "Elbow_"
    ],
    "materials": [
      "Gauntlet"
    ]
  },
  "thumbnail": null
};
