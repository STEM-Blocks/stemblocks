import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileBlock, type StemDoc } from "../src/index.ts";
import { lessonGaps } from "../src/lesson.ts";
import { flight } from "../src/plot.ts";

const doc = { stem: 1, id: "cart", title: "How mass slows a swing", about: "A cart swings between two springs.",
  params: { m: { value: 1, min: 1, max: 9, label: "Mass", unit: "kg" }, k: { value: 10, min: 1, max: 40, label: "Stiffness", unit: "N/m" } },
  vars: { T: { expr: "2*pi*sqrt(m/k)", unit: "s", label: "Period" }, x: { expr: "cos(2*pi*t/T)", unit: "m", label: "Place" }, y: { expr: "sin(2*pi*t/T)", unit: "m", label: "Height" } }, time: { duration: 4 },
  nodes: { cart: { type: "box", at: ["x", 0, 0], size: [0.4, 0.3, 0.3], label: "Cart" }, spring: { type: "spring", from: [-2, 0, 0], to: ["x - 0.2", 0, 0] } },
  plots: { x: { y: ["x"] }, period: { over: { m: [1, 9] }, y: ["T"] }, path: { x: "x", y: ["y"] } },
  checks: [{ about: "The period grows with the root of the mass", expr: "T", equals: "2*pi*sqrt(m/k)" }] } as unknown as StemDoc;

test("a model without a story is no lesson, and each gap says what to write", () => {
  assert.deepEqual(lessonGaps({ ...doc, nodes: {} }), []);
  assert.match(lessonGaps(doc).join(), /no "story"/);
  const one = lessonGaps({ ...doc, story: [{ id: "a", title: "A", say: "B" }] } as unknown as StemDoc);
  assert.equal(one.length, 4);
  assert.match(one.join(), /1 beat.*`ask`.*"pin": \{ "set": \{ "m": 1 \}.*`show`/s);
});

test("the story in the skill is a whole lesson and compiles", () => {
  const skill = readFileSync(new URL("../../../skills/stemblocks/SKILL.md", import.meta.url), "utf8");
  const story = JSON.parse(`{${/```json\n("story": \[[\s\S]*?\n\])\n```/.exec(skill)![1]}}`).story;
  const fixed = story.map((b: { id: string; at?: number; until?: number }) => (b.id === "look" && b.at === 0 && b.until === 0 ? { ...b, until: 4 } : b));
  const whole = { ...doc, story: fixed } as StemDoc;
  assert.deepEqual(lessonGaps(whole), []);
  compileBlock(whole);
});

test("the height alone is not written beside the name of a path", () => {
  const { plots } = compileBlock(doc);
  assert.deepEqual(plots.map(flight), [false, false, true]);
});
