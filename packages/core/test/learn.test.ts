import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileBlock, type StemDoc } from "../src/index.ts";
import { check, lessonGaps } from "../src/node.ts";
import { atLevel, type LevelFile } from "../src/levels.ts";
import { sentences, translate } from "../src/translate.ts";

const skill = readFileSync(new URL("../../../skills/stemblocks/guides/the-story.md", import.meta.url), "utf8");
const lesson = JSON.parse(`{${/```json\n("learn": \[[\s\S]*?\n\])\n```/.exec(skill)![1]}}`) as Pick<StemDoc, "learn" | "story">;
const doc = (learn: unknown = lesson.learn): StemDoc => ({
  stem: 1, id: "cart", title: "How mass slows a swing", about: "A cart swings between two springs.",
  params: { x0: { value: 1, hidden: true, unit: "m" }, m: { value: 1, min: 1, max: 9, label: "Mass", unit: "kg" }, k: { value: 10, min: 1, max: 40, label: "Stiffness", unit: "N/m" } },
  vars: { T: { expr: "2*pi*sqrt(m/k)", unit: "s", label: "Period" }, x: { expr: "x0*cos(2*pi*t/T)", unit: "m", label: "Place" } }, time: { duration: 4 },
  nodes: { cart: { type: "box", at: ["x", 0, 0], size: [0.4, 0.3, 0.3], label: "Cart" }, spring: { type: "spring", from: [-2, 0, 0], to: ["x - 0.2", 0, 0] } },
  plots: { x: { y: ["x"] }, period: { over: { m: [1, 9] }, y: ["T"] } },
  checks: [{ about: "The period grows with the root of the mass", expr: "T^2*k", equals: "4*pi^2*m" }],
  ...(learn ? { learn } : {}), story: lesson.story,
}) as unknown as StemDoc;
const two = (first: object) => doc([{ ...lesson.learn![0], ...first }, lesson.learn![1]]);

test("the conclusions are compiled and checked like the story", () => {
  const made = compileBlock(two({ because: "One swing takes {T}, since [the cart](cart) is heavy and slow." }));
  assert.ok("learn" in made);
  assert.deepEqual(made.learn[0].because[""].map((p) => p.t), ["text", "value", "text", "ref", "text"]);
  const wrong = (first: object) => compileBlock(two(first)).issues.map((i) => `${i.path}: ${i.message}`).join("\n");
  assert.match(wrong({ beat: "whi" }), /learn\.0\.beat: There is no beat "whi"/);
  assert.match(wrong({ idea: "It takes {nothing}." }), /learn\.0\.idea/);
  assert.match(wrong({ because: "See [this](nowhere)." }), /learn\.0\.because: .*points at nothing/);
  assert.match(check(two({ idea: "It takes {2*T}." })).issues.map((i) => `${i.path}: ${i.message}`).join("\n"), /learn\.0\.idea: .*without a unit/);
  assert.ok(compileBlock(doc([lesson.learn![0]])).issues.length);
});

test("the conclusions are translated, and a level with its own story does not inherit them", () => {
  const { idea } = lesson.learn![0];
  assert.ok(sentences(doc()).includes(idea as string));
  assert.equal(translate(doc(), { [idea as string]: "Lebih lambat." }).learn![0].idea, "Lebih lambat.");
  const file = (patch: object) => ({ own: "s1", levels: { s1: { courses: [] }, sd: { courses: [], patch } } }) as unknown as LevelFile;
  assert.equal(atLevel(doc(), file({ story: [{ id: "a", title: "A", say: "B" }] }), "sd").learn, undefined);
  assert.equal(atLevel(doc(), file({ title: "Other" }), "sd").learn!.length, 2);
});

test("each gap in the conclusions says what to write", () => {
  const gaps = (d: StemDoc) => lessonGaps(d).join("\n");
  assert.equal(gaps(doc()), "");
  assert.match(gaps(doc(null)), /There is no `learn`/);
  assert.match(gaps(two({ beat: "gone" })), /names the beat "gone", which does not exist/);
  assert.match(gaps(two({ idea: "Planets orbit in ellipses." })), /beat "why" neither says nor shows/);
  assert.match(gaps(two({ because: "Because of the mass." })), /only names a cause/);
  assert.match(gaps(two({ because: "It is so because a heavier cart swings more slowly." })), /only repeats its idea/);
});
