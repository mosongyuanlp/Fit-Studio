// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const head_hood = {
  "id": "head.hood",
  "slot": "head",
  "key": "hood",
  "label": "连体头套",
  "category": "头套",
  "version": 1,
  "empty": false,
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
  "selection": {
    "prefixes": [
      "Hood"
    ]
  },
  "thumbnail": null
};
