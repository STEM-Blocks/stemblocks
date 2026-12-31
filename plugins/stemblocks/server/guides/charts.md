### Charts

```json
{
  "x": { "title": "Position", "y": ["x"], "points": { "top": { "x": "T/4", "y": "A", "label": "Highest" } } },
  "v": { "title": "Speed", "under": "x", "y": ["v"] },
  "bode": { "title": "Gain", "over": { "w": [1, 100000] }, "log": "both", "y": [{ "expr": "gain(w)", "label": "Gain" }] },
  "tones": { "title": "Harmonics", "over": { "k": [1, 15, 14] }, "y": [{ "expr": "1/k", "as": "stems", "label": "Size" }] }
}
```

- These stand in `plots`. A curve runs over time, or over a parameter or a name of its own in `over`. A third number there is how many steps it takes.
- `"log": "x"`, `"y"` or `"both"` gives an axis in powers of ten. Nothing at or below zero can stand on it.
- `"as": "stems"`, `"bars"` or `"dots"` is for values that stand alone: samples, spectra, shares. Put a plain curve beside them to show the law.
- `under` puts a chart below another one with the same x axis, so that a reader can compare one moment: position and speed, shear and moment.
- Names of `points` keep off the curves by themselves. Leave out `side`. A name can hold values: `"label": "Best {Z:2}"`.
- While a question lies ahead, a chart over time shows only what has been played. `"future": true` shows the whole run anyway. Outside the story the whole run is there from the start: set `"future": false` where it would answer the first question.

More than one line:

```json
{
  "tail": { "title": "False alarms", "over": { "x": [-4, 7] }, "now": "zc", "y": [{ "expr": "pdf(x)", "label": "No effect" }, { "expr": "pdf(x)", "to": 0, "between": ["zc", 7], "label": "False alarm" }] },
  "fit": { "title": "Fit", "over": { "k": [0, 11] }, "y": [{ "expr": "a + b*k", "err": "s", "label": "Fit" }, { "expr": "data[k]", "to": "a + b*k", "as": "dots", "tone": "force", "label": "Measured" }] },
  "groups": { "title": "Scores", "over": { "k": [0, 1] }, "names": ["Old", "New"], "y": [{ "expr": "score[i + 20*k]", "as": "boxes", "sample": { "i": 20 } }] },
  "two": { "title": "Heating", "y": [{ "expr": "T", "unit": "degC" }, { "expr": "P", "unit": "Pa", "axis": "right" }], "right": { "label": "Pressure" } },
  "beam": { "title": "Directivity", "over": { "a": [0, "2*pi"] }, "polar": { "zero": "top" }, "range": [-40, 0], "y": ["dB(a)"] }
}
```

- `to` is the other end of a value. On a line it shades the region between both, without an outline: a tail, the room between two curves, or what several limits allow with `"expr": "min(6 - x, 9 - 2*x)", "to": 0`. Draw the curves themselves beside it. On dots it draws the residual, and bars or stems begin there.
- `between` keeps a curve or a region to a part of the running variable, and ends exactly there.
- `err` is half an error bar, or `[down, up]`. On a line it is a band around it, for a confidence interval. `errX` is the same along x, for dots.
- A box plot takes the values that `sample` runs through. The quartiles, the whiskers and the values far out come by themselves. `names` writes words under whole numbers.
- `"axis": "right"` is for a quantity with another unit. Two curves of one unit belong on one axis, or a reader compares what cannot be compared.
- `polar` makes the chart round. The running variable or `x` is an angle in radians. For a Nyquist curve let the frequency run with `"log": "x"`, give the phase as `x` and the size as `expr`.
