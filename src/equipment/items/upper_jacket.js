// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const upper_jacket = {
  "id": "upper.jacket",
  "slot": "upper",
  "key": "jacket",
  "label": "工装夹克",
  "category": "上装",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/clothes.js"
  },
  "anchors": [
    "Chest"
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
      "Spine",
      "Arm_",
      "Elbow_"
    ],
    "exclude": [
      "PM_Skin",
      "PM_Lid",
      "Gauntlet"
    ]
  },
  "thumbnail": null
};
