### Sand and soil as grains

`grains` solves the motion of each grain: contact, friction, rolling, weight and water. Say where the grains lie at first. They settle before t = 0.

```json
{
  "soil": {
    "type": "grains", "fill": [-10, 10], "top": "clamp(0.6*x, 0, 6)", "ground": -3, "sides": "both", "count": 300,
    "density": 2.65, "friction": 0.5, "roll": 0.3, "water": "-3 + m*(clamp(0.6*x, 0, 6) + 3)", "chains": 1
  }
}
```

- `count` sets the size of the grains, or give `size`. 200 to 400 run well on a phone. At most 1,200 grains and 3 nodes. Too much is refused with a message: use fewer grains or a shorter run.
- The document needs `time`. Its unit is the second, and lengths are metres unless you give `gravity` in other units, such as 981 with cm. With `density` 2650 forces are in N for each metre of depth, with 2.65 in kN.
- `friction` belongs to two grains that touch. The slope that a heap keeps is something else: with friction 0.5 it is about 16° for `roll` 0.1, 28° for 0.3 and 31° for 0.5. Say so in the story.
- Other ways to start: `"pour": { "at": [0, 3], "rate": 40, "count": 150 }` with a `size`, or a gate, which is a wall with t in it: `"walls": [[[1, "2*t"], [1, "2 + 2*t"]]]`. `sides` closes the ends of `fill`. `shake` is an earthquake, `cohesion` is glue that breaks.
- `water` is a level, a formula of x and t. It lifts the grains, so they press and rub less. It does not flow with the soil. `pressure` takes a formula of x, y and t in its place.
- Read the run with functions named after the node: `soil_moved(t)`, `soil_angle(t)` (radians), `soil_force(t)` (mean between grains), `soil_speed(t)`, `soil_energy(t)`, `soil_slip(t)`, `soil_wall_y(0, t)` (0 is the ground, then `sides`, then `walls`), `soil_press(x, y, t)`, `soil_x(i, t)` and `soil_y(i, t)`. `format grains` lists all. Always give the time, such as `soil_moved(t)`.
- One run is one packing. A few hundred grains leave chance of some degrees in an angle and of some per cent in a water level. Give `seed` as an option, and write `checks` with room for it.
- Grains follow t, parameters and formulas of them. They cannot follow a `states` entry, and a chart over a parameter cannot read them. Use a chart over t.
- `"color": "shift"` shows what has moved, `"color": "speed"` and `"force"` work too, and `none` in the formula keeps the colour of sand. `chains` draws the forces. `layers` repeats the row in 3d.
- `blocks/json/angle-of-repose.json` and `slope-stability-slices.json` are whole examples.
