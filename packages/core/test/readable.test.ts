/** What a reader can use: names in the legend, arrows on their body, and a view that holds the run. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compileBlock, compiled } from "../src/block.ts";
import { cameraOf, poseOf } from "../src/camera.ts";
import { check } from "../src/check.ts";
import { boxOf, framesOf } from "../src/frame.ts";
import { light } from "../src/look.ts";
import { Sim } from "../src/model.ts";
import { SceneRunner, type MeshItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (nodes: object, more: object = {}) => ({ stem: 1, id: "x", title: "A test", about: "Only here for a test of the scene.", nodes, ...more }) as unknown as StemDoc;
const block = (d: StemDoc) => {
  const b = compileBlock(d);
  assert.ok(compiled(b), JSON.stringify(b.issues));
  return b;
};
const params = { W: { value: 2, min: 1, max: 4, unit: "N" }, v: { value: 3, min: 1, max: 4, unit: "m/s" } };
const arrow = (about: unknown, more: object = {}) => ({ type: "arrow", at: [0, 0], vec: ["W", 0], about, ...more });
const names = (nodes: object, more: object = {}) => block(doc(nodes, { params, ...more })).legend.map((r) => r.label);
const said = (d: StemDoc) => check(d).issues.map((i) => `${i.path}: ${i.message} ${i.hint}`);

test("a name in the legend ends with its sentence or at a comma, not at a decimal point", () => {
  assert.deepEqual(names({ a: arrow("Weight, drawn at 0.05 m per newton") }), ["Weight"]);
  assert.deepEqual(names({ a: arrow("Pull at 0.05 m per newton. It grows.") }), ["Pull at 0.05 m per newton"]);
  assert.deepEqual(names({ a: arrow("The vacuum path: a parabola") }), ["The vacuum path"]);
  assert.deepEqual(names({ a: arrow("At rest, the push") }), ["At rest, the push"]);
  assert.deepEqual(names({ a: arrow("Weight, push and drag") }), ["Weight, push and drag"]);
  assert.deepEqual(names({ a: arrow({ en: "Weight, 0.5 m long", id: "Gaya berat, panjang 0.5 m" }) }), [{ en: "Weight", id: "Gaya berat" }]);
});
test("two rows never get the same name by the cut, and a bare letter is a symbol", () => {
  assert.deepEqual(names({ a: arrow("Force, on the left"), b: arrow("Force, on the right") }), ["Force, on the left", "Force, on the right"]);
  const [r] = block(doc({ a: arrow("Drag, against the motion", { label: "F_d" }) }, { params })).legend;
  assert.deepEqual([r.label, r.tex], ["Drag", "F_d"]);
});

const time = { duration: 1 };
const paths = {
  one: { type: "sphere", at: ["t", 0], r: 0.1, tone: "accent", about: "The ball." }, two: { type: "sphere", at: ["t", "t"], r: 0.1, tone: "muted", about: "The other ball." },
  way: { type: "trail", at: "one", tone: "accent", about: "The real path." }, ideal: { type: "trail", at: "two", tone: "muted", dash: true, about: "The path without air." },
};
test("paths without a label have a row without a value, when there are two to tell apart", () => {
  const { legend } = block(doc(paths, { time }));
  assert.deepEqual(legend.map((r) => [r.label, r.sign, r.tone, r.bare]), [["The real path", "line", "accent", true], ["The path without air", "dash", "muted", true]]);
  assert.equal(block(doc({ one: paths.one, way: paths.way }, { time })).legend.length, 0, "one alone needs none");
  assert.equal(block(doc({ ...paths, ideal: { ...paths.ideal, legend: "none" } }, { time })).legend.length, 1, "the other path is still seen beside it");
  assert.equal(block(doc({ ...paths, ideal: { ...paths.ideal, tone: "accent", dash: false } }, { time })).legend.length, 0, "the same mark twice tells nothing");
});

const front = (i: MeshItem) => Math.max(...Array.from({ length: i.n }, (_, k) => i.m[k * 16 + 14]));
function drawn(nodes: object, flat: number) {
  const b = block(doc(nodes, { params }));
  const items = new SceneRunner(b.scene, new Sim(b.program)).items({ theme: light, width: 6, flat }).filter((i): i is MeshItem => i.t === "mesh");
  return Object.fromEntries(["a", "b"].map((id) => [id, items.filter((i) => i.node === id)]));
}
test("in 2D an arrow stands on the body it starts in, with its place and length kept", () => {
  const nodes = { ball: { type: "sphere", r: 1 }, a: arrow("Weight", { len: 0.2 }), b: arrow("Weight", { at: [3, 0], len: 0.2 }) };
  const [deep, flat] = [drawn(nodes, 0), drawn(nodes, 1)];
  assert.ok(Math.abs(front(deep.a[0])) < 1e-6, "3D is left alone");
  assert.ok(front(flat.a[0]) > 1, "in front of the ball");
  assert.ok(Math.abs(front(flat.b[0])) < 1e-6, "one beside the ball stays");
  for (const [k, i] of flat.a.entries()) for (const c of [0, 1, 4, 5, 12, 13]) assert.ok(Math.abs(i.m[c] - deep.a[k].m[c]) < 1e-6);
});
test("an arrow that comes out of a side wall stays in it", () => {
  const { a } = drawn({ wall: { type: "box", size: [2, 2, 2] }, a: arrow("Heat", { at: [0.9, 0] }) }, 1);
  assert.ok(Math.abs(front(a[0])) < 1e-6);
});

test("an arrow in the hole of a ring is not in the ring", () => {
  const ring = (inner?: number) => ({ ring: { type: "cylinder", r: 2, h: 1, axis: "z", ...(inner ? { inner } : {}) }, a: arrow("Radius", { len: 0.5 }) });
  assert.ok(Math.abs(front(drawn(ring(1.5), 1).a[0])) < 1e-6);
  assert.ok(front(drawn(ring(), 1).a[0]) > 0.5);
});
test("a curve in the colour of a word in the scene is named by it", () => {
  const word = { type: "label", text: "real", tone: "accent", at: [0, 1] };
  assert.equal(block(doc({ ...paths, word }, { time })).legend.length, 0);
});

test("the checker names an arrow that nobody sees, with a len that would do", () => {
  const ball = { ball: { type: "sphere", r: 1 } };
  const lost = (d: StemDoc) => said(d).filter((s) => /arrow is (mostly hidden|only about)/.test(s));
  const [hidden] = lost(doc({ ...ball, a: arrow("Weight", { len: 0.1 }) }, { params }));
  assert.match(hidden, /^nodes\.a: This arrow is mostly hidden in "ball".*`len` [\d.]+ would do/);
  const len = +/`len` ([\d.]+)/.exec(hidden)![1];
  assert.deepEqual(lost(doc({ ...ball, a: arrow("Weight", { len }) }, { params })), []);
  const [short] = lost(doc({ ...ball, a: arrow("Weight", { len: 0.001 }) }, { params, view: { mode: "2d" } }));
  assert.match(short, /about 1 pixels/);
  assert.deepEqual(lost(doc({ ...ball, a: arrow("Weight", { vec: ["W - 2", 0] }) }, { params })), [], "one that is zero has nothing to show");
});
test("two forces on one point in one colour are told, the parts of one vector are not", () => {
  const alike = (x: string, y: string) => said(doc({ a: arrow("Weight", { label: x }), b: arrow("Drag", { vec: [0, "W"], label: y }) }, { params })).filter((s) => /same colour/.test(s)).length;
  assert.equal(alike("$mg$", "$F_d$"), 1);
  assert.equal(alike("$F_x$", "$F_y$"), 0);
});

test("a fixed view that loses a part at the end of a slider, or that is far too wide, is told", () => {
  const p = { x: { value: 1, min: 0, max: 9, unit: "m" } };
  const nodes = { base: { type: "box", size: [4, 2, 1] }, b: { type: "box", at: ["x", 0], size: [1, 1, 1] } };
  const at = (view?: object) => said(doc(nodes, { params: p, view: { mode: "2d", ...view } })).filter((s) => s.startsWith("view"));
  assert.match(at({ center: [0, 0, 0], width: 6 }).join(), /"b" leaves the picture in the 2d view.*x = 9/);
  assert.deepEqual(at(), []);
  const wide = said(doc({ base: nodes.base }, { view: { mode: "2d", center: [0, 0, 0], width: 7.4 } })).join();
  assert.match(wide, /uses only 54 % of the width/);
});
test("the view that comes by itself holds a quick turn between its moments, for every setting", () => {
  const d = doc({ hub: { type: "sphere", r: 0.1 }, tip: { type: "sphere", r: 0.1, at: ["R*exp(-((t - 0.445)/0.02)^2)", 0] } }, { time, params: { R: { value: 2, min: 1, max: 9, unit: "1" } }, view: { mode: "2d" } });
  for (const R of [2, 9]) {
    const s = new Stem(d);
    s.set({ R });
    const b = s.block;
    const frame = framesOf(b, false, { R })["2d"];
    const sim = new Sim(b.program);
    sim.set("R", R);
    const run = new SceneRunner(b.scene, sim);
    sim.at(0.445);
    const box = boxOf(run.items({ theme: light, coarse: true, width: frame.width, flat: 1 }), cameraOf(poseOf(d.view, "2d", frame), 1.6));
    assert.ok(box[0] > -0.02 && box[2] < 1.02, `R = ${R}: ${box}`);
    assert.ok(Math.abs(s.pose.width - frame.width) < frame.width * 0.3, "the camera follows the setting");
  }
});

test("the checker explains the vertical axis and repeated units", () => {
  const s = said(doc({ weight: arrow("Weight", { vec: [0, 0, "-W"] }) }, { params, about: "The speed at the start is {v} m/s." })).join();
  assert.match(s, /y up/);
  assert.match(s, /already prints m\/s/);
});

test("one fixed view gets one repair", () => {
  const s = said(doc({ ball: { type: "sphere", r: 1 } }, { view: { center: [4, 0, 0], width: 1 } })).filter((x) => x.startsWith("view:"));
  assert.equal(s.length, 1);
  assert.match(s[0], /Leave out view.center and view.width$/);
});

test("an arrow of fixed length that stays while its quantity is 0 is named, and one that shrinks or hides is not", () => {
  const own = { F: { value: 2, min: 0, max: 4, unit: "N" } };
  const told = (more: object) => said(doc({ a: { type: "arrow", at: [0, 0], len: 0.5, about: "Push", ...more } }, { params: own })).filter((s) => s.includes("still drawn"));
  assert.equal(told({ vec: [1, 0], label: "{F}" }).length, 1);
  assert.equal(told({ vec: [1, 0], legend: "F" }).length, 1);
  assert.equal(told({ vec: ["F", 0], label: "{F}" }).length, 0);
  assert.equal(told({ vec: [1, 0], label: "{F}", show: "F > 1e-6" }).length, 0);
});
test("a body on a path that is only a dot is named with the size that would do", () => {
  const told = (r: number) => said(doc({ ball: { type: "sphere", at: ["100*t", 0], r, about: "Ball" }, way: { type: "trail", at: "ball", about: "Path" } }, { time })).filter((s) => s.includes("pixels wide"));
  assert.equal(told(0.1).length, 1);
  assert.equal(told(3).length, 0);
});
test("a scene of words beside charts is told to draw the graph", () => {
  const plots = { p: { over: { x: [0, 6] }, x: "x", y: [{ expr: "sin(x)", label: "Sine" }] } };
  const word = { type: "label", at: [0, 0], text: "A formula" };
  const told = (nodes: object) => said(doc(nodes, { plots })).filter((s) => s.includes("draw the graph itself"));
  assert.equal(told({ word }).length, 1);
  assert.equal(told({}).length, 1);
  assert.equal(told({ word, wave: { type: "line", curve: { over: { x: [0, 6, 60] }, at: ["x", "sin(x)"] } } }).length, 0);
});
test("paths that are compared have names and start at the same point", () => {
  const free = { type: "line", curve: { over: { s: [0, 6, 60] }, at: ["s", "s"] }, dash: true, about: "Path in a vacuum" };
  const told = (at: unknown[], way: object, more: object = { free }) => said(doc({ ball: { type: "sphere", at, r: "W", about: "Ball" }, way: { type: "trail", at: "ball", about: "Path with drag", ...way }, ...more }, { params, time }));
  assert.equal(told(["t", "t"], { legend: "none" }).filter((s) => s.includes("has no name")).length, 1);
  assert.equal(told(["t", "t"], {}).filter((s) => s.includes("has no name") || s.includes("own radius")).length, 0);
  assert.equal(told(["t", "t + W"], {}).filter((s) => s.includes("own radius")).length, 1);
  // A wheel on a road has no other path to meet
  assert.equal(told(["t", "t + W"], {}, {}).filter((s) => s.includes("own radius")).length, 0);
  assert.deepEqual(names({ ball: { type: "sphere", at: ["t", 0], r: 1 }, way: { type: "trail", at: "ball", legend: "none" }, free }, { time }), ["Path in a vacuum"]);
});
test("a body that falls through the ground is told to stop there", () => {
  const ground = { type: "ground", from: [-5, 0], to: [50, 0], about: "Level ground" };
  const told = (y: string) => said(doc({ ground, ball: { type: "sphere", at: ["5*t", y], r: 1, about: "Ball" }, way: { type: "trail", at: "ball", about: "Path" } }, { time })).filter((s) => s.includes("falls through"));
  assert.equal(told("1 - 4*t").length, 1);
  assert.equal(told("1 - 4*t < 0 ? none : 1 - 4*t").length, 0);
});
test("without states the picture is complete before play", () => {
  const n = { n: { value: 3, min: 1, max: 9, step: 1 } };
  const told = (y: string, more: object = {}) => said(doc({ sum: { type: "line", curve: { over: { x: [0, 6, 60] }, at: ["x", y] } }, dot: { type: "sphere", r: 0.2, at: ["t", 0] }, ...more }, { params: n, time })).filter((s) => s.includes("Before play"));
  assert.equal(told("sin(n*x)").length, 0);
  assert.equal(told("sin((1 + (n - 1)*clamp(t, 0, 1))*x)").length, 1);
  assert.equal(told("sin(n*x)", { late: { type: "sphere", r: 0.3, at: [2, 2], show: "t > 0.5" } }).length, 1);
});
