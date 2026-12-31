### Probes and cutaways

A `probe` is an instrument that the reader puts somewhere to see what is there. `cut` opens a solid. Use a probe when a reader can test a wrong idea by measuring at two places.

```json
{
  "pipe": { "type": "cylinder", "axis": "x", "h": 9, "r": 0.5, "inner": 0.42, "material": "steel", "cut": { "amount": "open" } },
  "gauge": { "type": "probe", "look": "gauge", "label": "Pressure", "value": "p(px)", "unit": "kPa", "at": ["x", 0.5, 0], "slide": "x", "range": [0, 50], "minus": "inlet", "secret": true },
  "inlet": { "type": "probe", "label": "Start", "value": "p(px)", "unit": "kPa", "at": [-4, 0.5, 0], "tone": "ink" },
  "meter": { "type": "probe", "look": "voltmeter", "value": "V(px, py)", "unit": "V", "from": [-1, 0, 0], "to": [1, 0, 0] },
  "screen": { "type": "probe", "look": "scope", "value": "u", "at": "lamp", "last": 0.1 }
}
```

- What it reads is `value`, a formula with its place as `px`, `py` and `pz`, in the same numbers as `at`. Or `of`: what another node shows, such as the size of an arrow. Or `on`: the `fieldmap` it lies on.
- `look`: `ring` (a plain mark, the default), `thermometer`, `gauge`, `speed`, `voltmeter`, `ammeter`, `force` or `scope`. `range` gives the ends of the scale. Give it when a reader compares settings.
- `from` and `to` are two leads. A `value` with `px` in it is then the one at `from` less the one at `to`. Any other value is read as it is.
- With a parameter alone in `at`, such as `["x", 0.5, 0]`, a reader can drag it. `slide` names the parameter when the place is a formula of it, such as `["2*cos(q)", "2*sin(q)"]`. `stops` with `stop` lets it jump between places: `"stops": ["pump.out", "valve.in"], "stop": "k"`, and `k` is a parameter from 0 with step 1.
- Its reading is a formula: `gauge_value()` in a plot, a readout, `checks` or `{gauge_value():3|kPa}` in the story. With `minus` there is `gauge_minus()` too, this one less the other. A `-` in the name becomes `_`.
- `secret` shows ? while a question waits. Use it when the instrument would give the answer away.
- The instrument stands above its place. `aside` moves it, `size` makes it larger, `side` moves the words. Look at `--phone` too.
- `"cut": {}` takes the front half off. `at` and `normal` give another plane, both in the scene, and `normal` points to the side that stays. `"wedge": "pi/2"` takes out a quarter around the `axis` (y unless you say so).
- `amount` from 0 (whole) to 1 (cut) can be a parameter with a slider, or change from beat to beat: first the outside, then the inside.
- `"amount": "open", "drag": true` puts a tab on the rim of a plane, and the reader pulls it open. `open` is a parameter with `min` and `max`. Not for a `wedge`. Use it only where the inside is worth finding.
- A cut on a `group` goes through all solids in it at one plane. `"cut": "none"` keeps one of them whole, as drawings do with shafts, bolts and balls. Lines, arrows and labels always stay.
- Only a solid has a face. The `profile` of a lathe has to end where it starts, or on the axis at both ends. An open one is a thin shell.
- The face is copper with lines. `"face": "part"` uses the colour of each part, with lines that turn from part to part: good for many parts that touch. `"local": true` lets the cut turn with a moving part.
- `blocks/json/slider-crank.json` and `blocks/json/faraday-lenz-induction.json` are whole examples.
