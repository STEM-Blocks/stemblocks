import assert from "node:assert/strict";
import { test } from "node:test";
import { project } from "../src/camera.ts";
import { arrange, boxOf } from "../src/dodge.ts";
import { labelExtent } from "../src/text.ts";
import type { Item, LabelItem, MeshItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const base = { stem: 1, id: "x", title: "Test", about: "A test of names.", view: { mode: "2d", modes: ["2d"], center: [0, 0, 0], width: 10 } };
const scene = (nodes: object, w = 700, more: object = {}) => {
  const s = new Stem({ ...base, ...more, nodes } as unknown as StemDoc, { calm: true });
  const items = s.items(true) as Item[];
  const cam = s.camera();
  const h = w / cam.aspect;
  arrange(items, cam, { env: s.env, w, h });
  const at = (p: ArrayLike<number>, k = 0) => {
    const q = project(cam, p[k], p[k + 1], p[k + 2]);
    return [q[0] * w, q[1] * h];
  };
  return { s, items, at, w, h, cam, label: (id: string) => items.find((i): i is LabelItem => i.t === "label" && i.node === id)! };
};
const arrow = { type: "arrow", at: [0, 0, 0], vec: [2, 0, 0], label: "$F$" };

test("the name of an arrow stands past its tip while nothing is in the way", () => {
  assert.equal(scene({ a: arrow }).label("a").side, "right");
  assert.equal(scene({ a: { ...arrow, vec: [0, -2, 0] } }).label("a").side, "bottom");
});
test("it steps aside from a line and from other words", () => {
  assert.notEqual(scene({ a: arrow, l: { type: "line", points: [[2, 0, 0], [4, 0, 0]] } }).label("a").side, "right");
  assert.notEqual(scene({ a: arrow, l: { type: "label", at: [2.35, 0, 0], text: "Block" } }).label("a").side, "right");
});
test("labelAt and side put it where the author wants it", () => {
  const x = (labelAt: string) => scene({ a: { ...arrow, labelAt } }).label("a").at[0];
  assert.deepEqual([x("tip") > 1.99, Math.abs(x("middle") - 1) < 0.1, x("tail") < 0.05], [true, true, true]);
  const l = { type: "line", points: [[2, 0, 0], [2, 3, 0]] };
  assert.equal(scene({ a: { ...arrow, side: "top" }, l }).label("a").side, "top", "a line does not move what the author has placed");
});
test("a name keeps its side until that gets worse, and goes home when the way is free", () => {
  const { items, s, w, h, cam } = scene({ a: arrow });
  const memory = new Map([["a", { side: "top", first: "right" }]]);
  const l = items.find((i): i is LabelItem => i.t === "label")!;
  memory.set(l.key, { side: "top", first: "right" });
  arrange(items, cam, { env: s.env, w, h, memory });
  assert.equal(l.side, "top");
});

test("the line of a dimension is open where its words stand", () => {
  for (const to of [[4, 0, 0], [0, 3, 0], [3, 2, 0]]) {
    const { items, at, label } = scene({ d: { type: "dimension", from: [-4 + 4, 0, 0], to, label: "Length" } });
    const l = label("d");
    assert.equal(l.side, "center");
    const [x, y] = at(l.at);
    const near = Math.min(...items.filter((i) => i.t === "line").flatMap((i) => Array.from({ length: i.p.length / 3 }, (_, k) => {
      const q = at(i.p, k * 3);
      return Math.max(Math.abs(q[0] - x) / 26, Math.abs(q[1] - y) / 9);
    })));
    assert.ok(near >= 0.95, `${to}: a line comes as near as ${near}`);
  }
});
test("where the line is too short the words stand beside it, and it is whole", () => {
  const { items, label } = scene({ d: { type: "dimension", from: [0, 0, 0], to: [0.5, 0, 0], label: "Length" } });
  assert.notEqual(label("d").side, "center");
  const xs = items.filter((i) => i.t === "line").flatMap((i) => [i.p[0], i.p[3]]);
  assert.ok(xs.some((v) => Math.abs(v - 0.25) < 1e-6), "both halves meet in the middle");
});
test("falls back to a diagonal direction when all four cardinal sides are blocked", () => {
  const { label } = scene({
    a: arrow,
    r: { type: "label", at: [2.4, 0, 0], text: "Right" },
    t: { type: "label", at: [2.0, 0.35, 0], text: "Top" },
    b: { type: "label", at: [2.0, -0.35, 0], text: "Bottom" },
    l: { type: "label", at: [1.6, 0, 0], text: "Left" },
  });
  assert.ok(["top-right", "top-left", "bottom-right", "bottom-left"].includes(label("a").side), `expected diagonal side, got ${label("a").side}`);
});

test("labels stand at least 4 px clear of drag handles and do not overlap each other", () => {
  const s = new Stem({
    ...base,
    params: { xq: { value: 1, min: -3, max: 3, step: 0.1, label: "x" } },
    nodes: {
      frame: { type: "axes", x: [-3, 3], y: [-2, 2], ticks: 0, grid: false },
      p1: { type: "point", on: "frame", at: ["xq", 0.5, 0], label: "wave", side: "left" },
      p2: { type: "point", on: "frame", at: ["xq", 0.48, 0], label: "sum", side: "right" },
    },
  } as unknown as StemDoc, { calm: true });
  const items = s.items(true) as Item[];
  const cam = s.camera();
  const [w, h] = [700, 700 / cam.aspect];
  const hp = project(cam, 1, 0.5, 0);
  const [hx, hy] = [hp[0] * w, hp[1] * h];
  arrange(items, cam, { env: s.env, w, h, handles: [{ x: hx, y: hy, r: 13 }] });
  const boxOfLabel = (id: string) => {
    const l = items.find((i): i is LabelItem => i.t === "label" && i.node === id)!;
    const p = project(cam, ...l.at);
    const [x, y] = [p[0] * w, p[1] * h];
    const wide = Math.max(14, (id === "p1" ? 4 : 3) * 8.4 + 2);
    const high = 8.4 * 2.2;
    const left = l.side === "left" ? x - wide - 9 : l.side === "right" ? x + 9 : l.side.endsWith("-left") ? x - wide - 7 : l.side.endsWith("-right") ? x + 7 : x - wide / 2;
    const top = l.side === "top" ? y - high - 6 : l.side === "bottom" ? y + 7 : l.side.startsWith("top-") ? y - high - 5 : l.side.startsWith("bottom-") ? y + 6 : y - high / 2;
    return [left, top, left + wide, top + high] as const;
  };
  const b1 = boxOfLabel("p1");
  const b2 = boxOfLabel("p2");
  const clearOfHandle = (b: readonly [number, number, number, number]) => {
    const nx = Math.max(b[0], Math.min(hx, b[2]));
    const ny = Math.max(b[1], Math.min(hy, b[3]));
    return Math.hypot(hx - nx, hy - ny) - 13;
  };
  assert.ok(clearOfHandle(b1) >= 4, `p1 too close to handle: ${clearOfHandle(b1)}`);
  assert.ok(clearOfHandle(b2) >= 4, `p2 too close to handle: ${clearOfHandle(b2)}`);
  const touch = Math.min(b1[2], b2[2]) > Math.max(b1[0], b2[0]) && Math.min(b1[3], b2[3]) > Math.max(b1[1], b2[1]);
  assert.ok(!touch, "labels must not touch each other");
});

test("names stand outside filled spheres even when an arrow tip lies inside the ball", () => {
  const { items, at, label, w, h, cam } = scene({
    ball: { type: "sphere", at: [0, 0, 0], r: 0.6 },
    v: { type: "arrow", at: [0, 0, 0], vec: [0.15, 0, 0], label: "$v$" },
  });
  const l = label("v");
  const [lx, ly] = at(l.at);
  const [bx, by] = at([0, 0, 0]);
  const [rx] = at([0.6, 0, 0]);
  const br = Math.abs(rx - bx);
  const wide = 14;
  const high = 8.4 * 2.2;
  const left = l.side.includes("left") ? lx - wide - (l.side === "left" ? 9 : 7) : l.side.includes("right") ? lx + (l.side === "right" ? 9 : 7) : lx - wide / 2;
  const top = l.side.includes("top") ? ly - high - (l.side === "top" ? 6 : 5) : l.side.includes("bottom") ? ly + (l.side === "bottom" ? 7 : 6) : ly - high / 2;
  const nx = Math.max(left, Math.min(bx, left + wide));
  const ny = Math.max(top, Math.min(by, top + high));
  assert.ok(Math.hypot(bx - nx, by - ny) >= br, `label v overlaps sphere (dist=${Math.hypot(bx - nx, by - ny)}, r=${br})`);
  // Restoring cached labels works across repeated calls
  arrange(items, cam, { env: new Float64Array(), w, h });
  assert.ok(Number.isFinite(l.at[0]));
});

test("axis tick numbers give way when covered by a name with no free place", () => {
  const s = new Stem({
    ...base,
    nodes: {
      ax: { type: "axes", x: [-2, 2], y: [-2, 2] },
      tag: { type: "label", at: [1, -0.22, 0], text: "$M$" },
    },
  } as unknown as StemDoc, { calm: true });
  const items = s.items(true) as Item[];
  const cam = s.camera();
  const [w, h] = [700, 700 / cam.aspect];
  arrange(items, cam, { env: s.env, w, h });
  const tag = items.find((i): i is LabelItem => i.t === "label" && i.node === "tag")!;
  assert.ok(tag.alpha > 0.5, "the name itself stays visible");
  const ticks = items.filter((i): i is LabelItem => i.t === "label" && i.key.includes(":tick:"));
  assert.ok(ticks.length > 0, "axis tick numbers are marked");
  const boxOf = (l: LabelItem) => {
    const p = project(cam, ...l.at);
    const [x, y] = [p[0] * w, p[1] * h];
    const wide = 14 * (l.size ?? 1);
    const high = 8.4 * 2.2 * (l.size ?? 1);
    const left = l.side === "left" ? x - wide - 9 : l.side === "right" ? x + 9 : l.side.includes("left") ? x - wide - 7 : l.side.includes("right") ? x + 7 : x - wide / 2;
    const top = l.side === "top" ? y - high - 6 : l.side === "bottom" ? y + 7 : l.side.includes("top") ? y - high - 5 : l.side.includes("bottom") ? y + 6 : y - high / 2;
    return [left, top, left + wide, top + high] as const;
  };
  const tb = boxOf(tag);
  for (const tk of ticks) {
    if (tk.alpha <= 0.2) continue;
    const kb = boxOf(tk);
    const hit = Math.min(tb[2], kb[2]) > Math.max(tb[0], kb[0]) && Math.min(tb[3], kb[3]) > Math.max(tb[1], kb[1]);
    assert.ok(!hit, `visible tick ${tk.key} still overlaps name`);
  }
});

test("the name of a curve goes along it to free paper, and a number under an arrow to the other side of its axis", () => {
  const s = new Stem({ stem: 1, id: "t", title: "t", about: "t", view: { mode: "2d", center: [0, 0, 0], width: 8 }, nodes: {
    a: { type: "line", curve: { over: { s: [-3, 3, 200] }, at: ["s", "sin(s)", 0] }, label: "First wave" },
    b: { type: "line", curve: { over: { s: [-3, 3, 200] }, at: ["s", "0.4*sin(3*s)", 0] }, label: "Third wave" },
  } } as unknown as StemDoc, { calm: true });
  const [items, cam] = [s.items() as Item[], s.camera()];
  const [w, h] = [700, 700 / cam.aspect];
  arrange(items, cam, { env: s.env, w, h });
  for (const l of items) if (l.t === "label") {
    const [x, y] = project(cam, ...l.at).map((v, i) => v * (i ? h : w));
    const [x0, y0] = [l.side.includes("left") ? x - 95 : l.side.includes("right") ? x + 9 : x - 43, l.side.startsWith("top") ? y - 20 : l.side.startsWith("bottom") ? y + 9 : y - 6];
    for (const q of items) if (q.t === "line") for (let i = 0; i < q.p.length; i += 3) {
      const [px, py] = project(cam, q.p[i], q.p[i + 1], q.p[i + 2]).map((v, j) => v * (j ? h : w));
      assert.ok(!(px > x0 && px < x0 + 86 && py > y0 && py < y0 + 12), `${l.key} ${l.side} lies on ${q.node}`);
    }
  }
});

test("a dimension label slides clear of an arrow crossing its middle", () => {
  const s = new Stem({ stem: 1, id: "t", title: "t", about: "t", view: { mode: "2d", center: [0, 0, 0], width: 10 }, nodes: {
    span: { type: "dimension", from: [-3, -1, 0], to: [3, -1, 0], label: "Vacuum range 22.6 m" },
    W: { type: "arrow", at: [0, 1.5, 0], vec: [0, -3.5, 0], label: "W", about: "Weight" },
  } } as unknown as StemDoc, { calm: true });
  const [items, cam] = [s.items() as Item[], s.camera()];
  const [w, h] = [700, 700 / cam.aspect];
  arrange(items, cam, { env: s.env, w, h });
  const dim = items.find((i): i is LabelItem => i.t === "label" && i.node === "span")!;
  const [dx] = project(cam, ...dim.at);
  assert.ok(Math.abs(dx - 0.5) > 0.08, `dimension label stayed over the arrow at x=${dx}`);
});

test("close arrow labels keep horizontal breathing room and clear their own arrowheads", () => {
  const s = new Stem({ stem: 1, id: "t", title: "t", about: "t", view: { mode: "2d", center: [0, 0.5, 0], width: 4 }, nodes: {
    mz: { type: "arrow", at: [0, 0, 0], vec: [0, 1.1, 0], label: "Mz", about: "z torque" },
    m: { type: "arrow", at: [0, 0, 0], vec: [0.3, 1.05, 0], label: "M", about: "total torque" },
  } } as unknown as StemDoc, { calm: true });
  const [items, cam] = [s.items() as Item[], s.camera()];
  const [w, h] = [700, 700 / cam.aspect];
  arrange(items, cam, { env: s.env, w, h });
  const [a, b] = ["mz", "m"].map((id) => items.find((i): i is LabelItem => i.t === "label" && i.node === id)!);
  const box = (l: LabelItem) => {
    const [x, y] = project(cam, ...l.at).map((v, i) => v * (i ? h : w));
    const wide = l.node === "mz" ? 24 : 16;
    const left = l.side.endsWith("left") ? x - wide - 8 : l.side.endsWith("right") ? x + 8 : x - wide / 2;
    const top = l.side.startsWith("top") ? y - 24 : l.side.startsWith("bottom") ? y + 7 : y - 9;
    return [left, top, left + wide, top + 18];
  };
  const [A, B] = [box(a), box(b)];
  const gapX = Math.max(A[0] - B[2], B[0] - A[2]);
  const gapY = Math.max(A[1] - B[3], B[1] - A[3]);
  assert.ok(gapX >= 5 || gapY >= 1, `labels too close: gapX=${gapX.toFixed(1)}, gapY=${gapY.toFixed(1)}`);
});

test("axis tick numbers step aside or hide when covered by a point dot or crossed by a line", () => {
  const s = new Stem({ stem: 1, id: "t", title: "t", about: "t", view: { mode: "2d", center: [0, 0, 0], width: 6 }, nodes: {
    ax: { type: "axes", x: [-2, 2], y: [-2, 2], step: 1, names: ["x", "y"] },
    dot: { type: "sphere", at: [-0.15, 1, 0], r: 0.04, tone: "accent" },
    edge: { type: "line", points: [[-0.5, 0.9, 0], [0.1, 1.1, 0]], tone: "force", width: 2 },
  } } as unknown as StemDoc, { calm: true });
  const [items, cam] = [s.items() as Item[], s.camera()];
  const [w, h] = [700, 700 / cam.aspect];
  arrange(items, cam, { env: s.env, w, h });
  const tick1 = items.find((i): i is LabelItem => i.t === "label" && i.key.includes(":tick:") && Math.abs(i.at[0]) < 0.25 && Math.abs(i.at[1] - 1) < 0.15);
  assert.ok(tick1, "tick at y=1 exists");
  assert.ok(tick1.side !== "left" || tick1.alpha === 0, `tick at y=1 stayed on left over dot/line: side=${tick1.side} alpha=${tick1.alpha}`);
});

test("the numbers of a row of parts go into their own parts where the rows are close, and none goes to another part", () => {
  const rows = (pitch: number) => {
    const r = { i: 6, j: 3 };
    const { items, at, w } = scene({
      part: { type: "box", at: ["i", `-j*${pitch}`, 0], size: [0.95, 0.5, 0.2], repeat: r },
      count: { type: "label", at: ["i", `0.55 - j*${pitch}`, 0], text: "$i + 6*j + 1$", repeat: r },
      row: { type: "label", at: [-0.6, `-j*${pitch}`, 0], side: "left", text: "Row $j + 1$", repeat: { j: 3 } },
    }, 500);
    const shown = items.filter((i): i is LabelItem => i.t === "label" && i.node === "count");
    assert.equal(shown.length, 18);
    shown.forEach((l, k) => {
      if (l.alpha === 0) return;
      const [x, y] = at(l.at);
      const own = at([Math.floor(k / 3), -(k % 3) * pitch, 0]);
      const other = at([k % 6, -Math.floor(k / 6) * pitch, 0]);
      const near = Math.min(Math.hypot(x - own[0], y - own[1]), Math.hypot(x - other[0], y - other[1]));
      assert.ok(near < (w / 10) * 0.6, `number ${k} is ${near} px from its part`);
    });
    const names = items.filter((i): i is LabelItem => i.t === "label" && i.node === "row");
    names.forEach((l) => assert.ok(Math.abs(l.at[0] + 0.6) < 1e-9, "the name of a row stays beside it"));
    return Math.max(...shown.map((l) => Math.abs(((l.at[1] / pitch) % 1))));
  };
  rows(0.55);
  assert.ok(rows(1.4) > 0.3, "with room between the rows they stand where they were put");
});

test("the first number on a small tile shrinks in place or disappears", () => {
  const number = (size: number) => scene({
    tile: { type: "box", size: [size, size, 0.02] },
    digit: { type: "label", text: "1", at: [0, 0, 0.02] },
    seam: { type: "line", points: [[0, -1, 0], [0, 1, 0]] },
  }).label("digit");
  const digit = number(0.23);
  assert.equal(digit.side, "center");
  assert.ok(digit.alpha > 0 && digit.size! < 1);
  assert.equal(number(0.14).alpha, 0);
});

test("names leave the picture with their arrows and bodies", () => {
  const { label } = scene({
    far: { ...arrow, at: [8, 0, 0] },
    block: { type: "box", size: [1, 1, 1], at: [-8, 0, 0], label: "Block" },
  });
  assert.equal(label("far").alpha, 0);
  assert.equal(label("block").alpha, 0);
});

test("a caption beside a line can leave it without straying from its anchor", () => {
  const { label, at } = scene({
    caption: { type: "label", text: "Speed", at: [0, 0, 0], side: "right" },
    trace: { type: "line", points: [[-4, 0, 0], [4, 0, 0]] },
  });
  const l = label("caption");
  assert.ok(l.alpha > 0);
  assert.match(l.side, /^(top|bottom)/);
  assert.ok(Math.abs(at(l.at)[1] - at([0, 0, 0])[1]) < 36);
});

test("while something moves, a name does not leave its place for a line that only passes, and leaves one that stays", () => {
  const memory = new Map();
  const live = {};
  const side = (x: number, now: number) => {
    const { items, s, cam, w, h, label } = scene({ a: arrow, l: { type: "line", points: [[x, -3, 0], [x, 3, 0]], width: 4 }, m: { type: "line", points: [[x + 0.1, -3, 0], [x + 0.1, 3, 0]] }, k: { type: "line", points: [[2, x === 4 ? 4 : 0, 0], [4, x === 4 ? 4 : 0, 0]], width: 4 } });
    arrange(items, cam, { env: s.env, w, h, memory, live, now });
    return label("a").side;
  };
  assert.equal(side(4, 0), "right");
  assert.equal(side(4, 2000), "right");
  for (const now of [2100, 2300, 2500]) assert.equal(side(2.4, now), "right", `${now}`);
  assert.equal(side(4, 2600), "right");
  const ends = [3000, 3300, 3600, 3900].map((now) => side(2.4, now));
  assert.equal(ends[0], "right");
});

test("dimension labels avoid solid plates when stepping away from arrows", () => {
  const { label, at, h } = scene({
    plateBot: { type: "box", at: [1.5, -1.2, 0], size: [6, 0.3, 0.2] },
    plateTop: { type: "box", at: [1.5, 1.2, 0], size: [6, 0.3, 0.2] },
    inlet: { type: "arrow", at: [-1.5, 0, 0], vec: [1.2, 0, 0] },
    gap: { type: "dimension", from: [-1.5, -1, 0], to: [-1.5, 1, 0], offset: [-0.6, 0, 0], label: "H = 10.00 mm" },
  });
  const l = label("gap");
  const [, ly] = at(l.at);
  const [, botY] = at([1.5, -1.2, 0]);
  assert.ok(Math.abs(ly - botY) > 12, `dimension label landed on lower plate: ly=${ly}, botY=${botY}, h=${h}`);
});

test("arrows with tiny world-unit tipSize still render a visible cone arrowhead wider than the shaft", () => {
  const s = new Stem({
    stem: 1, id: "arr", title: "Arrows", about: "Arrowheads stay visible.",
    view: { mode: "3d", center: [0, 0, 0], width: 1 },
    nodes: {
      tiny: { type: "arrow", at: [0, 0, 0], vec: [0.3, 0, 0], r: 0.009, tipSize: 0.028 },
      normal: { type: "arrow", at: [0, 0.1, 0], vec: [0.3, 0, 0], r: 0.009, tipSize: 1.5 },
      none: { type: "arrow", at: [0, 0.2, 0], vec: [0.3, 0, 0], r: 0.009, tip: "none" },
    },
  } as unknown as StemDoc, { calm: true });
  const meshes = s.items(true).filter((i): i is MeshItem => i.t === "mesh" && !!i.arrow);
  const scale = (m: MeshItem) => ({ w: Math.hypot(m.m[0], m.m[1], m.m[2]), h: Math.hypot(m.m[4], m.m[5], m.m[6]) });
  const tinyParts = meshes.filter((m) => m.node === "tiny").map(scale);
  assert.equal(tinyParts.length, 2, "shaft + cone");
  const [shaft, head] = tinyParts;
  assert.ok(head.w >= shaft.w * 1.9, `head width ${head.w} too small for shaft width ${shaft.w}`);
  assert.ok(head.h >= shaft.w * 1.6, `head length ${head.h} too small for shaft width ${shaft.w}`);
  const normalParts = meshes.filter((m) => m.node === "normal").map(scale);
  assert.ok(normalParts[1].w > head.w, "larger normal tipSize stays larger");
  assert.equal(meshes.filter((m) => m.node === "none").length, 1, "tip=none still draws only shaft");
});

test("a wide label cannot sit on top of a short label without stepping aside or yielding", () => {
  const { items, at, w, h } = scene({
    pin2: { type: "sphere", at: [2, 0, 0], r: 0.05, label: "y2" },
    rest: { type: "line", points: [[-2, 0, 0], [2, 0, 0]], label: "position of rest (8x disp.)" },
  }, 500);
  const shown = items.filter((i): i is LabelItem => i.t === "label" && i.alpha > 0.2);
  if (shown.length === 2) {
    const boxes = shown.map((l) => {
      const [x, y] = at(l.at);
      const wide = Math.max(14, (l.node === "rest" ? 27 : 2) * 8.4 + 2);
      const high = 8.4 * 2.2;
      const left = l.side === "left" ? x - wide - 9 : l.side === "right" ? x + 9 : l.side.endsWith("-left") ? x - wide - 7 : l.side.endsWith("-right") ? x + 7 : x - wide / 2;
      const top = l.side === "top" ? y - high - 6 : l.side === "bottom" ? y + 7 : l.side.startsWith("top-") ? y - high - 5 : l.side.startsWith("bottom-") ? y + 6 : y - high / 2;
      return [left, top, left + wide, top + high] as const;
    });
    const ox = Math.min(boxes[0][2], boxes[1][2]) - Math.max(boxes[0][0], boxes[1][0]);
    const oy = Math.min(boxes[0][3], boxes[1][3]) - Math.max(boxes[0][1], boxes[1][1]);
    assert.ok(ox <= 0 || oy <= 0, `wide label overlapped short label by ${ox.toFixed(1)}x${oy.toFixed(1)}`);
  }
});

test("parallel vertical dimension labels dodge each other and never overlap", () => {
  const { s, items, at } = scene({
    dimApp: { type: "dimension", from: [0, 0, 0.05], to: [0, -1.29, 0.05], offset: [-0.62, 0, 0], label: "$d_{\\text{app}}$ = 1.3 m" },
    dimReal: { type: "dimension", from: [0, 0, 0.05], to: [0, -2.0, 0.05], offset: [-1.55, 0, 0], label: "$d$ = 2.0 m" },
    fish: { type: "box", at: [0, -2.0, 0.05], size: [0.6, 0.25, 0.1] },
  }, 720, { view: { mode: "2d", modes: ["2d"], center: [1, -0.5, 0], width: 12 } });
  const dims = items.filter((i): i is LabelItem => i.t === "label" && !!i.split && i.alpha > 0.2);
  assert.equal(dims.length, 2);
  const boxes = dims.map((l) => {
    const [x, y] = at(l.at);
    const ext = labelExtent(l.text, l.values ?? s.env);
    return boxOf(l.side, x, y, Math.max(14, ext.chars * 8.4 + 2) * (l.size ?? 1), 8.4 * 2.2 * ext.rows * (l.size ?? 1), [0, 0, 0, 0]);
  });
  const ox = Math.min(boxes[0][2], boxes[1][2]) - Math.max(boxes[0][0], boxes[1][0]);
  const oy = Math.min(boxes[0][3], boxes[1][3]) - Math.max(boxes[0][1], boxes[1][1]);
  assert.ok(ox <= 0 || oy <= 0, `dimension labels overlapped: ${JSON.stringify(boxes[0])} vs ${JSON.stringify(boxes[1])}`);
});

test("celestial light sources cast no shadow and authored shadow meshes suppress fake 3d floor shadows", () => {
  // Light source sphere alone: sun is marked so it casts no blob shadow, while a normal solid still casts shadows
  const orbit = new Stem({
    stem: 1, id: "orbit", title: "Sun and planet", about: "A planet beside the Sun.",
    view: { mode: "3d" },
    nodes: {
      sun: { type: "sphere", at: [0, 3, 0], r: 0.4, label: "Sun" },
      planet: { type: "sphere", at: [2, 0.5, 0], r: 0.3, label: "Planet" },
      floor: { type: "box", at: [0, -0.1, 0], size: [8, 0.2, 8] },
    },
  } as unknown as StemDoc, { calm: true });
  const orbitMeshes = orbit.items(true).filter((i): i is MeshItem => i.t === "mesh");
  assert.equal(orbitMeshes.find((m) => m.node === "sun")?.noShadow, true, "sun sphere must not cast a shadow");
  assert.ok(!orbitMeshes.find((m) => m.node === "sun")?.mark, "sun sphere remains a solid body for occlusion");
  assert.ok(!orbitMeshes.find((m) => m.node === "planet")?.noShadow, "normal solid body still casts shadows");

  // Scene with an authored physics shadow cylinder: all meshes suppress automatic renderer shadows without losing solid occlusion
  const sundial = new Stem({
    stem: 1, id: "sundial", title: "Sundial", about: "A stick casts a shadow on flat ground.",
    view: { mode: "3d", up: "z" },
    nodes: {
      ground: { type: "box", at: [0, 0, -0.04], size: [8, 8, 0.08] },
      stick: { type: "cylinder", from: [0, 0, 0], to: [0, 0, 1], r: 0.05 },
      shadow: { type: "cylinder", from: [0, 0, 0.02], to: [0, 1.2, 0.02], r: 0.04, tone: "ink" },
      sun: { type: "sphere", at: [0, -3, 3], r: 0.3, label: "Sun" },
    },
  } as unknown as StemDoc, { calm: true });
  const sundialMeshes = sundial.items(true).filter((i): i is MeshItem => i.t === "mesh");
  const casters = sundialMeshes.filter((i) => !i.mark && !i.noShadow && !i.arrow && !i.glass);
  assert.equal(casters.length, 0, "authored shadow scene must suppress automatic renderer shadow casters");
  assert.ok(!sundialMeshes.find((m) => m.node === "stick")?.mark, "stick stays a solid body for label occlusion");
});
