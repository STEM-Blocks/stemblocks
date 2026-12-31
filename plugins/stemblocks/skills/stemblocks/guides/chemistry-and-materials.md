### Chemistry and materials

Atoms, bonds, molecules, Bohr shells and crystal lattices draw themselves from names and formulas.

```json
{
  "water": { "type": "molecule", "formula": "H2O", "angle": "theta*pi/180", "charges": true },
  "guest": { "type": "molecule", "formula": "H2O", "at": [2.8, -0.5, 0], "charges": true },
  "hbond": { "type": "bond", "from": "water.H2", "to": "guest.O", "kind": "hydrogen", "order": "strength" }
}
```

- `atom` takes `element` ("O", "Na", "Fe") for colour and relative size, and `charge` (integers draw `+`, `2−`; fractions draw `δ+`, `δ−`).
- `bond` connects two atoms or molecule ports by name. `order` is a formula (1, 2, 3, or 0 to 1 for a partly formed bond); set `kind: "hydrogen"` for hydrogen bonds.
- `molecule` takes a known `formula` (`H2O`, `CO2`, `CH4`, `NH3`, `O2`, `C2H4`, `NaCl` and more) with real bond lengths and angles, or a short `atoms` and `bonds` list. Each atom id is a port (`"water.O"`, `"water.H1"`, `"water.mid"`).
- `shells` draws a Bohr picture from `element` and `charge`, or explicit `counts`. Its ports include `valence`.
- `crystal` draws `sc`, `bcc`, `fcc`, `hcp`, `NaCl` or `diamond` with a unit cell, a Miller `plane` such as `[1, 1, 1]`, rigid `slip` (+ optional `lift`), or a gliding `dislocation` from 0 to 1.
- Traps: `angle` on `molecule` is in radians, so write `theta*pi/180` when a parameter is in degrees. Leave `charges` off when a scene already has many labels, or check with `--phone` so `δ+` marks stay clear of arrows.
- `blocks/json/vsepr-lone-pair-squeeze.json` is a whole example.
