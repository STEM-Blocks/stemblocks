---
name: stemblocks
description: Write, check, look at and edit StemBlocks documents, the JSON behind interactive 2D and 3D physics models. Use it to explain a physical phenomenon with a model that can be played, to change a block, or to answer a question about one with numbers from its own equations.
---

> You are using StemBlocks through its MCP server. Use the MCP tools instead of `pnpm stem`: `make` -> `stem_make`, `patch` -> `stem_patch`, guides and fields -> `stem_guide`, numbers in an answer -> `stem_compute`, constants and properties -> `stem_data`.

# StemBlocks

A block is one JSON document: a model and its scene. Use `pnpm stem <command>` in this repo (or `npx stemblocks`).

1. **Guide, once:** the fields of every node type that you will use.
2. **`make`, once:** it writes the .json file, so use no other tool for that. The whole block in one call, as below, always with `predict` and `compare`. It writes the story with all its settings, repairs slips, saves, and shows the end of each beat.
3. **Look:** is each idea seen without the words? Is everything there that the task asks for? Send what is missing in one `patch`. At most two.
4. "Finished": stop and report.

```json
{ "title": "How a tank runs empty", "about": "Water leaves through a hole. Play, and watch the level and the jet.",
  "params": { "h0": { "label": "First level", "value": 1, "min": 0.5, "max": 1.5, "unit": "m" }, "d": { "label": "Width of the hole", "value": 0.06, "min": 0.04, "max": 0.08, "unit": "m" }, "D": { "value": 0.6, "hidden": true, "unit": "m" }, "g": { "value": 9.81, "hidden": true, "unit": "m/s^2" } },
  "vars": { "v": { "expr": "sqrt(2*g*max(h, 0))", "label": "Speed of the jet", "unit": "m/s" }, "T": { "expr": "(D/d)^2*sqrt(2*h0/g)", "label": "Time until empty", "unit": "s" } },
  "states": { "h": { "init": "h0", "rate": "-(d/D)^2*v", "label": "Level", "unit": "m" } }, "time": { "duration": "T", "rate": 8 },
  "nodes": {
    "tank": { "type": "box", "at": [0, 0.8, 0], "size": [0.64, 1.6, 0.62], "material": "glass", "about": "Tank" },
    "water": { "type": "box", "at": [0, "h/2", 0], "size": [0.6, "max(h, 0.001)", 0.58], "material": "water", "label": "water" },
    "jet": { "type": "arrow", "at": [0.34, "d/2", 0], "vec": ["v", 0, 0], "len": 0.2, "tone": "velocity", "label": "jet" },
    "quarter": { "type": "line", "points": [[-0.45, "h0/4", 0.32], [0.45, "h0/4", 0.32]], "dash": true, "label": "a quarter" } },
  "plots": { "level": { "title": "Level", "y": ["h"] } }, "readouts": ["h", "v", "T"],
  "checks": [{ "about": "The exact solution", "expr": "h/h0", "equals": "(1 - t/T)^2", "scale": 1 }],
  "lesson": {
    "look": { "say": "The [water](water) stands at {h}. Watch the jet.", "until": 10 },
    "predict": { "question": "Half of the time is over. How much water is left?", "right": { "text": "A quarter", "reply": "Most of it leaves early." }, "wrong": [{ "text": "Half", "reply": "The jet would have to stay as fast." }] },
    "ideas": [
      { "idea": "After half of the time a quarter is left.", "say": "The level is now {h}.", "because": "The weight of the water above presses on the hole. A full tank presses most, so most leaves early.", "until": 22.6, "parts": ["water"], "reveal": ["quarter"], "show": ["level"], "holds": "abs(h - h0/4) < 0.02*h0" },
      { "idea": "The jet slows down as the level falls.", "say": "It leaves with {v} now.", "because": "Less water presses less, so each drop leaves with less energy.", "until": 35, "parts": ["jet"], "show": ["v"], "holds": "v < 0.5*sqrt(2*g*h0)" }],
    "compare": { "say": "The pale tank has a narrow hole. It is still far fuller.", "set": { "d": 0.08 }, "against": { "d": 0.04 }, "until": 20 },
    "rule": { "tex": "T = (D/d)^2 \\sqrt{2 h_0/g}", "symbols": { "T": "the time until empty", "D": "the width of the tank", "d": "that of the hole", "h_0": "the first level", "g": "gravity" }, "try": "Widen the hole. How does the time change?" } } }
```

- **Model:** motion comes from forces or balances, as `states`. Every quantity has its `unit`. Divide `t` by a hidden time before you use it as a fraction. The run ends where the event ends. One check must not reuse your own formulas.
- **Scene:** draw the real thing in real lengths on one scale, never divided by something that a control changes: what gets longer must look longer. x is right, y is up. With z up: `"view": { "up": "z" }`. Leave out the rest of `view`. A moving thing leaves its `trail`. Equal parts are one node with `repeat`, and have gaps. Forces share one `len`; `tipSize` is a dimensionless multiplier around `1`, never world units. Each part has a `tone`, the same one for one quantity. Give every visible curve in a plot or axes scene a clear legend `label`. Names only where a reader needs them.
- **Clear:** the thing that decides is large and alone in its colour. Before many alike, pick out a single one and draw its measures on it. Each part comes alone first, in an idea with its own `set`, then all. A formula stands beside its picture and gains a term with each step. The true shape stays visible, thin or pale, beside what comes close to it. Keep `ask.set` and the answer beat's `set` consistent on every parameter the question holds fixed.
- **Why:** one idea for each thing that the task wants understood. In one of them the reason itself is drawn, with a node or two in its `reveal`: a product as a rectangle with its two sides named, the forces on one body as arrows, a force split into two parts, two amounts that swap as bars, one slice of a sum. Words in `because` say what the drawing shows, and do not replace it. `why` is a step for it only when no idea has room.
- **Words:** short, for this reader. Define every technical term and symbol in plain words where a reader first meets it (e.g. harmonic, RMS error, lowest terms, azimuth/elevation, boundary layer), or use a plain word; never write tautologies like "5/6 simplifies to 5/6" or "1/1 (lowest terms)". Give function-selector choices real formulas (e.g. `√x`, `x/2`, `sin x`), never bare code words (`root`, `line`, `bump`, `fn`). Never put raw code (`uCircle`, `range0`, `sqrt(`, `-c*v`), backticks, unescaped LaTeX outside `$...$`, or `"Wait:"` in visible text. Live numbers are `{name}`, never typed, and bring their unit. `because` tells what acts, on what, and so what. Where a curve turns or comes to a limit, it tells why. Children get no letters and whole numbers (`"digits": 0`). Nothing in `title`, `about` or `look` gives the answer away: `reveal` hides the parts that do.

## Guides

formulas, charts, parts-and-styles-of-your-own, many-runs-at-once, a-zoom-lens, the-story, ask-before-you-show, let-the-reader-draw-or-point, everyday-parts, structures-and-statics, marks-of-motion-and-forces, axes-points-and-phasors, maps-of-fields, probes-and-cutaways, sand-and-soil-as-grains, plants-and-cycles, process-units, laboratory, electronics-logic-and-control, optics, chemistry-and-materials, earth-sea-and-reservoirs, compartments-body-and-reactors, living-cells, graphs-and-memory, queues-and-schedules, chance-and-statistics (files `guides/<name>.md`)
