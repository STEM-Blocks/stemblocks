### Many runs at once

Where one path would look like the law, run the model many times: other days of a queue, other patients, a start that is a little off.

```json
"ensemble": { "runs": 12, "vary": { "angle": "angle + 0.02*rnorm(k)" }, "nodes": ["path", "ball"], "label": "12 throws" }
```

- It stands in the document, or in one beat, as `pin` does. `k` is the number of the run, from 0. A formula in `vary` reads the parameters of now, and has to stay inside their `min` and `max`.
- Charts over time show the runs by themselves. `nodes` adds a trail and the thing that leaves it to the scene. Only trails, lines, arrows, balls, rods and boxes work.
- Say what the pale lines are and what to see in them. Compare the run of now with them first: it may be an unusual one. Numbers about the runs come from a formula, such as `sum(k, 0, 11, ...)`.
- Two settings side by side are a `pin`, not an ensemble. Not for grains.
- `blocks/json/pharmacokinetics-two-compartment-dosing.json` is a whole example.
