import assert from "node:assert/strict";
import { test } from "node:test";
import { project } from "../src/camera.ts";
import type { LabelItem } from "../src/scene.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const named = (at: unknown[], text: string, more = {}) => {
  const s = new Stem({
    stem: 1, id: "cart", title: "Cart", about: "A cart.", view: { modes: ["2d"] },
    nodes: { floor: { type: "line", points: [[-5, -1, 0], [5, -1, 0]] }, cart: { type: "box", size: [2, 2, 1] }, name: { type: "label", at, text, ...more } },
  } as unknown as StemDoc, { calm: true });
  const items = s.items();
  const cam = s.camera();
  s.arrange(items, cam, 600, 600 / cam.aspect);
  const l = items.find((i): i is LabelItem => i.t === "label" && i.node === "name")!;
  return { side: l.side, x: project(cam, ...l.at)[0] * 600, edge: project(cam, 1, 0, 0)[0] * 600 };
};

test("a letter on a cart stays on it, and a name across its edge steps off", () => {
  assert.equal(named([0, 0, 0.6], "A").side, "center");
  assert.notEqual(named([1, 0, 0.6], "12.3 mm up").side, "center");
  assert.equal(named([1, 0, 0.6], "12.3 mm up", { side: "center" }).side, "center", "the author said so");
});
