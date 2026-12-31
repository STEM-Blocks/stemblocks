### Structures and statics

Name joints once. A support takes a joint as its `at`. Set `kind` to `pin`, `roller` or `fixed`. Give `rx`, `ry`, `weight`, `normal` and `friction` as real forces. Arrows in a group share a scale. Loads per length share a separate scale. For a member use `color` and `range` for signed force. In `bend` and `w`, `px` runs from zero to one along the chord. Positive bend goes up and positive load points down. Use model units. Change a caption with `ryLabel`, `wLabel` or `frictionLabel`.

```json
{
  "a": { "type": "joint" },
  "b": { "type": "joint", "at": [4,0,0] },
  "beam": { "type": "member", "from": "a", "to": "b", "s": 0.25 },
  "seat": { "type": "support", "at": "a", "kind": "pin" },
  "rain": { "type": "load", "from": "beam.station", "to": "beam.to", "w": "px" }
}
```

A `diagram` names its `member` and gives a signed `value` formula in `px`. Diagrams stack below the beam. Set `row` to zero for an overlay. Give the diagram and member the same `s` for a moving section.

A cable can sag or wrap over a pulley with `wheel.left` or `wheel.right`. For a `slopeBlock`, give the ramp ends from left to right. The block sits at fraction `s`. Its name gives its centre. Write the force laws in the model. The part only draws the arrows.

Structures open in 3D with a 2D drawing view too; add a `ground` node (`from`/`to`, `material`) when the frame or supports stand on a floor or bench.
