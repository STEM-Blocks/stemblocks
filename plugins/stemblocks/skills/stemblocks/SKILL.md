---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

> You are using StemBlocks through its MCP server. Use the MCP tools instead of `pnpm stem`:
> `format`/`guides/<x>.md` -> `stem_guide`; `read` -> `stem_read`; `check`/`prove` -> `stem_check`; `render` -> `stem_render`; `compute` -> `stem_compute`; `describe` -> `stem_describe`; `data` -> `stem_data`; `blocks/json/<id>` -> `stem_blocks`; `patch` -> `stem_patch`; the plan -> `stem_plan`, then `stem_scaffold`.

# StemBlocks

A block is one JSON document: a model and its scene. Use `pnpm stem <command>` in this repo (or `npx stemblocks`).
Work in stages, one call each, and look at the result of each. Never write the whole document at once.

## Before you write: the plan

Write down, or send to `stem_plan`:

- **Reader:** what they know, what they get wrong today, which words and symbols are new to them.
- **Ideas:** two to four sentences that they can say afterwards, each with its cause: what acts on what, and why that gives the result.
- **What is SEEN for each idea:** which part, doing what, from what to what. "The ring of arrows gets shorter at both walls", not "the flow is shown". An idea that only the words tell is not taught.
- **Everything that the task asks for,** with the part, control or idea that answers it. Names, ranges and start values as given.

The answer has the fields and the ready pieces that you need. Take a piece, then change its names, numbers and formulas. `stem_scaffold` turns the plan into the file.

## The stages

1. **Model:** `vars`, `states`, `time`, `checks`, without nodes. Run `check` until the science holds.
2. **Scene for the first idea:** only its nodes. `patch` with `render` checks, saves and draws in one step.
3. **Each further idea** in the same way, one patch for each.
4. **Story:** the words of each beat, then look with `beats: true`.
5. **Review:** `review` (`stem_review`) shows each beat at its start and end, with what was measured in the picture. Compare these facts with the words, answer for every beat what you saw and what is missing, and repair it in the scene and not in the text:
   - Do words and picture agree: up or down, left or right, larger or smaller, both sides or one?
   - Is a shape whole: both halves of a profile, the finished solid, the gaps between parts that were cut?
   - Is everything that the task asks for there, and every member of a set?
   Look once at the ends of the controls too (`render` with `review: true`). Then `check` with `prove`: add a check for each formula that none covers.

"It passes" means that nothing is broken. It does not mean that it is finished. When two hints contradict each other, leave the setting out and look at the picture.

## The model

- Motion comes from forces, as `states` with `init` and `rate`. Take a closed form only for a case that you can prove.
- At least one check must not reuse your own formulas: energy or mass that stays, a limit that is known, an exact solution.
- Give every quantity a `unit`. Angles are in radians. Divide `t` by a hidden parameter with the unit s before you use it as a fraction. `hidden: true` is for constants.
- The run ends where the event ends: `duration` can be a formula. Without a change over time, leave `time` out.
- Joined bodies: `sum F = M a` and `sum M = I alpha` about the centre of mass of all of them.
- Constants and properties come from `data`, numbers in an answer from `compute`.

## The scene

- x is right and y is up. With z up in the task: `"view": { "up": "z" }`, and every place as `[x, y, z]`.
- Draw the real thing on a `ground`, a base or a `support`, with a `material`. Only for a graph or a function is the graph itself the scene: `axes` with `line` on it.
- Draw in real lengths on one scale, so that a control changes the scene and not only a number. A movement too small to see is drawn larger, and a label says how many times.
- A moving thing leaves its trace: `trail` for a path, a `surface` up to the running angle for a sweep. A level or a place of rest is a dashed line with its name.
- Many equal parts are one node with `repeat`. `pick` draws one of them strongly, with its name. Parts that are cut need gaps.
- Every vector of the task is an `arrow` with its symbol. Forces share one `len`, or the label says that they do not. Arrows stay long enough to read at every setting.
- Let a change take 1 to 2 s, one part after the other, and never jump.
- `tone` has one meaning in the whole block. The same quantity has the same tone in the scene and in the chart.
- `label` is for names that the reader needs, and `"legend": "none"` for helpers. `about` of a node starts with its name.
- Leave out `view.aspect`, `view.center`, `view.width`, `view.mode` and `ui`. The picture frames itself.

## The lesson

`about` says what this is and what to try first, not the answer. `learn` holds the ideas of the plan, each with the `beat` in which it is seen. `holds` is a comparison that is true at the end of that beat if the picture shows the idea. Take it from the task or from common knowledge, not from your own formulas, such as `speed(H) < 0.01*vmax` for "the liquid stands still at both walls". Give at least two. The `story` has four to six beats with at most three short sentences each:

1. **Look:** the start. Name the main part and what to watch.
2. **Predict:** `ask` about what people get wrong, then run to the moment that decides.
3. **Why:** the cause in steps ("... so ..., and therefore ..."), with `focus` on the part and one chart or equation in `show`.
4. **Compare:** change one thing in `set`, and keep the other case in `pin`. For many solid parts, `"beside": true` in `pin` puts that case in a picture of its own.
5. **Rule:** the formula or the rule, each symbol in words, and one thing to find out with a control.

```json
"learn": [
  { "idea": "A heavier cart swings more slowly.", "because": "The springs push as hard as before, so a larger mass gains speed more slowly and each swing takes longer.", "beat": "why", "holds": "abs(x) < 0.05*x0" },
  { "idea": "Four times the mass doubles the period.", "because": "The same energy moves four times the mass, so the cart covers the same path at half the speed.", "beat": "guess", "holds": "abs(x - x0) < 0.02*x0" }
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

- Set every parameter that a beat relies on, and in `ask.set` the values from before the change. A beat that goes to another setting says so first.
- Run (`until`) to the moment that the words are about, so that the picture shows what they say.
- Distinct kinds, shapes or regimes get buttons, two to six: `"cases": [{ "id": "one", "label": "Only the first", "set": { "b": 0 }, "watch": "Both ends rise together." }]`.
- A sum is drawn beside its parts, and grows with each part that is added.
- Live numbers are `{name}`, with their unit already in them. Never type a number that the model has.
- A child gets no letters for numbers, no symbols and no units that it has not met: give `label` without `tex`, and say "parts", not "denominator". A university student gets the equation that is solved and the size of the effect.
- A readout that gives the answer away waits: `"show": "t >= 8"`.

## Guides (ask by topic; call without topics for all node types)

- Core: guides/formulas.md, guides/charts.md, guides/parts-and-styles-of-your-own.md, guides/many-runs-at-once.md, guides/a-zoom-lens.md, guides/the-story.md, guides/ask-before-you-show.md, guides/let-the-reader-draw-or-point.md
- Mechanics/fields: guides/everyday-parts.md, guides/structures-and-statics.md, guides/marks-of-motion-and-forces.md, guides/axes-points-and-phasors.md, guides/maps-of-fields.md, guides/probes-and-cutaways.md, guides/sand-and-soil-as-grains.md
- Engineering/science: guides/plants-and-cycles.md, guides/process-units.md, guides/laboratory.md, guides/electronics-logic-and-control.md, guides/optics.md, guides/chemistry-and-materials.md, guides/earth-sea-and-reservoirs.md
- Life/discrete: guides/compartments-body-and-reactors.md, guides/living-cells.md, guides/graphs-and-memory.md, guides/queues-and-schedules.md, guides/chance-and-statistics.md
