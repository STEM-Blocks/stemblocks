/** What stands beside the scene can be read: charts that hold what they draw, rows that say what they show, controls with words. */
import assert from "node:assert/strict";
import test from "node:test";
import { beside } from "../src/apart.ts";
import { layout, readAt, restOf, type Chart, type Sheet } from "../src/chart.ts";
import { check } from "../src/check.ts";
import { copyEnv } from "../src/expr.ts";
import { lastAt, markerOf, samplePlot } from "../src/plot.ts";
import type { LineItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (more: object) => ({ stem: 1, id: "x", title: "Test", about: "A test of what stands beside the scene.", nodes: { a: { type: "sphere", r: 1 } }, ...more }) as unknown as StemDoc;
const chart = (d: StemDoc): { s: Stem; c: Chart } => {
  const s = new Stem(d);
  const sheets: Sheet[] = s.block.plots.map((plot) => ({ plot, curves: samplePlot(plot, s.sim, copyEnv(s.env)) }));
  return { s, c: layout(sheets, 400, { doc: s.block.doc, locale: "en", env: s.env })[0] };
};
const said = (d: StemDoc) => check(d).issues.map((i) => `${i.path} ${i.message} ${i.hint ?? ""}`).join("\n");

const spectrum = (more: object = {}) => doc({
  params: { N: { value: 5, min: 1, max: 20, step: 1, label: "Highest harmonic" } },
  plots: { s: { over: { k: [1, 20] }, now: "N", y: [{ expr: "k <= N ? (k % 2)/k : 0", as: "stems", label: "In the sum" }, { expr: "k > N ? (k % 2)/k : 0", as: "stems", label: "Left out" }], points: { n: { x: "N", y: "1/N", label: "N" } }, ...more } },
});
test("a stem of no height gives way to the one of another group, and one quiet dot stays where all are 0", () => {
  const { s, c } = chart(spectrum());
  // k = 1 is in the sum, k = 2 is in no group, k = 7 is left out
  assert.deepEqual([restOf(c, 0, 0), restOf(c, 1, 0)], [undefined, "gone"]);
  assert.deepEqual([restOf(c, 0, 1), restOf(c, 1, 1)], ["quiet", "gone"]);
  assert.deepEqual([restOf(c, 0, 6), restOf(c, 1, 6)], ["gone", undefined]);
  const now = markerOf(c.plot, s.sim, copyEnv(s.env))!;
  assert.deepEqual(readAt(c.plot, now).map(Number.isFinite), [true, false]);
});
test("the mark of a point on a stem is a ring, and its name stands right above it", () => {
  const d = spectrum();
  delete (d.plots!.s as { now?: unknown }).now;
  const [p] = chart(d).c.points;
  assert.ok(p.on && p.on > 3.4);
  assert.equal(p.anchor, "middle");
  assert.equal(p.tx, p.x);
  assert.ok(p.y - p.ty < 14);
});
test("a range that follows the values has room for the dots, whatever the height of the chart", () => {
  const { c } = chart(spectrum({ high: 80 }));
  assert.ok(c.Y(1) - c.t >= 3.4, `${c.Y(1) - c.t}`);
});

test("a curve gets more samples where it bends, never many more, and a straight line none", () => {
  const sample = (expr: string, over: object = { x: [0, 6.2831853] }) => {
    const { s, c } = chart(doc({ plots: { p: { over, y: [expr] } } }));
    void s;
    return c.curves;
  };
  assert.equal(sample("2*x").ys[0].length, 241);
  assert.equal(sample("sin(x)").ys[0].length, 241);
  const fast = sample("sin(40*x)");
  assert.ok(fast.ys[0].length > 480 && fast.ys[0].length <= 721, `${fast.ys[0].length}`);
  // Between two samples the straight line stays close to the curve
  let worst = 0;
  for (let i = 1; i < fast.run.length; i++) worst = Math.max(worst, Math.abs((fast.ys[0][i] + fast.ys[0][i - 1]) / 2 - Math.sin(20 * (fast.run[i] + fast.run[i - 1]))));
  assert.ok(worst < 0.03, `${worst}`);
  assert.ok(fast.run.every((v, i) => !i || v > fast.run[i - 1]));
  // Steps that the author asks for stay as they are
  assert.equal(sample("sin(40*x)", { x: [0, 6.2831853, 50] }).ys[0].length, 51);
});
test("the last sample before a moment is found where samples are not even", () => {
  assert.deepEqual([-1, 0, 0.5, 1.2, 9].map((v) => lastAt([0, 1, 1.1, 1.3, 4], v)), [-1, 0, 0, 2, 4]);
});

test("a fixed range that cuts off a stem is named, with one that holds it", () => {
  const cut = said(spectrum({ range: [0, 0.8] }));
  assert.match(cut, /plots\.s\.range The range cuts off stems of "In the sum": up to 1, and the chart ends at 0\.8.*"range": \[0, 1\.1\]/);
  assert.doesNotMatch(said(spectrum({ range: [0, 1.1] })), /cuts off/);
});
test("a line may run out of a fixed range", () => {
  const params = { A: { value: 1, min: 0.5, max: 3, label: "Size of the wave" } };
  const hump = said(doc({ params, plots: { p: { over: { x: [0, 3.14] }, range: [0, 1.2], y: ["A*sin(x)"] } } }));
  assert.doesNotMatch(hump, /cuts off/);
  assert.doesNotMatch(said(doc({ params, plots: { p: { over: { x: [0, 0.99] }, range: [0, 10], y: ["A/(1 - x)"] } } })), /cuts off/);
});

test("a name leaves out the symbol that stands beside it, with its equation", () => {
  assert.equal(beside("Weight W = m g", "W"), "Weight");
  assert.equal(beside("Air drag D = -c v", "D"), "Air drag");
  assert.equal(beside("Torque M = r × F about the origin", "\\vec{M}"), "Torque about the origin");
  assert.equal(beside("Torque $M = r \\times F$ about the origin", "\\vec M"), "Torque about the origin");
  assert.equal(beside("Force F at the end of the wrench", "\\vec{F}"), "Force at the end of the wrench");
  assert.deepEqual(beside({ en: "Force F at the end", id: "Gaya F di ujung" }, "F"), { en: "Force at the end", id: "Gaya di ujung" });
  // An article, another symbol, and a name that is only a symbol stay
  assert.equal(beside("Force on a wall", "a"), "Force on a wall");
  assert.equal(beside("Force F_1", "F_2"), "Force F_1");
  assert.equal(beside("M", "M"), "M");
});

const arrow = (about: string, more: object = {}) => doc({
  params: { v: { value: 2, min: 1, max: 5, unit: "m/s", label: "Speed" }, c: { value: 0.5, min: 0.1, max: 1, unit: "N s/m", label: "Damping" } },
  readouts: [{ expr: "c*v", label: "Drag force", unit: "N" }],
  nodes: { a: { type: "sphere", r: 0.3 }, d: { type: "arrow", at: [0, 0, 0], vec: ["-v*1", 0, 0], len: 0.5, label: "D", about, ...more } },
});
test("an arrow that is called a force and shows a velocity is named, with the formula of the force", () => {
  assert.match(said(arrow("Air drag D = -c v, against the motion")), /nodes\.d The legend says "Air drag", but its value is in m\/s, the unit of a velocity .*"value": "c\*v", "unit": "N"/);
  assert.doesNotMatch(said(arrow("Air drag D = -c v", { legend: { value: "c*v", unit: "N" } })), /The legend says/);
  assert.doesNotMatch(said(arrow("Velocity of the ball")), /The legend says/);
  assert.match(said(arrow("Velocity of the ball", { vec: ["c*v", 0, 0] })), /The legend says "Velocity of the ball", but its value is in N, the unit of a force/);
});

test("a control that is only a letter is asked for words, when the document has them", () => {
  const one = (p: object) => said(doc({ params: { N: { value: 5, min: 1, max: 40, step: 1, ...p } }, readouts: [{ expr: "N", label: "Count" }] }));
  assert.match(one({ label: "N", about: "Highest harmonic in the sum" }), /params\.N\.label The control is only called "N".*"label": "Highest harmonic", "tex": "N"/);
  assert.match(one({ label: "x_q", unit: "m" }), /only called "x_q".*"tex": "x_q"/);
  assert.doesNotMatch(one({ label: "N" }), /only called/);
  assert.doesNotMatch(one({ label: "Highest harmonic", about: "Highest harmonic in the sum" }), /only called/);
});

test("two points at one x are both seen, and the name of the upper one stands above", () => {
  const point = (y: string, side: string) => ({ type: "point", on: "ax", at: ["q", y, 0], label: `{${y}}`, side });
  const s = new Stem(doc({
    params: { q: { value: 1, min: -3, max: 3, label: "Place" } }, vars: { low: "0.98 + 0*q", high: "1 + 0*q" }, view: { mode: "2d" },
    nodes: { ax: { type: "axes", x: [-3, 3], y: [-1.6, 1.6] }, one: point("low", "right"), two: point("high", "left") },
  }));
  const items = s.items();
  const side = (id: string) => items.find((i) => i.t === "label" && i.node === id) as { side: string } | undefined;
  assert.equal(side("one")!.side, "bottom-right");
  assert.equal(side("two")!.side, "top-left");
  // The one below is a ring, which is a line that comes back to its start
  const ring = items.find((i): i is LineItem => i.t === "line" && i.node === "one" && i.width === 2.25);
  assert.ok(ring);
  assert.ok(!items.some((i) => i.t === "line" && i.node === "two" && i.width === 2.25));
});

test("a point is drawn again when the other one at its x passes it", () => {
  const s = new Stem(doc({
    params: { q: { value: 0.98, min: 0, max: 1.5, label: "Height" } }, view: { mode: "2d" },
    nodes: { ax: { type: "axes", x: [-3, 3], y: [-1.6, 1.6] }, one: { type: "point", on: "ax", at: [1, "q", 0], label: "A" }, two: { type: "point", on: "ax", at: [1, 1, 0], label: "B" } },
  }));
  const sides = () => ["one", "two"].map((id) => (s.items().find((i) => i.t === "label" && i.node === id) as { side: string }).side);
  assert.deepEqual(sides(), ["bottom-right", "top-right"]);
  s.set({ q: 1.02 });
  assert.deepEqual(sides(), ["top-right", "bottom-right"]);
});

test("stems returning 0 in an excluded branch with now are warned to use none", () => {
  const make = (fallback: string) => said(doc({
    params: { N: { value: 3, min: 1, max: 10, step: 1, label: "Count" } },
    plots: {
      spec: {
        title: "Spectrum",
        over: { k: [1, 10, 9] },
        now: "N",
        y: [
          { expr: `k <= N ? 1/k : ${fallback}`, as: "stems", label: "Included", tone: "accent" },
          { expr: `k > N ? 1/k : ${fallback}`, as: "stems", label: "Excluded", tone: "muted" },
        ],
      },
    },
  }));
  assert.match(make("0"), /returns 0 in its excluded branch.*none/);
  assert.doesNotMatch(make("none"), /returns 0 in its excluded branch/);
});

test("unlabelled curves in multi-curve plots and axes scenes are warned", () => {
  const multiPlot = said(doc({
    plots: { p: { over: { x: [0, 3] }, y: [{ expr: "sin(x)", label: "Sine" }, { expr: "cos(x)" }] } },
  }));
  assert.match(multiPlot, /plots\.p\.y\.1.*no label/);
  const labelledPlot = said(doc({
    plots: { p: { over: { x: [0, 3] }, y: [{ expr: "sin(x)", label: "Sine" }, { expr: "cos(x)", label: "Cosine" }] } },
  }));
  assert.doesNotMatch(labelledPlot, /no label/);

  const axesScene = said(doc({
    nodes: {
      ax: { type: "axes", x: [-3, 3], y: [-1, 1] },
      sum: { type: "line", on: "ax", curve: { at: ["x", "sin(x)", 0], over: { x: [-3, 3, 20] } }, label: "Partial sum" },
      harm: { type: "line", on: "ax", curve: { at: ["x", "0.5*sin(3*x)", 0], over: { x: [-3, 3, 20] } } },
    },
  }));
  assert.match(axesScene, /nodes\.harm.*no label or legend/);
});

test("raw abbreviated control labels and bare code-word choices are warned", () => {
  const badFn = said(doc({
    params: {
      fn: { label: "Curve fn", value: 0, options: [{ label: "root", value: 0 }, { label: "line", value: 1 }, { label: "bump", value: 2 }] },
    },
  }));
  assert.match(badFn, /params\.fn\.label.*raw code abbreviation/);
  assert.match(badFn, /params\.fn\.options.*bare code words/);

  const goodFn = said(doc({
    params: {
      fn: { label: "Curve $f(x)$", value: 0, options: [{ label: "√x", value: 0 }, { label: "x/2", value: 1 }, { label: "1 + sin(x)/2", value: 2 }] },
      showBell: { label: "Normal curve", value: 0, options: [{ label: "Hidden", value: 0 }, { label: "Shown", value: 1 }] },
    },
  }));
  assert.doesNotMatch(goodFn, /raw code abbreviation|bare code words/);
});

test("raw backticks, unescaped or double-escaped LaTeX, and internal names in visible text are warned", () => {
  const messy = said(doc({
    vars: { uCircle: { expr: "2.5", label: "Circle speed" }, range0: { expr: "100", label: "Vacuum range" } },
    nodes: { a: { type: "sphere", r: 1, label: "range0 {range0}" } },
    story: [
      { id: "s1", title: "At speed uCircle", say: "Wait: `r` has \\theta and $\\\\det(A) = 0$." },
    ],
  }));
  assert.match(messy, /nodes\.a\.label.*internal name "range0"/);
  assert.match(messy, /story\.0\.title.*internal name "uCircle"/);
  assert.match(messy, /story\.0\.say.*raw backticks/);
  assert.match(messy, /story\.0\.say.*LaTeX/);

  const clean = said(doc({
    vars: { uCircle: { expr: "2.5", label: "Circle speed" }, range0: { expr: "100", label: "Vacuum range" } },
    nodes: { a: { type: "sphere", r: 1, label: "Vacuum range {range0}" } },
    story: [
      { id: "s1", title: "At the circle speed", say: "At speed {uCircle}, the angle $\\theta$ gives $\\det(A) = 0$." },
    ],
  }));
  assert.doesNotMatch(clean, /internal name|raw backticks|LaTeX/);
});

test("magnitude labels whose live value can be negative are warned, and abs() or non-negative values pass", () => {
  const signed = said(doc({
    params: { az: { label: "Angle", value: 90, min: -180, max: 180, unit: "deg" } },
    vars: {
      Mz: { expr: "30 * sin(az * pi / 180)", label: "Torque z", unit: "N m" },
      M: { expr: "sqrt(Mz * Mz)", label: "Torque size", unit: "N m" },
    },
    plots: {
      p: {
        over: { a: [0, 180, 18] },
        y: [{ expr: "abs(Mz)", label: "Torque", unit: "N m" }],
        points: {
          bad: { label: "|Mz| = {Mz:1}", x: "az", y: "abs(Mz)" },
          goodAbs: { label: "|Mz| = {abs(Mz):1|N m}", x: "az", y: "abs(Mz)" },
          goodPos: { label: "|M| = {M:1}", x: "az", y: "M" },
        },
      },
    },
  }));
  assert.match(signed, /plots\.p\.points\.bad\.label Magnitude label "\|Mz\| = \{Mz:1\}" can print a negative value.*abs\(Mz\):1\|N m/);
  assert.doesNotMatch(signed, /goodAbs|goodPos/);
});
