import assert from "node:assert/strict";
import { test } from "node:test";
import { project } from "../src/camera.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const story = (heights: number[]): StemDoc => ({
  stem: 1, id: "bars", title: "Bars", about: "A bar changes height.",
  view: { mode: "2d", aspect: 1.6 },
  params: { h: { label: "Height", min: 1, max: 10, value: heights[0] } },
  nodes: { bar: { type: "box", size: [10, "h", 1] } },
  story: heights.map((h, i) => ({ id: "step" + i, title: "Height", say: "Look at the bar.", set: { h } })),
});

test("one stage fits the usual shape across settings, whichever beat opens first", () => {
  const stem = new Stem(story([10, 2, 2]), { calm: true });
  const aspect = stem.storyAspect;
  stem.goto("step0");
  assert.equal(stem.storyAspect, aspect);
  const tall = stem.camera(aspect, true);
  assert.ok(tall.width >= 10 && tall.width / aspect >= 10, "the tallest bar is whole");
  stem.goto("step2");
  assert.equal(stem.storyAspect, aspect);
  // The bar is five times lower, and looks it
  assert.ok(Math.abs(stem.camera(aspect, true).width / tall.width - 1) < 1e-6);
  stem.fit(390);
  assert.equal(stem.camera(1.5, true).width, stem.camera(1.5).width);
});

test("a single wide beat leaves a mostly square story beside the words", () => {
  const stem = new Stem(story([2, 10, 10]));
  assert.ok(stem.storyAspect > 0.9 && stem.storyAspect < 1.25);
});

test("the wide stage of a long 3D body shows both of its ends", () => {
  const doc = story([2, 2, 2]);
  const stem = new Stem({ ...doc, view: { mode: "3d" }, nodes: { bar: { type: "box", size: [60, "h", 2] } } } as StemDoc, { calm: true });
  const aspect = stem.storyAspect;
  assert.ok(aspect > 2, `${aspect}`);
  const cam = stem.camera(aspect, true);
  for (const x of [-30, 30]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const [px, py] = project(cam, x, y, z);
    assert.ok(px > 0.01 && px < 0.99 && py > 0.01 && py < 0.99, `${x} ${y} ${z}: ${px} ${py}`);
  }
  assert.ok(Math.abs(cam.dist / stem.camera().dist - 1) < 0.01);
});
