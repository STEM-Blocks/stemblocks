import assert from "node:assert/strict";
import { test } from "node:test";
import { copyEnv } from "../src/expr.ts";
import { markerOf, samplePlot } from "../src/plot.ts";
import { Stem } from "../src/stem.ts";

const thrown = (more: object = {}, view: object = { mode: "2d", modes: ["2d"] }) => new Stem({
  stem: 1, id: "x", title: "Test", about: "A test.", time: { duration: 3 }, params: { v: { value: 10, min: 5, max: 12 } }, vars: { x: "4*t", y: "v*t - 5*t^2" }, view,
  nodes: {
    ground: { type: "line", points: [[-1, 0, 0], [12, 0, 0]] }, ball: { type: "sphere", at: ["x", "y", 0], r: 0.2, label: "ball" },
    pull: { type: "arrow", at: ["x", "y", 0], vec: [0, -1, 0] }, path: { type: "trail", at: ["x", "y", 0] }, ...more,
  },
} as never, { calm: true });

test("a ball that falls through the ground of the scene lands there, and the run is over", () => {
  const s = thrown();
  assert.ok(Math.abs(s.duration - 2) < 0.02, `${s.duration}`);
  s.set({ v: 5 });
  assert.ok(Math.abs(s.duration - 1) < 0.02, "the landing follows the setting");
});
test("the run goes on for a body that flies longer, and what has landed lies on the ground without its forces", () => {
  const s = thrown({ other: { type: "sphere", at: ["x", "12*t - 5*t^2", 0], r: 0.2 } });
  assert.ok(Math.abs(s.duration - 2.4) < 0.03, `${s.duration}`);
  s.seek(2.3);
  s.sim.at(s.t);
  const items = s.items(true) as unknown as { t: string; node: string; n: number; p: Float32Array }[];
  const ball = items.find((i) => i.t === "mesh" && i.n > 0 && i.node === "ball") as unknown as { m: Float32Array };
  assert.ok(Math.abs(ball.m[12] - 8) < 0.02 && Math.abs(ball.m[13]) < 0.02, `${ball.m[12]}, ${ball.m[13]}`);
  assert.ok(!items.some((i) => i.t === "mesh" && i.n > 0 && i.node === "pull"));
  for (const i of items) if (i.node === "path" && i.t === "line") for (let k = 1; k < i.p.length; k += 3) assert.ok(i.p[k] > -0.01);
});
test("with z up it is the same, and without a ground or with a second one nothing ends", () => {
  const up = { ground: { type: "line", points: [[-1, 0, 0], [12, 0, 0]] }, ball: { type: "sphere", at: ["x", 0, "y"], r: 0.2 }, pull: undefined, path: undefined };
  const nodes = Object.fromEntries(Object.entries(up).filter(([, v]) => v));
  const s = new Stem({ ...thrown().block.doc, view: { up: "z" }, nodes } as never, { calm: true });
  assert.ok(Math.abs(s.duration - 2) < 0.02, `${s.duration}`);
  assert.equal(thrown({ ground: { type: "line", points: [[-1, 0, 0], [12, 1, 0]] } }).duration, 3);
  assert.equal(thrown({ floor: { type: "line", points: [[-1, -2, 0], [12, -2, 0]] } }).duration, 3);
});
test("flat axes that begin at 0 are the ground of what keeps falling, and of nothing else", () => {
  const axes = (y: number, at = "v*t - 5*t^2") => thrown({ ground: { type: "axes", x: [0, 12], y: [y, 8] }, ball: { type: "sphere", at: ["x", at, 0], r: 0.2 } }).duration;
  assert.ok(Math.abs(axes(0) - 2) < 0.02);
  assert.equal(axes(-8), 3);
  assert.equal(axes(0, "4*sin(1.9*t)"), 3, "a swing that comes back up is no fall");
});
test("what is written down at the landing is there when the run ends", () => {
  const doc = thrown().block.doc;
  const s = new Stem({ ...doc, states: { far: { init: "0", rate: "0" }, u: { init: "0", rate: "4" }, h: { init: "0", rate: "w" }, w: { init: "v", rate: "-10" } }, events: [{ when: "h", dir: "down", set: { far: "u" } }], nodes: { ...doc.nodes, ball: { type: "sphere", at: ["u", "h", 0], r: 0.2 }, pull: { type: "arrow", at: ["u", "h", 0], vec: [0, -1, 0] }, path: { type: "trail", at: "ball" } } } as never, { calm: true });
  s.seek(s.duration);
  s.sim.at(s.t);
  assert.ok(Math.abs(s.sim.get("far") - 8) < 0.02, `${s.sim.get("far")}`);
});
test("the hatched ground stops a fall as well", () => {
  assert.ok(Math.abs(thrown({ ground: { type: "ground", from: [-1, 0, 0], to: [12, 0, 0] } }).duration - 2) < 0.02);
});
const bare = (more: object) => {
  const { ground: _, ...nodes } = thrown().block.doc.nodes as Record<string, unknown>;
  return new Stem({ ...thrown().block.doc, nodes: { ...nodes, ...more } } as never, { calm: true });
};
test("a level line is the ground of what takes off from it, whatever it is called", () => {
  for (const id of ["floorline", "turf0", "b"]) assert.ok(Math.abs(bare({ [id]: { type: "line", points: [[-8, 0, 0], ["v + 10", 0, 0]] } }).duration - 2) < 0.02, id);
  // One that it only passes on its way down is none, such as the surface of water
  assert.equal(bare({ surface: { type: "line", points: [[-8, 3, 0], [12, 3, 0]] } }).duration, 3);
});
test("a body that its own formula stops at the ground ends the run as well, when the last one is down", () => {
  const model = { states: { h: { init: "0", rate: "w" }, w: { init: "v", rate: "-10" } }, vars: { x: "4*min(t, v/5)", y: "max(h, 0)" } };
  const end = (ball: unknown[], more: object = {}) => new Stem({ ...thrown().block.doc, ...model, nodes: { ball: { type: "sphere", at: ball, r: 0.2 }, pull: { type: "arrow", at: [0, 0, 0], vec: [0, "-1 - t", 0] }, ...more } } as never, { calm: true }).duration;
  assert.ok(Math.abs(end(["x", "y", 0]) - 2) < 0.01, `${end(["x", "y", 0])}`);
  // Something else that still moves keeps it going, and so does a body that only comes to rest, or follows a plan
  assert.equal(end(["x", "y", 0], { other: { type: "sphere", at: ["t", 1, 0], r: 0.1 } }), 3);
  assert.equal(end(["min(t, 1)", 0, 0]), 3);
  assert.equal(end(["x", "max(5*min(t, 1)*(1 - min(t, 1)), 0)", 0]), 3);
});

const flight = (nodes: object = {}, v = 10) => new Stem({
  ...thrown().block.doc, params: { v: { value: v, min: 5, max: 12 }, s: { value: 0.1, min: 0.1, max: 0.3 } },
  vars: { speed: "hypot(u, w)" }, states: { px: { init: "0", rate: "u" }, py: { init: "0", rate: "w" }, u: { init: "4", rate: "-0.1*u" }, w: { init: "v", rate: "-10" }, far: { init: "0", rate: "w > 0 ? u : 0" } },
  nodes: {
    ground: { type: "box", at: [5, "-0.5*s", 0], size: [14, "s", 1] }, ball: { type: "sphere", at: ["px", "py", 0], r: 0.2, label: "ball" }, pull: { type: "arrow", at: ["px", "py", 0], vec: [0, -1, 0] },
    path: { type: "trail", at: ["px", "py", 0], future: true }, shadow: { type: "sphere", at: ["px", 0, 0], r: 0.1 }, ...nodes,
  }, readouts: ["py", "speed"],
} as never, { calm: true });
test("values and marks of what has landed stand still on the page, and the model goes on", () => {
  const s = flight({ other: { type: "sphere", at: ["4*t", "12*t - 5*t^2", 0], r: 0.2 } });
  assert.ok(Math.abs(s.duration - 2.4) < 0.03, `${s.duration}`);
  s.seek(2.3);
  s.sim.at(s.t);
  assert.ok(Math.abs(s.env[s.block.program.scope.find("py")!]) < 0.01, "the height that is read is that of the ground");
  assert.ok(Math.abs(s.value("py") - (10 * 2.3 - 5 * 2.3 ** 2)) < 1e-6, "the model has its own");
});
test("whoever asks for a moment after the landing gets it", () => {
  const s = flight();
  assert.ok(Math.abs(s.duration - 2) < 0.02, `${s.duration}`);
  s.seek(3);
  s.sim.at(s.t);
  assert.equal(s.t, 3);
  assert.ok(Math.abs(s.value("py") + 15) < 1e-6);
  s.set({ v: 8 });
  assert.equal(s.t, 3);
  s.seek(1);
  assert.ok(s.duration < 1.7);
  assert.equal(s.t as number, 1);
});
test("what it fell from flies on", () => {
  const s = flight({ plane: { type: "box", at: ["px", 6, 0], size: [1, 0.3, 0.3] } });
  s.seek(3);
  s.sim.at(s.t);
  const at = (id: string) => (s.items(true) as unknown as { t: string; node: string; m: Float32Array }[]).find((i) => i.t === "mesh" && i.node === id)?.m[12];
  assert.ok(Math.abs(at("plane")! - s.value("px")) < 1e-4);
});

test("the speed of a body that has landed ends on the chart with its marker, and its force has no value any more", () => {
  const doc = flight({ drag: { type: "arrow", at: ["px", "py", 0], vec: [-1, 0, 0] }, other: { type: "sphere", at: ["4*t", "12*t - 5*t^2", 0], r: 0.2 } }).block.doc as unknown as Record<string, unknown>;
  const nodes = { ...(doc.nodes as object), drag: { type: "arrow", at: ["px", "py", 0], vec: ["-F", 0, 0], label: "drag" } };
  const s = new Stem({ ...doc, nodes, vars: { speed: "hypot(u, w)", F: { expr: "0.1*u", unit: "N", label: "Drag" } }, plots: { v: { y: [{ expr: "speed", label: "ball" }, { expr: "abs(12 - 10*t)", label: "other" }] } } } as never, { calm: true });
  const plot = s.block.plots[0];
  const c = samplePlot(plot, s.sim, copyEnv(s.env));
  const last = (k: number) => c.run[c.ys[k].findLastIndex(Number.isFinite)];
  assert.ok(Math.abs(last(0) - 2) < 0.03, `${last(0)}`);
  assert.ok(last(1) > 2.3, `${last(1)}`);
  s.seek(2.3);
  s.sim.at(s.t);
  const m = markerOf(plot, s.sim, copyEnv(s.env))!;
  assert.ok(Math.abs(m.xs[0] - 2) < 0.03 && m.xs[1] > 2.29, `${m.xs}`);
  assert.ok(m.y[0] > 10);
  const drag = () => s.rows().find((r) => r.label === "Drag")!.value;
  assert.ok(Number.isNaN(drag()));
  s.seek(1);
  s.sim.at(s.t);
  assert.ok(drag() > 0.3);
});
test("a clock that stands still does not let a ball fall through its ground", () => {
  const doc = flight().block.doc;
  const s = new Stem({ ...doc, states: { ...doc.states, clock: { init: "0", rate: "0", live: true } } } as never, { calm: true });
  s.seek(s.duration);
  s.sim.at(s.t);
  assert.ok(s.block.program.land?.length);
});

test("an analytical speed belongs to its own flight, also after changing the launch speed", () => {
  const doc = flight().block.doc;
  const s = new Stem({
    ...doc,
    nodes: { ...doc.nodes, second: { type: "sphere", at: ["x", "y", 0], r: 0.1 } },
    vars: {
      ...doc.vars, x: "3*t", y: "1.2*v*t - 5*t^2",
      free: { expr: "sqrt(3^2 + (1.2*v - 10*t)^2)", unit: "m/s" },
      other: { expr: "sqrt(3^2 + (1.3*v - 10*t)^2)", unit: "m/s" },
      clock: { expr: "t", unit: "s" },
    },
    plots: { speed: { y: ["speed", "free"], over: { t: [0, 3, 11] } } },
    readouts: ["free"],
  }, { calm: true });
  const [plot] = s.block.plots;
  for (const v of [10, 5, 11]) {
    s.set({ v });
    s.seek(3);
    s.sim.at(3);
    const speed = Math.hypot(3, 1.2 * v);
    assert.ok(Math.abs(s.block.readouts[0].f(s.env) - speed) < 1e-8);
    assert.ok(s.value("free") > speed, "the model keeps the author's formula");
    assert.equal(s.sim.get("clock"), 3);
    assert.equal(s.sim.get("other"), s.value("other"));
    const curves = samplePlot(plot, s.sim, copyEnv(s.env));
    const marker = markerOf(plot, s.sim, copyEnv(s.env))!;
    for (const [i, t] of [v / 5, 1.2 * v / 5].entries()) {
      const end = curves.ys[i].findLastIndex(Number.isFinite);
      assert.ok(Math.abs(curves.run[end] - t) < 1e-8);
      assert.equal(marker.xs[i], curves.run[end]);
      assert.equal(marker.y[i], curves.ys[i][end]);
    }
    assert.equal(marker.x, marker.xs[1]);
    s.sim.at(v / 5 + 0.01);
    const before = markerOf(plot, s.sim, copyEnv(s.env))!;
    assert.ok(before.xs[1] > before.xs[0]);
    assert.equal(before.y[1], s.sim.get("free"));
  }
});

test("a landed force disappears from words, readout, legend and marker without changing the next solution", () => {
  const doc = flight().block.doc;
  const s = new Stem({
    ...doc, about: "Drag {drag}.",
    vars: { ...doc.vars, drag: { expr: "0.1*u", unit: "N", label: "Drag" } },
    states: { ...doc.states, u: { init: "4", rate: "-drag" } },
    nodes: { ...doc.nodes, pull: { type: "arrow", at: ["px", "py", 0], vec: ["-drag", 0, 0], label: "Drag" } },
    readouts: ["drag"], plots: { force: { y: ["drag"] } },
  }, { calm: true });
  const [plot] = s.block.plots;
  const marker = () => markerOf(plot, s.sim, copyEnv(s.env))!;
  for (const v of [10, 6]) {
    s.set({ v });
    s.seek(3);
    s.sim.at(3);
    assert.equal(s.about, "Drag –.");
    assert.ok(Number.isNaN(s.block.readouts[0].f(s.env)));
    assert.ok(Number.isNaN(s.rows().find((q) => q.label === "Drag")!.value));
    assert.ok(Number.isNaN(marker().y[0]) && Number.isNaN(marker().xs[0]));
    assert.equal(plot.y[0].show!(s.env), 0);
    assert.ok(Math.abs(s.value("drag") - 0.4 * Math.exp(-0.3)) < 1e-6);
    s.seek(0.5);
    s.sim.at(0.5);
    assert.ok(marker().y[0] > 0.3);
    assert.equal(marker().y[0], s.block.readouts[0].f(s.env));
    assert.equal(plot.y[0].show!(s.env), 1);
  }
});

test("inline and var-defined ballistic speeds stop at ground impact even without a moving body node", () => {
  const makeDoc = (withCurve: boolean, y0 = 0) => ({
    stem: 1, id: "proj", title: "Projectile", about: "A ball thrown through air.",
    time: { duration: 6 },
    params: {
      v0: { value: 35, min: 10, max: 50, unit: "m/s" },
      angle: { value: 40, min: 10, max: 80, unit: "deg" },
      g: { value: 9.81, hidden: true, unit: "m/s^2" },
    },
    vars: {
      theta: "angle * pi / 180",
      vx0: { expr: "v0 * cos(theta)", unit: "m/s" },
      vy0: { expr: "v0 * sin(theta)", unit: "m/s" },
      tVac: { expr: "2 * vy0 / g", unit: "s" },
      speed: { expr: "hypot(vx, vy)", unit: "m/s" },
      vVac: { expr: "sqrt(vx0^2 + (vy0 - g*t)^2)", unit: "m/s" },
    },
    states: {
      px: { init: 0, rate: "vx", unit: "m" },
      py: { init: y0, rate: "vy", unit: "m" },
      vx: { init: "vx0", rate: "-0.01*speed*vx", unit: "m/s" },
      vy: { init: "vy0", rate: "-g - 0.01*speed*vy", unit: "m/s" },
    },
    nodes: {
      ground: { type: "box", at: [60, -0.4, 0], size: [200, 0.8, 4] },
      ball: { type: "sphere", at: ["px", "py", 0], r: 1.2 },
      ...(withCurve ? { vacPath: { type: "line", curve: { at: ["vx0*s", `${y0} + vy0*s - 0.5*g*s^2`, 0], over: { s: [0, "tVac", 60] } } } } : {}),
    },
    plots: {
      speedPlot: {
        yUnit: "m/s",
        y: [
          { expr: "speed", label: "In air" },
          { expr: "hypot(vx0, vy0 - g*t)", label: "Inline vacuum" },
          { expr: "vVac", label: "Var vacuum" },
          { expr: "v0 + 2*t", label: "Accelerating" },
          { expr: "v0 * exp(-0.5*t)", label: "Decaying" },
        ],
      },
    },
  });

  // With parabolic line curve AND without any vacuum curve node at all
  for (const withCurve of [true, false]) {
    const s = new Stem(makeDoc(withCurve) as never, { calm: true });
    const [plot] = s.block.plots;
    for (const v0 of [35, 10]) {
      s.set({ v0 });
      s.seek(6);
      s.sim.at(6);
      const vy0 = v0 * Math.sin((40 * Math.PI) / 180);
      const tVac = (2 * vy0) / 9.81;
      const curves = samplePlot(plot, s.sim, copyEnv(s.env));
      const marker = markerOf(plot, s.sim, copyEnv(s.env))!;
      for (const idx of [1, 2]) {
        const endIdx = curves.ys[idx].findLastIndex(Number.isFinite);
        assert.ok(Math.abs(curves.run[endIdx] - tVac) < 1e-4, `withCurve=${withCurve} v0=${v0} idx=${idx}: ${curves.run[endIdx]} vs ${tVac}`);
        assert.ok(Math.abs(curves.ys[idx][endIdx] - v0) < 1e-3, `landing speed: ${curves.ys[idx][endIdx]} vs ${v0}`);
        assert.ok(Math.abs(marker.xs[idx] - tVac) < 1e-4, `marker x: ${marker.xs[idx]} vs ${tVac}`);
        assert.ok(Math.abs(marker.y[idx] - v0) < 1e-3, `marker y: ${marker.y[idx]} vs ${v0}`);
      }
      // Non-ballistic analytical curves are not falsely stopped
      assert.equal(marker.xs[3], 6);
      assert.equal(marker.xs[4], 6);
    }
    // When vacuum flight exceeds duration (v0 = 50 -> tVac ~ 6.55s > 6s), curve runs to duration
    s.set({ v0: 50 });
    s.seek(6);
    s.sim.at(6);
    const curves50 = samplePlot(plot, s.sim, copyEnv(s.env));
    const marker50 = markerOf(plot, s.sim, copyEnv(s.env))!;
    assert.ok(Math.abs(curves50.x[1] - 6) < 1e-6);
    assert.equal(marker50.xs[1], 6);
  }

  // Cliff launch (y0 = 20 m): t_land = (vy0 + sqrt(vy0^2 + 2*g*y0)) / g
  const cliff = new Stem(makeDoc(false, 20) as never, { calm: true });
  const [cliffPlot] = cliff.block.plots;
  cliff.seek(6);
  cliff.sim.at(6);
  const vy0 = 35 * Math.sin((40 * Math.PI) / 180);
  const tCliff = (vy0 + Math.sqrt(vy0 * vy0 + 2 * 9.81 * 20)) / 9.81;
  const vCliff = Math.hypot(35 * Math.cos((40 * Math.PI) / 180), vy0 - 9.81 * tCliff);
  const mCliff = markerOf(cliffPlot, cliff.sim, copyEnv(cliff.env))!;
  assert.ok(Math.abs(mCliff.xs[1] - tCliff) < 1e-4, `${mCliff.xs[1]} vs ${tCliff}`);
  assert.ok(Math.abs(mCliff.y[1] - vCliff) < 1e-3, `${mCliff.y[1]} vs ${vCliff}`);
});
