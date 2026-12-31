### Compartments, body and reactors

Drug kinetics, cell membranes, circulation and stirred chemical reactors are built from `compartment`, `exchange`, `membrane`, `vessel`, `heart` and `reactor`, combined with `pipe`, `tank` and `layout: "loop"` from plants where they fit.

```json
{
  "blood": { "type": "compartment", "at": [-2.3, 0, 0], "size": [2.2, 1.8], "level": "A1/D", "count": "round(30*A1/D)", "tone": "cold", "label": "Blood" },
  "tissue": { "type": "compartment", "at": [2.3, 0, 0], "size": [2.2, 1.8], "level": "A2/D", "count": "round(30*A2/D)", "tone": "reaction", "label": "Tissue" },
  "into": { "type": "exchange", "from": "blood.right", "to": "tissue.left", "rate": "k12*A1", "max": "r0", "tone": "accent", "label": "To tissue {k12*A1:2}" },
  "back": { "type": "exchange", "from": "tissue.left", "to": "blood.right", "rate": "k21*A2", "max": "r0", "tone": "reaction", "label": "Return {k21*A2:2}" }
}
```

- Give `exchange` a fixed `max` whenever rates decay or grow over time. Without `max`, arrows rescale to the largest rate at the current moment, which hides an overall drop.
- Two opposite `exchange` arrows between the same pair of nodes shift into separate lanes on their own. Do not type `shift` unless you have three or more parallel pathways.
- On `compartment`, `level` shows a fill height (0 to 1) and `count` shows countable particles (0 to 200). Use both or either one. Ports are `left`, `right`, `top`, `bottom`, `in`, `out`, `side`.
- On `membrane`, channels have `open` (0 to 1) and `flux` (positive moves toward the upper/left side of `from` to `to`); pumps have `rate`, `outTone` and optional `inTone`. If a flux changes over time, pass a `live` state to `moved` so particles never jump backwards.
- On `heart`, valves (`tricuspid`, `pulmonary`, `mitral`, `aortic`) and chamber fills (`ra`, `rv`, `la`, `lv`) are driven by your own formulas. Connect `vessel` to ports `vc`, `pa`, `pv` and `ao`.
- `reactor` works inside a `group` with `"layout": "loop"` alongside `pump`, `condenser`, `tank`, `pipe` and `tracer`.
- `blocks/json/pharmacokinetics-two-compartment-dosing.json` is a whole example.
