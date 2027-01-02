import assert from "node:assert/strict";
import test from "node:test";
import { check } from "../src/check.ts";
import { factsOf, spanOf } from "../src/facts.ts";
import { Stem, type StemDoc } from "../src/index.ts";
import { lessonGaps } from "../src/lesson.ts";
import { review } from "../src/shots.ts";

const doc = (nodes: object, more: object = {}): StemDoc => ({
  stem: 1, id: "facts", title: "Parts in a picture", about: "Parts that move.", view: { mode: "2d" }, time: { duration: 2 }, nodes,
  story: [{ id: "a", title: "A", say: "Look at [it](it).", at: 0, until: 2 }], ...more,
}) as unknown as StemDoc;
const facts = (d: StemDoc): string => {
  const s = new Stem(d, { calm: true });
  s.goto("a");
  return factsOf(s, "a", spanOf(s, "a")).map((f) => f.line).join("\n");
};
const box = { type: "box", at: [0, 0, 0], size: [2, 1, 0.2] };

test("a row of arrows tells half a profile from a whole one", () => {
  const row = (vec: string) => facts(doc({ it: { type: "arrow", repeat: { i: 11 }, let: { s: "(i + 0.5)/11" }, at: [0, "4*s", 0], vec: [vec, 0, 0] } }));
  assert.match(row("3*min(2*s, 1)*(2 - min(2*s, 1))"), /it: 11 arrows from bottom to top, arrow lengths [\d., ]+: small at the bottom end ONLY/);
  assert.match(row("12*s*(1 - s)"), /smallest at both ends, largest in the middle, the same on both sides/);
  assert.match(row("3"), /all alike/);
  assert.match(row("1 + 2*s"), /growing all the way from bottom to top/);
  assert.match(row("3*(s - 0.3)"), /3 of them point the other way/);
});

test("lines under a part are told, and lines on it are not", () => {
  const lines = (z: number) => facts(doc({ it: box, cuts: { type: "line", repeat: { i: 3 }, points: [["(i - 1)*0.5", -0.5, z], ["(i - 1)*0.5", 0.5, z]] } }));
  assert.match(lines(0), /cuts: 3 of 3 lines are hidden behind it/);
  assert.doesNotMatch(lines(0.2), /hidden/);
});

test("the way, the size and the start of a motion are told", () => {
  const moves = (y: string) => facts(doc({ it: { ...box, at: [0, y, 0] }, floor: { ...box, at: [0, -6, 0], size: [20, 0.5, 1] } }));
  assert.match(moves("1 - t"), /it starts at its highest place and moves down, by at most 2 \(/);
  assert.match(moves("0.1*t"), /hardly to be seen/);
  assert.match(moves("0"), /Nothing in the scene moves or changes/);
});

test("a sheet is no solid, and a part that is never drawn is named", () => {
  const sheet = { type: "surface", over: { u: [0, 2, 8], v: [0, 1, 2] }, point: ["u", "v*cos(3*t)", "v*sin(3*t)"] };
  const d3 = { view: { mode: "3d" } };
  assert.match(facts(doc({ it: sheet }, d3)), /No solid body is drawn at any moment of this beat: it is a flat sheet/);
  assert.doesNotMatch(facts(doc({ it: box }, d3)), /No solid body/);
  assert.match(facts(doc({ it: { ...box, show: "t > 9" }, other: box })), /words point at it, which is not drawn/);
});

test("`holds` is tested at the end of its beat, and one that proves nothing is refused", () => {
  const said = (holds: string) => check(doc({ it: { ...box, at: ["x", 0, 0] } }, {
    params: { a: { value: 2, min: 1, max: 4, label: "Speed", unit: "m/s" } }, vars: { x: { expr: "a*t", unit: "m", label: "Place" }, y: { expr: "a*t", unit: "m", label: "Same" } },
    learn: [{ idea: "It goes on.", because: "Nothing holds it back on its way.", beat: "a", holds }, { idea: "It goes on.", because: "Nothing holds it back on its way.", beat: "a" }],
  })).issues.filter((i) => i.path === "learn.0.holds").map((i) => `${i.message} ${i.hint}`).join();
  assert.equal(said("x > 3 && x < 5"), "");
  assert.match(said("x > 1 && x < 3"), /false at the end of beat "a" \(t = 2\): the left side is 4, the right side is 3/);
  assert.match(said("x == y"), /same formula/);
  assert.match(said("abs(x - y) < 0.1"), /same formula/);
  assert.match(said("a > 1"), /only numbers and the settings/);
  assert.match(said("x"), /compares nothing/);
  assert.match(said("gone > 1"), /Unknown name/);
});

test("a lesson without `holds` has a gap", () => {
  const learn = (n: number) => lessonGaps(doc({ it: box }, { learn: [0, 1].map((i) => ({ idea: "It goes on.", because: "Nothing holds it back on its way there.", beat: "a", ...(i < n ? { holds: "x > 1" } : {}) })) })).join();
  assert.match(learn(0), /No entry of `learn` has `holds`/);
  assert.match(learn(1), /Only one entry/);
  assert.doesNotMatch(learn(2), /`holds`/);
});

test("a review has two beats on a sheet, and a block without a story is one beat", () => {
  const three = ["a", "b", "c"].map((id) => ({ id, title: id, say: "Look at [it](it).", at: 0, until: 2 }));
  const r = review(new Stem(doc({ it: { ...box, at: ["t", 0, 0] } }, { story: three }), { calm: true }), { width: 200 });
  assert.deepEqual([r.sheets.length, r.beats.map((b) => b.id)], [2, ["a", "b", "c"]]);
  assert.ok(r.beats.every((b) => b.facts.length <= 8));
  assert.deepEqual(review(new Stem(doc({ it: box }, { story: [] }), { calm: true }), { width: 200 }).beats.map((b) => b.id), ["scene"]);
});
