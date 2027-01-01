import assert from "node:assert/strict";
import { test } from "node:test";
import { Stem, type StemDoc } from "@sulur/stemblocks";
import { changedSettings, unexplained } from "../src/storyNotes.ts";

const doc: StemDoc = {
  stem: 1, id: "gap", title: "Two plates", about: "A gap between plates.",
  units: { m: ["cm"] },
  params: {
    H: { label: { en: "Gap", id: "Celah" }, unit: "m", min: 0, max: 10, step: 0.1, value: 1 },
    hide: { value: 0, hidden: true },
  },
  vars: { half: { expr: "H/2", tex: "h", label: "Half gap", unit: "m" }, integral: { expr: "2", label: "Integral", tex: "I_1" } },
  nodes: {
    top: { type: "sphere", at: [0, "H", 0], r: 0.2 },
    base: { type: "sphere", at: [0, 0, 0], r: 0.2 },
    rest: { type: "sphere", at: [1, 0, 0], r: 0.2 },
  },
  equations: { length: { tex: "\\sym{H} = I_{1} h" } },
  story: [
    { id: "first", title: "Start", say: "The gap is {H}." },
    { id: "next", title: "Move", say: "Watch the [base](base).", focus: ["top"], set: { H: 5, hide: 1 },
      ask: { question: "What happens?", set: { H: 2 }, options: [
        { text: "Wider", right: true, reply: "The top moves up." },
        { text: "Narrower", reply: "The top moves away." },
      ] } },
  ],
};

test("a question keeps the answer quiet, then compares it with the question setting", () => {
  const s = new Stem(doc);
  s.goto("next");
  assert.deepEqual(changedSettings(s), []);
  assert.deepEqual(s.snap.focus, ["top"]);
  assert.deepEqual(unexplained(s, "h", []), []);
  s.answer(0);
  assert.deepEqual(s.snap.focus, ["top", "base"]);
  assert.deepEqual(changedSettings(s), ["Gap 2.0 → 5.0 m"]);
  s.set({ H: 4 });
  s.goto("first");
  assert.deepEqual(changedSettings(s), ["Gap 4.0 → 1.0 m"]);
  assert.ok(s.showUnit("m", "cm"));
  assert.deepEqual(changedSettings(s), ["Gap 400 → 100 cm"]);
  s.goto(null);
  assert.deepEqual(changedSettings(s), []);
});

test("linked and plain symbols use labels, skipping quantities named by the beat", () => {
  const s = new Stem(doc);
  s.goto("first");
  const eq = s.block.equations[0];
  assert.deepEqual(unexplained(s, eq.raw.tex, eq.allSyms), ["integral", "half"]);
  assert.deepEqual(unexplained(s, "\\theta + h_2 + \\text{h}", []), []);
});

test("the summary follows the locale and stops after three visible settings", () => {
  const extra = { value: 0, min: 0, max: 3, step: 1 };
  const s = new Stem({ ...doc, params: { ...doc.params, a: extra, b: extra, c: extra } }, { locale: "id" });
  s.set({ H: 3, hide: 1, a: 2, b: 2, c: 2 });
  s.goto("first");
  assert.deepEqual(changedSettings(s), ["Celah 3,0 → 1,0 m", "a 2 → 0", "b 2 → 0"]);
});
