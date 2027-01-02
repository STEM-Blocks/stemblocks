import assert from "node:assert/strict";
import { test } from "node:test";
import { compileBlock, type Block } from "../src/block.ts";
import { light } from "../src/look.ts";
import { Sim } from "../src/model.ts";
import { SceneRunner, type Item, type LabelItem, type MeshItem } from "../src/scene.ts";

const drawn = (node: object, set: Record<string, number> = {}): Item[] => {
  const b = compileBlock({ stem: 1, id: "row", title: "A row", about: "Parts in a row.", params: { k: { label: "Which", value: 2, min: 0, max: 9 } }, nodes: { part: node } } as never) as Block;
  assert.deepEqual(b.issues.filter((i) => i.level === "error"), []);
  const sim = new Sim(b.program);
  for (const n in set) sim.set(n, set[n]);
  sim.at(0);
  return new SceneRunner(b.scene, sim).items({ theme: light, width: 10 });
};
const colours = (items: Item[]) => items.filter((i): i is MeshItem => i.t === "mesh").flatMap((i) => Array.from({ length: i.n }, (_, k) => [...i.c.slice(k * 4, k * 4 + 4)]));
const names = (items: Item[]) => items.filter((i): i is LabelItem => i.t === "label");
const row = { type: "box", repeat: { i: 5 }, at: ["i*2", 0, 0], size: [1, 1, 1], opacity: 0.5, pick: { i: "k", tone: "force", label: "slab {i + 1}" } };

test("one copy is strong and named, the others are quiet, and a formula moves it", () => {
  for (const k of [2, 4]) {
    const items = drawn(row, { k });
    const strong = colours(items).filter((c) => c[3] > 0.9);
    assert.equal(strong.length, 1);
    assert.deepEqual(strong[0].slice(0, 3).map((v) => v.toFixed(3)), [...light.tones.force].map((v) => v.toFixed(3)));
    assert.ok(colours(items).filter((c) => c[3] < 0.3).length === 4);
    const [name, ...more] = names(items);
    assert.equal(more.length, 0);
    assert.ok(Math.abs(name.at[0] - 2 * k) < 1e-6 && name.at[1] > 0.49, "above it, and not on the next one");
  }
});

test("a pick needs one repeat", () => {
  const b = compileBlock({ stem: 1, id: "row", title: "A row", about: "Parts.", nodes: { part: { type: "box", size: [1, 1, 1], pick: { i: 0 } } } } as never);
  assert.ok(b.issues.some((i) => i.path === "nodes.part.pick"));
});

test("arrows that stand close are thin, and those in one line keep their width", () => {
  const thick = (gap: unknown[]) => {
    const all = drawn({ type: "arrow", repeat: { i: 6 }, at: gap, vec: [1, 0, 0] }).filter((i): i is MeshItem => i.t === "mesh");
    return Math.min(...all.map((i) => Math.hypot(i.m[0], i.m[1], i.m[2])));
  };
  const wide = thick([0, "i*3", 0]);
  assert.ok(thick([0, "i*0.1", 0]) < 0.5 * wide);
  assert.equal(thick(["i*0.1", 0, 0]), wide);
});
