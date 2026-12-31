### Earth, sea and reservoirs

Geological cross-sections, wells, waves, hulls and groundwater flow attach to named layers instead of typed coordinates.

```json
{
  "seabed": { "type": "stratum", "kind": "sand", "width": 12, "top": "-H", "thick": 1.1, "label": "Sand" },
  "ocean": { "type": "water", "kind": "sea", "above": "seabed", "level": 0, "wave": "A*cos(k*x - w*t)" },
  "orbits": { "type": "orbit", "layer": "ocean", "rows": 4, "cols": 5, "rx": "A*cosh(k*(H - d))/sinh(k*H)", "ry": "A*sinh(k*(H - d))/sinh(k*H)", "phase": "k*x - w*t" },
  "boat": { "type": "hull", "on": "ocean", "draft": 0.45, "heel": "theta", "cg": 0.5, "cb": ["0.2*sin(theta)", 0.22] }
}
```

- Stack `stratum` layers (`sand`, `clay`, `rock`, `water`, `oil`, `gas`, `air`) with `under` or `above`. They inherit `width`, `depth` and `at` offsets and split cleanly at faults (`x > 0 ? ... : ...`) and pinch-outs. Write `top`, `bottom` or `thick` as formulas of `x`.
- Use `water` with `kind: "sea"` (`above` a seabed stratum, `level` and `wave`) for waves, or `kind: "table"` (`across` a stratum, `level`) for a phreatic groundwater table with its inverted triangle mark. `kind: "pressure"` (`across` the confined layer, `level` as a formula of `x`) is a solid line that shows how high the water of that layer would stand in a pipe. With `"dash": true, "tone": "ink"` it marks the level from before.
- Attach a `well` with `from` and `to` layer names. Use `depth` (below `to`'s top) when a fluid contact moves underneath (such as water coning), or `into` (0 to 1) to stay at a fraction of the layer thickness. `reads` (the name of a `water` node) or `level` puts a water surface in it. `flow` moves the arrows, and they show only while `on` is above 0, such as `"on": "Q"`. Ports: `top`, `shoe`, `open`, `bottom`, `level`.
- A `piezometer` is a narrow pipe that stands in the layer `to` and shows its level: `{ "type": "piezometer", "x": 3, "to": "sand", "label": "60 m" }`. It takes the one `water` that lies `across` that layer. With several, name one in `reads`.
- For a slope, `slices` is the body above a slip circle: `{ "type": "slices", "top": "yt(x)", "circle": { "at": ["xc", "yc"], "r": "R" }, "count": "n", "wet": "m", "turn": "th", "chosen": "k" }`. It finds its ends by itself. Give the layer below `"top": "yt(x)", "without": "body"`, so that the body can slide out of it. Its ports `mid` and `base` belong to the chosen slice. The forces stay your formulas.
- To draw a liquid in a tube of any other kind, stand two cylinders on the same axis: the tube with `inner` and `"material": "glass"`, and the liquid with the inner radius, `from` the bottom `to` the level. An opaque tube hides the liquid. `glassware`, `tank`, `well` and `piezometer` do this by themselves.
- Attach a `hull` with `on` to ride a `water` surface. Give `cg` and `cb` as heights above the keel or `[x, y]` pairs in hull coordinates. Ports: `cg`, `cb`, `keel`, `deck`, `waterline`.
- `orbit` and `seepage` attach to a `layer` by name and bind local `x`, `y` and `d` (depth below top). Put `side: "left"` or `"right"` on strata when a central well crosses the middle so names stay clear of the borehole.
- `blocks/json/wave-orbits.json`, `confined-artesian-theis.json` and `slope-stability-slices.json` are whole examples.
