---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

> You are using StemBlocks through its MCP server. Use the MCP tools instead of `pnpm stem`:
> `format`/`guides/<x>.md` -> `stem_guide`; `read` -> `stem_read`; `check`/`prove` -> `stem_check`; `render` -> `stem_render`; `compute` -> `stem_compute`; `describe` -> `stem_describe`; `data` -> `stem_data`; `blocks/json/<id>` -> `stem_blocks`; `patch` -> `stem_patch`.

# StemBlocks

A block is one JSON document (model + scene). Use `pnpm stem <command>` in this repo (or `npx stemblocks`).

## Before you write

Plan in one line each: mechanism (`title` names it, never a question; `about` explains how it works then what is shown), best picture (moving machine, flat scheme, or `plots` + `axes`), visible quantity, law to `check`, and data (`pnpm stem data`, never from memory).

## What the reader must see

- Show everything the task asks for: every member of a set, not only the first and last, and an `arrow` for whatever the task calls a vector, also for one that lies along a rod (r in M = r x F, beside the solid wrench), and for every force on a body, also a small one.
- Give each arrow its symbol as `label` ("W", "T", "v") and a tone of its own.
- What leaves the picture is not drawn: `"shownY": "y < 0 ? none : y"` for a ball that has landed. Its numbers go on. A path reaches the ground at every setting: if the run is too short for it, draw the whole path as a `line` with a `curve`.
- What a reader compares starts at the same place and has the same scale. `at` is the centre of a body: do not lift it by its drawn radius, or its path no longer meets the other one.
- Start each path or body's `about` with its name for the legend. Reserve scene `label` for names the reader needs. Never label helpers. Names step aside automatically. Number a family alike ("Harmonic 1", "Harmonic 2"): it shares one row.
- Graph or function task? The graph itself is the scene: `axes`, and a `line` with a `curve` for each function. `plots` stand small beside the scene, and formulas go to `equations`. Leave out `view.aspect`: a flat graph gets a low picture by itself. Choose a range that makes it at most twice as wide as high: one period is enough. Show the whole result at t = 0, before play. Set plot `now` to the actual state.
- Draw a body that moves at least 14 pixels wide, a 50th of the picture, also when it is smaller in truth. Hide an arrow of fixed length with `show` while its quantity is 0.
- Coordinates are y up. For a 3D problem with z up set `"view": { "up": "z" }` and write everything as [x, y, z], axes too: no swapped or negated coordinates. Write `{u}` alone, it includes the unit.
- Use `"readouts":["u",{"expr":"2*u","label":"Double"}]`, plot `"points":{"p":{"x":"a","y":"b"}}`, and plain numbers in check `with`. Divide time by a duration in seconds before using it as a fraction.
- Say what every mark, dot or dashed line means in its label or legend.
- Add `time` (and its time bar) only when something moves over time; leave `time` out for static models. If a static model has to play, let one small named point run along a curve of the finished picture, or of its chart, with `"show": "t > 0"`, so that it is only there while the page plays; never let the result grow from nothing.
- Add no unexplained decoration: every visible part must serve the physics and be named or clear.
- Inspect the page at the ends of parameter ranges, not only at the start values.
- Numbers follow the rules of significant figures, strictly. `check` names every breach:
  - A measured or computed value has 3 figures everywhere (scene, values, chart, story, equation). That is the default, so leave `digits` out. Right: 7.20 N, 0.0123 m, 1.23 kJ. Wrong: 7.2 N beside 45.3 N, 1234 J.
  - A counted number is whole. Counting sliders do it by themselves; a formula says `"digits": 0` or `{turns:0}`. Right: N = 25. Wrong: N = 25.0.
  - Never type a value that the model has: `{m}`, not "2 kg". Never round in a formula. From 1000 on take the larger unit, or `digits: 4` when the fourth figure matters.

## Order of work

1. Pick domain types from Guides below; ask `format` for needed sections/types at once (`.<field>` or `.all` for full detail). Never guess a field.
2. Start from `stem_scaffold` or write `params`, `states`, `vars`, `checks` and `"nodes": {}`; run `check` until physics holds.
3. Add `nodes`, `plots`, `readouts`, `equations`, `story`; inspect with `render` across `view.modes`, moments, and parameter extremes.
4. Iterate with `patch` (always pass `save_to` for files; add `render` to check, save and look in one step). Fix every error and visible warning.
5. Run `prove` (`stem_check` with `prove: true`) and add checks (balance, conservation, limit or known value) for uncovered formulas.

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
