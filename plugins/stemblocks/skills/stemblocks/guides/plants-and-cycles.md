### Plants and cycles

Steam engines, refrigerators, heat pumps, gas turbines and cooling circuits are loops of machines.

```json
{
  "plant": { "type": "group", "layout": "loop", "size": [8.4, 5.2] },
  "pump": { "type": "pump", "in": "plant", "label": "Pump", "energy": "wp" },
  "boiler": { "type": "boiler", "in": "plant", "label": "Boiler", "energy": "qin" },
  "feed": { "type": "pipe", "in": "plant", "from": "pump.out", "to": "boiler.in", "label": "2" },
  "drop": { "type": "tracer", "loop": "plant", "s": "t" }
}
```

- List the machines in the order in which the fluid meets them. The loop starts at the left and goes clockwise. Leave out `at` and `dir`.
- One pipe between each two machines, port to port. `dry` is the share of vapour in it, as a formula. Its `label` is the number of the state.
- `energy` draws the work or heat of a machine. All arrows share a scale, so give them the same unit.
- The `tracer` passes machine number k, counted from 0, while `s` goes from k to k + 1. With `"time": { "duration": 4, "rate": 0.4, "unit": "1" }` and `"s": "t"`, each beat plays one machine: `"at": 2, "until": 3`.
- The chart uses `"now": "passed(t)"`. Its marker rests while the drop is in a pipe, where nothing changes.
- Take properties from functions: `water_h(P, T)`, `water_h_ps(P, s)`, `r134a_h_px(P, x)`. `pnpm stem format fluids` lists them. Do not type values from a table, except in a check that compares with one.
- For the chart write functions of the place in the cycle, such as `P(u)` and `S(u)`, and give the curve its own `x`: `{ "expr": "water_T_ps(P(u), S(u))", "x": "S(u)", "inside": true }`. The dome is `{ "expr": "water_dome_T(u/4)", "x": "water_dome_s(u/4)", "mark": false }`. `points` names the states.
- `blocks/json/rankine-cycle.json` is a whole example.
