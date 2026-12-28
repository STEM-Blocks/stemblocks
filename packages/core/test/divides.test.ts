import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const block = (id: string) => JSON.parse(readFileSync(new URL(`../../../blocks/json/${id}.json`, import.meta.url), "utf8")) as StemDoc;

test("a block can be taken apart only while the parts that move away are in the picture", () => {
  const s = new Stem(block("heat-exchanger"), { calm: true });
  assert.equal(s.divides, false);
  s.goto("parts");
  s.sim.at(s.t);
  assert.equal(s.divides, true);
  s.goto("same");
  s.sim.at(s.t);
  assert.equal(s.divides, false);
});
test("asking does not start a block that nobody has looked at", () => {
  const [machine, plain] = [new Stem(block("slider-crank"), { lazy: true }), new Stem(block("tunnelling"), { lazy: true })];
  assert.deepEqual([machine.divides, plain.divides], [true, false]);
  assert.deepEqual([machine.started, plain.started], [false, false]);
});
