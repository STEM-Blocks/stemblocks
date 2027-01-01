---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

> You are using StemBlocks through its MCP server. Use the MCP tools instead of `pnpm stem`:
> `format`/`guides/<x>.md` -> `stem_guide`; `read` -> `stem_read`; `check`/`prove` -> `stem_check`; `render` -> `stem_render`; `compute` -> `stem_compute`; `describe` -> `stem_describe`; `data` -> `stem_data`; `blocks/json/<id>` -> `stem_blocks`; `patch` -> `stem_patch`.

# StemBlocks

A block is one JSON document (model + scene). Use `pnpm stem <command>` in this repo (or `npx stemblocks`).

## Before you write

Plan in one line each: reader (age, what they know, what they get wrong), the decisive moment or setting, mechanism (`title` names it, never a question), best picture (3D body/machine on a `ground` or stand; flat `axes` for pure graphs), visible quantity, `check`, `data`.

## Order of work

1. **Look up once:** Pick domain types from Guides below; call `format` (`stem_guide`) once for all needed sections and node types, with `"nodes"` and `"paint"` (do not ask for `"skill"` again). Never guess a field; only use paint fields listed on the node type. Optionally read one close block with `only: ["nodes", "view", "plots"]`.
2. **Start clean:** Use `stem_scaffold` (`ode-2d`, `ode-3d`, `graph`, `vectors-3d`, `circuit`, `pde-1d`, `statics`, `optics`, `granular`) or write `params`, `states`/`vars`, `checks` and `"nodes": {}`; run `check` until physics holds.
3. **Build scene and plots:** Add `nodes`, `plots`, `readouts`, `equations`. Iterate with `patch` (always pass `save_to` for files; add `render` to check, save and look in one step).
4. **Write the lesson:** Always add a `story`, as below. Sliders alone teach nobody.
5. **Inspect the pictures:** Run `render` with `review: true` (shows start, middle, end and the ends of the controls on one sheet), and once with `beats: true`. Fix every error, every warning (its hint says what to write; "passes" with a warning left is not finished), and any oversized, tiny, hidden or crowded part.
6. **Prove and check the task's list:** Run `prove` (`stem_check` with `prove: true`) and add checks for uncovered formulas. Before finishing, re-read the task and verify:
   - Every control name, range, step and start value matches the task.
   - Every requested object and **every member of a set** is drawn (use `repeat`, not only the first and last).
   - Every visible mark, dot, dashed line or colour is explained in its label or legend.
   - Static models omit `time` (never add a dummy moving arrow; only if playback is required, move one small named point along a curve with `"show": "t > 0"`).

## The lesson

For starts worth comparing, give 2–6 top-level `cases`, each like `{"id":"one","label":"Shape one","set":{"a2":"a1*ratio1"},"watch":"Watch the ends rise together."}`.
Each press reads the current settings once and restarts the run. See [the story](guides/the-story.md) for formulas in cases and beats.

The block must work for a student alone and for a teacher in front of a class. `about` is two or three short sentences: what this is, each technical word in plain words, and what to try first. It does not give away the answer to the question below.

Write `learn` FIRST, from the task, and then the story with one beat for each entry. `learn` has two to five entries: `idea` is one sentence that the reader can say afterwards, `because` is how the cause leads to it (what acts on what, and why that gives the result), `beat` is the step in which it is SEEN. Both take live values and maths. The page lists them after the last beat as "In short".

The `story` has four to six beats, each one idea, `say` at most three short sentences:

1. **Look:** the start settings, a short beat. Let it run (`until` after `at`) when the words say what moves. Name the main part and what to watch.
2. **Predict:** `ask` about what people get wrong, then run to the decisive moment.
3. **Why:** the cause in steps ("... so ..., and therefore ..."), with the one chart or equation in `show` and `focus` on the part. Stop (`until`) at the moment that decides, not at the end of the run. Give the physical reason; "because of drag" alone is none.
4. **Compare:** change one parameter in `set`, keep the other case in `pin`, and say what differs. The pale one is always the case in `pin`. When many solid parts change, such as discs or bars, the case stands beside it as a second picture with its own name (`"beside": true` asks for it). Then call it by that name, not "pale".
5. **Rule:** the formula or rule, the meaning of each symbol in it, and why each quantity pushes the result that way. Then one thing to find out with a slider in `show`, and last the answer to look for.

```json
"learn": [
  { "idea": "A heavier cart swings more slowly.", "because": "The springs push as hard as before, so a larger mass gains speed more slowly and each swing takes longer.", "beat": "why" },
  { "idea": "Four times the mass doubles the period.", "because": "The same energy moves four times the mass, so the cart covers the same path at half the speed.", "beat": "guess" }
],
"story": [
  { "id": "look", "title": "A cart between two springs", "at": 0, "until": 4, "set": { "m": 1 }, "show": [], "say": "The [cart](cart) is pulled aside and held. Watch how long one swing takes." },
  { "id": "guess", "title": "A heavy cart swings more slowly", "at": 0, "until": 4, "set": { "m": 4 },
    "ask": { "question": "The cart gets four times as heavy. How long does a swing take now?", "set": { "m": 1 }, "options": [
      { "text": "Four times as long", "reply": "More mass does slow it, but the period grows only with the root of the mass." },
      { "text": "Twice as long", "right": true, "reply": "The root of four is two." } ] },
    "say": "One swing now takes {T}.", "show": ["x"] },
  { "id": "why", "title": "The same push, more to move", "at": 0, "until": 1, "set": { "m": 4 }, "focus": ["cart", "spring"], "show": ["period"], "say": "The springs push as before. So the heavy cart gains speed more slowly, and therefore each swing takes longer." },
  { "id": "compare", "title": "Light and heavy together", "at": 0, "until": 4, "set": { "m": 4 }, "pin": { "set": { "m": 1 }, "label": "Light cart" }, "show": ["x"], "say": "The pale cart is the light one. It makes two swings in the time of one." },
  { "id": "rule", "title": "Mass slows, stiffness speeds up", "at": 0, "until": 4, "set": { "m": 1 }, "show": ["k", "period"], "say": "$T = 2\\pi\\sqrt{m/k}$. Here $m$ is the mass and $k$ the stiffness: a stiffer spring pulls harder, so the swing is shorter. Try four times the stiffness: the period halves." }
]
```

- Set every parameter that a beat relies on. In `ask.set` put the values from before the change. Only the answer may use numbers of the result.
- Make the decisive moment visible in the scene itself: a marker at the top of a flight, a line at the height that stays, the special setting as a named mark on the chart, the size of an area written on it, a right angle drawn.
- Name one of many. Of discs, slices, layers or parts, pick out a single one in a strong colour, with its own dimensions and its value, and let the sum grow beside it. On a node with one `repeat`, `"pick": { "i": "k", "label": "disc {k + 1}" }` draws copy `k`, counted from 0, in a strong colour with its name, and leaves the others quiet. Of a mixture, offer each pure part as a case, and draw the parts beside the sum.
- A control must change the scene, not only a number. Draw in real units with a fixed scale, or write on the scene what is scaled.
- Let a change happen slowly enough to follow: cut, move and count one part after the other over 1 to 2 s each, never in one jump.
- When a beat goes to another setting or time, its words say so first ("Now with 5 kg").
- When the model has distinct modes, regimes or shapes, give each a button in `cases`. Give every quantity in an equation a `tex`.
- Write for the reader of the task. A university student gets the equation that is solved, the named effect and the size of it; a child gets fractions as $\frac{3}{6}$ and no formula. A child gets no letters for numbers, no symbols and no units that it has not met: then give `label`s without `tex`, and say "parts", not "denominator", before the word is explained.
- Time ends where the event ends. Let `duration` follow the run, or hold the last state and say so, so that no chart goes on after the thing has landed.
- Hold back a readout or curve-key result with `show` (such as `"show": "t >= 8"`) until its moment arrives, so the answer is not given away before the steps reach it.

## What the reader must see

- Draw an `arrow` for every vector the task names (also one that lies along a rod) and every force on a body, with its symbol as `label` ("W", "T", "v") and a tone of its own.
- Clip what leaves the picture (`"shownY": "y < 0 ? none : y"` for a landed ball; numbers go on). Keep moving bodies at least 14 px wide and arrows on a body 4 or more times its radius long, and scale body `r` and arrow `len` with a scene-size formula when slider ranges vary widely, so nothing shrinks to a dot or blows up at the low end. Hide fixed-length arrows with `show` while 0.
- Compared items share origin and scale (`at` is body centre, never lifted by radius).
- Start each path or body's `about` with its name for the legend. Reserve scene `label` for names the reader needs; never label helpers. Number a family alike ("Mode 1", "Mode 2"): it shares one row.
- Draw physical lengths in real units on a fixed scale (never normalised to $x/L_e$ or $y/H$) so moving a slider visibly changes the scene, not only readouts. Keep repeated arrow profiles shorter than the gap to the next profile. Keep flat 2D scenes full (short labels close to shapes; use `"size": 2` and `$\frac{{a}}{{b}}$` on `label` for large classroom equations with real fraction bars).
- Graph/function task: the graph itself is the scene (`axes` + `line` with `curve`, `repeat` for families); `plots` stand small beside it and formulas go to `equations`. Omit `view.aspect` and axes `size`: x and y get a scale of their own. Ranges follow the parameters, not the largest slider value: `"x": [0, "1.1*reach"]`. What stands in values of other axes says `"on": "<axes>"`. In `stems`/`bars` with `now`, return `none` (not `0`) when excluded. Show the whole result at `t = 0`.
- x right, y up in the picture. Only when the task gives three coordinates with z up: set `"view": { "up": "z" }` and write every position, vector and `axes` as `[x, y, z]` (no swapped coordinates, no `up: "z"` on `axes` alone, no swapped axis names).
- Syntax: `"readouts":["u",{"expr":"2*u","label":"Double"}]`; plot `"points":{"p":{"x":"a","y":"b"}}`; plain numbers in check `with`; divide `t` by a hidden duration param (`unit: "s"`) before using it as a fraction; write `{u}` alone (it includes its unit).
- Significant figures (`check` enforces): 3 figures by default (leave `digits` out); whole counts use `digits: 0` or `{n:0}`; never type model values (`{m}`, not `"2 kg"`); never round in formulas; use a larger unit from 1000 on.

## The model

- `states` (ODE `init`/`rate`), `events`, `vars` (any order), `fns` (functions/tables), `lists`, `fields` (1D PDE). Give every quantity a `unit` (`"1"` for visible ratios). Radians, `*` for products, `^` for powers; `hidden: true` hides constants.
- Omit `view.mode`/`view.modes`: physical scenes open in 3D with a 2D toggle, pure graphs stay 2D. Omit `view.center`/`view.width` (auto-fit); use `view.mini` only when 3D depth is easily confused.
- `group` moves children (`"in": "<group>"`, never `"children"`). `cylinder` uses `from`/`to` or `at`+`h`+`axis`, not both.
- Give bodies a `material` (`steel`, `copper`, `brass`, `wood`, `concrete`, `glass`, `graphite`) on a `ground` slab, base or `support`. Prefer rich parts (`ground`, `spring`, `damper`, `wheel`, `piston`, `bucket`, `joint`, `support`, `member`, `extrude`, `lathe`, `cut`) over bare boxes/rods. `tone` = meaning; `color`+`map`+`range`+`key` = field; `"legend": "none"` hides helpers. Omit `ui`.
- Integrate motion as `states` from forces; a closed form only for a case you can prove. When bodies are joined, take `sum F = M a` and `sum M = I alpha` about the centre of mass of ALL of them, not of one. Then add a check that does not reuse your own formulas: kinetic plus potential energy stays constant without damping.
- Take prose numbers from `compute` (`{name}` in text), constants/properties from `data`.

## Guides (ask by topic; call without topics for all node types)

- Core: guides/formulas.md, guides/charts.md, guides/parts-and-styles-of-your-own.md, guides/many-runs-at-once.md, guides/a-zoom-lens.md, guides/the-story.md, guides/ask-before-you-show.md, guides/let-the-reader-draw-or-point.md
- Mechanics/fields: guides/everyday-parts.md, guides/structures-and-statics.md, guides/marks-of-motion-and-forces.md, guides/axes-points-and-phasors.md, guides/maps-of-fields.md, guides/probes-and-cutaways.md, guides/sand-and-soil-as-grains.md
- Engineering/science: guides/plants-and-cycles.md, guides/process-units.md, guides/laboratory.md, guides/electronics-logic-and-control.md, guides/optics.md, guides/chemistry-and-materials.md, guides/earth-sea-and-reservoirs.md
- Life/discrete: guides/compartments-body-and-reactors.md, guides/living-cells.md, guides/graphs-and-memory.md, guides/queues-and-schedules.md, guides/chance-and-statistics.md
