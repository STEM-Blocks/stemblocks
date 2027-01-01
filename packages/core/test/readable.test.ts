/** What a reader can use: names in the legend, arrows on their body, and a view that holds the run. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compileBlock, compiled } from "../src/block.ts";
import { cameraOf, poseOf } from "../src/camera.ts";
import { check } from "../src/check.ts";
import { boxOf, framesOf } from "../src/frame.ts";
import { light } from "../src/look.ts";
import { Sim } from "../src/model.ts";
import { plain } from "../src/text.ts";
import { pageView } from "../src/preview.ts";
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
test("in 2D a long arrow stands on the body it starts in, with its place and length kept", () => {
  const nodes = { ball: { type: "sphere", r: 1 }, a: arrow("Weight", { len: 3 }), b: arrow("Weight", { at: [3, 0], len: 0.2 }) };
  const [deep, flat] = [drawn(nodes, 0), drawn(nodes, 1)];
  assert.ok(Math.abs(front(deep.a[0])) < 1e-6, "3D is left alone");
  assert.ok(front(flat.a[0]) > 1, "in front of the ball");
  assert.ok(Math.abs(front(flat.b[0])) < 1e-6, "one beside the ball stays");
  for (const [k, i] of flat.a.entries()) for (const c of [0, 1, 4, 5, 12, 13]) assert.ok(Math.abs(i.m[c] - deep.a[k].m[c]) < 1e-6);
});
/** Where an arrow along x starts and ends: both run along the y axis of their matrices, the shaft from its middle and the head from its base. */
function span(nodes: object, flat = 0, id = "a"): [number, number] {
  const ends = drawn(nodes, flat)[id].flatMap((i, k) => (k ? [0, 1] : [-0.5, 0.5]).map((s) => i.m[12] + i.m[4] * s));
  return [Math.min(...ends), Math.max(...ends)];
}
const ball = { type: "sphere", r: 1 };
const near = (a: number, b: number, by = 0.02) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
test("a short arrow starts at the surface of its body, with its length kept, in both views", () => {
  for (const flat of [0, 0.5, 1]) {
    const [from, to] = span({ ball, a: arrow("Weight", { len: 0.2 }) }, flat);
    near(from, 1);
    near(to - from, 0.4);
  }
  // A long one stays, and so does one that starts outside
  near(span({ ball, a: arrow("Weight", { len: 3 }) })[0], 0);
  near(span({ ball, a: arrow("Weight", { at: [1, 0], len: 0.2 }) })[0], 1);
  // One that points at its place comes from the other side
  near(span({ ball, a: arrow("Push", { len: 0.2, head: true }) })[1], -1);
  // To the face of a box, and not to the ball around it
  near(span({ box: { type: "box", size: [2, 4, 2] }, a: arrow("Weight", { len: 0.2 }) })[0], 1);
});
test("its end moves on smoothly while an arrow grows and turns", () => {
  for (const flat of [0, 1]) {
    let was = 0;
    for (let L = 0.05; L < 8; L *= 1.02) {
      const [, to] = span({ ball, a: arrow("Weight", { len: L / 2 }) }, flat);
      if (was) assert.ok(to > was - 1e-6 && to - was < 0.03 * L + 0.05, `at ${L} from ${was} to ${to}`);
      was = to;
    }
    let last: number[] | undefined;
    for (let a = 0; a < 6.3; a += 0.02) {
      const [i] = drawn({ box: { type: "box", size: [2, 1, 1] }, a: arrow("Weight", { vec: [`W*cos(${a})`, `W*sin(${a})`], len: 0.4 }) }, flat).a;
      const at = [i.m[12], i.m[13]];
      if (last) assert.ok(Math.hypot(at[0] - last[0], at[1] - last[1]) < 0.15, `at ${a}`);
      last = at;
    }
  }
});
test("arrows that others are added to stay in their place, and so does one that a hand drags", () => {
  const a = arrow("Weight", { len: 0.2 });
  near(span({ ball, a, next: arrow("Push", { at: ["0.2*W", 0], vec: [0, "W"], len: 0.2 }) })[0], 0);
  near(span({ ball, a, side: { type: "line", points: [["0.2*W", 0], [2, 2]] } })[0], 0);
  // The other arrow of that sum stays with it
  near(span({ ball, a: arrow("Drag", { vec: ["-W", 0], len: 0.2 }), b: a, side: { type: "line", points: [["0.2*W", 0], [2, 2]] } })[1], 0);
  near(span({ ball, a: { ...a, drag: { tip: true } } })[0], 0);
});
test("the name of an arrow goes with it", () => {
  const at = (r: number) => {
    const b = block(doc({ ball: { type: "sphere", r }, a: arrow("Weight", { len: 0.2, label: "W" }) }, { params }));
    const l = new SceneRunner(b.scene, new Sim(b.program)).items({ theme: light, width: 6, flat: 0 }).find((i) => i.t === "label")!;
    return l.t === "label" ? l.at[0] : NaN;
  };
  near(at(1) - at(0.01), 1, 0.05);
});
test("an arrow along a rod lies around it", () => {
  const thick = (rod: object) => Math.hypot(...drawn({ ...rod, a: arrow("Tension", { len: 0.5 }) }, 0).a[0].m.slice(0, 3)) / 2;
  assert.ok(thick({ rod: { type: "cylinder", from: [-2, 0, 0], to: [4, 0, 0], r: 0.05 } }) > 0.05);
  near(thick({ rod: { type: "cylinder", from: [0, -2, 0], to: [0, 4, 0], r: 0.05 } }), thick({}), 1e-6);
});

test("arrows without a tone get one by what they show, and another one when it is taken", () => {
  const tones = (nodes: object) => {
    const b = block(doc(nodes, { params }));
    return Object.fromEntries(b.legend.map((r) => [r.node, r.tone]));
  };
  const w = arrow("Weight"), d = arrow("Drag", { vec: [0, "W"] }), v = arrow("Velocity", { vec: ["v", 0] });
  assert.deepEqual(tones({ w }), { w: "force" });
  assert.deepEqual(tones({ v, w, d }), { v: "velocity", w: "force", d: "reaction" });
  // A direction with its size in the legend counts as that
  assert.deepEqual(tones({ v: arrow("Velocity", { vec: [1, 0], legend: "v" }) }), { v: "velocity" });
  // What the author wrote stays, and is not used twice
  assert.deepEqual(tones({ w: { ...w, tone: "reaction" }, d, p: arrow("Push", { vec: ["-W", 0] }) }), { w: "reaction", d: "force", p: "warn" });
  assert.deepEqual(tones({ w: { ...w, tone: "force" }, d }), { w: "force", d: "reaction" });
  // The parts of one vector are one thing
  assert.deepEqual(tones({ x: arrow("Push to the right", { label: "$F_x$" }), y: arrow("Push up", { vec: [0, "W"], label: "$F_y$" }) }), { x: "force", y: "force" });
});
test("an arrow without a name beside others is told, with a letter for it", () => {
  const told = (nodes: object) => said(doc(nodes, { params })).filter((s) => /what this one is|no name beside it/.test(s));
  const none = { legend: "none" };
  const both = told({ a: arrow("Weight", none), b: arrow("Air drag", { vec: [0, "W"], ...none }) });
  assert.match(both[0], /^nodes\.a\.label:.*"label": "\$W\$"/);
  assert.match(both[1], /"label": "\$F_d\$"/);
  assert.deepEqual(told({ a: arrow("Weight"), b: arrow("Air drag", { vec: [0, "W"] }) }), [], "rows in two colours tell them apart");
  assert.equal(told({ a: arrow("Weight", { tone: "force" }), b: arrow("Air drag", { tone: "force", vec: [0, "W"] }) }).length, 2);
  assert.deepEqual(told({ a: arrow("Weight", none) }), [], "one alone needs none");
});
test("a stub beside a long arrow of its scale is told, and the hint makes it clear", () => {
  const two = (len: number) => doc({ a: arrow("Weight", { len }), b: arrow("Drag", { vec: [0, "W/4"], len }), far: { type: "box", at: [20, 0], size: [1, 1, 1] } }, { params, view: { mode: "2d" } });
  const small = (d: StemDoc) => said(d).filter((s) => /with the same scale/.test(s));
  // A value beside it says that it is small
  const base = two(0.5);
  const drag = arrow("Drag", { vec: [0, "D"], len: 0.5 });
  const with_ = (text: string) => small({ ...base, vars: { D: { expr: "W/4", unit: "N" } }, nodes: { ...base.nodes, b: drag, word: { type: "label", at: [0, 2], text } } } as StemDoc);
  assert.deepEqual(with_("Drag {D}"), []);
  assert.equal(with_("Drag").length, 1);
  const [hint] = small(two(0.5));
  assert.match(hint, /^nodes\.b\.len: .*"a" with the same scale is 4 times as long.*in "a", "b", all of them/);
  assert.deepEqual(small(two(+/"len": ([\d.]+)/.exec(hint)![1])), []);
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
  assert.deepEqual(lost(doc({ ...ball, a: arrow("Weight", { len: 0.2 }) }, { params })), [], "it steps out of the ball by itself");
  // A line goes on from its end, so it keeps its place
  const sum = { l: { type: "line", points: [["0.1*W", 0], [3, 0]] } };
  const [hidden] = lost(doc({ ...ball, ...sum, a: arrow("Weight", { len: 0.1 }) }, { params }));
  assert.match(hidden, /^nodes\.a: This arrow is mostly hidden in "ball".*`len` [\d.]+ would do/);
  const len = +/`len` ([\d.]+)/.exec(hidden)![1];
  assert.deepEqual(lost(doc({ ...ball, a: arrow("Weight", { len }) }, { params })), []);
  const [short] = lost(doc({ ...ball, a: arrow("Weight", { len: 0.001 }) }, { params, view: { mode: "2d" } }));
  assert.match(short, /about 1 pixels/);
  assert.deepEqual(lost(doc({ ...ball, a: arrow("Weight", { vec: ["W - 2", 0] }) }, { params })), [], "one that is zero has nothing to show");
});
test("two forces on one point in one colour are told, the parts of one vector are not", () => {
  const tone = "force";
  const alike = (x: string, y: string) => said(doc({ a: arrow("Weight", { tone, label: x }), b: arrow("Drag", { tone, vec: [0, "W"], label: y }) }, { params })).filter((s) => /same colour/.test(s)).length;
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
  const twice = block(doc({ weight: arrow("Weight") }, { params, about: "The speed at the start is {v} m/s, and {v} m/s^2 is no speed." }));
  assert.equal(plain(twice.about[""], new Sim(twice.program).e).replace(/\s/g, " "), "The speed at the start is 3.00 m/s, and 3.00 m/s m/s^2 is no speed.", "a unit that is typed again is said once");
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
  const told = (y: string, low: string | number = "0*1") => said(doc({ ground: { ...ground, from: [-5, low], to: [50, low] }, ball: { type: "sphere", at: ["5*t", y], r: 1, about: "Ball" }, way: { type: "trail", at: "ball", about: "Path" } }, { time })).filter((s) => s.includes("falls through"));
  assert.equal(told("1 - 4*t").length, 1);
  assert.equal(told("1 - 4*t", 0).length, 0, "on a ground at a plain height it lands by itself");
  assert.equal(told("1 - 4*t < 0 ? none : 1 - 4*t").length, 0);
});
test("without states the picture is complete before play", () => {
  const n = { n: { value: 3, min: 1, max: 9, step: 1 } };
  const told = (y: string, more: object = {}) => said(doc({ sum: { type: "line", curve: { over: { x: [0, 6, 60] }, at: ["x", y] } }, dot: { type: "sphere", r: 0.2, at: ["t", 0] }, ...more }, { params: n, time })).filter((s) => s.includes("Before play"));
  assert.equal(told("sin(n*x)").length, 0);
  assert.equal(told("sin((1 + (n - 1)*clamp(t, 0, 1))*x)").length, 1);
  assert.equal(told("sin(n*x)", { late: { type: "sphere", r: 0.3, at: [2, 2], show: "t > 0.5" } }).length, 1);
});
test("a story that stays at one later moment does not lead through the run", () => {
  const late = { late: { type: "sphere", r: 0.3, at: [2, 2], show: "t > 0.5" }, dot: { type: "sphere", r: 0.2, at: ["t", 0] } };
  const beat = (id: string, at: number) => ({ id, title: "One", say: "It is there.", at });
  const told = (...story: object[]) => said(doc(late, { time, story })).filter((s) => s.includes("Before play"));
  assert.equal(told(beat("a", 1), beat("b", 1)).length, 1);
  assert.equal(told(beat("a", 0), beat("b", 1)).length, 0);
});
const thrown = (more: object = {}, end: object = {}) => ({
  ground: { type: "line", points: [[-5, 0], [50, 0]], about: "Level ground" },
  ball: { type: "sphere", at: ["4*t", "v*t - 5*t^2"], r: 0.1, about: "Ball", ...more }, way: { type: "trail", at: "ball", about: "Path" }, ...end,
});
const speed = { v: { value: 5, min: 2, max: 9, unit: "1" } };
test("a run that ends in the air is told, with the setting", () => {
  const told = (duration: string | number) => said(doc(thrown({ show: "v*t - 5*t^2 >= 0" }), { params: speed, time: { duration }, view: { mode: "2d" } })).filter((s) => s.includes("breaks off in the air"));
  assert.match(told(1.1)[0], /^time\.duration: With v = 9 /);
  assert.deepEqual(told("v/5"), []);
});
test("the path of a body that is gone ends where it went, and a long ground does not make the picture wide", () => {
  const b = block(doc(thrown({ show: "v*t - 5*t^2 >= 0" }), { params: speed, time: { duration: 6 }, view: { mode: "2d" } }));
  const sim = new Sim(b.program);
  sim.at(6);
  const way = new SceneRunner(b.scene, sim).items({ theme: light, width: 10, flat: 1 }).find((i) => i.node === "way") as unknown as { p: number[] };
  assert.ok(Math.min(...Array.from(way.p).filter((_, i) => i % 3 === 1)) > -0.1);
  assert.ok(framesOf(b)["2d"].width < 9, `${framesOf(b)["2d"].width}`);
});
test("the vectors of a cross product are arrows, all of them", () => {
  const nodes = { rod: { type: "cylinder", from: [0, 0, 0], to: [1, 0, 0], r: 0.05, label: "r" }, F: arrow("Force", { label: "$\\vec{F}$" }), M: arrow("Torque", { vec: [0, "W"], label: "M" }) };
  const told = (n: object, about: string) => said({ ...doc(n, { params }), about } as StemDoc).filter((s) => s.includes("is a vector of"));
  assert.match(told(nodes, "The torque is M = r x F here.")[0], /^nodes\.rod: "r" is a vector of M = r x F.*"label": "\$r\$"/);
  assert.deepEqual(told({ ...nodes, r: arrow("Lever", { label: "$r$", vec: ["-W", 0] }) }, "The torque is M = r x F here."), []);
  assert.deepEqual(told(nodes, "The torque turns the bolt."), []);
});
test("of two balls that overlap in a flat drawing the later one is whole, and in space both stay where they are", () => {
  const ball = (x: number, more: object = {}) => ({ type: "sphere", at: [x, 0], r: 0.3, about: "Ball", ...more });
  const depth = (nodes: object, flat: number) => {
    const b = block(doc(nodes, { view: { modes: ["2d", "3d"] } }));
    const sim = new Sim(b.program);
    sim.at(0);
    const all = new SceneRunner(b.scene, sim).items({ theme: light, width: 4, flat }).filter((i): i is MeshItem => i.t === "mesh");
    return (id: string) => all.find((i) => i.node === id)!.fore ?? 0;
  };
  const near = depth({ a: ball(0), b: ball(0.2) }, 1);
  assert.ok(near("a") < -0.25 && near("b") === 0, `${near("a")} ${near("b")}`);
  // A pale one is behind, also when it comes later
  const pale = depth({ a: ball(0), b: ball(0.2, { opacity: 0.4 }) }, 1);
  assert.ok(pale("b") < -0.25 && pale("a") === 0, `${pale("a")} ${pale("b")}`);
  for (const [nodes, flat] of [[{ a: ball(0), b: ball(0.2) }, 0], [{ a: ball(0), b: ball(0.7) }, 1], [{ a: ball(0), b: { ...ball(0), r: 0.1 } }, 1]] as const) {
    const at = depth(nodes, flat);
    assert.deepEqual([at("a"), at("b")], [0, 0]);
  }
});
test("two arrows with one tip have names that do not cover each other", () => {
  const s = new Stem(doc({ a: arrow("Torque", { vec: [0, 2], label: "M" }), b: arrow("Its part along z", { vec: [0, 2], label: "Mz" }), c: arrow("Force", { at: [1, 1.8], vec: [-1, 0.2], label: "F" }) }, { params }), { calm: true });
  assert.deepEqual(pageView(s, { width: 600, background: "#ffffff" }).trouble, []);
});
test("a body that is only missing at the start is told, and arrows that go on without their body", () => {
  const nodes = (show: string, own?: string) => ({ ...thrown({ show }), W: arrow("Weight", { at: ["4*t", "v*t - 5*t^2"], vec: [0, -1], ...(own && { show: own }) }) });
  const told = (n: object) => said(doc(n, { params: speed, time: { duration: 3 }, view: { mode: "2d" } })).filter((s) => /missing when|still drawn when "ball"/.test(s));
  const [late, stray] = [told(nodes("v*t - 5*t^2 > 0", "v*t - 5*t^2 > 0")), told(nodes("v*t - 5*t^2 >= 0"))];
  assert.equal(late.length, 1);
  assert.match(late[0], /^nodes\.ball\.show: This body is missing when the block opens/);
  // Over a ground the arrow goes with the landing by itself. Where none is named it has to be told
  assert.deepEqual(stray, []);
  const [bare] = told(Object.fromEntries(Object.entries(nodes("v*t - 5*t^2 >= 0")).map(([id, n]) => [id === "ground" ? "table" : id, { ...(n as object), ...(id === "ground" && { label: "Table", about: "Table" }) }])));
  assert.match(bare, /^nodes\.W\.show: "W" is still drawn when "ball" is gone/);
  assert.deepEqual(told(nodes("v*t - 5*t^2 >= 0", "v*t - 5*t^2 >= 0")), []);
});
test("a stub of a force that is drawn at a smaller scale than another force is told", () => {
  const pair = (more: object) => said(doc({ a: arrow("Weight", { len: 1, label: "W", legend: { value: "W", unit: "N" } }), b: arrow("Pull", { vec: [0, "W"], len: 0.012, label: "T", legend: { value: "W", unit: "N" }, ...more }) }, { params })).filter((s) => s.includes("though both are in N"));
  assert.match(pair({})[0], /^nodes\.b\.len: .* drawn at 0\.012 and "a" at 1/);
  assert.deepEqual(pair({ about: "Pull, drawn at its own scale" }), []);
});
test("a stub in another unit than the long arrow gets a scale of its own", () => {
  const pair = said(doc({ a: arrow("Force", { len: 1, legend: { value: "W", unit: "N" } }), m: arrow("Torque", { vec: [0, "W/8"], len: 1, legend: { value: "W/8", unit: "N m" } }), far: { type: "box", at: [20, 0], size: [1, 1, 1] } }, { params, view: { mode: "2d" } })).filter((s) => s.includes("with the same scale"));
  assert.equal(pair.length, 1);
  assert.match(pair[0], /^nodes\.m\.len: .* in "m", and .* "a" has another unit \(N\)/);
});
test("two curves in nearly the same colour are told", () => {
  const curve = (tone: string, k: number, more: object = {}) => ({ type: "line", curve: { over: { s: [0, 3, 40] }, at: ["s", `${k}*sin(s)`, 0] }, tone, about: `Wave ${k}`, ...more });
  const near = (a: object, b: object) => said(doc({ a, b }, { view: { mode: "2d" } })).filter((s) => s.includes("nearly the same colour")).length;
  assert.equal(near(curve("accent", 1), curve("hot", 2)), 1);
  assert.equal(near(curve("accent", 1), curve("hot", 2, { dash: true })), 0);
  assert.equal(near(curve("accent", 1), curve("velocity", 2)), 0);
});
test("three names give axes a third direction, but not in a drawing that is flat", () => {
  const drawn = (view: object, names: string[]) => new Stem(doc({ a: { type: "axes", r: 2, names } }, { view }), { calm: true }).items().filter((i) => i.t === "label" && /n[012]$/.test(i.key)).length;
  assert.equal(drawn({ mode: "3d" }, ["x", "z", "-y"]), 3);
  assert.equal(drawn({ mode: "3d" }, ["x", "z"]), 2);
  assert.equal(drawn({ mode: "2d" }, ["x", "y", "z"]), 2);
});
test("a surface has its name in its middle, and none when it has no area", () => {
  const area = (k: number) => ({ s: { type: "surface", over: { a: [0, 1, 4], b: [0, 1, 4] }, point: ["2*a + 2*b", `${k}*b`, 0], label: "area", about: "Area" }, g: { type: "surface", over: { a: [0, 4, 2], b: [0, 1, 2] }, point: ["a", "b", 0], about: "Ground" } });
  const items = (k: number) => {
    const b = block(doc(area(k)));
    const sim = new Sim(b.program);
    sim.at(0);
    return new SceneRunner(b.scene, sim).items({ theme: light, width: 6 });
  };
  const word = items(1).find((i) => i.t === "label")!;
  assert.deepEqual([...(word as unknown as { at: number[] }).at].map((v) => +v.toFixed(6)), [2, 0.5, 0]);
  assert.equal(items(0).some((i) => i.t === "label"), false);
  // In one plane the later one lies on the other
  const fores = items(1).filter((i): i is MeshItem => i.t === "mesh").map((i) => i.fore ?? 0);
  assert.ok(fores[1] > 0 && fores[0] === 0, String(fores));
});
test("a value without a label is called what the document says it is", () => {
  const b = block(doc({ a: arrow("Weight") }, { params, vars: { rms: { expr: "W/2", unit: "N", about: "Half of the weight, for a test" }, q: { expr: "2*W", unit: "N" }, z: { expr: "W", unit: "N", tex: "Z" } }, readouts: ["rms", "q", "z"] }));
  assert.deepEqual(b.readouts.map((r) => r.label), ["Half of the weight", "q", undefined]);
});

test("a scene with z up is written as [x, y, z], and its axes, arrows and points agree", () => {
  const s = new Stem(doc({ ax: { type: "axes", r: 2 }, a: { type: "arrow", at: [0, 0, 0], vec: [0, 0, 1.5], about: "Up" }, p: { type: "point", on: "ax", at: [1, 0, 0] }, q: { type: "sphere", at: [1, 0, 0], r: 0.1 } }, { view: { mode: "3d", up: "z" } }), { calm: true });
  const items = s.items();
  const top = Math.max(...items.filter((i): i is MeshItem => i.t === "mesh" && i.node === "a").map((i) => i.m[13]));
  assert.ok(top > 1, `${top}`);
  const at = (id: string) => [...items.find((i): i is MeshItem => i.t === "mesh" && i.node === id)!.m.slice(12, 15)].map((v) => Math.round(v * 100) / 100 + 0);
  assert.deepEqual(at("q"), [1, 0, 0]);
  assert.deepEqual(at("p"), at("q"));
  assert.equal(items.filter((i) => i.t === "label" && /n[012]$/.test(i.key)).length, 3);
});
test("a mark that only runs while the page plays is hidden before, in the scene and in a chart", () => {
  const nodes = (show: object) => ({ w: { type: "line", curve: { over: { s: [0, 6, 60] }, at: ["s", "sin(s)", 0] }, about: "Wave" }, m: { type: "sphere", at: ["t", "sin(t)", 0], r: 0.1, about: "Runner", ...show } });
  const plots = (show: object) => ({ c: { over: { u: [0, 6] }, y: ["sin(u)"], points: { r: { x: "t", y: "sin(t)", label: "Runner", ...show } } } });
  const told = (show: object) => said(doc(nodes(show), { time: { duration: 6 }, view: { mode: "2d" }, plots: plots(show) })).filter((i) => /follows the time|cannot be seen/.test(i));
  assert.match(told({})[0], /^nodes\.m\.show: /);
  assert.deepEqual(told({ show: "t > 0" }), []);
  // A mark in a chart alone is enough for a scene that stands still
  const still = (points: object) => said(doc({ w: nodes({}).w }, { time: { duration: 6 }, view: { mode: "2d" }, plots: { c: { over: { u: [0, 6] }, y: ["sin(u)"], points } } })).filter((i) => i.startsWith("time: ")).length;
  assert.equal(still({ r: { x: "t", y: "sin(t)", show: "t > 0" } }), 0);
  assert.equal(still({ r: { x: 1, y: "sin(1)" } }), 1);
});
test("a body that falls through the ground lands by itself, and one in a group is told", () => {
  const through = (at: unknown, more: object = {}, group: object = {}) => said(doc({ ...group, ground: { type: "line", points: [[-2, 0], [30, 0]], about: "Ground" }, ball: { type: "sphere", at: ["4*t", "3*t - 5*t^2"], r: 0.2, ...more }, way: { type: "trail", at, ...more } }, { time: { duration: 3 }, view: { mode: "2d" } })).filter((i) => i.includes("falls through")).length;
  assert.equal(through("ball"), 0);
  assert.equal(through(["4*t", "3*t - 5*t^2"]), 0);
  assert.equal(through(["4*t", "3*t - 5*t^2"], { in: "cart" }, { cart: { type: "group", at: [0, 0, 0] } }), 1);
});
test("a fixed shape that leaves half of the picture empty is told", () => {
  const low = (view: object) => said(doc({ w: { type: "line", curve: { over: { s: [-6, 6, 60] }, at: ["s", "sin(s)", 0] }, about: "Wave" } }, { view: { mode: "2d", modes: ["2d"], ...view } })).filter((i) => i.startsWith("view.aspect")).length;
  assert.equal(low({ aspect: 1.6 }), 1);
  assert.equal(low({}), 0);
});
test("in 2D an arrow along a coplanar curve stands ahead of it with a casing, while a perpendicular arrow is not cased", () => {
  const run = (nodes: object) => {
    const b = block(doc(nodes, { params, view: { mode: "2d" } }));
    return new SceneRunner(b.scene, new Sim(b.program)).items({ theme: light, width: 6, flat: 1 });
  };
  const along = run({
    path: { type: "line", points: [[-2, 0, 0], [3, 0, 0]], tone: "accent", width: 2 },
    a: arrow("Drag", { at: [0, 0], vec: ["W", 0], len: 0.8 }),
  });
  const shaft = along.find((i): i is MeshItem => i.t === "mesh" && i.node === "a")!;
  assert.ok((shaft.fore ?? 0) > 0, "arrow stands ahead of coplanar path");
  assert.ok(along.some((i) => i.t === "line" && i.node === "a"), "arrow along path gets page-coloured casing");

  const cross = run({
    ground: { type: "line", points: [[-2, 0, 0], [3, 0, 0]], tone: "muted", width: 2 },
    a: arrow("Weight", { at: [0, 0.5], vec: [0, "-W"], len: 0.5 }),
  });
  assert.equal(cross.some((i) => i.t === "line" && i.node === "a"), false, "perpendicular arrow does not notch ground line");
});
test("axes and points are marked as non-body marks so they cast no floor shadow and do not lower frame.base", () => {
  const d = doc({
    ax: { type: "axes", x: [-2, 2], y: [-2, 2] },
    p: { type: "point", on: "ax", at: [0, -2, 0] },
    box: { type: "box", at: [0, 0.5, 0], size: [1, 1, 1], material: "copper" },
  }, { view: { mode: "3d" } });
  const b = block(d);
  const items = new SceneRunner(b.scene, new Sim(b.program)).items({ theme: light, width: 6, flat: 0 });
  const axMeshes = items.filter((i): i is MeshItem => i.t === "mesh" && (i.node === "ax" || i.node === "p"));
  assert.ok(axMeshes.length > 0, "axes and point produce meshes");
  assert.ok(axMeshes.every((i) => i.mark === true), "axes and point meshes are marked as non-body marks");
  const boxMesh = items.find((i): i is MeshItem => i.t === "mesh" && i.node === "box")!;
  assert.ok(!boxMesh.mark, "solid body is not a mark");
  // Floor base follows the solid box (bottom at y = 0), not the axes/point reaching y = -2
  const f = framesOf(b)["3d"];
  assert.ok(f.base !== undefined && Math.abs(f.base) < 0.05, `frame.base followed solid body at 0, got ${f.base}`);
});
test("mismatched axes up: z or swapped names without view.up: z are told", () => {
  const upZ = said(doc({
    ax: { type: "axes", x: [-1, 1], y: [-1, 1], z: [-1, 1], up: "z" },
    f: { type: "arrow", at: [0, 0, 0], vec: [0, 0, 1], label: "F", about: "Force" },
  }, { view: { mode: "3d" } }));
  assert.ok(upZ.some((s) => /nodes\.ax\.up.*do not line up.*"view": \{ "up": "z" \}/.test(s)), upZ.join("\n"));
  const swapped = said(doc({
    ax: { type: "axes", x: [-1, 1], y: [-1, 1], z: [-1, 1], names: ["$x$", "$z$", "$y$"] },
    f: { type: "arrow", at: [0, 0, 0], vec: [0, 1, 0], label: "F", about: "Force" },
  }, { view: { mode: "3d" } }));
  assert.ok(swapped.some((s) => /nodes\.ax\.names.*wrong way.*"view": \{ "up": "z" \}/.test(s)), swapped.join("\n"));
  const ok = said(doc({
    ax: { type: "axes", x: [-1, 1], y: [-1, 1], z: [-1, 1] },
    f: { type: "arrow", at: [0, 0, 0], vec: [0, 0, 1], label: "F", about: "Force" },
  }, { view: { mode: "3d", up: "z" } }));
  assert.ok(!ok.some((s) => /do not line up|wrong way/.test(s)), ok.join("\n"));
});
test("an unexplained point on axes is told, and a labelled or legend point is not", () => {
  const bare = said(doc({
    ax: { type: "axes", x: [-3, 3], y: [-2, 2] },
    w: { type: "line", curve: { over: { s: [-3, 3, 40] }, at: ["s", "sin(s)", 0] }, about: "Wave" },
    p: { type: "point", on: "ax", at: [1, 1] },
  }, { view: { mode: "2d" } }));
  assert.ok(bare.some((s) => /nodes\.p: This point has no label and no legend entry/.test(s)), bare.join("\n"));
  const named = said(doc({
    ax: { type: "axes", x: [-3, 3], y: [-2, 2] },
    w: { type: "line", curve: { over: { s: [-3, 3, 40] }, at: ["s", "sin(s)", 0] }, about: "Wave" },
    p: { type: "point", on: "ax", at: [1, 1], label: "Probe" },
  }, { view: { mode: "2d" } }));
  assert.ok(!named.some((s) => /no label and no legend/.test(s)), named.join("\n"));
});
test("a fixed body or arrow that blows up at the low end of a slider is told", () => {
  const big = said(doc({
    g: { type: "line", points: [[0, 0], [100, 0]], about: "Ground" },
    arc: { type: "line", curve: { over: { s: [0, "v0/5", 40] }, at: ["v0*s", "v0*s - 5*s^2", 0] }, about: "Path" },
    ball: { type: "sphere", at: ["v0*t", "v0*t - 5*t^2", 0], r: 2, about: "Ball" },
    w: { type: "arrow", at: ["v0*t", "v0*t - 5*t^2", 0], vec: [0, -1, 0], len: 10, label: "W", about: "Weight" },
    tr: { type: "trail", at: "ball", about: "Trail" },
  }, { params: { v0: { value: 35, min: 5, max: 50, label: "Speed" } }, time: { duration: 1 }, view: { mode: "2d" } }));
  assert.ok(big.some((s) => /nodes\.ball\.r: With v0 = 5.*grows to/.test(s)), big.join("\n"));
  assert.ok(big.some((s) => /nodes\.w\.len: With v0 = 5.*grows to/.test(s)), big.join("\n"));
});
test("a long arrow buried inside a cylinder is told it is hidden, not that its range is too wide", () => {
  const d = doc({
    bolt: { type: "cylinder", from: [0, -0.3, 0], to: [0, 0.3, 0], r: 0.02, about: "Bolt" },
    mz: { type: "arrow", at: [0, 0, 0], vec: [0, "M*sin(a)", 0], len: 0.01, label: "Mz", about: "Torque z" },
  }, {
    params: { M: { value: 25, min: 5, max: 50, label: "Torque" }, a: { value: 1.2, min: 0.01, max: 3.1, label: "Angle" } },
    view: { mode: "3d" },
  });
  const got = said(d);
  assert.ok(got.some((s) => /nodes\.mz: This arrow is mostly hidden in "bolt"/.test(s)), got.join("\n"));
  assert.ok(!got.some((s) => /One arrow scale cannot show this range/.test(s)), got.join("\n"));
});
test("bare numbers beside t are in its unit, and a real mismatch gives an exact hint", () => {
  const pure = check(doc({ b: { type: "sphere", at: ["x", 0, 0], r: 0.2 } }, { vars: { x: { expr: "1 + clamp((t - 2)/8, 0, 1)", unit: "1" } }, time: { duration: 8 } }));
  assert.ok(pure.ok, JSON.stringify(pure.issues));
  const r = check(doc({ b: { type: "sphere", at: ["x", 0, 0], r: 0.2 } }, {
    vars: { x: { expr: "v*t", unit: "1" } }, params: { v: { value: 1, unit: "1", hidden: true } },
    time: { duration: 8 },
  }));
  const e = r.issues.find((i) => i.path === "vars.x.expr");
  assert.ok(e && /Divide `t` by a hidden duration param/.test(e.hint ?? ""), JSON.stringify(r.issues));
});
test("compact formulas guide only lists real functions and binders", async () => {
  const { formatOf } = await import("../src/format.ts");
  const f = formatOf("formulas", undefined, true)!;
  const mathLine = f.split("\n").find((l) => l.startsWith("Math:"))!;
  const binderLine = f.split("\n").find((l) => l.startsWith("Binders:"))!.split("(")[0];
  assert.doesNotMatch(mathLine, /\b(mod|step)\b/);
  assert.doesNotMatch(binderLine, /\b(prod|minof|maxof)\b/);
  assert.match(mathLine, /\bwrap\b/);
  assert.match(mathLine, /\bsmooth\b/);
  const p = formatOf("paint", undefined, true)!;
  assert.match(p, /only use those listed on the node type/i);
});
test("review sheet renders start, middle, end and slider ends and restores params", async () => {
  const { draw } = await import("../src/shots.ts");
  const s = new Stem(doc({
    b: { type: "sphere", at: ["k*t", 0, 0], r: 0.2, about: "Ball" },
  }, {
    params: { k: { value: 2, min: 1, max: 5, label: "Speed" } },
    time: { duration: 2 },
    view: { mode: "2d" },
  }), { calm: true });
  const r = draw(s, { review: true, width: 240 });
  assert.equal(r.count, 5);
  assert.equal(s.snap.params.k, 2);
});

test("with z up, x goes to the right and z to the top, and a path ends at the ground", () => {
  const up = new Stem(doc({ a: { type: "arrow", at: [0, 0, 0], vec: [1, 0, 0] }, b: { type: "arrow", at: [0, 0, 0], vec: [0, 0, 1] } }, { view: { mode: "2d", up: "z" } }), { calm: true });
  const way = (id: string) => {
    const { m } = up.items(true).find((i) => i.t === "mesh" && i.node === id) as { m: Float32Array };
    return [m[4], m[5], m[6]].map((v) => Math.round((v / Math.hypot(m[4], m[5], m[6])) * 100) / 100 + 0);
  };
  assert.deepEqual([way("a"), way("b")], [[1, 0, 0], [0, 1, 0]]);
  const fall = new Stem(doc({ g: { type: "ground", from: [-1, 0, 0], to: [9, 0, 0] }, p: { type: "trail", at: ["t", "2*t - t^2", 0] } }, { time: { duration: 8 } }), { calm: true });
  fall.sim.at(8);
  const path = fall.items(true).find((i) => i.t === "line" && i.node === "p") as { p: Float32Array };
  assert.ok(Math.min(...path.p.filter((_, i) => i % 3 === 1)) > -0.02);
  assert.ok(fall.camera().width < 12, `${fall.camera().width}`);
});
test("an arrow that is no longer than its body is named", () => {
  const said = (r: number) => check(doc({ b: { type: "sphere", at: [0, 0, 0], r }, w: { type: "arrow", at: [0, 0, 0], vec: [0, -1, 0], tone: "force", label: "W", about: "Weight" }, g: { type: "box", at: [0, -3, 0], size: [6, 0.2, 1] } }, { view: { mode: "3d" } })).issues.some((i) => /only a stub/.test(i.message));
  assert.deepEqual([said(0.9), said(0.25)], [true, false]);
});
test("faults that make a page look unfinished are named, with what to write", () => {
  const said = (nodes: Record<string, unknown>, o: Record<string, unknown> = {}) => check(doc(nodes, o)).issues.map((i) => i.message).join("\n");
  const line = { type: "line", curve: { over: { s: [0, 1, 20] }, at: ["10*s", "3*s", 0] }, tone: "force", about: "Way" };
  const axes = (x: unknown, y: unknown) => ({ a: { type: "axes", x, y, names: ["x", "y"] }, l: line });
  assert.match(said(axes([0, 100], [0, 40])), /empty grid/);
  assert.doesNotMatch(said(axes([0, 11], [0, 4])), /empty grid/);
  const time = { time: { duration: 4 } };
  const fall = (y: string) => ({ a: { type: "axes", x: [0, 5], y: [0, 2], names: ["x", "y"] }, p: { type: "trail", at: ["t", y, 0], about: "Way" } });
  assert.match(said(fall("2*sin(1.4*t)"), time), /goes on below the axes/);
  // What falls lands by itself
  assert.doesNotMatch(said(fall("2*t - t^2"), time), /goes on below the axes/);
  assert.doesNotMatch(said(fall("2*t - t^2 < 0 ? none : 2*t - t^2"), time), /goes on below the axes/);
  assert.match(said(axes([0, 11], [0, 4]), { about: "The blue curve is the way" }), /nothing in the scene has that colour/);
  assert.doesNotMatch(said(axes([0, 11], [0, 4]), { about: "The red curve is the way" }), /nothing in the scene has that colour/);
  const ball = { b: { type: "sphere", at: ["2*t", "3*t - t^2 + 2", 0], r: 0.3, about: "Ball" } };
  const vars = { px: { expr: "2*t", unit: "m" }, py: { expr: "3*t - t^2 + 2", unit: "m" } };
  const flown = { ...time, vars, plots: { way: { over: { t: [0, 4] }, y: [{ expr: "py", x: "px", label: "Way" }], now: "t" } } };
  const named = { b: { ...ball.b, at: ["px", "py", 0] } };
  assert.match(said(named, flown), /lone ball/);
  assert.doesNotMatch(said({ ...named, p: { type: "trail", at: "b", about: "Way" } }, flown), /lone ball/);
});
test("a drawn slab takes the shadows, and a ground that is a little longer is shown whole", () => {
  const ball = { type: "sphere", at: [0, 0.5, 0], r: 0.5 };
  const base = (nodes: Record<string, unknown>) => { const s = new Stem(doc(nodes, { view: { mode: "3d" } }), { calm: true }); void s.items(true); return s.ground; };
  assert.equal(typeof base({ b: ball }), "number");
  assert.equal(base({ b: ball, g: { type: "ground", from: [-2, 0, 0], to: [2, 0, 0] } }), undefined);
  const wide = (to: number) => new Stem(doc({ a: { ...ball, at: [0, 3, 0] }, b: { ...ball, at: [5, 0.5, 0] }, ground: { type: "box", at: [to / 2, -0.1, 0], size: [to, 0.2, 1], about: "Ground" } }, { view: { mode: "2d" } }), { calm: true }).camera().width;
  assert.ok(wide(7.5) > 7.5 && wide(40) < 14, `${wide(7.5)} ${wide(40)}`);
});
test("a family of curves has a row of its own, and space axes stay close to what stands among them", () => {
  const curve = (at: string) => ({ over: { x: [0, 6, 60] }, at: ["x", at, 0] });
  const s = new Stem(doc({ a: { type: "axes", x: [0, 6], y: [-1, 1], names: ["x", "y"] }, k: { type: "line", repeat: { i: 3 }, curve: curve("sin((i+1)*x)/(i+1)"), tone: "muted", about: "Single harmonic, one curve for each" }, w: { type: "line", curve: curve("sin(x)/2"), tone: "ink", about: "Wave" } }), { calm: true });
  assert.deepEqual(s.block.legend.map((r) => r.label), ["Single harmonic", "Wave"]);
  const space = (far: number) => doc({ a: { type: "axes", x: [-far, far], y: [-far, far], z: [-far, far] }, r: { type: "arrow", at: [0, 0, 0], vec: [1, 0, 0], label: "r" }, f: { type: "arrow", at: [1, 0, 0], vec: [0, 1, 0], label: "F" }, b: { type: "cylinder", from: [0, -0.4, 0], to: [0, 0, 0], r: 0.1 } }, { view: { mode: "3d" } });
  const long = (far: number) => check(space(far)).issues.some((i) => /far longer than what stands/.test(i.message));
  assert.deepEqual([long(4), long(1.1)], [true, false]);
  const free = new Stem(space(1.1), { calm: true });
  void free.items();
  assert.equal(free.ground, undefined);
});
