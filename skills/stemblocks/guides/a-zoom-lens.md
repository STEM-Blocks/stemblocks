### A zoom lens

A `group` with `magnify` is a small world. Its parts are drawn only in a round picture, and a ring shows where in the scene that is.

```json
{
  "lens": { "type": "group", "magnify": { "on": ["x", "sag(x)", 0], "r": 0.05, "at": [-1.4, 1, 0], "size": 0.6, "label": "Bend drawn 60 times stronger", "drag": "x" } },
  "fibre": { "type": "box", "in": "lens", "at": [0, -0.5, 0], "size": ["1 + 60*strain(x)", 0.1, 0.3] }
}
```

- `on` is the spot and `r` the radius of the ring, `at` the middle of the round picture and `size` its radius, all in the scene. In the group, the middle is `[0, 0, 0]` and the radius is 1, whatever `size` is.
- The lens looks from the same side as the reader, so what points right in the object points right in it. It always faces the reader. Make the parts solid when there is a 3d view.
- Every part in it follows from the value of the model at the spot: `strain(x)`, not a motion that you made up. When nothing happens there, nothing moves.
- Say in the `label` or the story by how much something is enlarged or exaggerated, and how many real things one drawn thing stands for.
- `drag` names the parameter behind `on`. It needs `min` and `max`, or `options` for a few spots, and it may be hidden. Then the reader moves the ring, also with the arrow keys. Use it when another spot looks different.
- Put `at` where the scene is empty at every setting. A formula can move it: `"a < 1 ? 1.4 : -1.4"`. On a phone the round picture stands below the scene by itself. That makes the picture tall, so where the scene has free room beside the object write `"below": false`: it stays at `at`, and the words of the story fit below the scene.
- One lens for a block, two at most. A lens cannot be repeated or be in a group. Use it only when the small world explains something that the large one cannot show.
- `blocks/json/beam-deflection.json` and `blocks/json/galvanic-cell.json` are whole examples.
