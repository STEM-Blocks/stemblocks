### Axes, points and phasors

`axes` is a system of coordinates in the scene. `point` and `phasor` stand `on` it, with coordinates in that system. Angles are in radians: write `"th*pi/180"` for a parameter in degrees.

```json
"frame": { "type": "axes", "system": "spherical" },
"P": { "type": "point", "on": "frame", "at": ["r", "th*pi/180", "ph*pi/180"], "basis": 0.3, "label": "$P$" }
```

| `system` | A point is | Say how far it reaches with |
| --- | --- | --- |
| `cartesian` | `[x, y]` or `[x, y, z]` | `"x": [0, 5]`, `y`, and `z` for 3D axes, or `r` for all |
| `polar` | `[r, angle]` | `r` |
| `cylindrical` | `[r, angle around, z]` | `r`, `z` |
| `spherical` | `[r, angle from the pole, angle around]` | `r` |
| `complex` | `phasor` with `at: [real, imaginary]` or `polar: [size, angle]` | `r` |

- Ticks, numbers and a grid come by themselves. `size` is the length in the scene: one number keeps one scale, `[5, 3]` gives each axis its own. `names`, `unit`, `ticks`, `grid`, `origin` and `heads` change the rest.
- `up: "z"` stands z upright, as in most books. Cylindrical and spherical do so already. Books differ in the names of the angles: `"angles": ["$\\varphi$", "$\\theta$"]` on the axes changes them.
- For a frame that moves with a body, put the axes `in` its group. `triad: true` is the small form.
- `point`: `drop` draws its projections (`foot`, `axes`, `box`), `feet` puts words there, `basis` draws the unit vectors. `at` can be the name of a node: then the point shows the coordinates of that node. A reader can drag a point whose coordinates are parameters.
- `phasor`: give a value, or make it from others: `sum: ["a", "b"]`, `product`, `conjugate: "a"`, `root: "a"` with `n`. `after: "a"` starts it at the tip of `a`. `parts`, `arc` and `arcFrom: "a"` draw its parts, its angle and the angle between two.
- Phasors turn when the axes have `"turn": "w*t"`. `"wave": 5` draws their waves beside them, on a strip 5 long. `circle` is a radius to compare with.

Three-phase voltages with their waves:

```json
"plane": { "type": "axes", "system": "complex", "turn": "w*t", "wave": 5 },
"a": { "type": "phasor", "on": "plane", "polar": [1, 0], "label": "$V_a$" },
"b": { "type": "phasor", "on": "plane", "polar": [1, "-tau/3"], "label": "$V_b$", "tone": "field" },
"c": { "type": "phasor", "on": "plane", "polar": [1, "tau/3"], "label": "$V_c$", "tone": "reaction" }
```

A series circuit: `vR` with `polar: ["I*R", 0]`, `vL` with `["I*w*L", "pi/2"]` and `after: "vR"`, `vC` with `["I/(w*C)", "-pi/2"]` and `after: "vL"`, and the source with `sum: ["vR", "vL", "vC"]`.
