/** What the checker tells to write makes the warning go away, and brings no opposite one. */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { check, suggested } from "./hints.ts";
import { compiled, compileBlock } from "../src/block.ts";
import { applyPatch, type Patch } from "../src/patch.ts";
import type { Issue, StemDoc } from "../src/types.ts";
import { ranked, weightOf } from "../src/weight.ts";

const doc = (nodes: object, rest: object = {}): StemDoc => ({ stem: 1, id: "x", title: "How it moves", about: "A model that moves, with words for a reader", checks: [{ about: "Time is counted", expr: "one*2", equals: "two" }], ...rest, params: { one: { value: 1, hidden: true, unit: "1" }, two: { value: 2, hidden: true, unit: "1" }, ...(rest as { params?: object }).params }, nodes }) as unknown as StemDoc;
const real = (all: readonly Issue[]) => all.filter((i) => weightOf(i) < 3);
const show = (all: readonly Issue[]) => all.map((i) => `${i.path}: ${i.message} | ${i.hint}`).join("\n");
/** Follows each hint that carries a value, to the letter. */
function follow(d: StemDoc): number {
  const before = check(d);
  assert.ok(before.ok, show(before.issues));
  const kinds = new Set(before.issues.map((i) => i.path + i.message.replace(/[\d.]+|"[^"]*"/g, "")));
  let n = 0;
  for (const i of real(before.issues)) {
    const patch = suggested(i);
    if (!patch) continue;
    n++;
    const after = real(check(applyPatch(d, patch)).issues);
    const same = after.filter((q) => q.path === i.path && q.message.slice(0, 25) === i.message.slice(0, 25));
    const fresh = after.filter((q) => !kinds.has(q.path + q.message.replace(/[\d.]+|"[^"]*"/g, "")));
    assert.equal(show(same), "", `stays after ${JSON.stringify(patch)}`);
    assert.equal(show(fresh), "", `new after ${JSON.stringify(patch)}`);
  }
  return n;
}

const channel = (view: object) => doc({
  low: { type: "line", points: [[0, 0], ["L", 0]], about: "Lower wall" }, high: { type: "line", points: [[0, 10], ["L", 10]], about: "Upper wall" },
  end: { type: "line", points: [["L/2", 0], ["L/2", 10]], about: "Cross-section" },
}, { params: { L: { value: 65, min: 8, max: 130, unit: "mm", label: "Length of the channel" } }, view: { mode: "2d", modes: ["2d"], ...view } });
test("a long channel has a picture of its own shape, and no shape is asked for and then refused", () => {
  const shape = (view: object) => check(channel(view)).issues.filter((i) => /stays empty|scene empty|aspect/.test(`${i.message} ${i.hint}`));
  assert.equal(show(shape({})), "");
  for (const aspect of [3.2, 5, 6.5]) assert.equal(show(shape({ aspect })), "", `aspect ${aspect}`);
  assert.equal(shape({ aspect: 0.8 }).length, 1);
  assert.equal(follow(channel({ aspect: 0.8 })), 1);
});

const pendulum = (len: number) => doc({
  rod: { type: "line", points: [[0, 0, 0], [0, "-l", 0]], about: "Rod" }, ball: { type: "sphere", at: [0, "-l", 0], r: 0.1, about: "Ball" },
  pull: { type: "arrow", at: [0, "-l", 0], vec: ["F", 0, 0], len, tone: "force", label: "$F$", about: "Pull on the ball" },
}, { params: { l: { value: 1.5, min: 0.3, max: 3, unit: "m", label: "Length of the rod" }, F: { value: 10, min: 8, max: 12, unit: "N", label: "Pull" } }, view: { mode: "3d" } });
test("the length that is told for an arrow is right at once, also where a slider makes the scene small", () => {
  for (const len of [0.001, 0.02, 0.055, 0.1]) follow(pendulum(len));
  assert.ok(follow(pendulum(0.001)) > 0);
  assert.ok(follow(pendulum(0.055)) > 0);
});

test("words that lie on each other get the place where they do not", () => {
  const d = doc({ bar: { type: "box", at: [0, 0, 0], size: [6, 3, 0.1], about: "Bar" }, a: { type: "label", at: [0, 2], text: "The first name" }, b: { type: "label", at: [0.2, 2.05], text: "The second name" } }, { view: { mode: "2d", modes: ["2d"] } });
  assert.equal(follow(d), 1);
});

test("two bodies that start together are two, and what belongs to one that has landed stops with it", () => {
  const d = doc({
    ground: { type: "ground", from: [-3, 0, 0], to: [25, 0, 0], about: "Ground" },
    ball: { type: "sphere", at: ["x", "y + 0.5", 0], r: 0.5, show: "y >= 0", about: "Ball" },
    ghost: { type: "sphere", at: ["8*t/s1", "(12*t/s1 - 5*(t/s1)^2) + 0.5", 0], r: 0.5, tone: "muted", about: "The same throw without air", show: "12*t/s1 - 5*(t/s1)^2 >= 0" },
  }, { time: { duration: 2.4 }, params: { s1: { value: 1, hidden: true, unit: "s" } }, states: { x: { init: 0, rate: "4/s1" }, y: { init: 0, rate: "(7 - 10*t/s1)/s1" } }, plots: { h: { y: ["y"] } } });
  const all = check(d).issues;
  assert.ok(!all.some((i) => i.message.includes("same place")), show(all));
  assert.ok(all.some((i) => i.message.startsWith('"ball" is gone') && i.hint!.includes("plots.h.y.0")), show(all));
  assert.ok(follow(d) > 0);
});

test("what is meant without doubt is taken", () => {
  const ok = (rest: object, nodes: object = {}) => {
    const r = check(doc({ b: { type: "sphere", r: 1, about: "Ball" }, ...nodes }, { time: { duration: 10 }, ...rest }));
    assert.equal(show(r.issues.filter((i) => i.level === "error")), "");
  };
  ok({ learn: [], cases: [] });
  ok({ vars: { p: { expr: "clamp((t - 2)/3, 0, 1)", unit: "1" } } });
  ok({ vars: { m: "max(1, 2, 3, 4, 5, 6, 7, 8, 9, one)" } });
  ok({}, { c: { type: "cylinder", axis: "x", from: [0, 0, 0], to: [1, 0, 0], r: 0.1, about: "Rod" } });
  ok({ vars: { Le: { expr: "one*3", tex: "L_e", label: "Length" } }, equations: { q: { tex: "\\sym{L_e} = 3" } } });
  ok({ vars: { q: "10/3.1" }, checks: [{ about: "A rounded value", expr: "q", equals: 3.23 }] });
  ok({ params: { R: { value: 0.2, hidden: true } }, checks: [{ about: "Nothing is left", expr: "R*(sin(pi) + 1e-16)", equals: 0 }] });
  // A mismatch stays one
  const bad = check(doc({ b: { type: "sphere", r: 1 } }, { time: { duration: 10 }, params: { k: { value: 2, unit: "1", hidden: true } }, vars: { p: { expr: "k*t", unit: "1" } } }));
  assert.ok(!bad.ok);
  const small = check(doc({ b: { type: "sphere", r: 1 } }, { params: { C: { value: 1e-12, unit: "F", hidden: true } }, checks: [{ about: "A small charge", expr: "C*0.01", equals: 0 }] }));
  assert.ok(!small.ok, "a small quantity is not rounding");
});

test("a letter that is no quantity gets no letter of another one, and needless fields are told to go", () => {
  const all = check(doc({ b: { type: "sphere", r: 1 } }, { equations: { q: { tex: "\\sym{F} = 1" } }, time: { duration: 1 } })).issues;
  assert.match(show(all), /Write it without/);
  assert.match(show(check(doc({ b: { type: "sphere", r: 1 } }, { vars: { v: { expr: "1", hidden: true } } })).issues), /\{"vars":\{"v":\{"hidden":null\}\}\}/);
});

test("what is wrong comes first, six at once, and polish waits", () => {
  const w = (message: string, path = "nodes"): Issue => ({ level: "warning", path, message });
  const polish = w("This case gives the start settings", "cases.0");
  const hard = w("Words overlap: a and b");
  const wrong = w("This body falls through the ground");
  const r = ranked([polish, hard, wrong, ...[1, 2, 3, 4, 5, 6].map((i) => w(`Fault ${i}`))]);
  assert.deepEqual([r.now.length, r.more, r.polish.length, r.now[0].message], [6, 2, 0, wrong.message]);
  assert.equal(ranked([polish]).polish.length, 1);
  assert.deepEqual(ranked([w("Same", "a"), w("Same", "b")]).now.map((f) => f.paths), [["a", "b"]]);
});

test("faults put into finished blocks go away with what the checker says", () => {
  let n = 0;
  for (const [id, patch] of [["simple-harmonic-phase", { view: { aspect: 6 } }], ["collision", { view: { aspect: 0.25 } }]] as [string, Patch][]) {
    const d = applyPatch(JSON.parse(readFileSync(new URL(`../../../blocks/json/${id}.json`, import.meta.url), "utf8")) as StemDoc, patch);
    assert.ok(compiled(compileBlock(d)));
    n += follow(d);
  }
  assert.ok(n >= 2, String(n));
});
