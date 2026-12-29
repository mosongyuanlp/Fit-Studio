// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const mask_none = {
  "id": "mask.none",
  "slot": "mask",
  "key": "none",
  "label": "不戴面罩",
  "category": "面部",
  "version": 1,
  "empty": true,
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
  "selection": {},
  "thumbnail": null
};
