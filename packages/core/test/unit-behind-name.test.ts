/** Units and symbols that an author wrote behind a name are taken off, also from a very long name at once. */
import assert from "node:assert/strict";
import test from "node:test";
import { beside } from "../src/apart.ts";
import { unitless } from "../src/text.ts";

test("a name loses the unit behind it, and nothing else", () => {
  assert.equal(unitless("Energy, J", "J"), "Energy");
  assert.equal(unitless("Speed (m/s)", "m/s"), "Speed");
  assert.equal(unitless("Speed [m/(s)]", "m/(s)"), "Speed");
  assert.equal(unitless("Height in m", "m"), "Height");
  assert.equal(unitless("Tinggi dalam m ", "m"), "Tinggi");
  assert.equal(unitless("Speed (first)", "m/s"), "Speed (first)");
  assert.equal(unitless("(m/s)", "m/s"), "(m/s)");
  assert.equal(beside("Weight $W = m g$ of the ball", "W"), "Weight of the ball");
});

test("a long name with many spaces takes no time", () => {
  const from = performance.now();
  const gap = " ".repeat(100_000);
  unitless(`!,${gap},`, "m");
  unitless("! in !".repeat(20_000), "m");
  beside(`a${gap}b`, "W");
  assert.ok(performance.now() - from < 2000);
});
