### Chance and statistics

`springFit`, `crowd` and `pile` draw collections, piles and spring-held fits. They also serve outside statistics: a crowd of molecules, a pile of parts or grains, or a rod held by springs to pins.

```json
{
  "rig": { "type": "springFit", "x": [0, 1, 2, 3, "xOut"], "y": [1, 2, 3, 4, "yOut"], "mark": 4, "ghost": true, "settle": "t" },
  "pop": { "type": "crowd", "count": 120, "look": "people", "rooms": [{ "id": "a", "at": [-2, 0], "size": [2.2, 1.8], "label": "Ward A" }, { "id": "b", "at": [2, 0], "size": [2.2, 1.8], "label": "Ward B" }], "where": "room[i]", "kind": "ok[i]", "sort": "smooth(6, 7.5, t)" },
  "bins": { "type": "pile", "values": "xbar[i]", "count": 200, "shown": "floor(200*t/10)", "range": [0, 6], "step": 0.25, "cut": "gate", "density": "pdf(px)" }
}
```

- `springFit`: `mode: "rod"` (default) fits a rigid rod on guide posts pulled by vertical Hooke springs (`loss: "l2"`, exact least squares) or constant-tension weighted cords (`loss: "l1"`, median regression). `mode: "trolley"` puts a sliding collar on a horizontal rail (`clamp` bolts it at a fixed centre; `anchor` draws the copper difference spring from a reference post to the free trolley). Readouts: `<id>_intercept()`, `<id>_slope()`, `<id>_sse()`, `<id>_energy()`, `<id>_r2()`, `<id>_center()`, `<id>_ghostSlope()`, `<id>_ghostIntercept()`, `<id>_leverage(i)` and `<id>_resid(i)`. Ports: `centroid`, `left`, `right`, `trolley`.
- `crowd`: packs up to 2,000 items (`look`: `dots`, `people`, `boxes`, `parts`) into named `rooms` (`shape`: `box` or `circle`). Give `where` (room index using `i`), optional `from` and `progress` for smooth movement between rooms, `trace: true` to leave pale copies in starting rooms after a walk, `cols` for fixed grid columns across rooms, `kind` for class colour and outline shape, `sort` (0 to 1) to separate classes into columns, `counts: true` to show live present headcounts, and `hide` on a room to cover it. Readouts: `<id>_total()`, `<id>_in(room)`, `<id>_kind_in(room, kind)` and `<id>_share(room, kind)`. Each room `id` is a port.
- `pile`: drops up to 2,000 `balls` or `blocks` into non-overlapping columns along a floor. Tie `shown` to `t` or pass `born` times for falling motion. `cut` draws a gate and recolours items strictly above it; `mark` draws a reference line; `fulcrum: true` draws a small fulcrum triangle under the floor at the sample mean; `clip: true` keeps out-of-range values off the floor instead of stacking them at the edge; `cap` fixes peak bin scaling so two piles share ball size and height; `density` overlays a theoretical curve in `px` scaled to match the pile area. Readouts: `<id>_count()`, `<id>_mean()`, `<id>_sd()`, `<id>_above()`, `<id>_below()`, `<id>_over()`, `<id>_under()` and `<id>_value(i)`. Ports: `left`, `right`, `mean`, `cut`, `mark`, `top`.
