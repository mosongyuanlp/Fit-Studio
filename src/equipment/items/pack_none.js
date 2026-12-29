// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const pack_none = {
  "id": "pack.none",
  "slot": "pack",
  "key": "none",
  "label": "无背负",
  "category": "背负",
  "version": 1,
  "empty": true,
  "source": {
    "type": "procedural",
    "module": "src/equipment/scba.js"
  },
  "anchors": [
    "Back"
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
