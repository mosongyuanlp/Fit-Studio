// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const lower_haz = {
  "id": "lower.haz",
  "slot": "lower",
  "key": "haz",
  "label": "防化裤",
  "category": "下装",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/clothes.js"
  },
  "anchors": [
    "Pelvis"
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
      "Pelvis",
      "Thigh_",
      "Knee_"
    ],
    "exclude": [
      "FootRubber",
      "SuitLip",
      "PM_Skin"
    ]
  },
  "thumbnail": null
};
