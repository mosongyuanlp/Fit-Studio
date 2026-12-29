// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const lower_wet = {
  "id": "lower.wet",
  "slot": "lower",
  "key": "wet",
  "label": "湿式潜水裤",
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
