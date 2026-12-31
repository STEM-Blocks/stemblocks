### Let the reader draw or point

An option names the answer for the reader. A drawing shows what they really think. Instead of `options`, use `sketch` to let them draw how a curve goes on, or `place` to let them drag a mark to where something ends. Both need `replies`.

```json
"ask": {
  "question": "The ball is climbing. Draw its horizontal speed from here to the very top.",
  "sketch": { "plot": "vel", "curve": "vxPlot" },
  "replies": [
    { "when": "my_end < 0.25*my_start", "text": "The ball stops rising at the top, so a full stop is tempting. But it still flies sideways at {true_end:3}." },
    { "when": "my_end < 0.9*my_start", "text": "You let it slow down. But nothing pushes it backwards." },
    { "right": true, "text": "Nothing pushes it sideways, so this speed stays the same." }
  ]
}
```

```json
"ask": {
  "question": "Where will the steel puck be a moment later?",
  "place": { "of": "puck2", "start": [0, 0.01, 0], "over": "xz" },
  "replies": [
    { "when": "miss < 0.1", "right": true, "text": "It goes away from the point where it was touched." },
    { "text": "The push points away from the point where it was touched." }
  ]
}
```

- Choose `sketch` if the shape is the lesson: does it stay, turn around, level off? Choose `place` for a direction or a distance. Choose `options` for a reason, which nobody can draw.
- The first reply whose `when` is true is read. The last one has no `when`. There are two to eight, and at least one is `right`. Write one for each wrong idea that you know, and let the last one fit everything else.
- A sketch gives `my_start`, `my_end`, `my_max`, `my_max_at`, `my_min`, `my_min_at`, `my_mean` and `my_slope`. A mark gives `my_x`, `my_y` and `my_z`. The same names with `true_` tell what really happens, and `miss` is how far off the answer is. Names of the model have their values at the end of the beat. All of them work in the text of a reply too.
- Be generous. A finger is not exact, so test the shape and not the number, and compare with `my_start` or `true_...` instead of a typed value.
- A sketch over time goes from `at` to `until`. The chart stands in the question by itself, and its future is blank. `curve` is only needed if the plot has more than one.
- A sketch can also go over a place or a parameter, such as the bending along a beam. Then the whole curve is blank, and `my_max_at` is a place. Give this plot a fixed `range` with room for the wrong ideas. Level lines stay visible as a measure, all other curves wait for the answer.
- No earlier beat may show this part of the curve with the same settings. The checker refuses it. It also refuses an exact answer that gets a wrong reply, and a mark that starts at the answer or cannot reach it.
- `"over": "xz"` names the directions in which the mark moves. Turn the scene with `view` so that the reader looks straight at them.
- Use it once in a story. It takes longer than a click.
