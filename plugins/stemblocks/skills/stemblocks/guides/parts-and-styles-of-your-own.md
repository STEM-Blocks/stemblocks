### Parts and styles of your own

When the same few nodes come back a second time, define them once in `parts` and use the name as a `type`.

```json
{
  "parts": {
    "cell": {
      "about": "One cell of the battery.",
      "inputs": { "V": { "value": 3.7, "unit": "V", "label": "Voltage" }, "paint": { "kind": "tone", "value": "cold" }, "h": 1 },
      "vars": { "fill": "h*V/4.2" },
      "nodes": {
        "case": { "type": "cylinder", "r": 0.3, "h": "h", "material": "glass" },
        "charge": { "type": "cylinder", "at": [0, "(fill - h)/2", 0], "r": 0.26, "h": "fill", "tone": "paint" }
      },
      "ports": { "plus": [0, "h/2", 0], "minus": [0, "-h/2", 0], "label": [0, "h/2 + 0.3", 0] },
      "legend": { "value": "V", "tone": "paint" }
    }
  },
  "tones": { "charge": { "light": "#7a2fd0", "dark": "#c79bff" } },
  "styles": { "all": { "labelSize": 1.1 }, "arrow": { "tip": "bar" }, "dim": { "opacity": 0.5 } },
  "nodes": {
    "c1": { "type": "cell", "V": "V1", "label": "A" },
    "c2": { "type": "cell", "at": [1.5, 0, 0], "paint": "charge", "style": "dim" },
    "lead": { "type": "line", "points": ["c1.plus", "c2.minus"] }
  }
}
```

- An input is a number, or has a `kind`: `place`, `text`, `tone`, `material` or `word`. Give each a `value`, and a use says only what differs. An input without a value must be given each time. Formulas inside also read the parameters and `vars` of the document.
- Places inside are seen from the origin of the part, so `at`, `rot`, `in`, `drag`, `explode` and `cut` work on the whole part, as on a group. Nodes outside join it at its `ports`, or at `"c1/case"`.
- Names inside never meet names outside. A part can hold other own parts, but not itself.
- A `label` of the part stands at its port `label`. With `legend` each one gets a row, named by its label.
- `styles`: `all` is for every node, the name of a type for all of that type, any other name for nodes with `"style": "name"` or a list of names. A group passes its style on. What the node says itself wins.
- A style can set `tone`, `material`, `finish`, `map`, `opacity`, `width`, `dash`, `labelSize`, `tip`, `tipSize` and `hatch`. A style named after a type can set the other optional fields of that type too.
- `material` gives a physical body a real 3D look: `steel`, `aluminium`, `iron`, `graphite`, `copper`, `brass`, `white`, `glass`, `water`, `rubber`, `concrete` or `wood`. `finish` is `matt`, `satin`, `polished`, `metal` or `glow`. `tip` of an arrow is `cone`, `none`, `both`, `dot` or `bar`. `dash` is true, or a number for longer dashes.
- `tones` are colours of your own, with one for light and one for dark pages. `check` warns when one is hard to see. Keep the tones of the format for what they mean.
- `maps` are colour maps of your own: `"ice": ["#ffffff", "#7fb4d8", "#123a63"]`, or with places from 0 to 1. For glowing bodies there is `"map": "incandescent"` with `"range": [800, 3000]` in kelvin.
- `pnpm stem format cell file.json` explains a part of a file like one of the format.
- `blocks/json/michaelis-menten-enzyme-inhibition.json` is a whole example.
