import assert from "node:assert/strict";
import { test } from "node:test";
import { placeAt } from "../src/loupe.ts";
import { project, ray } from "../src/camera.ts";
import { boxOf } from "../src/dodge.ts";
import { draw } from "../src/render.ts";
import { pick, type LabelItem, type MeshItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import { still } from "../src/still.ts";
import { labelExtent } from "../src/text.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (pin: object, n = 6) => ({
  stem: 1, id: "stack", title: "A stack", about: "Slabs that lie on each other.",
  params: { h: { label: "Height", value: 1, min: 0.5, max: 2 } },
  nodes: { slab: { type: "box", repeat: { i: n }, at: [0, "i*h", 0], size: [3, "0.8*h", 1] }, top: { type: "label", at: [2, "h", 0], text: "{h} high" } },
  story: [{ id: "both", title: "Both", say: "Two heights.", set: { h: 2 }, pin: { set: { h: 1 }, label: "Low", ...pin } }],
}) as unknown as StemDoc;
const shown = (d: StemDoc, view?: "2d") => {
  const s = new Stem(d, { calm: true });
  s.goto("both");
  if (view) s.look(view, 0);
  const items = s.items();
  const cam = s.camera();
  return { s, items, cam, other: s.comparison(items, cam) };
};

test("many solid parts that cover each other get two pictures, and few do not", () => {
  assert.equal(shown(doc({})).s.pinned!.separated, true);
  assert.equal(shown(doc({}, 2)).s.pinned!.separated, false);
  assert.equal(shown(doc({ beside: false })).s.pinned!.separated, false);
  assert.equal(shown(doc({ scene: true })).s.pinned!.separated, false, "the document wants it in the same picture");
  assert.equal(shown(doc({ beside: true }, 1)).s.pinned!.separated, true);
  const s = new Stem(doc({}), { calm: true });
  s.pin();
  s.set({ h: 2 });
  s.comparison(s.items(), s.camera());
  assert.equal(s.pinned!.separated, false, "a picture does not split under the hand of a reader");
});

test("both pictures have the same scale, full colour and a name, and do not touch", () => {
  for (const view of [undefined, "2d"] as const) {
    const { items, cam, other } = shown(doc({ set: { h: 2 } }), view);
    const at = (all: readonly unknown[]) => {
      const m = (all as MeshItem[]).find((i) => i.t === "mesh" && i.node === "slab")!;
      return Array.from({ length: m.n }, (_, k) => project(cam, m.m[k * 16 + 12], m.m[k * 16 + 13], m.m[k * 16 + 14]));
    };
    if (!other.length) continue;
    const [a, b] = [at(items), at(other)];
    a.forEach((p, k) => {
      assert.ok(Math.abs(p[0] - b[k][0] - (a[0][0] - b[0][0])) < 1e-4 && Math.abs(p[1] - b[k][1] - (a[0][1] - b[0][1])) < 1e-4);
    });
    assert.ok(other.every((i) => i.t === "label" || !("pale" in i && i.pale)));
  }
  const { items } = shown(doc({}));
  const words = items.filter((i): i is LabelItem => i.t === "label");
  assert.deepEqual(words.filter((w) => w.key.startsWith("case:")).map((w) => w.text[0]), [{ t: "text", s: "Height = 2.000" }, { t: "text", s: "Low" }]);
  const [live, held] = [words.find((w) => w.key.startsWith("top"))!, words.find((w) => w.key.startsWith("pin:top"))!];
  assert.ok(live && held && held.values, "the second picture reads its own values");
});

test("a hand reaches the live picture where it is drawn, and nothing in the other one", () => {
  const { items, cam, other } = shown(doc({}));
  const spot = (all: readonly unknown[]) => {
    const m = (all as MeshItem[]).find((i) => i.t === "mesh" && i.node === "slab")!;
    return project(cam, m.m[3 * 16 + 12], m.m[3 * 16 + 13], m.m[3 * 16 + 14]);
  };
  const [a, b] = [spot(items), spot(other)];
  assert.equal(pick(items, cam, a[0], a[1], 600, 600 / cam.aspect)?.node, "slab");
  assert.equal(pick(items, cam, b[0], b[1], 600, 600 / cam.aspect), null);
  // A ray and a place go back to the point of the picture they were made from
  const { from, dir } = ray(cam, 0.3, 0.6);
  const p = project(cam, from[0] + dir[0] * cam.dist, from[1] + dir[1] * cam.dist, from[2] + dir[2] * cam.dist);
  const q = project(cam, ...placeAt(cam, 0.3, 0.6 / cam.aspect));
  for (const g of [p, q]) assert.ok(Math.abs(g[0] - 0.3) < 1e-5 && Math.abs(g[1] - 0.6) < 1e-5, String(g));
});

test("the vector picture and the one of pixels show both names", () => {
  const { s } = shown(doc({}));
  const svg = still(s);
  assert.ok(svg.includes("Height = 2.000") && svg.includes("Low"));
  assert.ok(draw(s, { width: 300 } as never));
});

test("a case that the text calls pale is pale in its own picture too, and the other stays strong", () => {
  const said = (say: string) => {
    const d = doc({}) as unknown as { story: { say: string }[] };
    d.story[0].say = say;
    const { other, items } = shown(d as unknown as StemDoc);
    const slab = (all: readonly unknown[]) => (all as MeshItem[]).find((i) => i.t === "mesh" && i.node === "slab")!.c[3];
    return slab(other) / slab(items);
  };
  const faint = said("The pale one is low.");
  assert.ok(faint < 0.9 && faint > 0.6, `${faint}`);
  assert.equal(said("Low stands below."), 1);
});

const pair = (nodes: object, set: object, pin: object, view: object = { mode: "2d" }) => shown({
  stem: 1, id: "p", title: "P", about: "P.", view,
  params: { H: { label: "Gap", value: 1, min: 0.2, max: 4, unit: "m" }, n: { value: 4, min: 1, max: 40, step: 1 } },
  nodes, story: [{ id: "both", title: "Both", say: "Two.", set, pin: { set: pin } }],
} as unknown as StemDoc);

test("discs of another size in one place, and a bundle of lines, get two pictures. A moved ball and a few curves do not", () => {
  const discs = { disc: { type: "cylinder", repeat: { i: "n" }, at: ["(i + 0.5)*4/n", 0, 0], axis: "x", r: "1 + i/n", h: "4/n" } };
  assert.equal(pair(discs, { n: 40 }, { n: 2 }, { mode: "3d" }).s.pinned!.separated, true);
  const channel = { wall: { type: "line", repeat: { i: 9 }, points: [[0, "(i - 4)*H/8", 0], [6, "(i - 4)*H/8", 0]] } };
  assert.equal(pair(channel, { H: 1 }, { H: 2 }).s.pinned!.separated, true);
  assert.equal(pair({ ball: { type: "sphere", at: ["H", 0, 0], r: 0.3 }, path: { type: "line", points: [[0, 0, 0], ["H", 0, 0]] } }, { H: 1 }, { H: 2 }).s.pinned!.separated, false);
});

test("flat scenes stand one below the other and high ones side by side, each with the setting as its name and as large as they fit", () => {
  const rows = (w: number, h: number) => ({ bar: { type: "box", repeat: { i: 6 }, at: [0, `(i - 2.5)*${h}*H`, 0], size: [w, `${0.8 * h}*H`, 0.1] } });
  const low = pair(rows(12, 0.3), { H: 1 }, { H: 0.6 });
  const high = pair(rows(1, 1), { H: 1 }, { H: 0.6 });
  const names = (x: typeof low) => x.items.filter((i): i is LabelItem => i.t === "label" && i.key.startsWith("case:"));
  const at = (x: typeof low) => names(x).map((l) => project(x.cam, ...l.at));
  const [[a, b], [c, d]] = [at(low), at(high)];
  assert.ok(Math.abs(a[0] - b[0]) < 1e-6 && b[1] > a[1] + 0.1, "below");
  assert.ok(Math.abs(c[1] - d[1]) < 1e-6 && d[0] > c[0] + 0.1, "beside");
  assert.ok(low.cam.offset![2] > 0.6, String(low.cam.offset));
  assert.deepEqual(names(low).map((l) => (l.text[0] as { s: string }).s.replace(/\s/g, " ")), ["Gap = 1.000 m", "Gap = 0.600 m"]);
});

test("names forget where they stepped aside for two pictures when there is one again", async () => {
  const { arrange } = await import("../src/dodge.ts");
  const { Stem: S } = await import("../src/stem.ts");
  const s = new S({ stem: 1, id: "x", title: "Test", about: "A test.", nodes: { a: { type: "box", at: [0, 0, 0], size: [1, 1, 1], label: "a" } } } as never, { calm: true });
  const memory = new Map();
  const items = s.items(true);
  const label = items.find((i) => i.t === "label")!;
  const o = { env: s.env, w: 600, h: 300, memory };
  arrange([...items, { ...label, key: "case:now" } as never], s.camera(), o);
  memory.set("a#0", { side: "left", first: "right" });
  arrange([...items, { ...label, key: "case:now" } as never], s.camera(), o);
  assert.ok(memory.has("case:"));
  arrange(items, s.camera(), o);
  assert.ok(!memory.has("case:"));
});

test("both pictures keep their part labels, standalone labels, and broken dimension lines", () => {
  const d = doc({ beside: true });
  const { s, items, other, cam } = shown({
    ...d,
    nodes: {
      ...d.nodes,
      caption: { type: "label", at: [2, 0, 0], text: "Stack" },
      span: { type: "dimension", from: [-1.5, -0.8, 0], to: [1.5, -0.8, 0], label: "Width" },
    },
  } as StemDoc);
  s.arrange([...items, ...other], cam, 700, 700 / cam.aspect);
  const held = (id: string) => items.find((i): i is LabelItem => i.t === "label" && i.key.startsWith("pin:" + id))!;
  assert.ok(held("caption").alpha > 0, "standalone labels stay visible in the second picture");
  assert.ok(held("top").alpha > 0, "changed readings stay visible in the second picture");
  assert.ok(held("span").alpha > 0 && held("span").split, "dimension labels keep their line break in the second picture");
});

test("Pin notifies listeners when settle determines side-by-side mode, and scopes Reach to a still compare beat", () => {
  let calls = 0;
  const d = {
    stem: 1, id: "steps", title: "Steps", about: "Steps over time.",
    time: { duration: 10 },
    view: { mode: "2d" },
    params: { n: { label: "Parts", value: 4, min: 2, max: 6, step: 1 } },
    nodes: {
      bar: { type: "box", repeat: { i: "n" }, at: ["i*0.6", 0, 0], size: [0.5, 0.4, 0.1] },
      late: { type: "box", at: [0, -4, 0], size: [6, 0.5, 0.1], show: "t > 8" },
    },
    story: [{ id: "cmp", title: "Compare", say: "Compare at t=5.", at: 5, until: 5, set: { n: 6 }, pin: { set: { n: 3 } } }],
  } as unknown as StemDoc;
  const s = new Stem(d, { calm: true });
  s.goto("cmp");
  const off = s.pinned!.onSettle(() => calls++);
  const items = s.items(true);
  const cam = s.camera();
  s.comparison(items, cam, true);
  off();
  assert.equal(calls, 1, "onSettle fired once");
  assert.equal(s.pinned!.separated, true);
  // At t=5 the late box at y=-4 is hidden, so the compare layout should stay large rather than shrinking for t>8
  assert.ok(cam.offset![2] > 0.7, `expected scale > 0.7 without late step, got ${cam.offset![2]}`);
});

test("parallel dimension labels stay separated in both panels of a comparison beat", () => {
  const d = {
    stem: 1, id: "refract", title: "Apparent depth", about: "Light bends at a surface.",
    view: { mode: "2d" },
    params: { th: { label: "Angle", value: 45, min: 10, max: 60, unit: "deg" } },
    vars: { dApp: { expr: "2 * cos(th * pi / 180)", unit: "m" } },
    nodes: {
      surface: { type: "line", points: [[-6, 0, 0], [8, 0, 0]], width: 2 },
      dimApp: { type: "dimension", from: [0, 0, 0.05], to: [0, "-dApp", 0.05], offset: [-0.62, 0, 0], label: "$d_{\\text{app}}$ = {dApp:2}" },
      dimReal: { type: "dimension", from: [0, 0, 0.05], to: [0, -2, 0.05], offset: [-1.55, 0, 0], label: "$d$ = 2.00 m" },
      fish: { type: "box", at: [0, -2, 0], size: [0.5, 0.25, 0.1] },
    },
    story: [{ id: "both", title: "Compare", say: "Two angles.", set: { th: 45 }, pin: { set: { th: 12 }, beside: true } }],
  } as unknown as StemDoc;
  const { s, items, other, cam } = shown(d, "2d");
  const [w, h] = [720, 480];
  const all = [...items, ...other];
  s.arrange(all, cam, w, h);
  const dims = all.filter((i): i is LabelItem => i.t === "label" && !!i.split && i.alpha > 0.2);
  assert.equal(dims.length, 4);
  const boxes = dims.map((l) => {
    const q = project(cam, ...l.at);
    const ext = labelExtent(l.text, l.values ?? s.env);
    return { key: l.key, b: boxOf(l.side, q[0] * w, q[1] * h, Math.max(14, ext.chars * 8.4 + 2) * (l.size ?? 1), 8.4 * 2.2 * ext.rows * (l.size ?? 1), [0, 0, 0, 0]) };
  });
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [A, B] = [boxes[i].b, boxes[j].b];
    const ox = Math.min(A[2], B[2]) - Math.max(A[0], B[0]);
    const oy = Math.min(A[3], B[3]) - Math.max(A[1], B[1]);
    assert.ok(ox <= 0 || oy <= 0, `${boxes[i].key} overlaps ${boxes[j].key}: ${ox.toFixed(1)}x${oy.toFixed(1)}`);
  }
});
