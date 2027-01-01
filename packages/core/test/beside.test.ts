import assert from "node:assert/strict";
import { test } from "node:test";
import { besideIssues } from "../src/besidecheck.ts";
import { compileBlock, type Block } from "../src/block.ts";
import { placeAt } from "../src/loupe.ts";
import { project, ray } from "../src/camera.ts";
import { draw } from "../src/render.ts";
import { pick, type LabelItem, type MeshItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import { still } from "../src/still.ts";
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
  assert.deepEqual(words.filter((w) => w.key.startsWith("case:")).map((w) => w.text[0]), [{ t: "text", s: "Current" }, { t: "text", s: "Low" }]);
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
  assert.ok(svg.includes("Current") && svg.includes("Low"));
  assert.ok(draw(s, { width: 300 } as never));
});

test("a case with a picture of its own is not called pale", () => {
  const said = (pin: object, say: string) => {
    const d = doc(pin) as unknown as { story: { say: string }[] };
    d.story[0].say = say;
    return besideIssues(compileBlock(d as unknown as StemDoc) as Block);
  };
  assert.match(said({}, "The pale one is low.")[0].hint!, /"Low"/);
  assert.deepEqual(said({}, "Low stands below."), []);
  assert.deepEqual(said({ beside: false }, "The pale one is low."), []);
});
