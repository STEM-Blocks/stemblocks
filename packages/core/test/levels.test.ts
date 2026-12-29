import assert from "node:assert/strict";
import { test } from "node:test";
import { atLevel, isLevel, type LevelFile, levelsIn } from "../src/levels.ts";
import type { StemDoc } from "../src/types.ts";

const doc = { stem: 1, id: "a", title: "Own", params: { g: { value: 9.8 }, m: { value: 2 } } } as unknown as StemDoc;
const file: LevelFile = {
  own: "s1",
  levels: { s1: { courses: ["Physics"] }, sd: { courses: ["Science, grade 5"], patch: { title: "Young", params: { g: null } } } },
};

test("a level is the document with its patch, and the document itself stays as it is", () => {
  const before = structuredClone(doc);
  const sd = atLevel(doc, file, "sd");
  assert.equal(sd.title, "Young");
  assert.deepEqual(Object.keys(sd.params ?? {}), ["m"]);
  assert.deepEqual(doc, before);
});
test("the own level, and one that the block does not have, give the document", () => {
  assert.equal(atLevel(doc, file, "s1"), doc);
  assert.equal(atLevel(doc, file, "s2"), doc);
});
test("levels are listed youngest first, whatever the order in the file", () => {
  assert.deepEqual(levelsIn(file), ["sd", "s1"]);
  assert.ok(isLevel("smp"));
  assert.ok(!isLevel("sMP"));
  assert.ok(!isLevel("toString"));
});
