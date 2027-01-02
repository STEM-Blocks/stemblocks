/** What stands inside the scene can be told apart and read: tones, rows, numbers on a graph, the ground, the shape of the picture. */
import assert from "node:assert/strict";
import test from "node:test";
import { beside, defaultMode, family, isFlatGraph, modesOf, onlyFlat, symbols, realTex } from "../src/apart.ts";
import { compileBlock, type Block } from "../src/block.ts";
import { cameraOf, project } from "../src/camera.ts";
import { arrange } from "../src/dodge.ts";
import { aspectOf, USUAL } from "../src/layout.ts";
import type { Item, LabelItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import { casingOf, plain } from "../src/text.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (nodes: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ stem: 1, id: "a", title: "A", about: "A test.", view: { mode: "2d" }, nodes, ...more }) as unknown as StemDoc;
const block = (d: StemDoc) => {
  const b = compileBlock(d);
  assert.deepEqual(b.issues.filter((i) => i.level === "error"), []);
  return b as Block;
};
const wave = (k: number | string, about: string, more = {}) => ({ type: "line", curve: { over: { x: [-6, 6, 60] }, at: ["x", `sin(${k}*x)`, 0] }, about, ...more });
const axes = { type: "axes", x: [-6, 6], y: [-1.5, 1.5] };
const names = (items: readonly Item[]) => items.filter((i): i is LabelItem => i.t === "label");

test("names that differ in one number or letter are a family", () => {
  assert.equal(family(["Harmonic 1", "Harmonic 2", "Harmonic N"]), "Harmonic 1, 2, N");
  assert.deepEqual(family([{ en: "Wave 1", id: "Gelombang 1" }, { en: "Wave 2", id: "Gelombang 2" }]), { en: "Wave 1, 2", id: "Gelombang 1, 2" });
  assert.equal(family(["Harmonic 1", "Partial sum"]), undefined);
  assert.equal(family(["Path up", "Path down"]), undefined);
});

test("a letter with an index is maths in a row, and other words are left alone", () => {
  assert.equal(symbols("Partial sum S_N(x) of all"), "Partial sum $S_{N}(x)$ of all");
  assert.equal(symbols("Sum $S_N$"), "Sum $S_N$");
  assert.equal(symbols("Weight of the ball"), "Weight of the ball");
});

test("a family of curves has one quiet tone and one row, and dots say what they read", () => {
  const b = block(doc({
    axes, f: wave(1, "The wave", { dash: true }), h1: wave(1, "Harmonic 1, thin"), h2: wave(2, "Harmonic 2, thin"), h3: wave(3, "Harmonic 3, thin"),
    s: wave(0.5, "The sum", { tone: "accent" }), p: { type: "sphere", r: 0.1, at: [1, 0, 0], about: "Wave at the probe" }, q: { type: "sphere", r: 0.1, at: [1, 0.5, 0], tone: "accent", about: "Sum at the probe" },
  }));
  assert.deepEqual(b.legend.map((r) => [r.sign, r.tone, r.label]), [
    ["dash", "ink", "The wave"], ["line", "muted", "Harmonic 1, 2, 3"], ["line", "accent", "The sum"], ["dot", "ink", "Wave at the probe"], ["dot", "accent", "Sum at the probe"],
  ]);
});

test("curves that are no family get a tone each, and the first stays black", () => {
  const b = block(doc({ a: wave(1, "Pressure"), b: wave(2, "Volume of the gas"), c: wave(3, "Heat so far") }));
  const tones = b.legend.map((r) => r.tone);
  assert.equal(tones[0], "ink");
  assert.equal(new Set(tones).size, 3);
  // What the author chose stays
  assert.deepEqual(block(doc({ a: wave(1, "Pressure", { tone: "hot" }), b: wave(2, "Volume", { tone: "cold" }) })).legend.map((r) => r.tone), ["hot", "cold"]);
});

test("the numbers of a graph stand at its edge, and those of a plain cross at its axes", () => {
  const ticks = (nodes: Record<string, unknown>) => names(new Stem(doc(nodes)).items()).filter((l) => l.key.includes(":tick:t0"));
  const graph = ticks({ axes, f: wave(1, "Wave") });
  assert.ok(graph.length > 3 && graph.every((l) => l.at[1] < -1.5), "below the graph");
  assert.ok(graph.some((l) => plain(l.text, new Float64Array(0)) === "0"), "with the 0");
  const bare = ticks({ axes });
  assert.ok(bare.length > 3 && bare.every((l) => l.at[1] > -1.5), "beside the axis");
  const round = ticks({ axes, c: { type: "line", curve: { over: { s: [0, "tau", 60] }, at: ["cos(s)", "sin(s)", 0] }, about: "Circle" } });
  assert.ok(round.every((l) => l.at[1] > -1.5), "a circle is no graph");
  assert.equal(casingOf(0.85), 4);
  assert.ok(casingOf(0.6) < 1);
});

test("a flat graph gets a low picture, once for all", () => {
  // With explicit equal-scale axes (size: 12), a 4:1 wide drawing gets a low picture; without size, pure function graphs auto-scale their axes
  const flat = doc({ axes: { ...axes, x: [-6, 6], size: 12 }, f: wave("n", "Wave") }, { params: { n: { label: "n", value: 1, min: 1, max: 9 } } });
  const s = new Stem(flat);
  const shape = aspectOf(s.block.doc, false);
  assert.ok(shape > 2 && shape <= 3.2, `${shape}`);
  s.set({ n: 9 });
  assert.equal(s.aspect, shape);
  assert.equal(aspectOf(s.block.doc, true), USUAL, "a phone keeps its own");
  const of = (d: StemDoc) => aspectOf(block(d).doc, false);
  assert.ok(of(doc({ axes: { ...axes, x: [-6, 6] }, f: wave("n", "Wave") }, { params: { n: { label: "n", value: 1, min: 1, max: 9 } } })) <= 2, "auto-scaled function graph fits a normal picture");
  assert.equal(of({ ...flat, view: { mode: "2d", aspect: 1.5 } } as StemDoc), 1.5);
  assert.equal(of({ ...flat, view: { mode: "3d" } } as StemDoc), USUAL);
  assert.equal(of({ ...flat, view: { mode: "2d", modes: ["2d", "3d"] } } as StemDoc), USUAL);
  // A tall one goes the other way, and one that a slider makes tall goes only part of the way to its opening shape, 3
  const pole = (h: unknown) => ({ a: { type: "box", size: [0.2, h, 0.1] }, b: { type: "box", size: [3, 0.2, 0.1] } });
  assert.ok(of(doc(pole(9))) < USUAL);
  const part = of(doc(pole("h"), { params: { h: { label: "h", value: 1, min: 0.2, max: 9 } } }));
  assert.ok(part > USUAL && part < 2.5, `${part}`);
  // Unless it opens as a thin strip, which would leave most of the picture empty
  assert.ok(of(doc(pole("h"), { params: { h: { label: "h", value: 0.3, min: 0.2, max: 9 } } })) > 2);
});

test("ground is a floor in mechanics and an earth in a circuit", () => {
  const lines = (nodes: Record<string, unknown>) => new Stem(doc(nodes)).items().filter((i) => i.t === "line");
  const reach = (ls: ReturnType<typeof lines>, k: number) => ls.flatMap((l) => (l.t === "line" ? Array.from(l.p).filter((_, i) => i % 3 === k) : []));
  const floor = lines({ g: { type: "ground", from: [-5, 0, 0], to: [5, 0, 0] } });
  assert.ok(Math.max(...reach(floor, 1)) < 1e-6 && Math.min(...reach(floor, 1)) < 0, "nothing stands above level ground");
  // Drawn from the right it is the same
  assert.ok(Math.max(...reach(lines({ g: { type: "ground", from: [5, 0, 0], to: [-5, 0, 0] } }), 1)) < 1e-6);
  const wire = { type: "wire", points: [[-5, 1, 0], [-5, 0, 0]] };
  assert.ok(Math.max(...reach(lines({ w: wire, g: { type: "ground", from: [-5, 0, 0], to: [5, 0, 0] } }).filter((l) => l.node === "g"), 1)) > 0, "the bars of an earth");
  assert.equal(lines({ g: { type: "ground", from: [0, 0, 0], to: [0, -1, 0] } }).length, 4, "one that points down is an earth");
});

test("a name beside a rod keeps clear of its skin", () => {
  for (const to of [[2, 0, 0], [0, 2, 0], [1.5, 1.5, 0], [1.6, -0.7, 0.9]]) {
    const s = new Stem(doc({ rod: { type: "cylinder", from: [0, 0, 0], to, r: 0.12, label: "r" } }, { view: { mode: "3d" } }));
    const [w, h] = [720, 450];
    const cam = cameraOf({ yaw: 0.5, pitch: 0.3, fov: 0.5, width: 6, center: [0, 0, 0] }, w / h);
    const items = s.items();
    arrange(items, cam, { env: s.env, w, h });
    const [l] = names(items);
    const at = (q: ArrayLike<number>) => project(cam, q[0], q[1], q[2]);
    const [p, a, b] = [at(l.at), at([0, 0, 0]), at(to)].map((q) => [q[0] * w, q[1] * h]);
    const [dx, dy] = [l.side.includes("left") ? -15 : l.side.includes("right") ? 15 : 0, l.side.includes("top") ? -14 : l.side.includes("bottom") ? 15 : 0];
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
    const off = Math.abs((p[0] + dx - a[0]) * uy - (p[1] + dy - a[1]) * ux) / Math.hypot(ux, uy);
    assert.ok(off > 0.12 * (w / 6) + 6, `${to}: ${off} pixels from the middle of the rod, on the ${l.side}`);
  }
});

test("physical scenes open in 3d with a 2d toggle, pure flat graphs stay in 2d, and explicit view wins", () => {
  const plain = (nodes: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ stem: 1, id: "v", title: "V", about: "V.", nodes, ...more }) as unknown as StemDoc;
  // Physical scenes without view open in 3D and offer 2D
  const boxDoc = plain({ b: { type: "box", size: [1, 1, 1] } });
  assert.equal(isFlatGraph(boxDoc), false);
  assert.equal(defaultMode(boxDoc), "3d");
  assert.deepEqual(modesOf(boxDoc), ["3d", "2d"]);
  assert.equal(onlyFlat(boxDoc), false);
  const ballDoc = plain({ g: { type: "line", points: [[-5, 0, 0], [5, 0, 0]] }, b: { type: "sphere", at: [0, 1, 0], r: 0.3 } });
  assert.equal(defaultMode(ballDoc), "3d");
  assert.deepEqual(modesOf(ballDoc), ["3d", "2d"]);
  // Pure flat function graphs without view stay in 2D
  const graphDoc = plain({ axes, w: wave(1, "Wave"), p: { type: "point", on: "axes", at: [1, 0, 0] } });
  assert.equal(isFlatGraph(graphDoc), true);
  assert.equal(defaultMode(graphDoc), "2d");
  assert.deepEqual(modesOf(graphDoc), ["2d"]);
  assert.equal(onlyFlat(graphDoc), true);
  // 3D axes or z-up open in 3D
  const axes3d = plain({ axes: { type: "axes", x: [-2, 2], y: [-2, 2], z: [-2, 2] }, a: { type: "arrow", at: [0, 0, 0], vec: [1, 1, 1] } });
  assert.equal(defaultMode(axes3d), "3d");
  const zUp = plain({ axes, w: wave(1, "Wave") }, { view: { up: "z" } });
  assert.equal(defaultMode(zUp), "3d");
  // Explicit author choices always win
  assert.equal(defaultMode(plain({ b: { type: "box", size: [1, 1, 1] } }, { view: { mode: "2d" } })), "2d");
  assert.deepEqual(modesOf(plain({ b: { type: "box", size: [1, 1, 1] } }, { view: { mode: "3d", modes: ["3d"] } })), ["3d"]);
  assert.equal(defaultMode(plain({ axes, w: wave(1, "Wave") }, { view: { mode: "3d" } })), "3d");
});

test("ground slab respects material and works with z up, and 3d scenes infer a stable ground height", () => {
  const zDoc = { stem: 1, id: "zg", title: "Z", about: "Z.", view: { up: "z" }, nodes: { floor: { type: "ground", from: [-3, 0, 0], to: [3, 0, 0], material: "wood" }, b: { type: "box", at: [0, 0, 0.5], size: [1, 1, 1] } } } as unknown as StemDoc;
  const s = new Stem(zDoc, { calm: true });
  assert.equal(s.snap.mode, "3d");
  // The slab takes the shadows by itself, so no unseen floor lies below it
  assert.equal(s.ground, undefined);
  const { floor: _, ...bare } = zDoc.nodes;
  const free = new Stem({ ...zDoc, nodes: bare } as StemDoc, { calm: true });
  void free.items();
  assert.ok(Math.abs(free.ground!) < 1e-6, `expected a floor under the box, got ${free.ground}`);
  const slab = s.items().find((i) => i.t === "mesh" && i.node === "floor");
  assert.ok(slab && slab.t === "mesh");
  // Wood is warm (red > blue), unlike grey concrete
  assert.ok(slab.c[0] > slab.c[2] + 0.15, `expected wood tint, got ${slab.c.slice(0, 3)}`);
  // Explicit view.ground always wins
  const explicit = new Stem({ ...zDoc, view: { up: "z", ground: -2.5 } } as StemDoc, { calm: true });
  assert.equal(explicit.ground, -2.5);
});

test("a name that starts with its symbol does not say it twice", () => {
  assert.equal(beside("M, size of the torque", "M"), "Size of the torque");
  assert.equal(beside("$k_1$: stiffness of the left spring", "k_1"), "Stiffness of the left spring");
  assert.equal(beside("Mass, in all", "m"), "Mass, in all");
});

test("a label that starts with its symbol and goes on has no second one beside it", () => {
  for (const [label, tex] of [["y₁ (spring 1)", "y_1"], ["$y_1$ (spring 1)", "y_1"], ["y1 (spring 1)", "y_{1}"], ["h = H/2", "h"], ["$h = H/2$", "h"], ["U (inlet)", "U"], ["x(t)", "x"], ["RMS error", "\\mathrm{RMS}"]]) assert.equal(realTex("q", tex, label), undefined, label);
  assert.equal(realTex("U", "U", { en: "U (inlet)", id: "U (masuk)" }), undefined);
  // Another name, another symbol, an article, or a label that is only the symbol
  for (const [label, tex] of [["Height h", "h"], ["Half gap", "h"], ["h = H/2", "H"], ["y₂ (spring 2)", "y_1"], ["A constant", "A"], ["U", "U"], ["Speed (inlet)", "U"], ["M, size of the torque", "M"]]) assert.equal(realTex("q", tex, label), tex, label);
});
