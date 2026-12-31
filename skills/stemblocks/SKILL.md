---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

# StemBlocks

A block is one JSON document (model + scene). Use `pnpm stem <command>` in this repo (or `npx stemblocks`).

## Before you write

Plan in one line each: mechanism (`title` names it, never a question; `about` explains how it works then what is shown), best picture (moving machine, flat scheme, or `plots` + `axes`), visible quantity, law to `check`, and data (`pnpm stem data`, never from memory).

## Order of work

1. **Look up once:** Pick domain types from Guides below; call `format` (`stem_guide`) once for all needed sections and node types, with `"nodes"` and `"paint"` (do not ask for `"skill"` again). Never guess a field; only use paint fields listed on the node type. Optionally read one close block with `only: ["nodes", "view", "plots"]`.
2. **Start clean:** Use `stem_scaffold` (`ode-2d`, `ode-3d`, `graph`, `vectors-3d`, `circuit`, `pde-1d`, `statics`, `optics`, `granular`) or write `params`, `states`/`vars`, `checks` and `"nodes": {}`; run `check` until physics holds.
3. **Build scene and plots:** Add `nodes`, `plots`, `readouts`, `equations`, `story`. Iterate with `patch` (always pass `save_to` for files; add `render` to check, save and look in one step).
4. **Inspect the pictures:** Run `render` with `review: true` (shows start, middle, end and the ends of the controls on one sheet), plus `beats: true` if there is a story. Fix every error, visible warning, and any oversized, tiny, hidden or crowded part.
5. **Prove and check the task's list:** Run `prove` (`stem_check` with `prove: true`) and add checks for uncovered formulas. Before finishing, re-read the task and verify:
   - Every control name, range, step and start value matches the task.
   - Every requested object and **every member of a set** is drawn (use `repeat`, not only the first and last).
   - Every visible mark, dot, dashed line or colour is explained in its label or legend.
   - Static models omit `time` (never add a dummy moving arrow; only if playback is required, move one small named point along a curve with `"show": "t > 0"`).

## What the reader must see

- Draw an `arrow` for every vector the task names (also along a rod, e.g. `r` in `M = r x F`) and every force on a body, with its symbol as `label` ("W", "T", "v") and a tone of its own.
- Clip what leaves the picture (`"shownY": "y < 0 ? none : y"` for a landed ball; numbers go on). Keep moving bodies at least 14 px wide, and scale body `r` and arrow `len` with a scene-size formula when slider ranges vary widely, so nothing shrinks to a dot or blows up at the low end. Hide fixed-length arrows with `show` while 0.
- Compared items share origin and scale (`at` is body centre, never lifted by radius).
- Start each path or body's `about` with its name for the legend. Reserve scene `label` for names the reader needs; never label helpers. Number a family alike ("Harmonic 1", "Harmonic 2"): it shares one row.
- Graph/function task: the graph itself is the scene (`axes` + `line` with `curve`, `repeat` for families); `plots` stand small beside it and formulas go to `equations`. Omit `view.aspect`; keep range within 2:1 (one period is enough). In `stems`/`bars` with `now`, return `none` (not `0`) when excluded. Show the whole result at `t = 0`.
- 3D with z up: set `"view": { "up": "z" }` and write every position, vector and `axes` as `[x, y, z]` (no swapped coordinates, no `up: "z"` on `axes` alone, no swapped axis names).
- Syntax: `"readouts":["u",{"expr":"2*u","label":"Double"}]`; plot `"points":{"p":{"x":"a","y":"b"}}`; plain numbers in check `with`; divide `t` by a hidden duration param (`unit: "s"`) before using it as a fraction; write `{u}` alone (it includes its unit).
- Significant figures (`check` enforces): 3 figures by default (leave `digits` out); whole counts use `digits: 0` or `{n:0}`; never type model values (`{m}`, not `"2 kg"`); never round in formulas; use a larger unit from 1000 on.

## The model

- `states` (ODE `init`/`rate`), `events`, `vars` (any order), `fns` (functions/tables), `lists`, `fields` (1D PDE). Give every quantity a `unit` (`"1"` for visible ratios). Radians, `*` for products, `^` for powers; `hidden: true` hides constants.
- Axes: x right, y up, z toward reader. Omit `view.center`/`view.width`: the camera fits each setting by itself and stands still during play. Do not fix it to hold the ends of the sliders, or the picture is nearly empty at the start; use `view.mini` only when 3D depth is easily confused.
- `group` moves children (`"in": "<group>"`, never `"children"`). `cylinder` uses `from`/`to` or `at`+`h`+`axis`, not both.
- `material` = look; `tone` = semantic colour (`accent` for focal quantity); `color`+`map`+`range`+`key` = continuous value. Legend auto-lists arrows/machines, and paths and curves without a `label`, by the start of their `about`: begin it with the name ("Weight, drawn at 0.05 m per newton"). (`"legend": "none"` hides helpers; never duplicate an arrow's variable in top-level `legend[]`). Omit `ui` unless asked.
- Take prose numbers from `compute` (`{name}` in text), constants/properties from `data`.

## Guides (ask by topic; call without topics for all node types)

- Core: guides/formulas.md, guides/charts.md, guides/parts-and-styles-of-your-own.md, guides/many-runs-at-once.md, guides/a-zoom-lens.md, guides/the-story.md, guides/ask-before-you-show.md, guides/let-the-reader-draw-or-point.md
- Mechanics/fields: guides/everyday-parts.md, guides/structures-and-statics.md, guides/marks-of-motion-and-forces.md, guides/axes-points-and-phasors.md, guides/maps-of-fields.md, guides/probes-and-cutaways.md, guides/sand-and-soil-as-grains.md
- Engineering/science: guides/plants-and-cycles.md, guides/process-units.md, guides/laboratory.md, guides/electronics-logic-and-control.md, guides/optics.md, guides/chemistry-and-materials.md, guides/earth-sea-and-reservoirs.md
- Life/discrete: guides/compartments-body-and-reactors.md, guides/living-cells.md, guides/graphs-and-memory.md, guides/queues-and-schedules.md, guides/chance-and-statistics.md
