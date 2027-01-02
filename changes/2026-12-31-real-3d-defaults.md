---
date: 2026-12-31
kind: better
where: blocks, format, agents
---

Physical scenes now open in a gentler 3D view with a 2D toggle when `view.mode` and `view.modes` are left out, while pure flat graphs stay in 2D. Solids without an explicit `view.ground` cast a stable floor shadow at the lowest point of the run, in both WebGL and the pixel renderer, and toned bodies take a satin 3D finish instead of looking flat. A mechanical `ground` slab now accepts a `material` and works with `view.up: "z"`. Most starter scaffolds open in 3D on a real ground.
