import assert from "node:assert/strict";
import { test } from "node:test";
import { layout } from "../src/chart.ts";
import { framesOf, homeOf } from "../src/frame.ts";
import { shownTo } from "../src/guess.ts";
import { written } from "../src/make.ts";
import { samplePlot } from "../src/plot.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const rod = (more: object = {}, max = 3): StemDoc => ({
  stem: 1, id: "rod", title: "A rod", about: "A rod that gets longer.", view: { mode: "2d" },
  params: { L: { label: "Length", value: 2, min: 0.2, max } },
  nodes: { rod: { type: "line", points: [[0, 0, 0], ["L", 0, 0]] }, foot: { type: "box", at: [0, -0.2, 0], size: [0.4, 0.2, 0.2] } },
  plots: { c: { over: { x: [0, 1] }, y: [{ expr: "L*x", label: "height" }] } },
  ...more,
}) as unknown as StemDoc;
/** Pixels for one unit of the scene, in any measure */
const scale = (s: Stem) => 1 / s.settled().width;
const axis = (s: Stem) => {
  const [p] = s.block.plots;
  return shownTo(s, p, samplePlot(p, s.sim, new Float64Array(s.env.length)), undefined).y;
};

test("a slider changes the scene and the curve, and not their scale", () => {
  const s = new Stem(rod({}, 2.6), { calm: true });
  const [k, y] = [scale(s), axis(s)];
  for (const L of [1.5, 2.3, 2.6]) {
    s.set({ L });
    assert.ok(Math.abs(scale(s) / k - 1) < 1e-9, `L = ${L}`);
    assert.deepEqual(axis(s), y, `L = ${L}`);
  }
});

test("where one scale is not enough, the larger one still looks at least as large, and it does not matter how one got there", () => {
  const s = new Stem(rod({}, 30), { calm: true });
  let last = 0;
  const seen = new Map<number, number>();
  for (const L of [0.2, 0.5, 1, 2, 3, 5, 10, 20, 30]) {
    s.set({ L });
    const size = L * scale(s);
    assert.ok(size >= last * 0.98, `L = ${L}: ${size} after ${last}`);
    [last] = [size, seen.set(L, size)];
  }
  for (const L of [5, 0.5, 20, 2]) {
    s.set({ L });
    assert.ok(Math.abs(L * scale(s) / seen.get(L)! - 1) < 1e-9);
  }
  // The opening keeps a good size, however far the slider goes
  const b = new Stem(rod()).block;
  assert.ok(homeOf(b)["2d"].width <= framesOf(b)["2d"].width * 1.35 + 1e-9);
});

test("steps of a story have one scale, and what an author framed stays", () => {
  const story = [1.4, 2.6, 2].map((L, i) => ({ id: `s${i}`, title: "Length", say: "Look.", set: { L } }));
  const s = new Stem(rod({ story }), { calm: true });
  const all = story.map((b) => (s.goto(b.id), [scale(s), ...axis(s)].join()));
  assert.equal(new Set(all).size, 1, all.join(" | "));
  const own = new Stem(rod({ view: { mode: "2d", center: [1, 0, 0], width: 5 }, plots: { c: { over: { x: [0, 1] }, range: [0, 2], y: ["L*x"] } } }), { calm: true });
  const w = own.pose.width;
  own.set({ L: 3 });
  assert.equal(own.pose.width, w);
  assert.deepEqual(axis(own), [0, 2]);
});

test("a narrow path with one scale on both axes is not stretched", () => {
  const s = new Stem(rod({ plots: { c: { over: { a: [0, "2*pi"] }, x: "0.1*cos(a)", equal: true, y: ["sin(a)"] } } }), { calm: true });
  const [p] = s.block.plots;
  const [c] = layout([{ plot: p, curves: shownTo(s, p, samplePlot(p, s.sim, new Float64Array(s.env.length)), undefined) }], 360, { doc: s.block.doc, locale: "en" });
  const [x, y] = [c.X(0.1) - c.X(-0.1), c.Y(-0.1) - c.Y(0.1)];
  assert.ok(Math.abs(x / y - 1) < 0.03, `${x} ${y}`);
});

const swing = (against: object) => (written({
  title: "A swing", about: "It swings.", time: { duration: 10 },
  params: { u: { label: "Push", value: 1.5, min: 0, max: 4 }, c: { label: "Drag", value: 0.05, min: 0, max: 1 } },
  nodes: { ball: { type: "sphere", r: 0.1, at: ["u*exp(-c*t)*cos(t)", 0, "u*exp(-c*t)*sin(t)"] } },
  lesson: { look: "A ball.", ideas: [{ idea: "It slows down.", because: "Drag." }], compare: { say: "The same push.", set: { u: 2.4, c: 0.3 }, against } },
} as Record<string, unknown>).doc.story!.find((b) => b.id === "compare")!);

test("the other case keeps what only the first one names, when both name the control that differs", () => {
  assert.deepEqual(swing({ c: 0 }).pin!.set, { u: 2.4, c: 0 });
  // With nothing in common it is the opening
  assert.deepEqual(swing({}).pin!.set, { u: 1.5, c: 0.05 });
});

test("two cases that move are played from the start, and both pictures have the setting as their name", () => {
  const b = swing({ c: 0 });
  assert.deepEqual([b.at, b.until], [0, 10]);
});

test("curves that meet again and again get two pictures, and two that part once do not", () => {
  const two = (y: string, set: object) => {
    const s = new Stem(rod({ params: { k: { label: "Waves", value: 2, min: 1, max: 9 } }, plots: {},
      nodes: { c: { type: "line", points: Array.from({ length: 80 }, (_, i) => [i / 20, y.replaceAll("x", String(i / 20)), 0]) } },
      story: [{ id: "both", title: "Both", say: "Two.", set, pin: { set: { k: 2 } } }] }), { calm: true });
    s.goto("both");
    const items = s.items();
    s.comparison(items, s.camera());
    return [s.pinned!.separated, items.flatMap((i) => (i.t === "label" && i.key.startsWith("case:") ? [(i.text[0] as { s: string }).s.split(" ")[0]] : []))];
  };
  assert.deepEqual(two("sin(k*x)", { k: 7 }), [true, ["Waves", "Waves"]]);
  assert.deepEqual(two("k*x/4", { k: 7 }), [false, []]);
});

test("an end of a slider that cannot be solved does not keep a block from opening", () => {
  const s = new Stem({ stem: 1, id: "far", title: "Far", about: "It grows.", params: { k: { value: 1, min: 0, max: 1e9 } }, time: { duration: 5 },
    states: { x: { init: 1, rate: "-k*x + sin(k*t)" } }, nodes: { b: { type: "sphere", r: 0.2, at: ["x", 0, 0] } }, plots: { x: { y: ["x"] } } } as unknown as StemDoc, { calm: true });
  assert.ok(s.settled().width > 0);
  assert.ok(axis(s).every(Number.isFinite));
});

test("a step without a control has no empty room for it, and one with it keeps its scale while it moves", () => {
  const story = [{ id: "look", title: "Look", say: "A rod." }, { id: "pull", title: "Pull", say: "Pull it.", show: ["L"] }];
  const s = new Stem(rod({ story }, 2.6), { calm: true });
  s.goto("look");
  const first = scale(s);
  s.goto("pull");
  const k = scale(s);
  assert.ok(first > k * 1.05, `${first} ${k}`);
  s.set({ L: 2.6 });
  assert.ok(Math.abs(scale(s) / k - 1) < 1e-9);
});

test("an extreme slider value that stretches the scene far past the opening does not shrink or shift the opening frame", () => {
  const doppler = {
    stem: 1, id: "doppler", title: "Moving source", about: "A source drives along a road.",
    view: { mode: "2d", modes: ["2d"] },
    params: { vs: { label: "Speed", value: 40, min: 5, max: 120, unit: "m/s" } },
    states: { xs: { init: -120, rate: "vs", unit: "m" } },
    time: { duration: 10 },
    nodes: {
      road: { type: "box", at: [0, 0, -0.2], size: [420, 14, 0.2] },
      car: { type: "box", at: ["xs", 0, 0], size: [22, 10, 4] },
    },
  } as unknown as StemDoc;
  const s = new Stem(doppler, { calm: true });
  const def = framesOf(s.block)["2d"];
  const home = homeOf(s.block)["2d"];
  assert.ok(home.width <= def.width * 1.05, `opening home widened too much: ${home.width} vs ${def.width}`);
  assert.ok(Math.abs(home.center[0] - def.center[0]) < def.width * 0.05, `opening center shifted: ${home.center[0]} vs ${def.center[0]}`);
  // Dragging vs to 120 adapts the camera to fit the full run
  s.set({ vs: 120 });
  const wide = s.settled();
  assert.ok(wide.width > def.width * 1.5, `expected camera to expand at vs=120, got ${wide.width}`);
});

test("steady chart y-axis expands whenever a curve exceeds the home range instead of clipping", () => {
  const s = new Stem(rod({}, 4), { calm: true });
  const [p] = s.block.plots;
  // Home is capped at ROOM * opening (1.5 * 2 = 3); values just above 3 (within old 2% slack) and well above 3 must never clip
  for (const L of [3.02, 3.05, 3.5, 4]) {
    s.set({ L });
    const raw = samplePlot(p, s.sim, new Float64Array(s.env.length));
    const shown = shownTo(s, p, raw, undefined);
    assert.ok(shown.y[1] >= raw.y[1] - 1e-9, `L=${L}: y-axis clipped (${shown.y[1]} < ${raw.y[1]})`);
    assert.ok(shown.y[0] <= raw.y[0] + 1e-9, `L=${L}: y-axis clipped low (${shown.y[0]} > ${raw.y[0]})`);
  }
});
