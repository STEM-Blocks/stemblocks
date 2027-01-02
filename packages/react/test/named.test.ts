import assert from "node:assert/strict";
import { test } from "node:test";
import { unsaid, wholeRows } from "../src/named.ts";

test("a name does not say the symbol that stands after it", () => {
  assert.equal(unsaid("Force F", "F"), "Force");
  assert.equal(unsaid("M", "M"), "");
  assert.equal(unsaid("Force (F)", "F"), "Force");
  assert.equal(unsaid("Range R0", "R_0"), "Range");
  assert.equal(unsaid("Angle θ", "\\theta"), "Angle");
  for (const [name, tex] of [["Angle between r and F", "\\theta"], ["Amplitude of harmonic N", "a_N"], ["Mass", "m"], ["Drum", "m"], ["Force f", "F"]]) assert.equal(unsaid(name, tex), name);
});
test("no row of values in two columns is half", () => {
  const rows = (s: string) => wholeRows([...s].map((c) => c === "L")).map((w) => (w ? "W" : "h")).join("");
  assert.equal(rows("s"), "W");
  assert.equal(rows("sss"), "hhW");
  assert.equal(rows("sssss"), "hhhhW");
  assert.equal(rows("LsssLL"), "WhhWWW");
  assert.equal(rows("sLs"), "WWW");
  assert.equal(rows("ssLss"), "hhWhh");
  assert.equal(rows(""), "");
});
