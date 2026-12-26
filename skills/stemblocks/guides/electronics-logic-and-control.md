### Electronics, logic and control

Circuits with a transformer, diodes, transistors or op-amps, logic circuits and block diagrams connect named ports. You name the two ends of a wire, and the wire finds its way round the parts.

```json
{
  "loop": { "type": "group", "layout": "flow" },
  "want": { "type": "terminal", "in": "loop", "label": "Wanted" },
  "error": { "type": "sum", "in": "loop" },
  "gain": { "type": "transfer", "in": "loop", "text": "$K$", "label": "Controller" },
  "motor": { "type": "transfer", "in": "loop", "text": "$1/(s+1)$", "label": "Motor" },
  "split": { "type": "takeoff", "in": "loop" },
  "speed": { "type": "terminal", "in": "loop", "label": "Speed {y:2}" },
  "s1": { "type": "signal", "in": "loop", "from": "want.out", "to": "error.in" },
  "s2": { "type": "signal", "in": "loop", "from": "error.out", "to": "gain.in", "label": "{e:2}" },
  "s3": { "type": "signal", "in": "loop", "from": "gain.out", "to": "motor.in" },
  "s4": { "type": "signal", "in": "loop", "from": "motor.out", "to": "split.in" },
  "s5": { "type": "signal", "in": "loop", "from": "split.out", "to": "speed.in" },
  "back": { "type": "signal", "in": "loop", "from": "split.bottom", "to": "error.bottom" }
}
```

- `"layout": "flow"` places gates, blocks and op-amps from left to right by their connections. Leave out `at` and `dir`. A block that only leads back, such as a sensor, goes below the main line.
- Logic: wires join `gate` ports `a`, `b` and `out`. Write each output in `vars` (`"carry": "a && b"`) and give it to the wire as `bit`. The wire then shows 0 or 1. The gate does not calculate.
- Circuits: leave out `from` and `to` of all parts with two ends (`source`, `resistor`, `diode`, `voltmeter`), and join them with wires: `{ "type": "wire", "from": "battery.to", "to": "R1.from" }`. The parts then stand around a loop, the source on the left. To say how large it is, put them in a group with `"layout": "circuit", "size": [4, 3]`. Or type `from` and `to` of every part. Transistor, op-amp and transformer stand at `at`. Put the ends of parts on common lines, and the wires stay straight. An end can also be a port: `"from": "coils.s1"`.
- Wires that start or end at the same port are joined and get a dot. Two wires that only cross get none.
- A `flow` with `along` runs through parts and wires by name, in the order of the current: `["w1", "diode", "w2", "lamp"]`. Through a transformer or a transistor name both ports: `"coils.s2", "coils.s1"`. Where a current splits, use one flow for each branch, each with its own `moved`.
- Traps: a wire goes round parts of its own group only, so keep a circuit in one group. Next to a transistor, an op-amp or a transformer type the ends of the other parts, because only plain circuits are placed for you. A `text` in a block has room for about five letters on a phone, so write `$G$` and give the formula in `equations`. In a long chain, name the blocks or the signals, not both.
- `blocks/json/rectifier.json` is a whole example.
