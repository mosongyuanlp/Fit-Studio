// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const mask_dual = {
  "id": "mask.dual",
  "slot": "mask",
  "key": "dual",
  "label": "双罐半面罩",
  "category": "面部",
  "version": 1,
  "empty": false,
  "source": {
    "type": "procedural",
    "module": "src/equipment/dive.js"
  },
  "anchors": [
    "Eyes"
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
    "root": "HEAD_PM",
    "excludeRoots": [
      "Primary",
      "Snorkel",
      "LDV",
      "FILTER"
    ]
  },
  "thumbnail": null
};
