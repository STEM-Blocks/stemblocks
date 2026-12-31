---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

> You are using StemBlocks through its MCP server. Use the MCP tools instead of `pnpm stem`:
> `format`/`guides/<x>.md` -> `stem_guide`; `read` -> `stem_read`; `check`/`prove` -> `stem_check`; `render` -> `stem_render`; `compute` -> `stem_compute`; `describe` -> `stem_describe`; `data` -> `stem_data`; `blocks/json/<id>` -> `stem_blocks`; `patch` -> `stem_patch`.

# StemBlocks

A block is one JSON document (model + scene). Use `pnpm stem <command>` in this repo (or `npx stemblocks`).

## Before you write

Plan in one line each: mechanism (`title` names it, never a question; `about` says how it works then what is shown), best picture (3D body/machine on a `ground` or stand; flat `axes` for pure graphs), visible quantity, `check`, `data`.

## Order of work

1. **Look up once:** Pick domain types from Guides below; call `format` (`stem_guide`) once for all needed sections and node types, with `"nodes"` and `"paint"` (do not ask for `"skill"` again). Never guess a field; only use paint fields listed on the node type. Optionally read one close block with `only: ["nodes", "view", "plots"]`.
2. **Start clean:** Use `stem_scaffold` (`ode-2d`, `ode-3d`, `graph`, `vectors-3d`, `circuit`, `pde-1d`, `statics`, `optics`, `granular`) or write `params`, `states`/`vars`, `checks` and `"nodes": {}`; run `check` until physics holds.
3. **Build scene and plots:** Add `nodes`, `plots`, `readouts`, `equations`, `story`. Iterate with `patch` (always pass `save_to` for files; add `render` to check, save and look in one step).
4. **Inspect the pictures:** Run `render` with `review: true` (shows start, middle, end and the ends of the controls on one sheet), plus `beats: true` if there is a story. Fix every error, every warning (its hint says what to write; "passes" with a warning left is not finished), and any oversized, tiny, hidden or crowded part.
5. **Prove and check the task's list:** Run `prove` (`stem_check` with `prove: true`) and add checks for uncovered formulas. Before finishing, re-read the task and verify:
   - Every control name, range, step and start value matches the task.
   - Every requested object and **every member of a set** is drawn (use `repeat`, not only the first and last).
   - Every visible mark, dot, dashed line or colour is explained in its label or legend.
   - Static models omit `time` (never add a dummy moving arrow; only if playback is required, move one small named point along a curve with `"show": "t > 0"`).

## What the reader must see

- Draw an `arrow` for every vector the task names (also one that lies along a rod) and every force on a body, with its symbol as `label` ("W", "T", "v") and a tone of its own.
- Clip what leaves the picture (`"shownY": "y < 0 ? none : y"` for a landed ball; numbers go on). Keep moving bodies at least 14 px wide and arrows on a body 4 or more times its radius long, and scale body `r` and arrow `len` with a scene-size formula when slider ranges vary widely, so nothing shrinks to a dot or blows up at the low end. Hide fixed-length arrows with `show` while 0.
- Compared items share origin and scale (`at` is body centre, never lifted by radius).
- Start each path or body's `about` with its name for the legend. Reserve scene `label` for names the reader needs; never label helpers. Number a family alike ("Mode 1", "Mode 2"): it shares one row.
- Graph/function task: the graph itself is the scene (`axes` + `line` with `curve`, `repeat` for families); `plots` stand small beside it and formulas go to `equations`. Omit `view.aspect` and axes `size`: x and y get a scale of their own. Ranges follow the parameters, not the largest slider value: `"x": [0, "1.1*reach"]`. What stands in values of other axes says `"on": "<axes>"`. In `stems`/`bars` with `now`, return `none` (not `0`) when excluded. Show the whole result at `t = 0`.
- x right, y up in the picture. Only when the task gives three coordinates with z up: set `"view": { "up": "z" }` and write every position, vector and `axes` as `[x, y, z]` (no swapped coordinates, no `up: "z"` on `axes` alone, no swapped axis names).
- Syntax: `"readouts":["u",{"expr":"2*u","label":"Double"}]`; plot `"points":{"p":{"x":"a","y":"b"}}`; plain numbers in check `with`; divide `t` by a hidden duration param (`unit: "s"`) before using it as a fraction; write `{u}` alone (it includes its unit).
- Significant figures (`check` enforces): 3 figures by default (leave `digits` out); whole counts use `digits: 0` or `{n:0}`; never type model values (`{m}`, not `"2 kg"`); never round in formulas; use a larger unit from 1000 on.

## The model

- `states` (ODE `init`/`rate`), `events`, `vars` (any order), `fns` (functions/tables), `lists`, `fields` (1D PDE). Give every quantity a `unit` (`"1"` for visible ratios). Radians, `*` for products, `^` for powers; `hidden: true` hides constants.
- Omit `view.mode`/`view.modes`: physical scenes open in 3D with a 2D toggle, pure graphs stay 2D. Omit `view.center`/`view.width` (auto-fit); use `view.mini` only when 3D depth is easily confused.
- `group` moves children (`"in": "<group>"`, never `"children"`). `cylinder` uses `from`/`to` or `at`+`h`+`axis`, not both.
- Give bodies a `material` (`steel`, `copper`, `brass`, `wood`, `concrete`, `glass`, `graphite`) on a `ground` slab, base or `support`. Prefer rich parts (`ground`, `spring`, `damper`, `wheel`, `piston`, `bucket`, `joint`, `support`, `member`, `extrude`, `lathe`, `cut`) over bare boxes/rods. `tone` = meaning; `color`+`map`+`range`+`key` = field; `"legend": "none"` hides helpers. Omit `ui`.
- Take prose numbers from `compute` (`{name}` in text), constants/properties from `data`.

## Guides (ask by topic; call without topics for all node types)

- Core: guides/formulas.md, guides/charts.md, guides/parts-and-styles-of-your-own.md, guides/many-runs-at-once.md, guides/a-zoom-lens.md, guides/the-story.md, guides/ask-before-you-show.md, guides/let-the-reader-draw-or-point.md
- Mechanics/fields: guides/everyday-parts.md, guides/structures-and-statics.md, guides/marks-of-motion-and-forces.md, guides/axes-points-and-phasors.md, guides/maps-of-fields.md, guides/probes-and-cutaways.md, guides/sand-and-soil-as-grains.md
- Engineering/science: guides/plants-and-cycles.md, guides/process-units.md, guides/laboratory.md, guides/electronics-logic-and-control.md, guides/optics.md, guides/chemistry-and-materials.md, guides/earth-sea-and-reservoirs.md
- Life/discrete: guides/compartments-body-and-reactors.md, guides/living-cells.md, guides/graphs-and-memory.md, guides/queues-and-schedules.md, guides/chance-and-statistics.md
