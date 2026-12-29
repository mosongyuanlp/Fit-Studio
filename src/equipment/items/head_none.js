// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const head_none = {
  "id": "head.none",
  "slot": "head",
  "key": "none",
  "label": "露出头发",
  "category": "头套",
  "version": 1,
  "empty": true,
  "source": {
    "type": "procedural",
    "module": "src/equipment/clothes.js"
  },
  "anchors": [
    "Head"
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
