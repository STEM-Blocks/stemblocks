import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "../src/check.ts";
import { mend } from "../src/make.ts";
import type { StemDoc } from "../src/types.ts";

const box = (x: number, tone: string, label: string) => ({ type: "box", at: [x, 0, 0], size: [1, 1, 1], tone, label });
const doc = (say: string, nodes: Record<string, unknown>) => ({
  stem: 1, id: "hue", title: "How parts are told apart", about: "Two parts beside each other.", params: { a: { label: "Width", value: 1, min: 1, max: 2 } },
  nodes, story: [{ id: "one", title: "One", say }],
}) as unknown as StemDoc;
const after = (d: StemDoc) => mend(d).doc.story![0].say;

test("a colour that came out otherwise goes from the words, or becomes the one that is there", () => {
  const nodes = { face: box(0, "warn", "strip"), rest: box(2, "velocity", "rest") };
  assert.equal(after(doc("Watch the yellow strip. Yellow strips turn.", nodes)), "Watch the strip. Strips turn.");
  assert.equal(after(doc("Watch the yellow [strip](face) turn.", nodes)), "Watch the [strip](face) turn.");
  const two = { lost: box(0, "hot", "lost"), won: box(2, "ok", "won") };
  assert.equal(after(doc("Red: lost. What the red area lacks, the green area has.", two)), "Orange: lost. What the orange area lacks, the green area has.");
  // Of a linked part the tone is known
  assert.equal(after(doc("The blue [area](lost) and the [green area](won).", two)), "The orange [area](lost) and the [green area](won).");
});
test("a colour that is right stays, and so does one that no better word is known for", () => {
  const two = { lost: box(0, "accent", "lost"), won: box(2, "warn", "won") };
  for (const say of ["The [blue area](lost) is gone, the [orange area](won) stays.", "Red blood cells swim. The orange area is lost."]) assert.equal(after(doc(say, two)), say);
  const painted = { lost: { ...box(0, "hot", "lost"), tone: undefined, color: "#ffee00" }, won: box(2, "ok", "won") };
  assert.ok(!check(doc("The yellow area is lost.", painted)).issues.some((i) => /that colour/.test(i.message)));
});
