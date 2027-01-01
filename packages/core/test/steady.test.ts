import assert from "node:assert/strict";
import { test } from "node:test";
import { unseen } from "../src/behind.ts";
import { compileBlock, compiled } from "../src/block.ts";
import { applyPatch } from "../src/patch.ts";
import { repairs } from "../src/repairs.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (d: object) => ({ stem: 1, id: "a", title: "A", about: "A.", ...d }) as unknown as StemDoc;
const lens = (d: StemDoc) => {
  const b = compileBlock(d);
  assert.ok(compiled(b));
  return b.program.lens;
};

test("the name of a part goes when another solid covers all of it, and stays inside a transparent body", () => {
  const shell = (opacity: number) => {
    const s = new Stem(doc({ view: { mode: "3d" }, nodes: {
      core: { type: "sphere", at: [0, 0, 0], r: 0.4, label: "Core" },
      shell: { type: "box", at: [0, 0, 0], size: [3, 3, 3], opacity, label: "Shell" },
    } }));
    s.sim.at(0);
    return [...unseen(s.items(), s.camera())];
  };
  assert.deepEqual(shell(1), ["core"]);
  assert.deepEqual(shell(0.3), []);
});

test("an arrow without `len` gets a length that can be read, and a length in the document wins", () => {
  const two = (force: object) => doc({
    params: { F: { value: 200, min: 0, max: 400, unit: "N" }, v: { value: 1, min: 0, max: 3, unit: "m/s" } },
    nodes: {
      body: { type: "box", at: [0, 0, 0], size: [2, 1, 1] },
      force: { type: "arrow", at: [1, 0, 0], vec: ["F", 0, 0], ...force },
      speed: { type: "arrow", at: [0, 1, 0], vec: ["v", 0, 0] },
    },
  });
  const own = lens(two({}));
  const long = own!.get("force")! * 200;
  assert.ok(long > 0.4 && long < 1.2, `${long}`);
  assert.equal(own!.has("speed"), false, "one that can be read keeps its length");
  assert.equal(lens(two({ len: 0.001 }))?.has("force") ?? false, false);
});

const wrench = (more: object = {}) => doc({
  params: { F: { value: 100, min: 10, max: 200, unit: "N" }, d: { value: 0.3, min: 0.1, max: 0.5, unit: "m" } },
  vars: { Mx: { expr: "0.5*F*d" }, Mz: { expr: "F*d" } },
  nodes: {
    bar: { type: "box", at: ["d/2", 0, 0], size: ["d", 0.03, 0.03] },
    push: { type: "arrow", at: ["d", 0, 0], vec: [0, "F", 0], len: 0.001, head: true, tone: "force" },
    whole: { type: "arrow", at: [0, 0, 0], vec: ["Mx", 0, "Mz"], len: 0.0002, head: true, tone: "moment" },
    part: { type: "arrow", at: [0, 0, 0], vec: [0, 0, "Mz"], len: 0.0002, head: true, tone: "moment" },
    ...more,
  },
});

test("a torque starts where it acts, is long enough to read, and its part has another shade", () => {
  const fixed = applyPatch(wrench(), repairs(wrench()).patch) as StemDoc;
  const n = fixed.nodes as unknown as Record<string, { head?: boolean; len: number; tone: string }>;
  for (const id of ["push", "whole", "part"]) assert.equal(n[id].head, undefined, id);
  assert.ok(n.whole.len > 0.002 && n.whole.len === n.part.len, `${n.whole.len}`);
  assert.equal(n.push.len, 0.001, "the other unit keeps its own");
  assert.equal(n.whole.tone, "moment");
  assert.equal(n.part.tone, "moment_part");
  assert.ok(compiled(compileBlock(fixed)));
  assert.deepEqual(repairs(fixed).did, [], "a second time there is nothing left");
});

test("forces that push with their tip stay as they are", () => {
  const d = doc({
    params: { F: { value: 1, min: 0, max: 2, unit: "N" } },
    nodes: { body: { type: "box", at: [0, 0, 0], size: [2, 1, 1] }, a: { type: "arrow", at: [-1, 0, 0], vec: ["F", 0, 0], head: true }, b: { type: "arrow", at: [1, 0, 0], vec: ["-F", 0, 0], head: true } },
  });
  assert.deepEqual(repairs(d).did, []);
});

const rod = (beats: object[], nodes: object = {}) => doc({
  params: { l: { value: 2, min: 0.2, max: 4 }, other: { value: 0, min: 0, max: 1 } },
  nodes: { rod: { type: "box", at: ["l/2", 0, 0], size: ["l", 0.2, 0.2], show: "other < 0.5" }, ...nodes },
  story: beats,
});
const beat = (id: string, set: object) => ({ id, title: id, say: "Look.", set });

test("a shorter rod looks shorter, until little of the picture is left", () => {
  const s = new Stem(rod([]));
  const wide = () => (s as unknown as { goal: { width: number } }).goal.width;
  const was = wide();
  s.set({ l: 1.3 });
  assert.equal(wide(), was);
  s.set({ l: 0.9 });
  assert.equal(wide(), was);
  s.set({ l: 0.3 });
  assert.ok(wide() < was * 0.6);
});

test("a picture that gets too small for its scene grows by whole steps, so a longer rod looks longer until then", () => {
  const s = new Stem(rod([]));
  const goal = () => (s as unknown as { goal: { width: number; center: number[] } }).goal;
  const was = goal().width;
  const sizes = [2.75, 2.8, 2.9].map((l) => (s.set({ l }), l / goal().width));
  assert.ok(goal().width > was);
  assert.ok(sizes.slice(1).every((v, i) => v > sizes[i] * 1.01), sizes.join());
  const steps = Math.log(goal().width / was) / Math.log(1.4);
  assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, String(steps));
  s.reset();
  assert.ok(Math.abs(goal().width - was) < 1e-6, "the opening picture comes back as it was");
});

test("the size of a picture follows from the settings, and not from what was moved before", () => {
  const sizes = (path: number[]) => {
    const s = new Stem(rod([]));
    for (const l of path) s.set({ l });
    const { width, center } = (s as unknown as { goal: { width: number; center: number[] } }).goal;
    return [width, ...center].map((v) => +v.toFixed(6));
  };
  for (const l of [2, 1.3, 0.3, 4]) for (const way of [[4, l], [0.2, l], [0.2, 4, 1, l]]) assert.deepEqual(sizes(way), sizes([l]), `${way}`);
});

test("beats of one story keep their scale, and another scene gets its own", () => {
  const s = new Stem(rod([beat("long", { l: 2 }), beat("short", { l: 1.5 }), beat("tiny", { l: 0.5 }), beat("again", { l: 2, other: 0 }), beat("else", { l: 1.5, other: 1 })], { disc: { type: "sphere", at: [0.75, 0, 0], r: 0.68, show: "other > 0.5" } }));
  const wide = (id: string) => (s.goto(id), (s as unknown as { goal: { width: number } }).goal.width);
  const was = wide("long");
  assert.equal(wide("short"), was);
  assert.ok(wide("tiny") < was * 0.6);
  assert.ok(Math.abs(wide("again") / was - 1) < 1e-6, "one that no longer fits is fitted again");
  const alone = new Stem(rod([beat("else", { l: 1.5, other: 1 })], { disc: { type: "sphere", at: [0.75, 0, 0], r: 0.68, show: "other > 0.5" } }));
  alone.goto("else");
  assert.ok(Math.abs(wide("else") / (alone as unknown as { goal: { width: number } }).goal.width - 1) < 1e-6);
});

test("a path that fades counts as one part, so the pale case beside it is still drawn", () => {
  const ball = (k: number) => ({ [`ball${k}`]: { type: "sphere", at: ["x", k, 0], r: 0.1 }, [`path${k}`]: { type: "trail", at: `ball${k}`, fade: true } });
  const s = new Stem(doc({
    params: { w: { value: 2, min: 1, max: 4 } }, view: { mode: "3d" }, vars: { x: { expr: "sin(w*t)" } }, time: { duration: 6 },
    nodes: { ...ball(0), ...ball(1) },
    story: [{ ...beat("both", { w: 3 }), until: 4, pin: { set: { w: 2 }, label: "Slow" } }],
  }));
  s.goto("both");
  s.seek(4);
  s.sim.at(s.t);
  assert.ok(s.pale(s.items()).some((i) => i.t === "mesh" && i.node === "ball0"));
});

test("a slider that needs a little more room gets only that, and the picture does not go back and forth", () => {
  const s = new Stem(rod([]));
  const width = () => (s as unknown as { goal: { width: number } }).goal.width;
  const was = width();
  const sizes = [2.02, 2.2, 2.02, 2.2, 2, 2.2].map((l) => (s.set({ l }), width()));
  assert.ok(sizes.every((w) => w <= was * 1.2), sizes.join());
  assert.ok(sizes.filter((w, i) => w !== (sizes[i - 1] ?? was)).length <= 1, sizes.join());
});
