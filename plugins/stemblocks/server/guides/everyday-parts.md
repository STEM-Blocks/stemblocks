### Everyday parts

One node for a whole thing: a container that fills, a stream that falls, a wheel, a piston with its crank, specks in a flow, bars beside what they measure. Reach for these before you build something from boxes, lines and `repeat`.

```json
{
  "tank": { "type": "bucket", "at": [-2, 1, 0], "size": [1.6, 2.4], "level": "V/Vmax", "spout": "right", "spoutAt": 0.2, "tone": "cold" },
  "cup": { "type": "bucket", "at": [1.4, -1, 0], "size": [1.8, 1], "level": "out/Vcup", "tone": "cold" },
  "leak": { "type": "jet", "from": "tank.spout", "to": "cup.surface", "vx": "v", "g": 5, "r": "0.08*sqrt(q/q0)", "tone": "cold" },
  "engine": { "type": "piston", "at": [5, 1, 0], "size": [1.3, 1.9], "dir": "down", "crank": { "r": 0.5, "rod": 2.1, "angle": "A", "clearance": 0.25 }, "tone": "hot" },
  "flywheel": { "type": "wheel", "at": "engine.crank", "r": 0.72, "angle": "pi/2 - A" },
  "energy": { "type": "bars", "at": [-2, 3, 0], "size": [2.6, 1.4], "values": ["Ek", "Ep"], "max": "E0", "labels": ["Motion", "Height"], "tone": "pick(i, velocity, force)" }
}
```

- `bucket`: open at the top, `rect` or `round`. `at` is its middle. `level` goes from 0 to 1, or stack `layers` (`{ "count": 12, "height": "m[i]/Vmax", "color": "i" }` with the `map` and `range` of the node). `wave` lifts the surface at `px` (0 to 1 across). `mark` is a dashed line with `markLabel`, and `spout` is `left` or `right` at `spoutAt`. Ports: `top`, `bottom`, `left`, `right`, `surface`, `mark`, `spout`. `glassware` has the shapes of a laboratory, and `tank` stands in a plant.
- `jet`: leaves `from`, falls with `g` and lands at `to` or at the height `floor`. With `vx` the speed decides where it lands, and only the height of `to` counts. Without `vx` it hits `to`. It gets thinner as it gets faster, because the same flow goes through it everywhere. Let `r` follow the square root of the flow, and 0 closes the tap. A tap that points down has a negative `vy`. Join it to `cup.surface`, so that it ends on the water while that rises. Ports: `from`, `land`, `mid`.
- `wheel`: `spokes`, `blades`, `gear`, `disc` or `tyre` with radius `r`, `count`, `thick`, `axis` and `angle`, counter-clockwise. A wheel that rolls to the right without slipping has the angle `-x/r`. `mark: true` paints one spoke or spot, so that the turn can be read. Ports: `center`, `top`, `bottom`, `left`, `right`, and `rim` and `mark`, which turn with it.
- `piston`: a cylinder with a head, a piston and its gas. `volume` from 0 to 1 moves a plain piston, or `crank` moves it with an `angle`, 0 where the gas is smallest. `dir` is the way it opens. `valves` are two openings from 0 to 1. A wheel on the port `crank` turns with the shaft with the angle `A - pi/2` for `dir` up and `pi/2 - A` for down. Colour the gas with `color`, `map` and `range`. Ports: `head`, `open`, `face`, `gas`, `rod`, `crank`, `pin`, `left`, `right`, `inlet`, `exhaust`.
- `particles`: up to 1,200 dots in one node. `kind` is `stream` (from `from` to `to`, as wide as `width`), `rise` (bubbles or smoke, with `spread`, `grow` and `fade`), `gas` (atoms that bounce inside `size`) or `radial` (a burst out to `width`). `speed`, `r`, `color` and `tone` may read `i`, `u` (0 to 1 on the way), `px` (0 to 1 along) and `py` (-0.5 to 0.5 across), so `"speed": "v*(1 - (2*py)^2)"` is the flow in a pipe. When the speed changes in time, give `moved`, the distance so far, or they jump.
- `bars`: `values` is a list with a formula for each bar, or one formula with `i` and `count`. `max` is the value as high as `size` says. Keep it fixed while things move. Negative values go below the line. `ghost` shows earlier values as pale bars with a line. `labels` name them, `reads` write values at their ends, and `"dir": "right"` leaves room for long names. `at` is the middle of the base line, and the ports `bar1`, `bar2` and so on are their ends. A quantity over time belongs in `plots`.
- `bulb`: a lamp that stands alone. `power` is a share of the full one, such as `"P/P0"`: 0 is off, 1 is full, up to 2 is whiter. Glass, halo and rays follow it, so do not add a sphere for the glow. `socket` is `down`, `up` or `none`, and `tone` colours the light. Ports: `center`, `base`, `top`, `bottom`, `left`, `right`. In a circuit with two ends use `lamp`.
- `person`: `at` is on the ground between the feet, `height` is 1.75 by default. `pose` is `stand`, `push`, `pull` or `sit`, and `dir` the way it looks. To push a crate, put the person 0.43 of the height behind it. Ports: `feet`, `top`, `eyes`, `hands`, `hip`. Use it in a scene to scale where the reader has no feeling for the size, once, and not as decoration. When colour carries a value, a thicker shape shows it better.
- `ground`: in any non-circuit scene, a horizontal `from`/`to` draws a solid 3D floor slab (and a hatched ground line in 2D). Set `material` (`concrete` by default, or `wood`, `steel`, `graphite`) and optional `size` for depth.
- `vehicle`: `car`, `truck`, `bicycle` or `cart` in metres, or any `length`. `at` is on the ground in the middle between the axles. `moved` turns the wheels as far as it goes forward, also with `"dir": "left"`. Ports: `ground`, `front`, `back`, `top`, `axle1` (rear), `axle2` (front). A load on an axle goes to `truck.axle1`.
- For custom 3D hardware (brackets, wrenches, bases, rims, domes), reach for `extrude` (`link`, `rect`, `disc`, `holes`), `lathe` and `sweep` alongside `spring` and `damper`, with real `material`s.
- Whole examples: `blocks/json/isothermal-vs-adiabatic.json` (piston), `archimedes-buoyancy-depth.json` (bucket and jet), `pid-terms-windup-tradeoff.json` (bucket, bars and jets) and `bernoulli-venturi-throat.json` (particles).

### Turn a region into a solid and mark one slice

For a nonnegative function `f(x)` on [0,b], turn the area under the curve about x.
Let `phi` grow from 0 to `2*pi`. At rest draw the region with a `surface` at
`["u","v*f(u)",0]` for u from 0 to b and v from 0 to 1. Keep that drawing in
2D. In 3D hide it as soon as the sweep starts. A `lathe` takes `arc` as
[start, sweep] in radians. The start below makes the moving edge follow
`[x,f(x)*cos(phi),f(x)*sin(phi)]`. The two extra samples on the axis close
the ends and both radial faces. A second sheet there would cover the same face.

For n discs set `dx=b/n`, pick an integer j from 0 to n−1, and set
`L=j*dx`, `R=L+dx`, `rj=f(R)`. Here each radius comes from the right end.
Show these nodes in 3D once the turn ends (or put the slices and dimensions
in a group with that `show`). Leave j out of the repeated stack.

```json
{
  "body": {"type":"lathe","axis":"x","only":"3d","show":"phi > 0","opacity":0.2,
    "arc":["pi/2-phi","phi"],"profile":{"over":{"k":[-1,41,42]},
    "at":["k < 0 || k > 40 ? 0 : f(k*b/40)","clamp(k/40,0,1)*b"]}},
  "stack": {"type":"cylinder","axis":"x","repeat":{"i":"n"},"show":"i != j",
    "at":["(i+0.5)*dx",0,0],"h":"dx","r":"f((i+1)*dx)","tone":"velocity"},
  "slice": {"type":"cylinder","axis":"x","at":["(L+R)/2",0,0],"h":"dx","r":"rj","tone":"accent"},
  "radius": {"type":"dimension","from":["R",0,0],"to":["R","rj",0],"offset":[0,0,"rj+dx"],"label":"$r$"},
  "width": {"type":"dimension","from":["L","rj",0],"to":["R","rj",0],"offset":[0,"dx/3",0],"label":"$\\Delta x$"}
}
```
