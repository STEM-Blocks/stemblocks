## The story

Offer 2–6 `cases` above the sliders when a comparison needs a precise start. Give each a distinct `id`, a short `label`, a `set` and one `watch` sentence. A press applies every change together and plays from zero.
In `set`, numbers or formulas read parameters and time-independent variables before the change. Cases clamp to range and snap options and whole-step unitless counts. Continuous values keep full precision between ticks so a pure mode stays pure.
Story `set` reads the settings left by earlier beats. Its `ask.set` and `pin.set` read the resulting settings independently. A top-level `pin.set` reads the defaults.

- Four to six beats. Each has one idea: what to look at, what happens, why.
- `{name}` is a live value with three significant figures. `{name:4}` has four, and `{name:0}` is a counted number, whole. A formula works too: `{60*f|rpm}`.
- A formula in a text has no unit of its own: `{top - h0:2|m}`, not `{top - h0:2}`. The checker warns.
- It works in maths too: `$v = {v}$`. The braces of a command are not a value, so a fraction of values is `$\frac{{F}}{{m}}$`.
- Every symbol in a text is maths, also in a question and its options: `$K_{12}$` and `$x_G$`, not K_12 and x_G. So is a formula: `$d_1 = L/6 - x_G$`. A `label` is words only, "Centre of mass", because its `tex` stands beside it.
- A dollar sign starts maths (in labels, stories, plot titles, axis labels and series keys). Write `\$` for the sign itself, which is `"\\$"` in JSON: `"It costs \\$5"`.
- `[words](node)` points at a part. A value inside those square brackets is not filled in, so keep it outside.
- `set` moves parameters, `at` and `until` play a stretch of time (the same moment for both makes a still beat), `view` turns the scene or comes closer (`"at": "node", "zoom": 1.8`), and `focus` lets the rest fade.
- `show` names the plots, equations, parameters and readouts that stand beside the scene in this beat. A readout goes by its formula. Name only what the text sends the reader to, mostly one thing. Without `show` the reader gets the controls of the parameters that the beat changes; `[]` shows nothing.
- `pin` holds another setting beside the one of the beat, at the same time: `"set": { "w": 0.8 }, "pin": { "set": { "w": 0.4 }, "label": "The thin wall" }`. It is pale in the scene, dashed in the charts and a difference beside the values. Use it when the beat is about a comparison, and let the two settings differ in one parameter. It is drawn only where it differs, without names. Where many parts move it stays out of the scene; `"scene": true` asks for it, so look at the picture. `pin` at the top of the document holds outside the story, but a reader can pin any setting without it. Look with `--beat <id>`, or try one with `--pin w=0.4`.
- Set every parameter that the text relies on. The reader may have changed it.
- Write for someone who reads English as a second language. Short sentences, common words, and the name of the thing instead of "it".
