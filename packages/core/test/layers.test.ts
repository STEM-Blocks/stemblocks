import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "../src/check.ts";
import { toPixels } from "../src/raster.ts";
import { Stem } from "../src/stem.ts";
import { order } from "../src/svg.ts";
import type { Flat } from "../src/flat.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (nodes: object) => ({ stem: 1, id: "layers", title: "A stack", about: "A stack of discs.", view: { mode: "3d" }, nodes }) as StemDoc;
const disc = { type: "cylinder", axis: "x", r: 1, h: 1, opacity: 0.85, tone: "velocity" };
const stack = { ...disc, repeat: { i: 4 }, at: ["i", 0, 0], show: "i < 3" };

test("only visible copies count, and neighbouring caps can touch", () => {
  const doubled = (x: number) => check(doc({ stack, selected: { ...disc, at: [x, 0, 0] } })).issues.filter(i => i.message.includes("same place"));
  assert.equal(doubled(3).length, 0);
  assert.match(doubled(2)[0].hint!, /show/);
});

test("a faint surface cannot erase a disc or tint it twice", () => {
  const shell = { ...disc, opacity: 0.2, r: 1.2, h: 4, tone: "accent" };
  const s = new Stem(doc({ stack, shell }));
  const items = s.items();
  const cam = s.camera(1);
  const draw = (all: typeof items) => toPixels(all, cam, { width: 96, theme: s.theme, background: "#ffffff" }).data;
  const one = draw(items);
  assert.deepEqual(one, draw([...items].reverse()));
  assert.deepEqual(one, draw([...items, ...items]));
  assert.notDeepEqual(one, draw(items.filter(i => i.node === "shell")));
});

test("SVG keeps the front of a pale shell and the disc inside", () => {
  const face = (z: number, alpha: number): Flat => ({ k: "face", node: String(z), p: [[[0,0],[8,0],[8,8],[0,8]]], iw: [0,0,1/z], z, alpha, r: 0, c: [1,0,0] });
  const a = face(1, 0.2), b = face(2, 0.85);
  assert.deepEqual(order([a, face(1.5, 0.2), b, face(3, 0.2), { ...b }], 8, 8), [b, a]);
});

test("repeat evaluates show and opacity for each copy before batching", () => {
  const s = new Stem(doc({ stack: { ...stack, opacity: "i == 0 ? 0.2 : (i == 1 ? 0.8 : 1)" } }));
  const copies = s.items().flatMap(it => it.t === "mesh" ? [[it.n, Math.round(10 * it.c[3])]] : []);
  assert.deepEqual(copies, [[1, 2], [1, 8], [1, 10]]);
});

test("a lathe profile ending on the axis closes both faces of a partial turn", () => {
  const s = new Stem(doc({ sweep: { type: "lathe", axis: "x", arc: [0, "pi/2"], profile: [[0, 0], [1, 0], [1, 2], [0, 2]] } }));
  const it = s.items().find(i => i.t === "mesh");
  assert.ok(it?.geo.solid);
  for (const face of it.geo.faces.slice(-2)) {
    assert.equal(face[0].length, 4);
    assert.equal(face[0].filter(k => Math.hypot(it.geo.c[k * 3], it.geo.c[k * 3 + 2]) < 1e-6).length, 2);
  }
});
