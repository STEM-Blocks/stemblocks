---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

> You are using StemBlocks through its MCP server. Where this text says `pnpm stem <command>`, use the tool instead. No repository is needed.
>
> | In the text | Here |
> | --- | --- |
> | `format`, `format nodes box` | `stem_guide`, `stem_guide` with `topics: ["nodes", "box"]` |
> | `guides/optics.md` | `stem_guide` with `topics: ["optics"]` |
> | `read file.json params nodes` | `stem_read` with `path` and `only: ["params", "nodes"]`. For a bundled block give `block` |
> | `check file.json` | `stem_check` |
> | `prove file.json` | `stem_check` does it by itself for a few seconds. `prove: true` tries every formula |
> | `render file.json --t 1.2 --beats --marks` | `stem_render` with `t`, `beats`, `marks` and so on |
> | `compute file.json "x" --over k:1:5:8` | `stem_compute` with `exprs` and `over` |
> | `describe file.json` | `stem_describe` |
> | `data copper conductivity` | `stem_data` with `query` |
> | a file in `blocks/json` | `stem_blocks` with its `id` |
> | `patch file.json edit.json --write` | `stem_patch` with `patch` and `save_to` |
>
> `stem_control` exists only on a web page with a block. DESIGN.md is in the repository.

# StemBlocks

A block is one JSON document (model + scene). Use `pnpm stem <command>` in this repo (or `npx stemblocks` where `@sulur/stemblocks` is installed).

## Before you write

Answer in one line each:
1. Which mechanism confuses the student, and what do they get wrong about it? The `title` names the mechanism in plain words ("How a capacitor charges"), never a question or a teaser: people come for the mechanism, so the name must say what is explained. Questions belong in `ask`. The `about` first says how the thing works, then what is on the screen.
2. Best picture: build moving machines; lead with flat schemes for plants/circuits; put relations in `plots` (never hand-draw charts: use `axes` in scenes).
3. Which quantity must be visible, and where on the object?
4. Which law would fail if the model were wrong? That becomes a `check`.
5. Which formulas and values do you need, and where does each come from? Derive a formula from a law, or name its source and range in `about` when it is empirical. Take values from `pnpm stem data`.

## Work in this order

1. Pick domain node types from "Guides" below instead of raw boxes/cylinders; read only the relevant guide. Fetch all needed fields at once: `pnpm stem format nodes paint params vars checks box arrow`. Never guess a field.
2. Start from `stem_scaffold` or write `params`, `states`, `vars`, `checks` first; run `pnpm stem check file.json` until physics holds.
3. Add `nodes` and inspect: `pnpm stem render file.json -o out.png --t 1.2` (`--marks`, `--times 0,0.5,2`). Check every `view.modes` and start/middle/end moments.
4. Read `guides/the-story.md` and `guides/ask-before-you-show.md`. Add `story`, `plots`, `readouts`, `equations`. Render with `--beats` or `--beat <id>`.
5. Iterate with patches: `pnpm stem patch file.json edit.json --write -o out.png --times 0,1,2` checks, saves and renders in one step.
6. Re-run `check` (lists all errors at once). Fix every error and warning: `Play changes nothing you can see` (make a scene part follow `t`/state) and `This control changes nothing you can see` (use, hide, or remove the slider).

7. Run `pnpm stem prove file.json`: it makes each formula 10 % wrong and names those that no check notices. Add a check for each: a balance, a conserved quantity, a known limit, or a published value. A check that repeats the formula proves nothing.

Read only needed sections of examples (`pnpm stem read blocks/json/collision.json params vars nodes checks`): `slider-crank`, `heat-exchanger`, `coupled-carts`, `gyroscope`, `collision`, `mohr-circle`, `double-integral`, `rc-circuit`, `rankine-cycle`, `refrigerator`.

## The model

- Compute what the picture shows, never fake threshold shapes with `? :` when a state or balance equation produces them (`blocks/json/euler-column-buckling.json`).
- `states` integrate ODEs (`init`, `rate`); `events` switch at zero crossings (`label`/`about` marks the time bar). `vars` are formulas (any order); `fns` are functions or tables; `lists` run once per setting; `fields` solve 1D PDEs (`heat`, `wave`, `quantum`).
- `equations` link scene parts, plot curves and symbols. Wrap composite terms in `\term{id}{...}` and declare `terms` (`expr`, `label`, `unit`, optional `nodes`/`series`) plus `sum` so `check` verifies the identity and enables live "Show numbers" bars (`"look": "eq.term"` highlights in a beat).
- Give every quantity a `unit`, and `"1"` to a pure number that a reader sees (a ratio, an efficiency, a Reynolds number): without one its formula is not proved. Angles are radians (`a*pi/180`). Products need `*`; powers use `^`.
- `hidden: true` hides a constant; a beat naming it in `show` reveals its slider (with `min`/`max`). Parameters can drive `"repeat": { "i": "n" }`.
- For binders (`sum`, `integral`, `quantile`), SVD, special/chance/spacing functions, `fields`, `time.slow`/`time.moments` and fluids, read [Formulas and functions](guides/formulas.md).

## The scene & picture

- Axes: x right, y up, z toward reader. Omit `view.center`/`view.width` for auto-framing. Use `"view": { "mini": "top" }` (`front`/`top`/`side`) only when 3D depth/angles are easily confused.
- Put moving assemblies in a `group` (`at`, `rot`, children `in` it). Reuse sub-assemblies via `parts` (`guides/parts-and-styles-of-your-own.md`) or `repeat`.
- `material` sets look; `tone` sets semantic colour (`force`, `velocity`, `hot`, `cold`, `accent`; reserve copper/`accent` for the focal quantity; accepts state formulas like `"pick(k, cold, warn, accent)"`). `color` + `map` + `range` + `key` maps continuous values.
- `cut` opens interiors (`guides/probes-and-cutaways.md`); `explode` separates parts; `drag` adjusts parameters (`"drag": { "tip": true }` on an `arrow` solves 1–2 parameters backwards).
- Places (`at`, `from`, `to`) can name nodes/ports (`"pump.out"`, `"beam.from"`). Use `"only": "2d"` or `"3d"` for view-specific helpers. Every element has a 2D drawing look (`outline: false` merges same-colour shapes). Use `sweep` for extruded paths, thin `line` callouts for labels, and `about` on meaningful parts.
- Judge the picture without text: keep one layout across the story and ≤ ~8 visible labels. Legend auto-lists arrows/machines (`"legend": "none"` hides helpers; never repeat an arrow's variable in top-level `legend[]` or it appears twice; `labelAt`/`side` moves arrow labels). Omit `ui` unless asked; `log` picks the columns in the table of saved runs; `units` sets unit-switcher options (`degC` for temps, `K` for differences, `{v}` in prose); `view.scale` enables ruler/protractor when true to scale. Check mobile with `--beats --phone`.
- **Auto-layout**: type coordinates only where geometry matters. Use `"layout": "row" | "column" | "grid"` (with `gap`, `align`, `columns`, `wrap: true`) on a `group`, or `"at": { "right" | "left" | "above" | "below": "node" }`. Connected circuits/plants/signals auto-place when `at` is omitted.

## Edit, compute & data

- **Patch**: JSON Merge Patch (`null` deletes; `story` by `id`, other lists by `"0"`, arrays replace). Use `pnpm stem patch file.json edit.json --write` or `stem_patch`.
- **Compute**: Take all numbers from `pnpm stem compute file.json "m*v^2/2" --t 1.2 --set k=300` (`--over k:100:500:8`) or `stem_compute`. Link states: `[words](stem:block-id?t=2.4&k=300&sel=part&view=2d)`. Show "what if" via `stem_control` with `"pin": {}`.
- **Data**: Never type constants/properties from memory. Use `pnpm stem data "g, R, k_B, c, epsilon_0"`, `pnpm stem data 100 psi in kPa`, `pnpm stem data copper conductivity`, or `pnpm stem data gas/air --kelvin 300 --property mu --as air_mu` (`--curve T`, `--into file.json --write`).

## Guides

Read only the guide(s) your block needs:

- Core (`format`): `group`, `box`, `sphere`, `cylinder`, `lathe`, `extrude`, `sweep`, `tube`, `surface`, `arrow`, `spring`, `damper`, `flow`, `line`, `trail`, `stream`, `angle`, `dimension`, `label`
- [Formulas and functions](guides/formulas.md) · [Charts](guides/charts.md) · [Parts and styles](guides/parts-and-styles-of-your-own.md) · [Many runs at once](guides/many-runs-at-once.md) · [Zoom lens](guides/a-zoom-lens.md)
- [The story](guides/the-story.md) · [Ask before you show](guides/ask-before-you-show.md) · [Let the reader draw or point](guides/let-the-reader-draw-or-point.md)
- [Everyday parts](guides/everyday-parts.md): bucket, wheel, particles, piston, jet, bars, bulb, person, vehicle
- [Plants and cycles](guides/plants-and-cycles.md): pump, compressor, turbine, boiler, evaporator, condenser, valve, tank, pipe, tracer
- [Structures and statics](guides/structures-and-statics.md): joint, support, member, load, cable, pulley, slopeBlock, diagram
- [Graphs and memory](guides/graphs-and-memory.md): vertex, edge, token, array, grid
- [Queues and schedules](guides/queues-and-schedules.md): queue, schedule
- [Chance and statistics](guides/chance-and-statistics.md): springFit, crowd, pile
- [Compartments, body and reactors](guides/compartments-body-and-reactors.md): compartment, exchange, membrane, vessel, heart, reactor
- [Process units](guides/process-units.md): tubeReactor, distillation, absorber, flash, mixer, divider, membraneUnit, crystalliser, filter, shares
- [Laboratory](guides/laboratory.md): glassware, burette, pipette, burner, balance, liebig, gasSyringe, electrocell
- [Living cells](guides/living-cells.md): livingCell, ions, neuron, blood
- [Electronics, logic and control](guides/electronics-logic-and-control.md): wire, diode, led, ammeter, voltmeter, transistor, opamp, transformer, gate, transfer, sum, takeoff, terminal, signal, resistor, capacitor, inductor, source, switch, lamp, ground
- [Earth, sea and reservoirs](guides/earth-sea-and-reservoirs.md): stratum, water, well, piezometer, slices, hull, orbit, seepage
- [Sand and soil as grains](guides/sand-and-soil-as-grains.md): grains
- [Chemistry and materials](guides/chemistry-and-materials.md): atom, bond, molecule, shells, crystal
- [Optics](guides/optics.md): object, lens, mirror, prism, slab, aperture, screen, polarizer, splitter, fibre, eye, camera, ray, wavefront, polarization
- [Maps of fields](guides/maps-of-fields.md): fieldmap, vectors, streamlines
- [Probes and cutaways](guides/probes-and-cutaways.md): probe
- [Marks of motion and forces](guides/marks-of-motion-and-forces.md): ghosts, mark, projection, fbd
- [Axes, points and phasors](guides/axes-points-and-phasors.md): axes, point, phasor
