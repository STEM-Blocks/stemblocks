### Maps of fields

Pressure around a body, temperature in a plate, the potential of charges, the height of land: a quantity over a plane region.

```json
{
  "site": { "type": "group", "layout": "table" },
  "map": { "type": "fieldmap", "in": "site", "x": [-4, 4], "y": [-2.5, 2.5], "where": "hypot(px, py) > R", "value": "p(px, py)", "unit": "Pa", "map": "signed", "height": 0.005, "label": "Pressure" },
  "air": { "type": "streamlines", "on": "map", "field": ["u(px, py)", "v(px, py)"], "from": "left", "run": "t" },
  "mark": { "type": "probe", "on": "map", "at": ["qx", "qy"] }
}
```

- `px` and `py` are the place on the map. Write the physics as `fns` of x and y, then the map, the arrows, a chart and the checks use the same law.
- `on` puts arrows, streamlines and probes on a map. They take its region, its hole and its height, so leave out `x`, `y`, `where` and `in`.
- The scale, the contour lines and their numbers come by themselves. `label` is the title of the scale. Give `range` when a reader compares settings, because the ends of the scale otherwise follow the settings.
- `signed` is for values on both sides of zero, `thermal` for the rest. Near a point where the value has no limit, such as a charge, give `range`, and `"equal": true` for the arrows.
- In 3D a map rises by `height` for one unit of the value. Its group needs `"layout": "table"`, or it stands upright. Aim at a rise of about a tenth of the width.
- Show one thing at a time: streamlines or arrows, not both. `opacity` with a hidden parameter lets a beat change between them.
- A solid body in a hole goes a little below the map (negative z), or it covers a probe at its edge.
- `where` that uses `t` cuts the map again in every frame. It works, but costs about twice the time.
- `blocks/json/cylinder-flow.json` is a whole example.
