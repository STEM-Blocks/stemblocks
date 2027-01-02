/** What a block does right without being told: the view of flat things, the end of a run, one scale, answers that wait, and repairs. */
import assert from "node:assert/strict";
import test from "node:test";
import { defaultMode, modesOf } from "../src/apart.ts";
import { compileBlock, type Block } from "../src/block.ts";
import { applyPatch } from "../src/patch.ts";
import { repairs } from "../src/repairs.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (nodes: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ stem: 1, id: "a", title: "A", about: "A test.", nodes, ...more }) as unknown as StemDoc;
const block = (d: StemDoc) => {
  const b = compileBlock(d);
  assert.deepEqual(b.issues.filter((i) => i.level === "error"), []);
  return b as Block;
};
const ok = (d: StemDoc) => (block(d), d);
/** A ball that is thrown at 10 and 10 m/s and is gone once it lands, at about 2.04 s of 4. */
const thrown = (more: Record<string, unknown> = {}) => doc({
  ball: { type: "sphere", at: ["x", "y >= 0 ? y : none", 0], r: 0.3, about: "The ball" },
  path: { type: "trail", at: ["x", "y >= 0 ? y : none", 0], about: "Its path" },
}, { plots: { h: { y: ["y"] } }, params: { v: { value: 10, min: 5, max: 12, label: "Speed" } }, vars: { x: "v*t", y: "v*t - 4.905*t^2" }, time: { duration: 4 }, ...more });
const ids = (s: Stem) => new Set(s.items().map((i) => i.node.split("/")[0]));

test("a flight in one plane opens from the front, and a solid does not", () => {
  const flight = doc({ path: { type: "line", curve: { over: { x: [0, 6, 40] }, at: ["x", "x*(6 - x)/4", 0] }, about: "Path" }, slab: { type: "box", at: [3, -0.2, 0], size: [8, 0.4, 2], about: "Ground" } });
  assert.equal(defaultMode(flight), "2d");
  assert.ok(modesOf(flight).includes("3d"), "the other view stays one press away");
  assert.equal(defaultMode({ ...flight, view: { mode: "3d" } } as StemDoc), "3d", "what the document says wins");
  assert.equal(defaultMode(doc({ ball: { type: "sphere", r: 1, about: "Ball" } })), "3d");
  const space = structuredClone(flight);
  (space.nodes.path as unknown as { curve: { at: unknown[] } }).curve.at[2] = "sin(x)*3";
  assert.equal(defaultMode(space), "3d");
});

test("a run holds where its body lands, in every setting, and its path ends there", () => {
  const s = new Stem(ok(thrown()));
  const land = (v: number) => v / 4.905;
  assert.ok(Math.abs(s.duration - land(10)) < 0.02, `${s.duration}`);
  s.set({ v: 6 });
  assert.ok(Math.abs(s.duration - land(6)) < 0.02, `${s.duration}`);
  s.seek(s.duration);
  s.sim.at(s.t);
  const path = s.items().filter((i) => i.node === "path" && i.t === "line") as unknown as { p: ArrayLike<number> }[];
  const all = path.flatMap((p) => Array.from(p.p));
  assert.ok(all.length > 6);
  assert.ok(Math.abs(all.at(-3)! - 6 * land(6)) < 0.2, "the last point is the landing, not the start");
});

test("a run without a landing keeps its time", () => {
  const s = new Stem(ok(doc({ ball: { type: "sphere", at: ["t", 0, 0], r: 0.3, about: "Ball" } }, { time: { duration: 4 } })));
  assert.equal(s.duration, 4);
});

const asks = (ask: Record<string, unknown> = {}) => doc({
  rod: { type: "cylinder", from: [0, 0, 0], to: [2, 0, 0], r: 0.1, about: "Rod" },
  torque: { type: "arrow", at: [0, 0, 0], vec: [0, 0, 2], label: "Torque", about: "Torque" },
}, { params: { F: { value: 2, min: 1, max: 8, label: "Force" } }, story: [
  { id: "see", title: "See", say: "A rod." },
  { id: "ask", title: "Ask", say: "The [torque](torque) stands square to both.", ask: { question: "Where does the torque point?", options: [{ text: "Along the axis", right: true, reply: "Yes, because of the cross product." }, { text: "Along the rod", reply: "No, because it is square to the rod." }], ...ask } },
] });

test("the arrow that a question asks about waits for the answer", () => {
  const s = new Stem(ok(asks()));
  s.goto("ask");
  assert.ok(ids(s).has("rod") && !ids(s).has("torque"));
  s.answer(0);
  assert.ok(ids(s).has("torque"));
});

test("`hide` names what waits, and an empty one hides nothing", () => {
  const named = new Stem(ok(asks({ hide: ["rod"] })));
  named.goto("ask");
  assert.ok(!ids(named).has("rod") && ids(named).has("torque"));
  const none = new Stem(ok(asks({ hide: [] })));
  none.goto("ask");
  assert.ok(ids(none).has("torque"));
  assert.ok(compileBlock(asks({ hide: ["rood"] })).issues.some((i) => i.level === "error"), "a wrong name is an error");
});

const frameOf = (s: Stem) => (s as unknown as { frame(mode: string): { width: number } }).frame("3d");
test("the settings before and after a question share one scale", () => {
  const d = doc({ box: { type: "box", size: ["L", 1, 1], about: "Box" } }, { params: { L: { value: 2, min: 1, max: 20, label: "Length" } }, story: [
    { id: "q", title: "Q", say: "Longer.", set: { L: 2.3 }, ask: { question: "How long is it?", set: { L: 2 }, options: [{ text: "2.3", right: true, reply: "Yes." }, { text: "2", reply: "No." }] } },
  ] });
  const s = new Stem(ok(d));
  s.goto("q");
  const before = frameOf(s).width;
  s.answer(0);
  assert.ok(Math.abs(frameOf(s).width / before - 1) < 1e-6);
  // Ten times as long would leave a dot
  const far = structuredClone(d);
  far.story![0].set = { L: 20 };
  const f = new Stem(ok(far));
  f.goto("q");
  const near = frameOf(f).width;
  f.answer(0);
  assert.ok(frameOf(f).width > near * 3);
});

const faulty = () => doc({
  ball: { type: "sphere", at: ["U*t", 0, 0], r: 1, about: "Ball" },
  end: { type: "sphere", at: [9, 0, 0], r: 1, show: "t > 3 ? 1 : 0.15", about: "End" },
}, {
  about: "A ball flies. Move nu, and see 1.5 U and U^2 / nu.", time: { duration: 4 },
  params: { U: { value: 2, min: 1, max: 3, label: "Speed of entry" }, nu: { value: 1, min: 1, max: 2, label: "Stickiness" }, b: { value: 2, min: 1, max: 6, step: 1, label: "Row" } },
  readouts: [{ expr: "b*(b + 1)/2", label: "Parts" }, { expr: "U*nu", label: "Product" }],
});

test("repairs give a patch, name what it does, and find nothing the second time", () => {
  const d = faulty(), was = structuredClone(d);
  const { patch, did } = repairs(d);
  assert.deepEqual(d, was, "the document stays as it was");
  const next = applyPatch(d, patch) as StemDoc;
  assert.equal(next.nodes.end.show, "t > 3 ? 1 : 0");
  assert.equal(next.params!.nu.tex, "\\nu");
  assert.equal(next.about, "A ball flies. Move $\\nu$, and see 1.5 $U$ and $U^2$ / $\\nu$.");
  assert.deepEqual(next.readouts, [{ expr: "b*(b + 1)/2", label: "Parts", digits: 0 }, { expr: "U*nu", label: "Product" }]);
  assert.equal(did.length, 3);
  block(next);
  assert.deepEqual(repairs(next).did, []);
  for (const k in d.params) assert.equal(next.params![k].value, d.params![k].value);
});

test("a cause that is missing comes as a hint, never as a patch", () => {
  const d = doc({ ball: { type: "sphere", r: 1, about: "Ball" } }, { story: [{ id: "why", title: "Why it falls", say: "The ball falls." }] });
  const r = repairs(d);
  assert.deepEqual([r.patch, r.did], [{}, []]);
  assert.match(r.hints.join(), /"why" is about the cause/);
});
