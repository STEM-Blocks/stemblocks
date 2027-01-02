import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraOf, project, type Camera } from "../src/camera.ts";
import { arrange, type Memory } from "../src/dodge.ts";
import { light } from "../src/look.ts";
import { toPixels } from "../src/raster.ts";
import type { Item, LabelItem, MeshItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import { toSvg } from "../src/svg.ts";
import type { StemDoc } from "../src/types.ts";

const W = 640;
const cam: Camera = cameraOf({ yaw: 0.3, pitch: 0.2, fov: 0.5, width: 8, center: [0, 0, 0] }, 1.6);
const tiny = (nodes: object, mode = "3d") => new Stem({ stem: 1, id: "t", title: "t", about: "t", view: { mode, modes: [mode], center: [0, 0, 0], width: 8 }, nodes } as unknown as StemDoc, { calm: true });
const paint = (items: readonly Item[], c = cam) => {
  const p = toPixels(items, c, { width: W, theme: light, background: "#ffffff" });
  return (at: readonly [number, number, number]) => {
    const q = project(c, ...at);
    return [...p.data.subarray((Math.floor(q[1] * p.height) * W + Math.floor(q[0] * W)) * 4).subarray(0, 3)];
  };
};
const red = (c: number[]) => c[0] - c[2];

// It has to keep its place, since another arrow starts at its end
const HELD = { a: { type: "arrow", at: [0, -1, 0], vec: [0, 2, 0], tone: "force", r: 0.12 }, b: { type: "arrow", at: [0, 1, 0], vec: [3, 1, 0], tone: "velocity", r: 0.05 } };
const BLOCK = { type: "box", size: [2, 3, 2], material: "white" };

test("an arrow inside a body is seen through it, pale, in pixels and in SVG", () => {
  const [bare, both, body] = [HELD, { ...HELD, body: BLOCK }, { body: BLOCK }].map((n) => tiny(n).items());
  const [free, inside, plain] = [bare, both, body].map((i) => red(paint(i)([0, 0, 0])));
  assert.ok(inside > plain + 25 && inside < free - 25, `${plain} < ${inside} < ${free}`);
  const svg = (i: Item[]) => toSvg(i, cam, { width: W, env: tiny(HELD).env, labels: false });
  assert.match(svg(both), /<g opacity="0\.42">/);
  assert.doesNotMatch(svg(bare), /<g opacity/);
});
test("nothing changes where nothing covers the arrow, and other parts do not shine through", () => {
  const far = tiny({ a: { ...HELD.a, at: [0, -1, 3] }, body: BLOCK }).items();
  const plain = far.map((i) => (i.t === "mesh" ? { ...i, arrow: undefined } : i));
  const px = (i: Item[]) => toPixels(i, cam, { width: 200, theme: light, background: "#ffffff" }).data;
  assert.deepEqual(px(far), px(plain));
  const rod = { type: "cylinder", from: [0, -1, 0], to: [0, 1, 0], r: 0.12, tone: "force" };
  assert.deepEqual(px(tiny({ rod, body: BLOCK }).items()), px(tiny({ body: BLOCK }).items()));
});
test("of two arrows along one line both are seen, from every side and whichever is longer", () => {
  for (const mode of ["3d", "2d"]) for (const long of [2, 3, 4]) for (const yaw of [0, 2]) {
    const s = tiny({ a: { type: "arrow", at: [0, -1, 0], vec: [0, 3, 0], tone: "velocity", r: 0.15 }, b: { type: "arrow", at: [0, -1, 0], vec: [0, long, 0], tone: "force", r: 0.15 } }, mode);
    const c = mode === "2d" ? s.camera() : cameraOf({ yaw, pitch: 0.2, fov: 0.5, width: 8, center: [0, 0, 0] }, 1.6);
    const at = paint(s.items(), c);
    const side = (k: number) => c.right.map((v, i) => v * k + (i === 1 ? -0.3 : 0)) as [number, number, number];
    assert.ok(red(at(side(0))) > 40, `${mode} ${long}: the core ${at(side(0))}`);
    assert.ok(red(at(side(0.14))) < -40, `${mode} ${long}: the other one ${at(side(0.14))}`);
  }
});
test("two arrows become one line bit by bit", () => {
  const thick = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    const it = tiny({ a: { type: "arrow", vec: [0, 3, 0], r: 0.1 }, b: { type: "arrow", vec: [3 * Math.sin(a), 3 * Math.cos(a), 0], r: 0.1 } }).items().find((i): i is MeshItem => i.t === "mesh" && i.node === "b")!;
    return Math.hypot(it.m[0], it.m[1], it.m[2]);
  };
  let was = thick(0);
  assert.ok(Math.abs(was / thick(30) - 0.5) < 0.01);
  for (let d = 0.25; d < 15; d += 0.25) {
    const now = thick(d);
    assert.ok(now >= was - 1e-6 && now - was < 0.03, `${d}: ${was} to ${now}`);
    was = now;
  }
});

const names = (nodes: object, memory?: Memory, view: object = {}) => {
  const s = new Stem({ stem: 1, id: "t", title: "t", about: "t", view: { mode: "2d", modes: ["2d"], center: [0, 0, 0], width: 10, ...view }, nodes } as unknown as StemDoc, { calm: true });
  const [items, c] = [s.items() as Item[], s.camera()];
  const [w, h] = [700, 700 / c.aspect];
  arrange(items, c, { env: s.env, w, h, memory });
  return Object.fromEntries(items.filter((i): i is LabelItem => i.t === "label").map((l) => {
    const p = project(c, ...l.at);
    const [x, y, wide, high] = [p[0] * w, p[1] * h, Math.max(14, String((nodes as Record<string, { label: string }>)[l.node].label).replace(/[$_]/g, "").length * 8.4 + 2), 18.5];
    const left = l.side.endsWith("left") ? x - wide - 7 : l.side.endsWith("right") ? x + 7 : x - wide / 2;
    const top = l.side.startsWith("top") ? y - high - 5 : l.side.startsWith("bottom") ? y + 6 : y - high / 2;
    return [l.node, { left, top, right: left + wide, bottom: top + high, w, h }];
  }));
};
test("a name stays whole in the picture, and changes its side at most once on the way to the edge", () => {
  let was: number | undefined;
  let hops = 0;
  const memory: Memory = new Map();
  for (let y = 2.6; y < 3.1; y += 0.02) {
    const { p } = names({ p: { type: "sphere", at: [0, y, 0], r: 0.1, label: "Joint" }, rod: { type: "cylinder", from: [0, y, 0], to: [2, y - 3, 0], r: 0.05 } }, memory);
    assert.ok(p.top >= 5 && p.left >= 5, `${y}: ${p.top}`);
    if (was !== undefined && Math.abs(p.top - was) > 4) hops++;
    was = p.top;
  }
  assert.ok(hops <= 1, `${hops} hops`);
});
test("names of two arrows from one point stand apart, also over a faint grid and where the author chose the sides", () => {
  const grid = { type: "surface", over: { a: [-2, 2, 24], b: [-2, 2, 24] }, point: ["a", "b", -1], grid: true, opacity: 0.35 };
  for (const sides of [["auto", "auto"], ["left", "right"]]) {
    const { m, z } = names({ grid, m: { type: "arrow", vec: [0.22, 0.6, 0], label: "$M$", side: sides[0] }, z: { type: "arrow", vec: [0, 0.7, 0], label: "$M_z$", side: sides[1] } });
    assert.ok(Math.min(m.right, z.right) - Math.max(m.left, z.left) < 1 || Math.min(m.bottom, z.bottom) - Math.max(m.top, z.top) < 1, JSON.stringify({ m, z }));
  }
});
