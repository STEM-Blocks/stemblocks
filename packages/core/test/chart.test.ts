import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "../src/check.ts";
import { shutIn } from "../src/guess.ts";
import { about, bars, BOLD, edges, layout, open, pointsNow, seen, stretches, type Chart, type PointName, type Sheet } from "../src/chart.ts";
import { copyEnv } from "../src/expr.ts";
import { through } from "../src/math.ts";
import { markerOf, samplePlot, stacks, ticks, ticksAcross } from "../src/plot.ts";
import { told } from "../src/shown.ts";
import { Stem } from "../src/stem.ts";
import { compileBlock, type Block } from "../src/block.ts";
import { Sim } from "../src/model.ts";
import type { StemDoc } from "../src/types.ts";

const base = { stem: 1, id: "x", title: "Test", about: "A test of charts.", time: { duration: 4 }, params: { n: { value: 3, min: 1, max: 9, step: 2 } }, nodes: { a: { type: "sphere", r: 1 } } };
const make = (plots: object, more: object = {}, w = 300) => {
  const s = new Stem({ ...base, ...more, plots } as unknown as StemDoc);
  const sheets: Sheet[] = s.block.plots.map((plot) => ({ plot, curves: samplePlot(plot, s.sim, copyEnv(s.env)) }));
  return { s, sheets, charts: stacks(s.block.plots).flatMap((g) => layout(g.map((p) => sheets.find((q) => q.plot === p)!), w, { doc: s.block.doc, locale: "en" })) };
};

test("the left margin has room for the longest number, or a power of ten goes into the name", () => {
  const { charts: [small, long, huge] } = make({ a: { y: ["t"] }, b: { y: ["-12345*t"] }, c: { y: [{ expr: "3e8*t", unit: "J" }] } });
  assert.ok(long.l > small.l, `${long.l} > ${small.l}`);
  assert.match(huge.yName, /10⁹ J/);
  assert.ok(huge.yt.every((q) => q.s.length < 4), huge.yt.map((q) => q.s).join());
  assert.equal(huge.l, small.l);
});
test("a curve that is level but for rounding gets the scale of a level one", () => {
  // Two equal weights on a pulley: the tensions differ in the last digit only
  const { charts: [c], sheets } = make({ a: { y: ["30.933083785880527 + 3.6e-15*floor(t)", "30.93308378588053"] } });
  const [lo, hi] = sheets[0].curves.y;
  assert.ok(lo < 29 && hi > 32, `${lo} to ${hi}`);
  assert.ok(c.yt.length > 1 && c.yt.length < 8, c.yt.map((q) => q.s).join());
  // A range that somebody typed too narrow comes to an end as well
  assert.ok(ticks(30.933083785880527, 30.93308378588053, 3).length < 8);
  assert.ok(ticks(1e17, 1e17 + 16, 4).length < 8);
});
test("on a log axis every power of ten is equally far from the next", () => {
  const { charts: [c] } = make({ a: { over: { w: [1, 10000] }, log: "both", y: ["1/w"] } });
  for (const [f, k] of [[c.X, 1], [c.Y, -1]] as const) {
    const d = [1, 2, 3].map((p) => f(10 ** (k * p)) - f(10 ** (k * (p - 1))));
    assert.ok(Math.abs(d[0]) > 5 && Math.abs(d[0] - d[1]) < 1e-6 && Math.abs(d[1] - d[2]) < 1e-6, d.join());
  }
  assert.ok(Math.abs(c.xAt(c.X(37)) - 37) < 1e-6);
});
test("check says so when a log axis has nothing above zero", () => {
  const said = (expr: string) => check({ ...base, plots: { a: { log: "y", y: [expr] } } }).issues.filter((i) => i.path === "plots.a.log");
  assert.equal(said("-1 - t").length, 1);
  assert.equal(said("1 + t").length, 0);
});
test("bars start at zero, keep apart, and two series share the room", () => {
  const { s, charts: [c] } = make({ a: { over: { k: [0, 4] }, y: [{ expr: "k - 2", as: "bars" }, { expr: "k", as: "bars" }] } });
  const [p, q] = [bars(c, 0, s.env), bars(c, 1, s.env)];
  assert.equal(p.length, 5);
  assert.ok(Math.abs(p[0][1] - c.Y(0)) < 1e-6 && Math.abs(p[0][3] - c.Y(-2)) < 1e-6, "a negative bar hangs from zero");
  assert.ok(Math.abs(p[4][3] - c.Y(0)) < 1e-6 && Math.abs(p[4][1] - c.Y(2)) < 1e-6);
  for (let i = 0; i < 5; i++) assert.ok(p[i][2] <= q[i][0] + 1e-6 && (i === 4 || q[i][2] < p[i + 1][0]));
  assert.ok(p[0][0] >= c.l && q[4][2] <= c.r + 1e-6, "the outer bars are whole");
});
test("stems of whole numbers stand on whole numbers, and so do the ticks", () => {
  const { sheets, charts: [c] } = make({ a: { over: { k: [1, 12] }, y: [{ expr: "1/k", as: "stems" }] } });
  assert.deepEqual([...sheets[0].curves.xss[0]], Array.from({ length: 12 }, (_, i) => i + 1));
  assert.ok(c.xt.length > 1 && c.xt.every((q) => Number.isInteger(q.v)));
});
test("bars that stand beside their whole number still have whole ticks", () => {
  const y = [{ expr: "k", x: "k - 0.2", as: "bars", width: 0.38 }, { expr: "2*k", x: "k + 0.2", as: "bars", width: 0.38 }];
  for (const w of [300, 600]) {
    const { charts: [c] } = make({ a: { over: { k: [1, 9] }, y } }, {}, w);
    assert.ok(c.xt.length > 1 && c.xt.every((q) => Number.isInteger(q.v)), `${w}: ${c.xt.map((q) => q.v)}`);
  }
  const { charts: [c] } = make({ a: { over: { q: [0, 1] }, y: ["q"] } });
  assert.ok(c.xt.some((q) => !Number.isInteger(q.v)), "a smooth axis keeps its parts");
});
test("a parameter with whole steps is sampled at its steps only", () => {
  const { sheets } = make({ a: { over: { n: [1, 9] }, y: ["n^2"] } });
  assert.deepEqual([...sheets[0].curves.xss[0]], [1, 3, 5, 7, 9]);
});
test("charts below each other share the axis and its numbers stand once", () => {
  const { charts: [a, b, c] } = make({ a: { y: ["t"] }, b: { under: "a", y: ["50000*t"] }, c: { over: { u: [0, 1] }, y: ["u"] } });
  assert.deepEqual([a.l, a.r], [b.l, b.r]);
  for (const v of [0, 1.3, 4]) assert.equal(a.X(v), b.X(v));
  assert.ok(a.xt.every((q) => !q.s) && b.xt.some((q) => q.s));
  assert.equal(a.xName, "");
  assert.ok(c.xt.some((q) => q.s));
});
test("under needs a plot that exists, and no circle", () => {
  const said = (plots: object) => check({ ...base, plots }).issues.filter((i) => i.level === "error").map((i) => i.message).join();
  assert.match(said({ a: { y: ["t"] }, b: { under: "aa", y: ["t"] } }), /no plot "aa"/);
  assert.notEqual(said({ a: { under: "b", y: ["t"] }, b: { under: "a", y: ["t"] } }), "");
});
test("the name of a point fills its values and its maths", () => {
  const points = { p: { x: 2, y: 2, label: "Top {2*n:2|m}" }, q: { x: 1, y: 1, label: { en: "At {n}", de: "Bei {n:2}" } }, r: { x: 3, y: 3, label: "$x_{0} = {t:2}$" }, s: { x: 0, y: 0 } };
  const { s, sheets: [{ plot }], charts: [c] } = make({ a: { y: ["t"], points } }, { params: { n: { value: 1.5, min: 1, max: 9, unit: "kg" } } });
  assert.deepEqual(c.points.map((q) => q.s), ["Top 3.0\u202fm", "At 1.50\u202fkg", "x₀ = 0 s", "s"]);
  assert.ok(plot.lively && plot.deps.includes(s.block.program.t), "a value that runs is written again");
  s.set({ n: 4 });
  s.seek(2);
  s.sim.at(2);
  const [next] = layout([{ plot, curves: samplePlot(plot, s.sim, copyEnv(s.env)) }], 300, { doc: s.block.doc, locale: "de" });
  s.sim.at(0);
  assert.deepEqual(next.points.map((q) => q.s).slice(0, 3), ["Top 8,0\u202fm", "Bei 4,0\u202fkg", "x₀ = 2,0 s"], "the values are those of its moment");
  assert.ok(!make({ a: { y: ["t"], points: { p: { x: 1, y: 1, label: "{n}" } } } }).sheets[0].plot.lively);
});
test("an unknown name in the name of a point is an error", () => {
  const { issues } = check({ ...base, plots: { a: { y: ["t"], points: { p: { x: 1, y: 1, label: "At {nn}" } } } } });
  assert.ok(issues.some((i) => i.level === "error" && i.path === "plots.a.points.p.label"), JSON.stringify(issues));
});
test("names of points stay inside the chart, off the curve and off each other", () => {
  for (const f of ["sin(t)", "t^2", "exp(-t)", "-t", "abs(t - 2) - 1"]) for (const w of [240, 460]) {
    const at = (x: number) => f.replace(/(?<![a-z])t/g, `(${x})`);
    const points = Object.fromEntries([0, 1.4, 2, 4].map((x, i) => [`p${i}`, { x, y: at(x), label: ["Start", "Middle", "Turn", "The very end"][i] }]));
    const { charts: [c] } = make({ a: { y: [f], points } }, {}, w);
    const box = c.points.map((q) => {
      const long = q.s.length * 13 * 0.55;
      const x = q.anchor === "end" ? q.tx - long : q.anchor === "start" ? q.tx : q.tx - long / 2;
      return [x + 3, q.ty - 8, x + long - 3, q.ty] as const;
    });
    const { xss, ys } = c.curves;
    box.forEach((b, i) => {
      assert.ok(b[0] >= c.l - 1 && b[2] <= c.w + 1 && b[1] >= 0 && b[3] <= c.b, `${f} ${w}: "${c.points[i].s}" is inside`);
      let hit = 0;
      for (let k = 1; k < ys[0].length; k++) hit += through(b, [c.X(xss[0][k - 1]), c.Y(ys[0][k - 1])], [c.X(xss[0][k]), c.Y(ys[0][k])]);
      assert.ok(hit < 9, `${f} ${w}: the curve runs ${hit} px through "${c.points[i].s}"`);
      box.slice(i + 1).forEach((o) => assert.ok(Math.min(b[2], o[2]) <= Math.max(b[0], o[0]) || Math.min(b[3], o[3]) <= Math.max(b[1], o[1]), `${f} ${w}: names apart`));
    });
  }
});
test("a side of a point may be a formula", () => {
  const side = (n: number, src = "n > 4 ? left : right") => make({ a: { y: ["t"], points: { p: { x: 2, y: 2, side: src } } } }, { params: { n: { value: n, min: 1, max: 9 } } }).charts[0].points[0].side;
  assert.deepEqual([side(2), side(8)], ["right", "left"]);
  assert.equal(side(8, 'n > 4 ? "left" : "right"'), "left", "quotes do no harm");
});

const story = [{ id: "a", title: "A", at: 0, until: 1, say: "One." }, { id: "b", title: "B", at: 1, until: 4, say: "Two.", ask: { question: "Which?", options: [{ text: "Up", right: true, reply: "Yes." }, { text: "Down", reply: "No." }] } }, { id: "c", title: "C", say: "Three." }];
test("while a question lies ahead the future is closed, and the answer opens it", () => {
  const { s } = make({ a: { y: ["t"] } }, { story });
  assert.equal(s.ahead, false, "outside the story");
  s.goto("a");
  assert.equal(s.ahead, true);
  s.goto("b");
  assert.equal(s.ahead, true);
  s.answer(0);
  assert.equal(s.ahead, false);
});
test("with future: false a chart keeps the run to itself outside the story too", () => {
  const { s, charts } = make({ a: { y: ["t"] }, b: { y: ["t"], future: false }, c: { y: ["t"], future: true } }, { story });
  const shut = () => charts.map((c) => shutIn(s, c.plot));
  assert.deepEqual(shut(), [false, true, false], "before the story");
  s.goto("b");
  assert.deepEqual(shut(), [true, true, false], "while the question waits");
  s.answer(0);
  assert.deepEqual(shut(), [false, false, false], "after the answer");
});
test("the scale before the answer does not end where the curve will", () => {
  const { sheets: [q] } = make({ a: { y: ["t < 1 ? 1 : 1 + 3*(t - 1)"] } });
  const o = open(q.plot, q.curves);
  assert.ok(o.y[1] > 10.5 && o.y[0] <= 0, o.y.join());
  assert.deepEqual(o.x, q.curves.x);
});

test("numbers below an axis keep apart, also the last one that moves inwards", () => {
  for (const w of [250, 310, 420, 600]) for (const hi of [1, 7, 90, 5000, 80000]) {
    const at = ticksAcross(hi / 25, hi, w);
    assert.ok(at.length >= 1);
    if (at.length < 2) continue;
    const long = Math.max(...at.map((v) => v.toLocaleString("en").length)) * 7;
    const step = ((at[1] - at[0]) / (hi - hi / 25)) * w * 0.85;
    assert.ok(step >= long * (at.at(-1)! > hi * 0.99 ? 1.5 : 1), `${w} px to ${hi}: ${at}`);
  }
});
test("a curve that leaves a fixed range ends exactly on the edge, and comes back there", () => {
  const { charts: [c] } = make({ a: { range: [-1, 1], y: ["2*(t - 2)", "20*sin(20*t)", "5", "1"] } });
  const [run, ...more] = stretches(c, 0);
  assert.equal(more.length, 0);
  // 2(t - 2) is -1 at 1.5 and 1 at 2.5, whatever the samples are
  for (const [q, x, y] of [[run.p[0], 1.5, c.b], [run.p.at(-1)!, 2.5, c.t]] as const) assert.ok(Math.abs(q[0] - c.X(x)) < 1e-6 && Math.abs(q[1] - y) < 1e-6, `${q} is not ${c.X(x)}, ${y}`);
  const all = stretches(c, 1);
  assert.ok(all.length > 20, `${all.length} pieces`);
  assert.ok(all.every((r) => r.p.every(([, y]) => y >= c.t - 1e-6 && y <= c.b + 1e-6)));
  assert.equal(stretches(c, 2).length, 0, "nothing is drawn of a curve that is never inside");
  assert.equal(stretches(c, 3).length, 1, "a curve on the edge is inside");
  assert.ok(Number.isNaN(seen(c, 5)) && Math.abs(seen(c, 1) - c.t) < 1e-9);
});
test("an area goes along the edge while its curve is outside", () => {
  const { charts: [c] } = make({ a: { range: [-1, 1], y: [{ expr: "2*(t - 2)", fill: true }] } });
  const [run, ...more] = edges(c, 0);
  assert.equal(more.length, 0);
  assert.ok(Math.abs(run.p[0][0] - c.X(0)) < 1e-6 && Math.abs(run.p.at(-1)![0] - c.X(4)) < 1e-6);
  const near = run.p.filter(([x]) => Math.abs(x - c.X(1.5)) < 1e-6);
  assert.ok(near.length >= 1 && near.every((q) => Math.abs(q[1] - c.b) < 1e-6), "it has a corner at the crossing");
});

test("a curve over a parameter solves the motion again only when it shows the motion", () => {
  const block = compileBlock({
    stem: 1, id: "x", title: "x", about: "A test of charts.", time: { duration: 2 }, params: { k: { value: 1, min: 0.5, max: 2, label: "k" } },
    states: { y: { init: 1, rate: "-k*y" } }, vars: { half: "ln(2)/k", late: "y*2" }, nodes: { a: { type: "sphere", r: 1 } },
    plots: { still: { over: { k: [0.5, 2] }, y: ["half"] }, moving: { over: { k: [0.5, 2] }, y: ["late"] } },
  } as never) as Block;
  const [still, moving] = block.plots;
  assert.deepEqual([still.solve, moving.solve], [false, true]);
  const sim = new Sim(block.program);
  const e = sim.at(1);
  const at = (p: typeof still, k: number) => {
    const c = samplePlot(p, sim, new Float64Array(e.length), 3);
    return c.ys[0][c.xs.findIndex((x) => Math.abs(x - k) < 1e-9)];
  };
  assert.ok(Math.abs(at(still, 0.5) - Math.log(2) / 0.5) < 1e-9);
  assert.ok(Math.abs(at(moving, 2) - 2 * Math.exp(-2)) < 1e-5);
});

test("maths between dollar signs is read in plot titles, axis names, category names and checked for typos", () => {
  const { charts: [c, b] } = make({
    a: {
      title: "Wave $y(t)$",
      xLabel: "Time $t$ (\\$1)",
      yLabel: "Height $y_0$",
      right: { label: "Phase $\\phi$" },
      y: [{ expr: "sin(t)", label: "Signal $\\alpha$" }, { expr: "cos(t)", axis: "right", unit: "rad", label: "Phase $\\phi$" }],
    },
    b: {
      over: { k: [0, 1] },
      names: ["$x_0$", "$x_1$"],
      y: [{ expr: "k + 1", as: "bars" }],
    },
  });
  assert.equal(c.xName, "Time t ($1) (s)");
  assert.equal(c.yName, "Height y₀");
  assert.equal(c.y2?.name, "Phase φ (rad)");
  assert.deepEqual(b.xt.map((q) => q.s), ["x₀", "x₁"]);
  const bad = check({ ...base, plots: { p: { title: "Bad $\\alpah$", xLabel: "$\\btea$", yLabel: "$\\gama$", y: [{ expr: "t", label: "$\\dlta$" }] } } }).issues;
  for (const path of ["plots.p.title", "plots.p.xLabel", "plots.p.yLabel", "plots.p.y.0.label"]) {
    assert.ok(bad.some((i) => i.path === path), `missing warning for ${path}: ${JSON.stringify(bad)}`);
  }
});

test("compact charts keep heights chosen by the author and equal scales", () => {
  const { s, sheets, charts } = make({ a: { y: ["t"] }, b: { high: 180, y: ["t"] }, c: { equal: true, y: ["t"] } });
  const small = sheets.map((sheet) => layout([sheet], 300, { doc: s.block.doc, locale: "en", compact: true })[0]);
  assert.ok(small[0].h < charts[0].h);
  assert.equal(small[1].h, charts[1].h);
  assert.equal(small[2].h, charts[2].h);
});

test("paused readings use one shared parameter on a local axis without moving the scan", () => {
  const plot = { over: { x: [0, 5] }, now: "t", y: ["x", "2*x"] };
  const points = { a: { x: "n", y: "n" }, b: { x: "n", y: "2*n" } };
  const { s } = make({ scan: { ...plot, points }, mixed: { ...plot, points: { ...points, c: { x: 2, y: 4 } } } });
  const [scan, mixed] = s.block.plots;
  const read = (paused: boolean) => markerOf(scan, s.sim, copyEnv(s.sim.at(1)), paused);
  s.seek(1);
  assert.deepEqual(read(true)?.y, [3, 6]);
  assert.deepEqual(read(false)?.y, [1, 2]);
  assert.equal(mixed.probe, undefined);
  s.set({ n: 9 });
  assert.equal(read(true)?.x, 1);
});

test("a unit in the name of an axis is written once", () => {
  const name = (yLabel: string, unit: string, xLabel = "t") => make({ a: { yLabel, xLabel, xUnit: "s", y: [{ expr: "t", unit }] } }).charts[0];
  assert.equal(name("y, m", "m").yName, "y (m)");
  assert.equal(name("Energy, J", "J").yName, "Energy (J)");
  assert.equal(name("Speed (m/s)", "m/s").yName, "Speed (m/s)");
  assert.equal(name("Torque in N m", "N*m").yName, "Torque (N·m)");
  assert.equal(name("Mass, length", "m").yName, "Mass, length (m)");
  assert.equal(name("y", "m", "Time, s").xName, "Time (s)");
  assert.equal(name("y", "m", "x_1").xNameRaw, "x_1 (s)");
});
test("a point goes along with the run, and the axis has room for it from the start", () => {
  const { s, charts: [c] } = make({ a: { over: { t: [0, 4, 100] }, y: [{ expr: "sin(t)" }], points: { now: { x: "t", y: "2*sin(t)", label: "Now" }, rest: { x: 1, y: 0 } } } });
  assert.deepEqual(c.plot.points.map((p) => p.moves), [true, false]);
  assert.ok(c.curves.y[1] > 2 && c.curves.y[0] < -1.5, String(c.curves.y));
  const [now, rest] = ["now", "rest"].map((id) => pointsNow(c, s.sim.at(3), { doc: s.block.doc, locale: "en" }).find((p) => p.id === id)!);
  assert.ok(Math.abs(now.x - c.X(3)) < 1e-6 && Math.abs(now.y - c.Y(2 * Math.sin(3))) < 1e-6);
  assert.equal(rest.x, c.X(1));
});
test("curves that look alike get another line, or another colour where they have none", () => {
  const of = (...y: object[]) => make({ a: { y: y.map((q, i) => ({ expr: `t*${i + 1}`, label: `Curve ${i}`, ...q })) } }).charts[0].plot.y;
  const lines = (...y: object[]) => of(...y).map((q) => q.pattern ?? (q.dash ? "dash" : "solid"));
  assert.deepEqual(lines({ tone: "velocity" }, { tone: "field" }), ["solid", "dash"]);
  assert.deepEqual(lines({ tone: "force" }, { tone: "force" }, { tone: "force", dash: true }, { tone: "force" }), ["solid", "dots", "dash", "mixed"]);
  assert.deepEqual(lines({ tone: "velocity" }, { tone: "force" }, {}), ["solid", "solid", "solid"]);
  // Pieces of one curve, and two that have the same name
  assert.deepEqual(lines({ tone: "force", between: [0, 1] }, { tone: "force", between: [1, 2] }), ["solid", "solid"]);
  assert.deepEqual(lines({ tone: "force", label: "F" }, { tone: "force", label: "F" }), ["solid", "solid"]);
  const [a, b] = of({ as: "dots", tone: "velocity" }, { as: "dots", tone: "velocity" });
  assert.notEqual(a.tone, b.tone);
});
test("a curve without a unit takes the one that the others share, when its formula has it", () => {
  const vars = { v: { expr: "3*t", unit: "m/s" }, m: { expr: "2", unit: "kg" }, E: { expr: "m*v^2/2", unit: "J" }, W: { expr: "5*t", unit: "J" } };
  const units = (...y: unknown[]) => make({ a: { y } }, { vars }).charts[0].plot.y.map((q) => q.unit);
  assert.deepEqual(units("E", "W", "E + W"), ["J", "J", "J"]);
  assert.deepEqual(units("E", "v", "E + W"), ["J", "m/s", undefined]);
  assert.deepEqual(units("E", "m*v"), ["J", undefined]);
});
test("a square chart gets narrower where its height ends, and keeps its scale", () => {
  const { s, sheets, charts: [big] } = make({ a: { equal: true, x: "cos(t)", y: ["sin(t)"] } }, {}, 420);
  const low = layout([sheets[0]], 420, { doc: s.block.doc, locale: "en", share: 0.6 })[0];
  for (const c of [big, low]) assert.ok(Math.abs((c.X(1) - c.X(0)) / (c.Y(0) - c.Y(1)) - 1) < 0.01);
  assert.ok(low.h <= 181 && low.slim && low.w < 290, `${low.h} ${low.w}`);
  const [flat] = [make({ b: { y: ["t"] } })].map((m) => layout([m.sheets[0]], 420, { doc: m.s.block.doc, locale: "en", share: 0.1 })[0]);
  assert.ok(flat.h >= 90);
});
test("the marker and the names of points leave out what is only rounding, as the values do", () => {
  const vars = { F: { expr: "sin(2*pi)", unit: "N" }, th: { expr: "atan2(F, 1)*180/pi", unit: "deg" } };
  const { s, charts: [c] } = make({ a: { over: { q: [0, 180, 90] }, xUnit: "deg", now: "th", y: [{ expr: "30*sin(q*pi/180)", unit: "N m" }], points: { p: { x: "th", y: "F", label: "At {th}" } } } }, { vars });
  assert.ok(s.sim.read("F") !== undefined && s.env[s.block.program.scope.find("F")!] !== 0);
  const m = markerOf(c.plot, s.sim, copyEnv(s.env))!;
  assert.deepEqual([m.x, m.y[0]], [0, 0]);
  assert.equal(c.points[0].s, "At 0°");
});
test("a place that a counted setting gives is written whole, in the heading and on the axis", () => {
  const head = (now: string, x: number) => {
    const { s, charts: [c] } = make({ a: { over: { k: [1, 9] }, now, y: [{ expr: "1/k", as: "stems" }, "1/k"] } });
    assert.ok(c.xt.every((q) => /^\d+$/.test(q.s)), c.xt.map((q) => q.s).join());
    return told(x, c.plot.xAs.digits, c.plot.xAs, s.env, "en");
  };
  assert.equal(head("n", 3), "3");
  assert.equal(head("n + 1", 4), "4");
});
test("a path in space gets one scale by itself, and the author has the last word", () => {
  const vars = { x: { expr: "cos(t)", unit: "m" }, y: { expr: "0.6*sin(t)", unit: "m" }, low: { expr: "0.05*sin(t)", unit: "m" }, v: { expr: "sin(t)", unit: "m/s" } };
  const same = (plot: object) => {
    const c = make({ a: plot }, { vars }, 420).charts[0];
    return Math.abs((c.X(1) - c.X(0)) / (c.Y(0) - c.Y(1)) - 1) < 0.01;
  };
  assert.equal(same({ x: "x", y: ["y"] }), true);
  assert.equal(same({ x: "x", y: ["y"], equal: false }), false);
  assert.equal(same({ x: "x", y: ["low"] }), false);
  assert.equal(same({ x: "x", y: ["v"] }), false);
  assert.equal(same({ y: ["y"] }), false);
});
test("the name of a point leaves the line at zero and the marks of stems", () => {
  const { charts: [path, stems] } = make({
    path: { equal: true, x: "cos(2*t)", y: ["sin(2*t)"], points: { j: { x: 0, y: 0, label: "Joint", side: "right" } } },
    stems: { over: { k: [1, 40] }, range: [0, 1.4], y: [{ expr: "k % 2 ? 1.27/k : 0", as: "stems" }], points: { N: { x: 5, y: "1.27/5", label: "N = 5" } } },
  }, {}, 380);
  const [j] = path.points;
  assert.equal(j.side, "right");
  assert.ok(j.ty + 3 < path.Y(0) || j.ty - 10 > path.Y(0), `${j.ty} ${path.Y(0)}`);
  const [n] = stems.points;
  const wide = 40;
  const x0 = n.anchor === "start" ? n.tx : n.anchor === "end" ? n.tx - wide : n.tx - wide / 2;
  stems.curves.xs.forEach((x, i) => {
    const [px, py] = [stems.X(x), stems.Y(stems.curves.ys[0][i])];
    assert.ok(px + 3 < x0 || px - 3 > x0 + wide || py + 3 < n.ty - 10 || py - 3 > n.ty + 3, `${x} is under the name`);
  });
});
test("a point that is only called Now where the marker stands has no name", () => {
  const { charts: [c] } = make({ a: { over: { q: [0, 9] }, now: "n", y: ["q^2"], points: { now: { x: "n", y: "n^2" }, other: { x: "n + 1", y: 4, label: "Now" } } } });
  assert.deepEqual(c.points.map((p) => p.s).sort(), ["", "Now"]);
});
test("40 stems from 1 to 40 stand on whole numbers, also when the author counts stems and not steps", () => {
  const { sheets } = make({ a: { over: { k: [1, 40, 40] }, y: [{ expr: "1/k", as: "stems" }] } });
  assert.deepEqual([...sheets[0].curves.xs], Array.from({ length: 40 }, (_, i) => i + 1));
  const halves = make({ a: { over: { k: [0, 10, 20] }, y: [{ expr: "k", as: "stems" }] } }).sheets[0].curves.xs;
  assert.equal(halves[1], 0.5);
});
test("a path along a straight line has room on both sides", () => {
  const { sheets } = make({ a: { over: { k: [-1, 1] }, x: "k", equal: true, y: ["0*k"] } });
  const [lo, hi] = sheets[0].curves.y;
  assert.ok(lo < 0 && Math.abs(lo + hi) < 1e-9, `${lo} ${hi}`);
});
test("the names of two points at one place stand above each other", () => {
  const { charts: [c] } = make({ a: { over: { k: [0, 10] }, y: ["k"], range: [0, 20], points: { p: { x: 0, y: 0, label: "Scan" }, q: { x: 0, y: 0, label: "Controls" } } } });
  const [p, q] = c.points;
  assert.ok(Math.abs(p.ty - q.ty) >= 12 || Math.abs(p.tx - q.tx) > 50, `${p.tx},${p.ty} ${q.tx},${q.ty}`);
});
test("the name of a chart point avoids the vertical cursor line and axes", () => {
  const { charts: [c] } = make({
    a: {
      over: { u: [0, 180] },
      now: "n",
      y: ["30 * sin(u * pi / 180)"],
      points: { sweep: { x: 0, y: 0, label: "Sweep through all angles" } },
    },
  }, { params: { n: { value: 90, min: 0, max: 180 } } }, 380);
  const [p] = c.points;
  const wide = p.s.length * 6.5;
  const x0 = p.anchor === "start" ? p.tx : p.anchor === "end" ? p.tx - wide : p.tx - wide / 2;
  assert.ok(x0 >= c.l - 1, `point label crossed y-axis: x0=${x0}, c.l=${c.l}`);
  assert.ok(p.ty <= c.b - 1, `point label crossed x-axis: ty=${p.ty}, c.b=${c.b}`);
});

test("a sum against its number of terms is drawn as points at whole numbers, and zeros beside a picked sample are left out", async () => {
  const { Stem } = await import("../src/stem.ts");
  const { restOf } = await import("../src/chart.ts");
  const s = new Stem({
    stem: 1, id: "x", title: "Test", about: "A test.", params: { n: { value: 4, min: 1, max: 20, step: 1 } },
    fns: { S: { args: ["m"], expr: "sum(k, 0, 19, k < m ? 1/m : 0)" }, g: { args: ["m"], expr: "sum(k, 0, 9, m^k)" } },
    nodes: { b: { type: "box", at: [0, 0, 0], size: [1, 1, 1] } },
    plots: {
      sums: { over: { m: [1, 20] }, x: "m", y: [{ expr: "S(m)" }, { expr: "g(m)" }, { expr: "sum(k, 1, m, k)", as: "line" }] },
      far: { over: { m: [1, 200] }, y: [{ expr: "S(m)" }] },
      picks: { over: { k: [1, 20, 19] }, y: [{ expr: "k", as: "stems" }, { expr: "k == n ? k : 0", as: "dots" }] },
    },
  } as never, { calm: true });
  const [sums, far, picks] = s.block.plots;
  assert.deepEqual(sums.y.map((y) => y.as), ["dots", "line", "line"]);
  assert.equal(far.y[0].as, "line");
  assert.deepEqual([...samplePlot(sums, s.sim, copyEnv(s.env)).xss[0]], Array.from({ length: 20 }, (_, i) => i + 1));
  const c = layout([{ plot: picks, curves: samplePlot(picks, s.sim, copyEnv(s.env)) }], 500, { doc: s.block.doc, locale: "en" })[0];
  assert.deepEqual(Array.from({ length: 20 }, (_, n) => restOf(c, 1, n)).map((q, n) => (q ? 0 : n + 1)).filter(Boolean), [4]);
});
test("the name of a point never stands closer to another point than to its own", () => {
  const y = [{ expr: "0.8 - 0.6*u", mark: false }, { expr: "0.6*u - 0.8", mark: false, dash: true }, { expr: "0.4 - 0.3*u", mark: false }];
  const { charts: [c] } = make({ a: { over: { u: [0, 3] }, range: [-1.15, 1.15], y, points: { a: { x: 0.5, y: 0, label: "spring 1" }, b: { x: 1.33, y: 0, label: "still point" } } } }, {}, 260);
  const [a, b] = c.points;
  const mid = (q: typeof a) => q.tx + (q.anchor === "start" ? 25 : q.anchor === "end" ? -25 : 0);
  assert.ok(Math.abs(mid(a) - a.x) < Math.abs(mid(a) - b.x), `${mid(a)}, ${a.x}, ${b.x}`);
});

test("the field left for an equal path determines how many localised ticks fit", () => {
  const { s, sheets } = make({ a: { x: "0.55*cos(2*t)", equal: true, y: [{ expr: "sin(2*t)", label: "Path" }] } });
  const measure = (str: string) => str.length * 8;
  for (const locale of ["en", "id"]) for (const w of [220, 320, 480]) for (const share of [0.6, 0.9, 1]) {
    const [c] = layout(sheets, w, { doc: s.block.doc, locale, share, measure });
    assert.ok(c.xt.length >= 2, c.xt.map((q) => q.s).join());
    let last = -Infinity;
    for (const q of c.xt) {
      const width = measure(q.s);
      const left = q.at - width * (q.end ? 1 : 0.5);
      assert.ok(left >= last + 5, `${w}, ${share}, ${locale}: ${c.xt.map((q) => q.s)}`);
      last = left + width;
    }
    if (c.slim) assert.ok(w - c.w >= measure("Path") + 76);
  }
});

test("a shared automatic axis leaves a whole marker at either edge, and an explicit range still cuts a curve", () => {
  const { s, sheets } = make({
    auto: { y: ["1 + cos(2*t)", { expr: "1 - cos(2*t)", axis: "right" }] },
    fixed: { y: ["1 + cos(2*t)"], range: [0.01, 1.99] },
  });
  const [sheet] = sheets;
  const range: [number, number] = [0.01, 1.99];
  const [a, b] = layout([{ ...sheet, curves: { ...sheet.curves, y: range, y2: range } }, sheets[1]], 300, { doc: s.block.doc, locale: "en", share: 0.6 });
  for (const [i, Y] of [a.Y, a.y2!.Y].entries()) {
    assert.equal(stretches(a, i).length, 1);
    assert.ok(Y(2) >= a.t + 4 && Y(0) <= a.b - 4);
  }
  assert.deepEqual(b.curves.y, range);
  assert.ok(stretches(b, 0).length > 1);
});

test("a point follows its named line where two curves meet, while a value in empty space is a caption", () => {
  const { charts: [c] } = make({
    p: { over: { z: [0, 2] }, y: [{ expr: "z", label: "uc" }, { expr: "2-z", label: "uq" }],
      points: {
        now: { x: 1, y: "uc", label: "{uc}" },
        cross: { x: 1, y: 1 },
        single: { x: 0.5, y: 1.5 },
        caption: { x: 1, y: 1.5, label: "Frequency {f}" },
        free: { x: 1, y: 0.2, label: "Measured" },
      } },
  }, { vars: { uc: "1", f: { expr: "2", unit: "Hz" } } });
  const point = (id: string) => c.points.find((p) => p.id === id)!;
  assert.equal(point("now").series, 0);
  assert.equal(point("cross").series, undefined);
  assert.equal(point("single").series, 1);
  assert.equal(point("caption").annotation, true);
  assert.ok(!point("free").annotation && !point("single").annotation);
});

test("the dot waits for the value in the key while its curve remains available", () => {
  const { s, sheets: [{ plot, curves }] } = make({ a: { y: [{ expr: "2*t", show: "t >= 2" }, "t"] } });
  assert.equal(curves.ys[0].at(-1), 8);
  const marker = (t: number) => {
    s.sim.at(t);
    return markerOf(plot, s.sim, copyEnv(s.env))!;
  };
  assert.deepEqual(marker(1), { x: 1, xs: [NaN, 1], y: [NaN, 1] });
  assert.deepEqual(marker(2), { x: 2, xs: [2, 2], y: [4, 2] });
});

function assertPointLabelsApart(c: Chart, pts: readonly PointName[], ctx: string) {
  const field = [c.l + 2, 1, c.y2 ? c.r : c.w - 1, c.b - 1] as const;
  const boxes = pts.filter((p) => p.s).map((p) => {
    const w = about(p.s, BOLD, true);
    const x0 = p.anchor === "end" ? p.tx - w : p.anchor === "start" ? p.tx : p.tx - w / 2;
    const box = [x0, p.ty - BOLD * 0.8, x0 + w, p.ty + BOLD * 0.25] as const;
    assert.ok(box[0] >= field[0] - 1 && box[2] <= field[2] + 1 && box[1] >= field[1] - 1 && box[3] <= field[3] + 1, `${ctx}: "${p.s}" out of bounds [${box.map((v) => v.toFixed(1))}] vs [${field}]`);
    return { p, box };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i].box, boxes[j].box];
      const hGap = Math.max(a[0] - b[2], b[0] - a[2]);
      const vGap = Math.max(a[1] - b[3], b[1] - a[3]);
      assert.ok(hGap >= 6 || vGap >= 4, `${ctx}: "${boxes[i].p.s}" and "${boxes[j].p.s}" too close (hGap=${hGap.toFixed(1)}, vGap=${vGap.toFixed(1)})`);
    }
  }
}

test("moving and static point labels stay clear of each other across the whole run", () => {
  // Moving vs static via pointsNow (non-lively time plot) and moving vs moving crossing
  const { s, charts: [c] } = make({
    a: {
      over: { t: [0, 4, 80] },
      y: ["1 + 0.5*min(t/3, 1)"],
      points: {
        now: { x: "t", y: "1 + 0.5*min(t/3, 1)", label: "uc = 30 mm/s" },
        end: { x: 3, y: 1.5, label: "Le = 52 mm" },
        other: { x: "4 - t", y: "1 + 0.5*min((4 - t)/3, 1)", label: "ref = 25 mm/s" },
      },
    },
  }, {}, 320);
  const sides = new Map();
  for (let ti = 0; ti <= 40; ti++) {
    const t = ti * 0.1;
    const e = s.sim.at(t);
    const pts = pointsNow(c, e, { doc: s.block.doc, locale: "en", env: e }, sides);
    assertPointLabelsApart(c, pts, `pointsNow t=${t.toFixed(1)}`);
  }
});

test("close or coincident chart point labels stay strictly inside bounds with clearance", () => {
  // Coincident peak points, small-value bottom-left corner points, and explicit same-side points
  for (const w of [260, 360]) {
    const { charts: [peak, corner, forced] } = make({
      peak: {
        over: { ang: [0, 180, 90] },
        now: "90",
        y: ["30 * sin(ang * pi / 180)"],
        points: {
          current: { x: 90, y: 30, label: "M = 30 N·m" },
          zPart: { x: 90, y: 30, label: "|Mz| = 30 N·m" },
        },
      },
      corner: {
        over: { ang: [0, 180, 90] },
        now: "5",
        y: ["30 * sin(ang * pi / 180)"],
        points: {
          current: { x: 5, y: 2.6, label: "M = 3 N·m" },
          zPart: { x: 5, y: 0, label: "|Mz| = 0 N·m" },
        },
      },
      forced: {
        over: { u: [0, 10] },
        y: ["u"],
        points: {
          a: { x: 10, y: 10, label: "Alpha = 10", side: "top" },
          b: { x: 9.8, y: 9.8, label: "Beta = 9.8", side: "top" },
          c: { x: 9.5, y: 9.5, label: "Gamma = 9.5" },
        },
      },
    }, {}, w);
    assertPointLabelsApart(peak, peak.points, `peak w=${w}`);
    assertPointLabelsApart(corner, corner.points, `corner w=${w}`);
    assertPointLabelsApart(forced, forced.points, `forced w=${w}`);
  }
});
