### Process units

A flow sheet of chemical engineering: units with ports, and pipes between the ports. In 2D they are the usual symbols, in 3D real objects that stand open in front.

```json
{
  "feed": { "type": "pipe", "from": [-3.4, 0, 0], "to": "tank.in", "look": "line", "label": "Feed" },
  "tank": { "type": "reactor", "at": [-1.6, 0, 0], "level": 0.7, "jacket": 0.5, "mix": { "A": "cA/c0", "B": "cB/c0" } },
  "mid": { "type": "pipe", "from": "tank.out", "to": "bed.in", "look": "line" },
  "bed": { "type": "tubeReactor", "at": [1.9, 0, 0], "size": 1.8, "packed": true, "mix": { "A": "cA/c0*exp(-k*tr*px)" } }
}
```

| Type | Ports |
| --- | --- |
| `reactor` (stirred tank), `tubeReactor` (plug flow, `packed` for a bed) | `in`, `out` |
| `distillation`: `trays`, `feed` (number of the tray), `level` | `feed`, `top`, `bottom` |
| `absorber` | `gasIn`, `gasOut`, `liquidIn`, `liquidOut` |
| `flash`: `level`, `mix`, `vapour` | `feed`, `vapour`, `liquid` |
| `mixer`, `divider`: `share` | `a`, `b`, `out` and `in`, `a`, `b` |
| `membraneUnit`: `mix`, `permeate` | `feed`, `retentate`, `permeate` |
| `crystalliser`: `crystals`, `grain` | `feed`, `liquid`, `vapour`, `crystals` |
| `filter`: `cake`, `level` | `feed`, `filtrate`, `cake` |

- `mix` holds a share from 0 to 1 for each species and draws them as dots. What is missing to 1 is the solvent. A species has one colour in the whole document. `"mixTones": { "A": "hot" }` on one node changes it everywhere.
- In `tubeReactor`, `distillation`, `absorber` and `membraneUnit`, `mix` and `color` may use `px`, the place from 0 to 1: along the flow, or from the foot to the top.
- To let a reader compare amounts, give vessels of the same volume the same `dots`.
- `shares` is the key to the dots: `{ "type": "shares", "at": { "above": "tank" }, "mix": { "A": "x", "B": "1 - x" }, "values": true }`.
- `valve` takes `kind` (`gate`, `globe`, `ball`, `check`, `control`, `relief`) and `open`. `tank` takes `kind` (`closed`, `storage`, `open`, `sphere`). A `pipe` with `"look": "line"` is a thin stream line with an arrow head.
- Units run by themselves. `run` sets how far the flow has come, so `"run": 0` stops it. `"dir": "left"` turns a unit round.
- `splitter` is a beam splitter of optics. For streams take `divider`.
- `blocks/json/cstr-vs-pfr-decay.json` is a whole example.
