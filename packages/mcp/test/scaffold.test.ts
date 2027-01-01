import assert from "node:assert/strict";
import { test } from "node:test";
import { check, lessonGaps } from "@sulur/stemblocks/node";
import { ARCHETYPES, scaffold } from "../src/scaffold.ts";

test("every starter is a complete lesson with no check issues or lesson gaps", () => {
  for (const name of ARCHETYPES) {
    const doc = scaffold(name);
    const report = check(doc);
    assert.equal(report.ok, true, `${name}: ${report.issues.map((i) => i.message).join("; ")}`);
    assert.deepEqual(report.issues, [], `${name} has check warnings or errors`);
    assert.deepEqual(lessonGaps(doc), [], `${name} has lesson gaps`);
    assert.equal(doc.story?.length, 5, `${name} should have five story beats`);
  }
});
