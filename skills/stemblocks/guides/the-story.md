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

### A whole story as the document holds it

`make` writes this from a `lesson`. Write it by hand only to change a beat: a patch names it by its id.

```json
"learn": [
  { "idea": "A heavier cart swings more slowly.", "because": "The springs push as hard as before, so a larger mass gains speed more slowly and each swing takes longer.", "beat": "why", "holds": "abs(x) < 0.05*x0" },
  { "idea": "Four times the mass doubles the period.", "because": "The same energy moves four times the mass, so the cart covers the same path at half the speed.", "beat": "guess", "holds": "abs(x - x0) < 0.02*x0" }
],
"story": [
  { "id": "look", "title": "A cart between two springs", "at": 0, "until": 4, "set": { "m": 1 }, "show": [], "say": "The [cart](cart) is pulled aside and held. Watch how long one swing takes." },
  { "id": "guess", "title": "A heavy cart swings more slowly", "at": 0, "until": 4, "set": { "m": 4 },
    "ask": { "question": "The cart gets four times as heavy. How long does a swing take now?", "set": { "m": 1 }, "options": [
      { "text": "Four times as long", "reply": "More mass does slow it, but the period grows only with the root of the mass." },
      { "text": "Twice as long", "right": true, "reply": "The root of four is two." } ] },
    "say": "One swing now takes {T}.", "show": ["x"] },
  { "id": "why", "title": "The same push, more to move", "at": 0, "until": 1, "set": { "m": 4 }, "focus": ["cart", "spring"], "show": ["period"], "say": "The springs push as before. So the heavy cart gains speed more slowly, and therefore each swing takes longer." },
  { "id": "compare", "title": "Light and heavy together", "at": 0, "until": 4, "set": { "m": 4 }, "pin": { "set": { "m": 1 }, "label": "Light cart" }, "show": ["x"], "say": "The pale cart is the light one. It makes two swings in the time of one." },
  { "id": "rule", "title": "Mass slows, stiffness speeds up", "at": 0, "until": 4, "set": { "m": 1 }, "show": ["k", "period"], "say": "$T = 2\\pi\\sqrt{m/k}$. Here $m$ is the mass and $k$ the stiffness: a stiffer spring pulls harder, so the swing is shorter. Try four times the stiffness: the period halves." }
]
```
