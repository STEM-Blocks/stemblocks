### Marks of motion and forces

Trajectories, stroboscopic ghosts, diagram marks, vector components and free-body diagrams sit on top of any scene without hand-typed copies.

```json
{
  "com": { "type": "mark", "kind": "com", "of": [{ "at": "head", "mass": "mh" }, { "at": "handle", "mass": "ms" }], "tone": "accent" },
  "path": { "type": "trail", "at": "com", "fade": true, "future": true, "tone": "accent" },
  "strobe": { "type": "ghosts", "of": "hammer", "step": 0.25, "ticks": "x", "velocity": true },
  "parts": { "type": "projection", "of": "weight", "angle": "theta", "names": ["$W_\\parallel$", "$W_\\perp$"] },
  "diagram": { "type": "fbd", "of": "crate", "show": "showFbd", "sum": true }
}
```

- `trail`: follows any node, port or point in `at`. Add `"fade": true` to fade older parts with age, `"last": 2` for a rolling window, and `"future": true` (or seconds ahead) for the dashed path still to come.
- `ghosts`: copies any node or `group` (`of`) from the solved run at equal `step`, `count` or given `times`. Set `"all": true` to show the whole run at once, `"ticks": "path"` or `"x"`/`"y"` for tick marks and drop lines, and `"velocity": true` (or a scale factor) for velocity arrows.
- `mark`: `kind` is `"com"` (quartered circle; give `of: [{ at, mass }, ...]` to compute the centre of mass automatically so other nodes can attach to `"com"`), `"pivot"`, `"hinge"`, `"node"`, `"antinode"`, `"fixed"`, `"right-angle"` (rays from `at` to `from` and `to`), `"equal"` (`from`/`to` or `segments`, with `count` 1 to 3), or `"instant"` (optional `rays` for dashed construction lines).
- `projection`: decomposes an `arrow` (`of`) into component arrows and a dashed box with names and values. Leave out axes for scene x/y/z, set `angle` for turned axes, or set `along` to a vector, a sloped node, or a moving node/`trail` for tangent and normal components.
- `fbd`: isolates a body or `group` (`of`) with only the forces acting on it, making the body pale with an outline (`pale: true` by default) so tails show through, moving force tails to the body (`tails: "body"` by default), and adding the resultant with `"sum": true` when two or more forces act. Toggle it with a parameter in `show`. Leave out `aside` to fade the rest in place, or set `"aside": [dx, dy, dz]` to place a clean copy beside the scene. Force arrows belong to a body automatically when they start at it (`at: "crate"`), or explicitly via `"body": "crate"` on the arrow.
- `blocks/json/projectile-independence.json` is a whole example. `blocks/json/center-of-mass-throw.json` shows a `com` mark on a body that bends.
