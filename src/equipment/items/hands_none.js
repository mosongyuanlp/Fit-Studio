// Stable equipment entry. Shared parametric geometry is selected by this entry.
export const hands_none = {
  "id": "hands.none",
  "slot": "hands",
  "key": "none",
  "label": "无手套",
  "category": "手套",
  "version": 1,
  "empty": true,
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
  "selection": {},
  "thumbnail": null
};
