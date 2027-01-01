## The story

Offer 2–6 `cases` above the sliders when a comparison needs a precise start. Give each a distinct `id`, a short `label`, a `set` and one `watch` sentence. A press applies every change together and plays from zero.
In `set`, numbers or formulas read parameters and time-independent variables before the change. Cases clamp to range and snap options and whole-step unitless counts. Continuous values keep full precision between ticks so a pure mode stays pure.
Story `set` reads the settings left by earlier beats. Its `ask.set` and `pin.set` read the resulting settings independently. A top-level `pin.set` reads the defaults.

- **Live values:** `{name}` gives 3 significant figures, `{name:4}` gives 4, `{name:0}` gives a whole count. A formula needs a unit after `|`: `{top - h0:2|m}` or `{60*f|rpm}` (the checker warns without it).
- **Maths and links:** Inside `$...$`, write `$v = {v}$` and `$\frac{{F}}{{m}}$`. Put every symbol and formula in `$...$` (also in questions and options). A `label` is words only (`tex` sits beside it). Escape literal dollar signs as `\$` (`"\\$"` in JSON). `[words](node)` highlights a part; keep `{name}` outside the brackets.
- **Beat fields:** `at` and `until` play a span (equal values make a still beat); `view` aims or zooms (`"at": "node", "zoom": 1.8`); `focus` fades other nodes; `show` lists plots, equations, params or readouts (by formula) beside the words (`[]` shows nothing; omitted shows changed params).
- **Pinning:** `pin` (`{ "set": { "w": 0.4 }, "label": "Thin wall" }`) draws one differing setting pale in the scene, dashed in charts and as a difference beside values. Where many parts move, it stays out of the scene unless `"scene": true`. Top-level `pin` holds outside the story. Inspect with `--beat <id>` or `--pin w=0.4`.
- **Voice:** Write for second-language readers: short sentences, common words, name the thing instead of "it".

### For readers in primary school

- Use plain everyday words and introduce one thing at a time, one step per beat.
- Never use letters for numbers (`$x$`, `$n$`, `$a/b$`) or unexplained symbols: give `label` without `tex`, and say "equal parts" or "top number" before naming numerator or denominator.
- Let a written sum grow step by step across the beats (for example, show the two starting pieces, split them into matching pieces, then build the sum from those pieces).
- Draw pieces so a child can count them one by one (individual shaded slices, tiles or blocks), never only a smooth bar or an abstract formula.
