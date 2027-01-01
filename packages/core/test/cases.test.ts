import assert from "node:assert/strict";
import { test } from "node:test";
import { describe } from "../src/agent.ts";
import { compileBlock } from "../src/block.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc: StemDoc = {
  stem: 1, id: "cases", title: "Settings", about: "Try two settings.", nodes: {},
  params: {
    a: { label: "Start", value: 1, min: 0, max: 5, step: 0.1 },
    b: { label: "End", value: 2, min: 0, max: 5, step: 0.1 },
    n: { label: "Count", value: 2, min: 1, max: 5, step: 1 },
  },
  vars: { ratio: "sqrt(n)" }, time: { duration: 4 },
  cases: [
    { id: "one", label: "One", set: { a: "b", b: "a*ratio", n: 3.6 }, watch: "Watch the ends." },
    { id: "two", label: "Two", set: { a: 10, b: "1/a" }, watch: "Watch the start." },
  ],
};

test("a case reads once, retains continuous precision, snaps counts and restarts", () => {
  const s = new Stem(doc);
  s.set({ a: 2.5 });
  s.seek(2);
  assert.ok(s.tryCase("one"));
  assert.deepEqual(s.snap.params, { a: 2, b: 2.5 * Math.sqrt(2), n: 4 });
  assert.equal(s.t, 0);
  assert.equal(s.snap.playing, true);
  assert.equal(s.snap.activeCase, "one");
  assert.match(describe(s.block), /Watch the ends/);
  s.set({ a: 0 });
  assert.equal(s.snap.activeCase, undefined);
  assert.equal(s.tryCase("two"), false);
  assert.equal(s.snap.params.a, 0);
  s.set({ a: 1 });
  assert.ok(s.tryCase("two"));
  assert.equal(s.snap.params.a, 5);
});

test("case diagnostics point to the assignment or duplicate id", () => {
  const issues = compileBlock({ ...doc, cases: doc.cases!.map((c, i): typeof c => ({ ...c, id: "same", set: i ? { a: 1 } : { missing: 1, b: "noSuchName", a: "t" } })) }).issues;
  for (const p of ["0.set.missing", "0.set.b", "0.set.a", "1.id", "1.set"]) assert.ok(issues.some((x) => x.path === "cases." + p), JSON.stringify(issues));
  // One is enough: the checker tells to take a needless second one out
  assert.ok(!compileBlock({ ...doc, cases: doc.cases!.slice(0, 1) }).issues.some((x) => x.path === "cases"));
  assert.ok(compileBlock({ ...doc, cases: Array.from({ length: 7 }, (_, i) => ({ ...doc.cases![0], id: `c${i}` })) }).issues.some((x) => x.path === "cases"));
});

test("story formulas follow prior beats and overlays see the beat's settings", () => {
  const still = { ...doc };
  delete still.time;
  const s = new Stem({ ...still, story: [
    { id: "first", title: "Start", say: "Begin.", set: { a: 3 } },
    { id: "next", title: "Next", say: "Compare.", set: { b: "a+1" }, pin: { set: { a: "b/2" } },
      ask: { question: "Which end?", set: { a: "b/4" }, options: [{ text: "Left", right: true, reply: "Yes." }, { text: "Right", reply: "No." }] } },
  ] });
  assert.equal(s.beats[1].set!.b, 4);
  assert.equal(s.beats[1].pin!.set!.a, 2);
  assert.equal(s.beats[1].ask!.set!.a, 1);
  assert.equal(s.snap.doc.story![1].set!.b, "a+1");
  s.tryCase("one");
  assert.equal(s.snap.playing, false);
});
