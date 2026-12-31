### Charts

```json
{
  "x": { "title": "Position", "y": ["x"], "points": { "top": { "x": "T/4", "y": "A", "label": "Highest" } } },
  "v": { "title": "Speed", "under": "x", "y": ["v"] },
  "tones": { "title": "Harmonics", "over": { "k": [1, 15, 14] }, "y": [{ "expr": "1/k", "as": "stems", "label": "Size" }] }
}
```

- Curves run over `t` by default, or `over: { "x": [a, b, steps] }`.
- `as`: `"line"` | `"stems"` | `"bars"` | `"dots"` | `"boxes"` (with `sample: { "i": 20 }`). `names` labels integer x positions.
- `under` shares x axis with another plot. `log`: `"x"` | `"y"` | `"both"` (> 0 only).
- `to` shades to a value/curve (lines), draws residuals (dots), or sets bar/stem baseline; `between: [a, b]` clips it. `err`/`errX` adds error bars/bands.
- `axis: "right"` + `right: { label, unit, range, log }` adds a second y axis for another unit. `polar: true` draws polar plots (radians).
- `future: false` hides future time; `points` auto-places `{v:2}` labels (omit `side`).
