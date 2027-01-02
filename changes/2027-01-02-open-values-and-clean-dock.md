---
date: 2027-01-02
kind: fixed
where: site, blocks, agents
---
Values stay open in a compact table on the main view so live numbers are visible as controls move, and the dock buttons (`Reset`, `Saved runs`, `Save this run`) wrap cleanly without overlapping. Inline ballistic speed formulas such as `hypot(vx0, vy0 - g*t)` stop where the body lands, chart point labels keep clear of each other, magnitude labels like `|Mz| = {Mz}` use `abs(...)`, dense comparison labels stay inside their halves, and `stem_make` handles `null` lesson fields cleanly.
