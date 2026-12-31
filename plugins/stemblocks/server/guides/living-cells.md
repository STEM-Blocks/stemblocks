### Living cells

`livingCell`, `ions`, `neuron` and `blood` are drawn ready to use. Channels, pumps, a simple vessel and the heart are in the guide on compartments.

```json
{
  "leaf": { "type": "livingCell", "kind": "plant", "volume": "V", "names": true },
  "wall": { "type": "membrane", "from": [-2.4, 0, 0], "to": [2.4, 0, 0] },
  "salts": { "type": "ions", "from": "wall.from", "to": "wall.to", "unit": "mM", "per": 5, "kinds": [{ "name": "K+", "up": 4, "down": 140 }, { "name": "Na+", "up": 145, "down": 12 }] },
  "nerve": { "type": "neuron", "from": [-3, 0, 0], "to": [3, 0, 0], "fire": [0.5, 3], "push": "q", "myelin": 5, "ions": true },
  "artery": { "type": "blood", "from": [-3, 0, 0], "to": [3, 0, 0], "r": "0.6 - 0.3*exp(-((px - 0.5)/0.1)^2)" }
}
```

- `livingCell` is `animal`, `plant` or `bacterium`. `names: true` names each organelle beside it, and a map names only the ones you list, in your words. Leave about the width of the cell free on both sides for them. `organelles` keeps only some, `parts` adds more, and `mark` makes the rest pale.
- `volume` is relative to a cell at rest. Below 1 an animal cell shrivels and a plant cell comes off its wall. Above 1 an animal cell swells, and a plant cell is held by its wall.
- `ions`: `up` is the upper or left side. All kinds share one scale. Give `per`, the amount for one dot, when a value changes.
- `neuron`: `fire` is a list of times or a rate, and `push` is the strength in mV above rest. Below the threshold nothing travels, above it each spike is the same, and within `width` after a spike nothing starts. `nerve_v(s, t)` is the voltage in mV at the share `s` of the axon, for a chart: `"expr": "nerve_v(0.5, t)"`. `nerve_spikes(t)` counts. `speed` is in lengths of the axon, also with myelin, so make it larger yourself for a coated axon.
- This spike has a fixed shape. For Hodgkin and Huxley, solve the states and give `v`, a formula of the place `px` from 0 to 1.
- `blood`: `r` may depend on `px`. The cells keep the flow the same everywhere, so they are fast where it is narrow. A `cell` as wide as the vessel makes a capillary.
