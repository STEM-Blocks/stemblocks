import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPatch } from "../src/patch.ts";
import { repairs, unpaleText } from "../src/repairs.ts";
import type { StemDoc } from "../src/types.ts";

test("unpaleText rephrases pale and strong references cleanly for side-by-side comparisons", () => {
  assert.equal(
    unpaleText("Look at the pale bar next to the strong one: a bigger bottom number means smaller slices."),
    "Look at the other bar next to the current one: a bigger bottom number means smaller slices.",
  );
  assert.equal(
    unpaleText("The pale flow enters at 15 mm/s instead of {U}."),
    "The other flow enters at 15 mm/s instead of {U}.",
  );
  assert.equal(
    unpaleText("With the force tilted higher (pale copy), the total torque stays about the same size."),
    "With the force tilted higher, the total torque stays about the same size.",
  );
});

test("repairs rephrases pale in side-by-side compare beats and gates late constant readouts", () => {
  const doc = {
    stem: 1, id: "bars", title: "Comparing bars", about: "Bars side by side.",
    params: { n: { label: "Count", value: 6, min: 2, max: 12, step: 1 } },
    vars: {
      step: { expr: "t < 4 ? 1 : 2", label: "Step" },
      ans: { expr: "n * 2", label: "Answer" },
    },
    time: { duration: 8 },
    nodes: {
      bar: { type: "box", repeat: { i: "n" }, at: [0, "i*0.5", 0], size: [2, 0.35, 0.2], tone: "accent" },
    },
    readouts: [{ expr: "step", digits: 0 }, { expr: "ans", digits: 0 }],
    story: [
      { id: "look", title: "First look", at: 0, until: 4, set: { n: 6 }, show: [], say: "Watch {n} bars." },
      { id: "result", title: "Result", at: 4, until: 8, set: { n: 6 }, show: [], say: "Together that gives {ans:0}." },
      { id: "compare", title: "Compare", at: 8, until: 8, set: { n: 10 }, pin: { set: { n: 4 }, beside: true, label: "Count = 4" }, show: [], say: "Look at the pale bar next to the strong one." },
    ],
  } as unknown as StemDoc;

  const rep = repairs(doc);
  assert.ok(rep.did.some((d) => d.includes('calls the other case "pale"')), rep.did.join("\n"));
  assert.ok(rep.did.some((d) => d.includes("readouts (ans)")), rep.did.join("\n"));
  const patched = applyPatch(doc, rep.patch);
  assert.doesNotMatch(patched.story![2].say as string, /\bpale\b/i);
  assert.deepEqual(patched.readouts![1], { expr: "ans", digits: 0, show: "t >= 4" });
  // Idempotent on second run
  const again = repairs(patched);
  assert.deepEqual(again.did, []);
});
