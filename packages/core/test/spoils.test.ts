import assert from "node:assert/strict";
import { test } from "node:test";
import { samplePlot } from "../src/plot.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (question: string, label = "entrance {Le}") => ({
  stem: 1, id: "gap", title: "How far an entrance reaches", about: "A gap.",
  params: { H: { label: "Gap", value: 10, min: 1, max: 20 }, k: { value: 0, hidden: true } },
  vars: { Le: { expr: "H^2/2", label: "Length of the entrance" } }, time: { duration: 4 },
  nodes: { bar: { type: "box", at: ["t", 0, 0], size: ["H", 1, 1], label } },
  story: [
    { id: "first", title: "First", at: 0, until: 4, set: { H: 10, k: 0 }, say: "A gap." },
    { id: "wide", title: "Wide", at: 0, until: 4, set: { H: 20, k: 2 }, say: "It is longer.", ask: { question, set: { H: 20, k: 1 }, options: [{ text: "Longer", right: true, reply: "Yes." }, { text: "The same", reply: "No." }] } },
  ],
}) as unknown as StemDoc;
const seen = (d: StemDoc) => {
  const s = new Stem(d, { calm: true });
  s.goto("first");
  s.goto("wide");
  const asked = { ...s.snap.params };
  s.answer(0);
  return [asked.H, asked.k, s.snap.params.H, s.snap.params.k];
};

test("a setting whose name in the scene says the answer waits for the choice", () => {
  assert.deepEqual(seen(doc("The gap is made twice as wide. How long is the entrance then?")), [10, 1, 20, 2]);
});
test("a question about what is there, or beside names that tell nothing, has its setting at once", () => {
  assert.deepEqual(seen(doc("Now the gap is twice as wide. How long is the entrance?")), [20, 1, 20, 2]);
  assert.deepEqual(seen(doc("The gap is made twice as wide. How long is the entrance then?", "bar")), [20, 1, 20, 2]);
});
test("while a step glides to its settings the curves know them already", () => {
  const s = new Stem(doc("How long?"), {});
  s.goto("first");
  s.goto("wide");
  s.answer(0);
  const slot = s.sim.p.params.find((p) => p.name === "H")!.slot;
  assert.equal(s.arriving?.e[slot] ?? s.sim.e[slot], 20);
});
test("curves of a model with more names than the room that the page keeps for them", () => {
  const s = new Stem({ stem: 1, id: "x", title: "Test", about: "A test.", params: { k: { value: 2, min: 1, max: 3 } }, nodes: { a: { type: "sphere", r: 0.1 } }, plots: { c: { over: { x: [0, 1] }, y: ["k*x"] } } } as never, { calm: true });
  const c = samplePlot(s.block.plots[0], s.sim, new Float64Array(s.env.length - 1));
  assert.equal(c.ys[0].at(-1), 2);
});
