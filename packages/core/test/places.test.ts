import assert from "node:assert/strict";
import { test } from "node:test";
import { project } from "../src/camera.ts";
import { arrange, boxOf, type Box } from "../src/dodge.ts";
import { aimOf, leadOf, placed, slid } from "../src/places.ts";
import { crossing } from "../src/math.ts";
import type { LabelItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import { toSvg } from "../src/svg.ts";
import type { StemDoc } from "../src/types.ts";

const W = 700;
const base = { stem: 1, id: "x", title: "Test", about: "A test of names.", view: { mode: "2d", modes: ["2d"], center: [0, 0, 0], width: 10 }, time: { duration: 4 } };
const make = (nodes: object, more: object = {}, calm = true) => new Stem({ ...base, ...more, nodes } as unknown as StemDoc, { calm });
/** The names at a moment, each with its middle and with the point that it belongs to, in pixels. */
const names = (s: Stem, once = true) => {
  s.sim.at(s.t);
  const items = s.items(true);
  const cam = s.camera();
  const h = W / cam.aspect;
  const at = (p: readonly number[]) => {
    const q = project(cam, p[0], p[1], p[2]);
    return [q[0] * W, q[1] * h];
  };
  const own = new Map(items.flatMap((i) => (i.t === "label" ? [[i.node, at(i.at)] as const] : [])));
  arrange(items, cam, { env: s.env, w: W, h, places: s.places({ w: W, h, letter: 8.4 }, once) });
  return new Map(items.flatMap((i) => {
    if (i.t !== "label") return [];
    const [x, y] = at(i.at);
    const b = boxOf(i.side, x, y, 30, 18, [0, 0, 0, 0]);
    return [[i.node, { l: i as LabelItem, b, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, from: own.get(i.node)! }] as const];
  }));
};
const passing = {
  still: { type: "sphere", at: [0, 0, 0], r: 0.3, label: "P" },
  ball: { type: "sphere", at: ["-4 + 2*t", 0.7, 0], r: 0.3 },
  low: { type: "sphere", at: ["4 - 2*t", -0.7, 0], r: 0.3 },
};

test("a name has one place for the whole run, whatever comes by", () => {
  const s = make(passing);
  const seen = new Set<string>();
  for (let t = 0; t <= 4; t += 0.1) {
    s.seek(t);
    const q = names(s).get("still")!;
    assert.ok(q.l.alpha > 0.2 && q.l.steady);
    seen.add(`${(q.x - q.from[0]).toFixed(1)} ${(q.y - q.from[1]).toFixed(1)}`);
  }
  assert.equal(seen.size, 1, [...seen].join(", "));
});
test("the name of an arrow that turns goes round with it, and does not hop", () => {
  const s = make({ a: { type: "arrow", at: [0, 0, 0], vec: ["2*cos(1.5*t)", "2*sin(1.5*t)", 0], label: "$F$" } });
  let last: { x: number; y: number } | undefined;
  for (let t = 0; t <= 4; t += 0.05) {
    s.seek(t);
    const q = names(s).get("a")!;
    if (last) assert.ok(Math.hypot(q.x - last.x, q.y - last.y) < 24, `it jumps at ${t.toFixed(2)}`);
    last = q;
  }
});
const crowd = {
  p: { type: "sphere", at: [0, 0, 0], r: 0.08, label: "Here" },
  ...Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`b${k}`, { type: "sphere", at: [0.62 * Math.cos((k * Math.PI) / 4), 0.62 * Math.sin((k * Math.PI) / 4), 0], r: 0.22 }])),
};
test("where nothing near is free a name stands further off, and every painter draws the line to its part", () => {
  const s = make(crowd);
  const { l, b, from } = names(s).get("p")!;
  assert.ok(l.lead, "it has a line");
  const gap = Math.hypot(Math.max(b[0] - from[0], 0, from[0] - b[2]), Math.max(b[1] - from[1], 0, from[1] - b[3]));
  assert.ok(gap > 20, `only ${gap} px away`);
  assert.ok(Math.hypot(l.lead[2] - from[0], l.lead[3] - from[1]) < 12, "the line ends at its part");
  const cam = s.camera();
  const svg = (places: ReturnType<Stem["places"]>) => toSvg(s.items(true), cam, { env: s.env, width: W, places });
  assert.ok(svg(s.places({ w: W, h: W / cam.aspect, letter: 8.4 }, true)).split("<path").length > svg(undefined).split("<path").length);
});
test("after a setting has moved a name glides to its new place", () => {
  const s = make({ p: { type: "sphere", at: [0, 0, 0], r: 0.2, label: "P" }, wall: { type: "box", at: ["x", 0.55, 0], size: [3, 0.5, 0.2] }, low: { type: "box", at: [0.9, "-x/10 - 0.1", 0], size: [1.2, 0.7, 0.2] } }, { params: { x: { value: 6, min: 0, max: 6, label: "x" } } }, false);
  s.show(true);
  const first = names(s).get("p")!;
  s.set({ x: 0 });
  assert.equal(names(s, false).get("p")!.x - first.x, 0, "it waits while the setting moves");
  const way: [number, number][] = [];
  const until = performance.now() + 3000;
  for (let same = 0; same < 40 && performance.now() < until; ) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 8);
    s.step(0.016);
    const q = names(s, false).get("p")!;
    const was = way.at(-1);
    way.push([q.x, q.y]);
    same = was && Math.hypot(was[0] - q.x, was[1] - q.y) < 0.01 ? same + 1 : 0;
  }
  const [end, start] = [way.at(-1)!, way[0]];
  assert.ok(Math.hypot(end[0] - start[0], end[1] - start[1]) > 8, "it has moved");
  const most = Math.max(...way.slice(1).map((q, i) => Math.hypot(q[0] - way[i][0], q[1] - way[i][1])));
  assert.ok(most < 0.5 * Math.hypot(end[0] - start[0], end[1] - start[1]), `one picture carries it ${most} px`);
});
test("a curve that is drawn with a formula of its own range is known ahead too", () => {
  const s = make({ c: { type: "line", curve: { over: { a: [0, 1, 40] }, at: ["-4 + 8*a", "a^2", 0] }, label: "edge" } });
  assert.ok(names(s).get("c")!.l.steady);
});
test("the box beside an arrow touches neither it nor its line, at every angle", () => {
  for (let k = 0; k < 24; k++) {
    const u = (k * Math.PI) / 12;
    const shaft: Box = [0, 0, 80 * Math.cos(u), 80 * Math.sin(u)];
    for (const turn of [-1, 1]) {
      const b = placed({ side: "center", dx: 0, dy: 0, way: [0.5, turn], wide: 40 }, { x: 0, y: 0, wide: 40, high: 18, shaft }, [0, 0, 0, 0]);
      for (let q = 0; q <= 1; q += 0.05) assert.ok(!(shaft[2] * q > b[0] && shaft[2] * q < b[2] && shaft[3] * q > b[1] + 2 && shaft[3] * q < b[3] - 2));
    }
  }
  assert.deepEqual(aimOf(100, 0, [0, 0, 80, 0]), [72, 0]);
  assert.equal(leadOf([0, 0, 40, 18], 45, 9), undefined, "no line where the name stands right there");
});

test("slid clamps near-edge labels strictly inside viewport padding", () => {
  const b: Box = [-12, 100, 88, 118];
  const [dx, dy] = slid(b, -4, 109, 600, 300, 7);
  assert.ok(b[0] + dx >= 7, `left edge still clipped: ${b[0] + dx}`);
  assert.equal(dy, 0);
  const r: Box = [530, 100, 620, 118];
  const [rdx] = slid(r, 605, 109, 600, 300, 7);
  assert.ok(r[2] + rdx <= 593, `right edge still clipped: ${r[2] + rdx}`);
});

test("leader lines avoid crossing other label boxes and peak-frame label collisions are avoided", () => {
  const s = make({
    a: { type: "sphere", at: [0, 0, 0], r: 0.08, label: "center" },
    ...Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`b${k}`, { type: "sphere", at: [0.62 * Math.cos((k * Math.PI) / 4), 0.62 * Math.sin((k * Math.PI) / 4), 0], r: 0.22 }])),
    near: { type: "label", at: [0, 1.05, 0], side: "center", text: "blocker label" },
  });
  const got = names(s);
  const a = got.get("a")!;
  const near = got.get("near")!;
  if (a.l.lead) {
    const hit = crossing(near.b[0], near.b[1], near.b[2], near.b[3], a.l.lead[0], a.l.lead[1], a.l.lead[2], a.l.lead[3]);
    assert.equal(hit, 0, "leader line must not cross another label box");
  }
  // Peak-frame collision: a moving sphere briefly rises to y = 1.0 only near t = 3.8
  const peak = make({
    fixed: { type: "line", points: [[-2, 0, 0], [2, 0, 0]], label: "rest (8x disp.)" },
    riser: { type: "sphere", at: [2, "t > 3.5 ? 1.1 : 0", 0], r: 0.2, label: "beam" },
  });
  peak.seek(3.8);
  const atPeak = names(peak);
  const f = atPeak.get("fixed")!.b;
  const r = atPeak.get("riser")!.b;
  const ox = Math.max(0, Math.min(f[2], r[2]) - Math.max(f[0], r[0]));
  const oy = Math.max(0, Math.min(f[3], r[3]) - Math.max(f[1], r[1]));
  assert.equal(ox * oy, 0, `labels overlapped at peak frame: ${JSON.stringify(f)} vs ${JSON.stringify(r)}`);
});

test("curve labels with spots spread off the crowded origin and avoid hiding axis ticks", () => {
  const s = new Stem({
    stem: 1, id: "fourier", title: "Fourier", about: "Wave and sum.",
    params: { xq: { value: -0.6, min: -3, max: 3, label: "Probe" } },
    view: { mode: "2d", modes: ["2d"] },
    nodes: {
      ax: { type: "axes", x: [-3.14, 3.14], y: [-1.4, 1.4], step: [1.57, 0.5], size: [8, 3.6], grid: true, names: ["x", "y"] },
      target: { type: "line", on: "ax", curve: { over: { x: [-3.14, 3.14, 120] }, at: ["x", "x >= 0 ? 1 : -1"] }, label: "target wave" },
      sum: { type: "line", on: "ax", curve: { over: { x: [-3.14, 3.14, 120] }, at: ["x", "(4/pi)*(sin(x) + sin(3*x)/3 + sin(5*x)/5)"] }, label: "partial sum" },
      harm: { type: "line", on: "ax", curve: { over: { x: [-3.14, 3.14, 120] }, at: ["x", "(4/(5*pi))*sin(5*x)"] }, label: "harmonic N" },
      ptSum: { type: "point", on: "ax", at: ["xq", "(4/pi)*(sin(xq) + sin(3*xq)/3 + sin(5*xq)/5)"], label: "sum -1.2", side: "top" },
      ptWave: { type: "point", on: "ax", at: ["xq", -1], label: "f -1.0", side: "bottom" },
    },
  } as unknown as StemDoc, { calm: true });
  const items = s.items(true);
  const cam = s.camera();
  const [w, h] = [720, 720 / cam.aspect];
  const places = s.places({ w, h, letter: 8.4 }, true, cam.aspect)!;
  arrange(items, cam, { env: s.env, w, h, letter: 8.4, places });
  // Neither curve should anchor its label with a leader line pointing at the origin (0, 0)
  for (const id of ["target", "sum"]) {
    const l = items.find((i): i is LabelItem => i.t === "label" && i.node === id)!;
    assert.ok(l.alpha > 0.2, `${id} should remain visible`);
    assert.equal(l.lead, undefined, `${id} should pick a spot along the curve instead of a leader to the origin`);
  }
  // No visible labels overlap each other
  const visible = items.filter((i): i is LabelItem => i.t === "label" && i.alpha > 0.2 && !i.key.includes(":tick:"));
  const boxes = visible.map((l) => {
    const q = project(cam, ...l.at);
    const wide = Math.max(14, 70) * (l.size ?? 1);
    const high = 18 * (l.size ?? 1);
    return { node: l.node, b: boxOf(l.side, q[0] * w, q[1] * h, wide, high, [0, 0, 0, 0]) };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [A, B] = [boxes[i].b, boxes[j].b];
      const ox = Math.min(A[2], B[2]) - Math.max(A[0], B[0]);
      const oy = Math.min(A[3], B[3]) - Math.max(A[1], B[1]);
      assert.ok(ox <= 0 || oy <= 0, `${boxes[i].node} overlaps ${boxes[j].node}: ${ox.toFixed(1)}x${oy.toFixed(1)}`);
    }
  }
});

test("side-by-side comparison labels stay separated within their own half-cell", () => {
  const s = new Stem({
    stem: 1, id: "cmp", title: "Beam compare", about: "Two beams compared.",
    params: { k2: { value: 3000, min: 1000, max: 15000, label: "Spring 2 stiffness", unit: "N/m" } },
    time: { duration: 4 },
    nodes: {
      beam: { type: "box", at: [0, "1 + 0.15*cos(3*t)", 0], size: [3, 0.1, 0.25], label: "beam (L = 3 m)" },
      rest: { type: "line", points: [[-1.6, 1, 0.15], [1.6, 1, 0.15]], dash: true, label: "position of rest (8x disp.)" },
      pin2: { type: "sphere", at: [1.5, "1 + 0.15*cos(3*t)", 0.15], r: 0.04, label: "y2" },
    },
  } as unknown as StemDoc, { calm: true });
  s.pin({ k2: 12000 });
  s.seek(2);
  const [w, h] = [600, 380];
  const items = s.items();
  const cam = s.camera(w / h);
  const pale = s.comparison(items, cam);
  const all = cam.offset ? [...items, ...pale] : items;
  const places = s.places({ w, h, letter: 8.4 }, true, w / h)!;
  arrange(all, cam, { env: s.env, w, h, letter: 8.4, places });
  const labels = items.filter((i): i is LabelItem => i.t === "label" && i.alpha > 0.2 && !i.key.includes(":tick:"));
  const boxes = labels.map((l) => {
    const q = project(cam, ...l.at);
    const wide = Math.max(14, (l.node === "rest" ? 26 : l.node === "beam" ? 14 : 3) * 8.4 + 2) * (l.size ?? 1);
    const high = 8.4 * 2.2 * (l.size ?? 1);
    return { key: l.key, b: boxOf(l.side, q[0] * w, q[1] * h, wide, high, [0, 0, 0, 0]) };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [A, B] = [boxes[i].b, boxes[j].b];
      const ox = Math.min(A[2], B[2]) - Math.max(A[0], B[0]);
      const oy = Math.min(A[3], B[3]) - Math.max(A[1], B[1]);
      assert.ok(ox <= 0 || oy <= 0, `${boxes[i].key} overlaps ${boxes[j].key}: ${ox.toFixed(1)}x${oy.toFixed(1)}`);
    }
  }
});

test("empty or whitespace labels emit no LabelItem and never produce stray leader lines", () => {
  const s = make({
    ...crowd,
    p: { type: "box", at: [0, 0, 0], size: [0.5, 0.8, 0.2], label: "" },
    q: { type: "box", at: [0.4, 0, 0], size: [0.5, 0.8, 0.2], label: "   " },
    dim: { type: "dimension", from: [-1, -1, 0], to: [1, -1, 0], label: "" },
    txt: { type: "label", at: [0, 1, 0], text: "  " },
  });
  const items = s.items(true);
  assert.equal(items.filter((i) => i.t === "label").length, 0, "empty labels must not emit LabelItems");
  // Defensively: even if an empty LabelItem is passed directly to arrange/places, it gets hidden with no leader line
  const cam = s.camera();
  const h = W / cam.aspect;
  const fake: LabelItem = { t: "label", node: "p", key: "p#1", at: [0, 0, 0], text: [], tone: "ink", side: "right", autoSide: "right", alpha: 1, values: null };
  const withFake = [...items, fake];
  arrange(withFake, cam, { env: s.env, w: W, h, places: s.places({ w: W, h, letter: 8.4 }, true) });
  assert.equal(fake.alpha, 0);
  assert.equal(fake.lead, undefined);
});
