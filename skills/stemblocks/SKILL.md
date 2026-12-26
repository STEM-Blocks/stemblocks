---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

# StemBlocks

A block is one JSON document with a model and a scene. The library solves, draws, animates and checks it. Run the tools in the StemBlocks repository with `pnpm stem <command>`. In a project of your own, install `@stemblocks/core` and `@stemblocks/blocks`, write `npx stemblocks` for `pnpm stem`, and read `node_modules/@stemblocks/blocks/json` for `blocks/json`. Do not run `npx stemblocks` where the package is not installed: npm would look for another one of that name.

## Before you write

Answer these in one line each.

1. What does the student get wrong today? The title states what they will understand: "The deepest sag is not under the load", not "Beam deflection".
2. Which picture shows the law best? For a machine that moves, build the machine. For a plant or a circuit, a clean flat scheme comes first and the solid view second. For a relation between two quantities, a chart in `plots` belongs beside the scene. Never draw axes or a chart out of lines and labels: `axes` draws them in the scene.
3. Which quantity must be visible, and where does it sit on the object?
4. Which law would fail if the model were wrong? That becomes a check.

## Work in this order

1. Choose the node types from the list under "Guides" at the end: a part that exists is better than one made of boxes and cylinders. Read the guide of that field, and no other. Then get all fields you need in one call: `pnpm stem format nodes paint params vars checks box arrow`. `nodes` is what every node takes, `paint` is colour, lines and labels, and `formulas` and `fluids` list the functions. Do not guess a field.
2. Write `params`, `states`, `vars` and `checks` first. Run `pnpm stem check file.json` until the physics holds.
3. Add `nodes`. Look at them: `pnpm stem render file.json -o out.png --t 1.2`. It draws what a reader sees, and lists words that overlap or leave the picture. `--marks` puts numbers on the parts, so you can tell which node is which. `--times 0,0.5,2` draws several moments on one sheet. Look at every view in `view.modes`, and at the first, a middle and the last moment.
4. Read `guides/the-story.md` and `guides/ask-before-you-show.md`. Add `story`, `plots`, `readouts` and `equations`. Render the whole story with `--beats`, or one beat with `--beat <id>`.
5. Change a file with small patches, not by writing it again: `pnpm stem patch file.json edit.json --write -o out.png --times 0,1,2` checks, writes and draws in one step.
6. Run `check` again. It lists all errors at once, also the ones that stand behind others, so repair them together. Fix every error, and every warning that a reader would see. Two of them mean that the block does not do its work yet. `Play changes nothing you can see`: the scene stands still over the whole run with the opening settings, and only charts or numbers go on. Let a part of the scene follow `t` or a state. `This control changes nothing you can see`: scene, charts and texts are the same over the whole range, at every moment and in the beats that show the control. Use it, hide it or take it out.

A close example saves time. Read only the parts you need of it, since a whole block is long: `pnpm stem read blocks/json/collision.json params vars nodes checks`. `blocks/json` has machines (`slider-crank`, `heat-exchanger`), motion over time (`coupled-carts`, `gyroscope`), events (`collision`), diagrams (`mohr-circle`), calculus (`double-integral`), circuits (`rc-circuit`) and plants (`rankine-cycle`, `refrigerator`).

## The model

- Calculate what the picture shows. A shape that is switched on when a limit is passed, such as `"P > limit ? 0.4*sin(pi*u) : 0"`, is a drawing and teaches a wrong idea. Make it a state or a solution of the balance, so that it grows for the right reason (see `blocks/json/euler-column-buckling.json`).
- `states` follow a differential equation: `init` and `rate`. `events` change them at a crossing of zero, for impacts and switches. Give an event a short `label` (or `about`) to place a mark on the time bar that readers can step to with touch or `[` and `]`.
- `time.slow` slows playback briefly around named events and `time.moments`, and shows a quiet note beside the speed. Off by default, so existing runs keep constant speed. Use `"slow": true`, a factor such as `0.2`, or `{ "factor": 0.15, "before": 0.04, "after": 0.18 }` for brief impacts, slips and snaps; set `"slow": false` on `time` or on a single event to switch it off. `time.moments` adds named marks at known times: `[{ "at": "tPeak", "label": "Peak" }]`.
- `equations` link scene parts, plot curves and symbols from their existing dependencies. Group composite terms with `\term{id}{...}` and declare them in `terms` (`expr`, `label`, `unit`, and `nodes` or `series` only where dependencies cannot derive them) to enable "Show numbers" with live values and direction bars. Give `sum` so `check` verifies the terms really add up across all settings. Story beats can highlight a term with `"look": "eq.term"`.
- `vars` are formulas. Order does not matter. `fns` are functions, for shapes and curves, by formula or by a table of points.
- `fields` are values along a line that change with time: `heat`, `wave` or `quantum`. A field `T` is read as `T(x)`. An electron that meets a wall: `"psi": { "kind": "quantum", "over": { "x": ["-far", "far"] }, "n": 800, "c": "hm", "v": "x > 0 && x < w ? V : 0", "start": ["g(x)*cos(k*x)", "g(x)*sin(k*x)"] }`.
- `lists` are numbers worked out once for each setting: `"draw": { "count": 500, "expr": "rand(i)" }`. Read one as `draw[i]`, and add them up with `sum(k, 0, 499, draw[k])`. They may read parameters and other lists, not time. Use them for random draws and long sums.
- `time.duration` may be a formula of parameters. With `"3*T"` the run always shows three periods.
- Give every quantity a `unit`. The checker walks through each formula with them.
- Angles are in radians. For a parameter in degrees write `a*pi/180`.
- A product needs its `*`. A name cannot be `t`, `pi`, `tau`, `none`, `px`, `py` or `pz`.
- `none` leaves a value out: a readout shows nothing, a curve has a gap.
- `sum(i, 0, n - 1, f(i))` and `integral(s, a, b, f(s))` work anywhere. `quantile(x, a, b, density(x), rand(i))` draws at random from a density.
- A list can hold a table of numbers, row by row. `svd_size(A, rows, k)`, `svd_left(A, rows, i, k)` and `svd_right(A, rows, j, k)` take it apart into patterns, the strongest first. Use them for the singular value decomposition, for images and for principal directions, and do not type finished vectors.
- `ln`, `log10`, `exp`, `sinh`, `asin` and the functions below take a plain number. Divide by a reference in the same unit first: `ln(r/r0)`, `exp(-t/tau_c)`, `ln(p/p0)`.
- Special functions: `expint(u)` is E1, the well function W(u) of Theis. `erf`, `erfc`, `gamma_fn`, `bessel_J0` and `bessel_J1` are there too. Do not write them as an integral.
- Helpers for spacing, timing and choices: `pick(k, a, b, ...)` picks by rounded clamped 0-based index (avoid long nested `? :` chains); `even(i, n, a, b)` spaces `n` points from `a` to `b` inclusive; `slot(i, n, a, b)` gives the centre of cell `i` of `n` in `[a, b]`; `unmix(a, b, x)` gives clamped linear progress 0 to 1 (linear partner to `smooth(a, b, x)`); `remap(x, a, b, c, d)` maps `[a, b]` to `[c, d]`; `bounce(x)` is a triangle wave 0 to 1 to 0 over period 2; `pulse(a, b, c, d, x)` rises smoothly over `[a, b]`, holds 1, and falls over `[c, d]`.
- Seeded chance and normal functions: `hash01(i, k)` gives a uniform number strictly between 0 and 1 (never 0 or 1), `rnorm(i, k)` draws from a standard normal distribution, `norm_cdf(z)` is the cumulative probability up to `z`, and `norm_inv(p)` is its inverse (`norm_inv(0.975)` is 1.959964).
- A parameter can count things: `"repeat": { "i": "n" }`.
- `hidden: true` keeps a constant out of the controls. A story can still set it, which is useful to switch a drawing on. A beat that names it in `show` brings its control out, if it has `min` and `max`: do this for a control that only matters in one beat, so that no slider in the open does nothing.

## The scene

- x is right, y is up, z points at the reader.
- Leave out `view.center` and `view.width`. The whole run is measured and framed.
- `"view": { "mini": "top" }` adds a small second picture from the `front`, the `top` or the `side`, with part names and an eye where the large one looks from. Use it in a 3D scene where two angles or depths are easily mixed up, and nowhere else. Look at each side first: `pnpm stem render file.json --view 3d --from top`.
- Put moving parts in a `group` with `at` and `rot`, and place the rest `in` it.
- `material` says what a part is made of. `tone` says what an arrow or a mark means: `force`, `velocity`, `moment`, `field`, `hot` and so on. Copper and `accent` mark what matters, nothing else. `tone` also accepts a state formula such as `"bad[i] ? accent : cold"` or `"pick(k, cold, warn, accent)"` (using built-in or document `tones`), so do not create fake two-colour `maps` just to switch between states.
- `color` with `map` and `range` shows a value on a part. Add `key` to say what the ends mean.
- `cut` opens a part so that the inside shows (see `guides/probes-and-cutaways.md`), `explode` says how far it moves when the reader takes the model apart, `drag` lets a hand change a parameter.
- `"drag": { "tip": true }` on an `arrow` lets the reader take it by its end, to turn and stretch it. The parameters behind `vec` and `len` are found and worked out backwards, one or two of them, each with `min` and `max`. More than two: name them, `"tip": ["F", "a"]`. Use it for the force or velocity that the block is about, where a slider would say less. If the arrow follows from a state, the run starts again from the new value.
- Build circuits from `wire`, `resistor`, `capacitor`, `inductor`, `source`, `switch`, `lamp` and `ground`. They are solid parts in 3D and IEC symbols in 2D. `flow` moves charge by the distance `moved`: give it the integral of the current, and it reverses by itself. End its path at the plates of a capacitor.
- Build plants from machines and pipes, see `guides/plants-and-cycles.md`.
- The same few nodes twice? Make a part of your own (see `guides/parts-and-styles-of-your-own.md`). For equal copies in a row or a ring use `repeat`.
- A place (`at`, `from`, `to`, a point of a line) can be another node or its port: `"pump.out"`, `"beam.from"`. It then follows that node, and you calculate no coordinates.
- `"only": "2d"` or `"only": "3d"` keeps a node to one of the two looks, such as a board that a drawing does not need.
- The 2D view is a drawing, not the solid seen from the front. Every element has a look for it: the usual symbol where there is one, else an even colour and an edge. A `spring` is a zigzag and a `damper` a pot with a plate. Lengths and places stay those of the model. More than 20 copies of a box or an extrude count as tiles and get no edge. `"outline": false` leaves the edge out where several shapes of one colour make one thing.
- An outline carried along a path is a `sweep`: beams that bend, ducts, rails.
- A label that names a part belongs beside it, with a thin `line` to it. Words that cover each other are reported.
- Say in `about` what a part is and what it does here. Readers see it when they click the part, and assistants read it.

## The picture

A block can pass every check and still teach nothing. Judge the picture as strictly as the numbers.

- Hide the text in your mind. Can a beginner still name the parts, see which way things go, and find what this beat is about? If not, change the picture and not the text.
- Keep one layout for the whole story. Each beat has one highlighted process and one main quantity.
- Names and values stand at the thing they belong to. Everything second goes to `readouts` or the text. More than about eight labels at once is too many.
- The legend under the picture gives arrows and machines a name and a value by itself. Give an arrow a `label` or an `about` that starts with its short name. `"legend": "none"` on a node leaves out an axis or a helper, `"legend": { "value": "omega", "label": "Spin" }` adds a row for any other part. In a beat only the rows of what is in the picture at some moment of it stand there, and of what its controls bring.
- Arrows that `repeat` share one row: their common value, or `≤` and the largest one.
- The name of an arrow stands past the tip and steps aside from lines and words. `"labelAt": "middle"` or `"tail"` and `"side": "left"` put it where you want it.
- `ui` places controls, legend, trials, values and plots. `"ui": { "legend": "over" }` floats the legend where the scene is empty over the whole run, or puts it below a scene that is full. `"at": "top-right"` fixes the corner. `"ui": { "trials": "none" }` hides the folded Trials panel. Every block has buttons for the full screen and for a small floating picture; `"ui": { "scene": { "full": false, "float": false } }` leaves them out. Leave `ui` out unless the user asks.
- `log` optionally chooses the columns of the folded **Trials** table (up to 12 reader-saved rows, with numbered dots on parameter-axis plots and pale curves on time plots): `"log": ["d", "lossB", "lossJ"]` or `{ "expr": "...", "label": "...", "unit": "..." }`. Leave `log` out to log differing parameters and readouts automatically (constant parameters move to a "Same in all" line above the table).
- Readers can have values shown in other units (km/h for m/s, bar for kPa, °F for °C) and see what a unit is made of. It works without JSON. `"units": { "kPa": ["bar"], "deg": [] }` gives a list of your own or none, and `"ui": { "units": "none" }` leaves the panel out. Write temperatures in `degC` and differences between two temperatures in `K`, and take numbers in texts from the model (`{v}`), or they cannot follow.
- `view.scale` (`{ "unit": "m", "per": 1, "plane": "xy", "at": 0 }`) offers a stowed **ruler** and **protractor** in the scene. Set it only when both axes of the plane are true to scale; without it, measuring tools are not offered.
- A colour keeps its meaning for the whole block: hot, cold, force. `accent` marks the one thing to follow.
- Show the same moment in the scene and in the chart, so that the eye can go from one to the other.
- Render the story for a phone as well: `--beats --phone`. Many students read there.

### Places you do not type

Type coordinates where they mean something: a distance, an angle, a path. For the rest let the scene place things.

```json
"nodes": {
  "cups": { "type": "group", "layout": "row", "wrap": true },
  "a": { "type": "cylinder", "in": "cups", "r": "r", "h": 1, "material": "steel", "label": "Steel" },
  "b": { "type": "cylinder", "in": "cups", "r": 0.4, "h": 1.4, "material": "copper", "label": "Copper" },
  "sum": { "type": "sphere", "r": 0.2, "tone": "accent", "at": { "right": "cups" } },
  "name": { "type": "label", "text": "Two cups", "at": { "above": "cups" } }
}
```

- `"layout": "row"`, `"column"` or `"grid"` on a `group` places everything in it that has no `at`, in the order of the document. Real sizes count, words included. `gap` is in units of the scene, `align` lines up the shapes, and `columns` is for a grid. Groups can be in groups.
- `"wrap": true` breaks a line where that gives a larger picture. Use it for two things side by side that both carry names, because on a phone names take a lot of room. The row above can be a column on a phone, and the picture gets a square there. `"view": { "phone": 0.8 }` sets another shape for phones.
- `"at": { "right": "pump" }` puts a node beside another one, also `left`, `above` and `below`, with `gap`, `align` and `shift`. Two of them take x from one node and y from the other.
- Nothing moves while the block plays. A row keeps room for all settings, so it never moves. A node beside another one follows when a setting makes that one grow. `room` changes this: `"all"` for every setting, `"run"` for the settings of now.
- Parts that are joined by lines and have no `at` find a place by themselves: machines with pipes, gates and blocks with signals, resistors and sources with wires. See the guides of these parts.
- A typed `at` always wins, and that node takes no part in the row.

## Edit a block

Edits are JSON Merge Patches: send only what changes. `null` deletes.

```json
{
  "params": { "k": { "value": 300 } },
  "nodes": { "damper": null },
  "story": { "start": { "say": "A new text." }, "extra": { "title": "One more", "say": "Added at the end." } },
  "checks": { "0": { "tol": 0.01 } }
}
```

- Story beats go by `id`. Other lists of objects go by position: `"0"` is the first, and the next free number adds one.
- A list that you send as a list replaces the old one. So send all points of a `points` list.
- `pnpm stem patch file.json edit.json` tells whether the result passes. `--write` keeps it.
- On a page, `stem_patch` does the same. Read the document first with `stem_read`.

## Answer a question about a block

- Take every number from the model: `pnpm stem compute file.json "m*v^2/2" --t 1.2 --set k=300`, or `stem_compute` on a page. `--over k:100:500:8` gives a table.
- Point at what you talk about: `[words](stem:block-id?t=2.4&k=300&sel=part&view=2d)`. `beat=<id>` opens a step of the story.
- "What happens if" is a change of a parameter. Show it with `stem_control`, and do not only describe it. `"pin": {}` in the same call keeps the setting of before beside it, and `stem_read` then gives the values of both.

## Properties, constants and units

Look up each property and constant. Never type it from memory.

- Constants by symbol, several at once: `pnpm stem data "g, R, k_B, c, epsilon_0"`, or `stem_data` with that query. It gives hidden parameters. Merge them into `params`. Case matters: `g` is not `G`. `pnpm stem data constant` lists all.
- A conversion: `pnpm stem data 100 psi in kPa`. Formulas also know `psi`, `ft`, `lbf`, `Btu`, `hp`, `mmHg`, `M` and more (`pnpm stem data unit`), so you can keep the unit of the problem.
- Search with `pnpm stem data copper conductivity`, or `stem_data` with that query. Read a record by its id: `pnpm stem data gas/air --kelvin 300`. Check its condition.
- One value: add `--property mu --as air_mu`. It gives a hidden parameter. Merge it into `params` and keep its `about`.
- A temperature that the reader changes: `--property mu --curve T --as air_mu` gives a function. Merge it into `fns` and call `air_mu(temp)`. Keep the slider inside the range of the table, or the check fails.
- `--into file.json --write` merges either one and checks the block.

## Guides

Each field of study has a guide of one or two pages. Read the one you need, and only that one.

- Node types for every scene, explained above and by `format`: group, box, sphere, cylinder, lathe, extrude, sweep, tube, surface, arrow, spring, damper, flow, line, trail, stream, angle, dimension, label
- [Charts](guides/charts.md)
- [Parts and styles of your own](guides/parts-and-styles-of-your-own.md)
- [Everyday parts](guides/everyday-parts.md): bucket, wheel, particles, piston, jet, bars, bulb, person, vehicle
- [Plants and cycles](guides/plants-and-cycles.md): pump, compressor, turbine, boiler, evaporator, condenser, valve, tank, pipe, tracer
- [Structures and statics](guides/structures-and-statics.md): joint, support, member, load, cable, pulley, slopeBlock, diagram
- [Graphs and memory](guides/graphs-and-memory.md): vertex, edge, token, array, grid
- [Queues and schedules](guides/queues-and-schedules.md): queue, schedule
- [Chance and statistics](guides/chance-and-statistics.md): springFit, crowd, pile
- [Many runs at once](guides/many-runs-at-once.md)
- [Compartments, body and reactors](guides/compartments-body-and-reactors.md): compartment, exchange, membrane, vessel, heart, reactor
- [Process units](guides/process-units.md): tubeReactor, distillation, absorber, flash, mixer, divider, membraneUnit, crystalliser, filter, shares, splitter
- [Laboratory](guides/laboratory.md): glassware, burette, pipette, burner, balance, liebig, gasSyringe, electrocell
- [Living cells](guides/living-cells.md): livingCell, ions, neuron, blood
- [Electronics, logic and control](guides/electronics-logic-and-control.md): wire, diode, led, ammeter, voltmeter, transistor, opamp, transformer, gate, transfer, sum, takeoff, terminal, signal, resistor, capacitor, inductor, source, switch, lamp, ground
- [Earth, sea and reservoirs](guides/earth-sea-and-reservoirs.md): stratum, water, well, piezometer, slices, hull, orbit, seepage
- [Sand and soil as grains](guides/sand-and-soil-as-grains.md): grains
- [Chemistry and materials](guides/chemistry-and-materials.md): atom, bond, molecule, shells, crystal
- [Optics](guides/optics.md): object, lens, mirror, prism, slab, aperture, screen, polarizer, fibre, eye, camera, ray, wavefront, polarization
- [Maps of fields](guides/maps-of-fields.md): fieldmap, vectors, streamlines
- [Probes and cutaways](guides/probes-and-cutaways.md): probe
- [A zoom lens](guides/a-zoom-lens.md)
- [Marks of motion and forces](guides/marks-of-motion-and-forces.md): ghosts, mark, projection, fbd
- [Axes, points and phasors](guides/axes-points-and-phasors.md): axes, point, phasor
- [The story](guides/the-story.md)
- [Ask before you show](guides/ask-before-you-show.md)
- [Let the reader draw or point](guides/let-the-reader-draw-or-point.md)
