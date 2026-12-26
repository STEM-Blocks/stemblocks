### Ask before you show

A student who only watches learns little. In one or two beats, let them predict first with `ask`. The scene waits, they choose, and then it runs.

```json
{
  "id": "lean", "title": "The tilt of the rod makes the difference", "at": 0, "until": 0.25,
  "ask": {
    "question": "The crank makes a quarter of a turn. Where is the [blue mark](now) then?",
    "options": [
      { "text": "Exactly at the middle", "reply": "The crank pin is then exactly halfway down, so this sounds right. But the rod has tilted and reaches less far up. The mark ends below the middle line." },
      { "text": "Below the middle", "right": true, "reply": "The pin has come down by half of the stroke. The tilt of the rod brings the piston down a little more." }
    ]
  },
  "say": "The rod tilts by {asin(r/l)*180/pi:2|deg}.", "show": ["place"]
}
```

- Ask about one wrong idea that students really have. Each wrong option is what somebody with such an idea would say. Two or three options are enough, four is the most.
- The scene must show the answer after the choice, without a calculation. If the reader has to compare with something, draw it: a line at the middle, a mark at the old place.
- The scene waits at `at`, or at 0, and then plays to `until`. If the answer is a change of a setting, or the block has no time, put the values from before the choice in `ask.set`. What stands only in the `set` of the beat is on the screen already while the reader thinks.
- A `reply` explains. For a wrong option say which idea it comes from and what the scene shows instead. Do not scold, and do not write "Right" or "Wrong": the block does that.
- A live value has the value of now. For "it ends at" or "it settles at" write a formula for the end, or a reader sees a wrong number while the scene still runs: `{V*(1 - exp(-1)):2|V}` and not `{vC:2}`. Test it with a check against the run. Where no formula gives it, say that it is the value now: "It is now at {T:3}". The checker warns about "settles at", "drops to" and the like in English, but not about every wording.
- Words that count on a translucent thing getting brighter where copies overlap need single nodes: the browser draws only the nearest copy of one `repeat`.
- Nothing may give the answer away before the choice. The title, `say` and what `show` names stay hidden until then. You look after the rest: a live value in the question, a label or an arrow in the scene, and the `title` and `about` of the block. Keep parts that tell too much out of `focus`, or hide them with a parameter in `ask.set`.
- Exactly one option has `"right": true`. The question names all of its options or none.
- `pnpm stem render file.json --beat <id>` draws the end of the beat. For the moment of the question use `--t` with the value of `at`, and `--set` with the values of `ask.set`.
- An assistant sees the question and the answer in `stem_read`, and `stem_control` with `answer` can answer for the reader. While it waits, give a hint and not the answer.
