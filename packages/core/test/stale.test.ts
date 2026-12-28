/** Working something out on the side must not change what the running block shows. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as G from "../src/geo.ts";
import { ringsOf, spotOf } from "../src/loupehands.ts";
import type { Env } from "../src/expr.ts";
import { samplePlot } from "../src/plot.ts";
import { corners } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const listed = {
  stem: 1, id: "listed", title: "Listed", about: "A list.",
  params: { k: { value: 1, min: 1, max: 3, unit: "m" } },
  lists: { a: { count: 4, expr: "k*(i + 1)", unit: "m" } },
  nodes: {
    b: { type: "sphere", r: "a[3]/10" },
    lens: { type: "group", magnify: { on: ["a[3]/10", 0, 0], r: 0.2, at: [0, 2, 0], size: 0.9, label: "Inside", drag: "k" } },
    dot: { type: "sphere", in: "lens", r: 0.05 },
  },
  plots: { p: { over: { k: [1, 3] }, y: [{ expr: "a[3]" }] } },
} as unknown as StemDoc;

test("a slider at the end of a chart over it gets a list of its own setting", () => {
  const s = new Stem(listed, { calm: true });
  const { program, plots } = s.block;
  const row = program.scope.rows.get("a")!.slot;
  s.sim.at(0);
  const { ys } = samplePlot(plots[0], s.sim, new Float64Array(s.sim.e.length) as Env);
  assert.equal(ys[0].at(-1), 12);
  s.set({ k: 3 });
  assert.equal(s.sim.at(0)[row + 3], 12);
});

test("a zoom lens under a hand leaves the lists of the block alone", () => {
  const s = new Stem(listed, { calm: true });
  const row = s.block.program.scope.rows.get("a")!.slot;
  s.sim.at(0);
  spotOf(ringsOf(s.block)[0], s.sim)(3);
  s.set({ k: 3 });
  assert.equal(s.sim.at(0)[row + 3], 12);
});

test("a curve over a setting follows the time while the model runs", () => {
  const doc = JSON.parse(readFileSync(new URL("../../../blocks/json/gauss-shell-field.json", import.meta.url), "utf8")) as StemDoc;
  const s = new Stem(doc, { calm: true });
  const [plot] = s.block.plots;
  // Inside the ball the value at the slider stays 0, so that value alone cannot tell
  s.set({ at: 0.5 });
  const key = () => plot.deps.map((d) => s.sim.e[d]).join();
  s.sim.at(0);
  const [before, scratch] = [key(), new Float64Array(s.sim.e.length) as Env];
  const top = () => Math.max(...samplePlot(plot, s.sim, scratch).ys[0]);
  assert.equal(top(), 0);
  s.sim.at(5);
  assert.ok(top() > 100);
  assert.ok(plot.lively && key() !== before, "nothing tells the page to draw the curve again");
});

test("many outlines of swept shapes do not throw away the corners of sheets", () => {
  const flat = (n: number) => G.sheet(new Float32Array((n + 1) * (n + 1) * 3), n, n);
  const first = flat(9).i;
  for (let k = 0; k < 100; k++) {
    G.sweep([[0, 0], [1 + k / 10, 0], [0, 1]], [[0, 0, 0], [0, 0, 1]], [0, 0], [1, 1]);
    assert.equal(flat(9).i, first, `after ${k + 1} outlines`);
  }
});

test("a ray finds a triangle in a very uneven shape", () => {
  // The middle of each triangle is half as far away as the one before, so halving the room takes off one at a time
  const [n, odd] = [118, 90];
  const c = new Float32Array(n * 9);
  for (let k = 0; k < n; k++) {
    const x = 2 ** -(k + 3);
    const z = -x / 2;
    c.set(k === odd ? [-1, -1, z, 1, 1, z, x, -1, z] : [-1, -1, z, 1, -1, z, x, 1, z], k * 9);
  }
  const g = { c, n: c, i: Uint32Array.from({ length: n * 3 }, (_, i) => i), inset: 0, solid: false, r: 2, faces: [] } as unknown as G.Geo;
  const met = () => corners(g, [0.5, 0.45, 0], [0, 0, -1], () => true).t;
  // The first ray goes through all triangles, the next ones through the tree
  assert.equal(met(), 2 ** -(odd + 4));
  assert.equal(met(), 2 ** -(odd + 4));
});
