### Laboratory

```json
{
  "flask": { "type": "glassware", "kind": "conical", "size": 1.3, "volume": "25 + V", "capacity": 100, "at": [0, -1.6, 0] },
  "burette": { "type": "burette", "at": [0, 1.2, 0], "used": "V", "capacity": 50, "open": "dV", "to": "flask.surface" }
}
```

- `glassware` has the kinds `beaker`, `conical`, `round`, `volumetric`, `cylinder`, `tube` and `dish`. Give `volume` and `capacity` in the same unit. The level follows from the shape. Do not work out a level yourself.
- Leave out `size`, and all vessels share one scale: the same volume then looks equally large in each. With `size` they do not.
- `burette`, `pipette` and `gasSyringe` have scales too. On a burette `used` counts from the top. `to` says where the drops land.
- `burner` (`flame`, `air`), `balance` (`digital` with `value`, `beam` with `tilt` in radians) and `liebig` (a condenser between `from` and `to`) complete the bench. The foot of a burette with `stand` is 0.36 of its size below the tip.
- `electrocell` is a whole galvanic or electrolytic cell. `moved` drives the electrons and the ions: give it the integral of the current, such as a state with `"rate": "I"`, and all of them stop with the current. `bridge` is 0 when the salt bridge is out, `pile` counts the charges left behind, `wear` thins one plate and thickens the other. The anode is on the left.
- `blocks/json/galvanic-cell.json` is a whole example.
