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

test("a rod is named in its middle, and a path where the body has long gone by", async () => {
  const { Stem } = await import("../src/stem.ts");
  const s = new Stem({
    stem: 1, id: "x", title: "Test", about: "A test.", vars: { x: "t", y: "1 - (t/5 - 1)^2" }, time: { duration: 10 },
    view: { mode: "2d", modes: ["2d"], center: [5, 0, 0], width: 14 },
    nodes: {
      rod: { type: "line", points: [[0, -3, 0], ["x", "y", 0]], label: "rod" }, free: { type: "line", points: [[0, -3, 0], [4, -3, 0]], label: "floor" },
      ball: { type: "sphere", at: ["x", "y", 0], r: 0.2, label: "ball" }, path: { type: "trail", at: ["x", "y", 0], label: "path" },
    },
  } as never, { calm: true });
  const at = (t: number, id: string) => (s.seek(t), s.sim.at(s.t), (s.items(true) as { t: string; node: string; at: number[] }[]).find((i) => i.t === "label" && i.node === id)!.at);
  for (const t of [4, 9]) assert.ok(Math.abs(at(t, "rod")[0] - t / 2) < 1e-6);
  assert.equal(at(5, "free")[0], 4);
  assert.deepEqual([...at(5, "path")], [...at(9, "path")]);
  assert.ok(Math.abs(at(9, "path")[0] - 2.5) < 0.05);
});
