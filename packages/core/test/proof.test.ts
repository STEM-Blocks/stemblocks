/** The rules that keep a document from only looking right: empty checks, wrong constants, hidden units, and formulas that no check would miss. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "../src/check.ts";
import { momentsOf, prove } from "../src/proof.ts";
import type { StemDoc } from "../src/types.ts";

const base = {
  stem: 1 as const, id: "fall", title: "How a stone falls", about: "A stone falls from rest. The ground pulls it down.",
  params: { g: { value: 9.81, min: 1, max: 20, unit: "m/s^2" }, h: { value: 20, unit: "m", hidden: true } },
  states: { y: { init: "h", rate: "v", unit: "m" }, v: { init: 0, rate: "-g", unit: "m/s" } },
  vars: { fallen: { expr: "h - y", unit: "m" }, double: { expr: "2*fallen", unit: "m" } },
  time: { duration: 1 }, nodes: { s: { type: "sphere", r: 6, at: [0, "y", 0] } },
};
const doc = (more: object) => ({ ...base, ...more }) as unknown as StemDoc;
const said = (checks: object[], more: object = {}) => check(doc({ checks, ...more })).issues.map((i) => `${i.level} ${i.path} ${i.message}`).join("\n");

test("a check that cannot fail is an error", () => {
  const law = (c: object) => said([{ about: "Law", ...c }]);
  assert.doesNotMatch(law({ expr: "fallen", equals: "g*t^2/2", scale: "h" }), /checks/);
  assert.match(law({ expr: "1", equals: 1 }), /error checks\.0/);
  assert.match(law({ expr: "2 > 1" }), /error checks\.0/);
  assert.match(law({ expr: "double", equals: "2*(h - y)" }), /error checks\.0/, "the same formula by another name");
  assert.match(law({ expr: "fallen", equals: "g*t^2/2", tol: 1 }), /error checks\.0/);
  assert.match(law({ expr: "fallen", equals: "g*t^2/2 + 3*h", scale: "1e6*h" }), /error checks\.0\.scale/);
  assert.match(law({ expr: "v", equals: "-g*t", at: 10 }), /checks\.0/);
});

test("a value that is no number fails its check", () => {
  assert.match(said([{ about: "Law", expr: "fallen/(0*h)", equals: 0 }]), /error checks\.0/);
});

test("moments do not keep step with a swing", () => {
  const T = 24;
  const t = momentsOf(T);
  assert.deepEqual([t.length, t[0], t.at(-1)], [25, 0, T]);
  assert.ok(t.every((x, i) => i === 0 || x > t[i - 1]));
  assert.ok(Math.max(...t.map((x) => Math.abs(Math.sin(Math.PI * x)))) > 0.5, "one swing a second is not seen only where it is 0");
});

test("a constant of nature with a slip of the pen is told", () => {
  const R = (value: number) => said([], { params: { ...base.params, R: { value, unit: "J/(mol*K)", hidden: true } } });
  assert.match(R(8.134), /warning params\.R\.value .*8\.314/);
  assert.doesNotMatch(R(8.314), /params\.R/);
});

test("a setting without a unit does not hide a mismatch", () => {
  const p = (unit?: string) => said([], { params: { ...base.params, u: { value: 2, hidden: true, ...(unit && { unit }) } }, vars: { x: { expr: "u*t", unit: "m" } } });
  assert.match(p(), /warning params\.u Has no unit/);
  assert.doesNotMatch(p("m/s"), /params\.u|vars\.x/);
});

test("each formula is changed a little, and what no check notices is named", () => {
  const shown = { story: [{ id: "a", title: "A", say: "It fell {fallen:2} and {double:2}." }] };
  const weak = prove(doc({ ...shown, checks: [{ about: "It falls", expr: "y <= h" }] }));
  assert.ok(weak.open.some((o) => o.name === "double") && weak.caught < weak.tried);
  const law = [{ about: "Fall", expr: "fallen", equals: "g*t^2/2", scale: "h" }, { about: "Twice", expr: "double", equals: "g*t^2", scale: "h" }];
  const strong = prove(doc({ ...shown, checks: law }));
  assert.deepEqual([strong.open, strong.caught], [[], strong.tried]);
});

test("rounding and a moment after the end count the same in both tests", () => {
  const x = { params: { x: { value: 0, min: 0, max: 1 } }, states: {}, vars: { delta: "2*x" }, readouts: ["delta"], nodes: { s: { type: "sphere", r: 1, at: ["x + t", 0, 0] } } };
  const tiny = doc({ ...x, checks: [{ about: "Rounding", expr: "x + 1e-14", equals: "x" }] });
  assert.doesNotMatch(check(tiny).issues.map((i) => `${i.level} ${i.path}`).join(), /error/);
  assert.doesNotThrow(() => prove(tiny));
  const late = doc({ ...x, vars: { delta: { expr: "2*x", unit: "1" } }, checks: [{ about: "Late", expr: "delta", equals: "x + x", at: 2 }] });
  assert.deepEqual(prove(late).open, []);
  const lost = said([{ about: "Cancels", expr: "(x + 1e-16*x) - x + 1e-17*x", equals: "1.1e-16*x", scale: "x" }], { ...x, params: { x: { value: 1, min: 0.5, max: 2 } } });
  assert.doesNotMatch(lost, /error checks/);
});
