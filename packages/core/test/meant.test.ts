/** What is clearly meant is taken, and what only the author knows is still asked. The formulas come from real first tries. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { check, lessonGaps, mend, written } from "../src/node.ts";
import { compile, parse, Scope } from "../src/expr.ts";
import { meant } from "../src/meant.ts";
import type { StemDoc } from "../src/index.ts";

const skill = readFileSync(new URL("../../../skills/stemblocks/SKILL.md", import.meta.url), "utf8");
const example = () => JSON.parse(/```json\n([\s\S]*?)```/.exec(skill)![1]) as Record<string, any>;
const value = (src: string, names: Record<string, number> = {}) => {
  const scope = new Scope();
  const env = new Float64Array(64);
  for (const [k, v] of Object.entries(names)) env[scope.add(k)] = v;
  return compile(src, scope).f(env);
};
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
/** A small document whose units are all checked */
const doc = (more: Record<string, unknown> = {}): StemDoc => ({
  stem: 1, id: "meant", title: "How far", about: "A bar grows.",
  params: { s: { label: "Length", value: 20, min: 5, max: 50, unit: "mm" }, N: { label: "Terms", value: 5, min: 1, max: 9, step: 1 } },
  nodes: { bar: { type: "box", at: [0, 0.5, 0], size: ["s/(10 mm)", 1, 1] } },
  ...more,
}) as unknown as StemDoc;
const errors = (d: StemDoc) => check(d).issues.filter((i) => i.level === "error").map((i) => `${i.path}: ${i.message}`);

test("a number may carry its unit, and its value stays in that unit", () => {
  const names = { y1: 0, y2: 3000, sp: 4, s1: 0.1, q1: -2, s2: 0.2, q2: 1, reach: 50, rv: 3, rr: 2 };
  close(value("atan((y2 - y1)/1000/(sp/(1 m)))*180/pi", names), Math.atan(3 / 4) * 180 / Math.PI);
  close(value("max(s1*abs(q1) + s2*abs(q2), 1 mm)", names), 1);
  close(value("min(5, floor(6000/(reach/(1 mm)))/10)", names), 5);
  close(value("(10[1/s])*rv/rr^2", names), 7.5);
  close(value("9.81 m/s^2"), 9.81);
  close(value("3mm"), 3);
  // The units are checked as those of a parameter are
  assert.deepEqual(errors(doc({ vars: { k: { expr: "max(s, 1 mm)", label: "Gap", unit: "mm" } } })), []);
  assert.match(errors(doc({ vars: { k: { expr: "s + 1 kg", label: "Gap", unit: "mm" } } })).join(), /vars\.k/);
});

test("a name of the document wins over the unit, and a formula that was right means the same", () => {
  assert.throws(() => value("2 m", { m: 3 }), /Missing operator/);
  // Behind a unit, too: this divides by s, and the units of the whole tell when that was not meant
  close(value("6 m/s", { s: 2 }), 3);
  close(value("2*m", { m: 3 }), 6);
  close(value("x/2*m", { x: 4, m: 3 }), 6);
  assert.throws(() => value("2 x", { x: 1 }), /Expected an operator/);
});

test("bars around a value are its size, and two bars are still `or`", () => {
  close(value("|x|", { x: -3 }), 3);
  close(value("|x|*|y - 5|", { x: -3, y: 4 }), 3);
  close(value("x > 0 || y > 0", { x: -3, y: 4 }), 1);
  assert.throws(() => parse("|x"));
});

test("checks are scaled by a number with its unit", () => {
  assert.deepEqual(errors(doc({ checks: [{ about: "The bar has its length", expr: "2*s", equals: "s + s", scale: "1 mm" }] })), []);
});

test("other names of tones get the nearest tone, and two names never the same", () => {
  const node = (tone: string) => ({ type: "arrow", at: [0, 0, 0], vec: [1, 0, 0], tone });
  const given = doc({ nodes: { a: node("position"), b: node("energy"), c: node("momentum"), d: node("force"), e: node("torque"), f: node("green") } });
  const { doc: d, notes } = meant(given);
  const tones = Object.values(d.nodes).map((n) => (n as unknown as { tone: string }).tone);
  assert.equal(new Set(tones).size, 6, tones.join());
  assert.deepEqual([tones[3], tones[4]], ["force", "moment"]);
  assert.equal(notes.length, 1);
  assert.equal((given.nodes.a as unknown as { tone: string }).tone, "position", "the given document stays as it is");
  // A document without such names is handed back untouched
  const plain = doc();
  assert.equal(meant(plain).doc, plain);
});

test("replies in a list of their own go to their options", () => {
  const ask = { question: "Longer?", options: [{ text: "Yes", right: true }, { text: "No" }], replies: ["It is.", "Look again."] };
  const d = meant(doc({ story: [{ id: "a", title: "A", say: "Look.", ask }] })).doc;
  assert.deepEqual(d.story![0].ask!.options, [{ text: "Yes", right: true, reply: "It is." }, { text: "No", reply: "Look again." }]);
  assert.equal(d.story![0].ask!.replies, undefined);
  // One reply too few: nobody knows which option lacks it
  const short = doc({ story: [{ id: "a", title: "A", say: "Look.", ask: { ...ask, replies: ["It is."] } }] });
  assert.equal(meant(short).doc, short);
});

test("braces that only maths has are maths, and values stay live", () => {
  const meantBy = (s: string) => meant(doc({ about: s })).doc.about as string;
  assert.match(meantBy("The heights are 2(-1)^{n+1}/(pi n) here."), /\$2\(-1\)\^\{n\+1\}\/\(\\pi n\)\$/);
  assert.equal(meantBy("There are {N} terms."), "There are {N} terms.");
  for (const say of ["$(-1)^{n+1}$", "$\\frac{1}{2}$", "$\\sin{x}$", "$b_n = \\frac{2(-1)^{n+1}}{\\pi n}$", "$x = {N}$"]) assert.deepEqual(errors(doc({ about: `The rule is ${say}.` })), [], say);
  // Bars are the size of a value, and one bar before nothing takes the unit away
  for (const say of ["{|a|}", "{|a|:2}", "{|a|:2|mm}", "{s:2|}", "{s|mm}", "{s:1|mm}"]) assert.deepEqual(errors(doc({ about: `It is ${say} now.`, vars: { a: { expr: "-s", label: "Shift", unit: "mm" } } })), [], say);
  // A slip in the name of a value is still told
  assert.match(errors(doc({ about: "It is $x = {lenght}$ now." })).join(), /lenght/);
});

test("an empty field, one thing instead of a list, and a curve that is 0 where it has no value", () => {
  const d = doc({
    plots: { c: { over: { n: [1, 9] }, now: "N", y: [{ expr: "n % 2 == 1 ? 1/n : 0", as: "stems", label: "Odd" }, { expr: "n % 2 == 0 ? 1/n : none", as: "stems", label: "Even" }] } },
  });
  (d.nodes.bar as Record<string, unknown>).drag = false;
  const m = mend(d);
  assert.equal("drag" in m.doc.nodes.bar, false);
  assert.match((m.doc.plots!.c.y[0] as { expr: string }).expr, /: none$/);
  assert.equal(m.report.ok, true);
  const one = doc({ plots: { c: { over: { x: [0, 1] }, y: "x" } } });
  assert.deepEqual(mend(one).doc.plots!.c.y, ["x"]);
});

test("a chart that counts to a control is named by that control", () => {
  const chart = (p: Record<string, unknown>) => mend(doc({ plots: { c: { y: [{ expr: "1/M", label: "Error" }], ...p } } })).doc.plots!.c.xLabel;
  assert.equal(chart({ over: { M: [1, "N"] } }), "N");
  assert.equal(chart({ over: { M: [1, 9] }, now: "N" }), "N");
  assert.equal(chart({ over: { M: [1, 9] }, now: "N", xLabel: "highest harmonic" }), "highest harmonic N");
  assert.equal(chart({ over: { M: [1, "N"] }, xLabel: "harmonic" }), "harmonic");
  // A place along a length is not that length
  assert.equal(chart({ over: { M: [1, "s"] }, y: [{ expr: "M", label: "Height" }] }), undefined);
});

test("the last beat gets the controls that its words name, or all", () => {
  const { doc: d } = written(example());
  const last = d.story!.at(-1)!;
  last.show = last.show!.filter((n) => !Object.hasOwn(d.params!, n));
  last.say = "Find the hole that empties the tank twice as fast.";
  assert.match(lessonGaps(d).join(), /no control/);
  const m = mend(d);
  assert.ok(m.doc.story!.at(-1)!.show!.some((n) => Object.hasOwn(d.params!, n)));
  assert.doesNotMatch(lessonGaps(m.doc).join(), /no control/);
});
