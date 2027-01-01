import assert from "node:assert/strict";
import { test } from "node:test";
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
  assert.ok(aspect > 4);
  stem.goto("step0");
  assert.equal(stem.storyAspect, aspect);
  assert.ok(stem.camera(aspect, true).width / aspect >= 10);
  stem.goto("step2");
  assert.equal(stem.storyAspect, aspect);
  const wide = stem.camera(aspect, true);
  assert.ok(wide.width >= 10 && wide.width < 12);
  assert.ok(stem.camera(aspect).width > wide.width * 2);
  stem.fit(390);
  assert.equal(stem.camera(1.5, true).width, stem.camera(1.5).width);
});

test("a single wide beat leaves a mostly square story beside the words", () => {
  const stem = new Stem(story([2, 10, 10]));
  assert.ok(stem.storyAspect > 0.9 && stem.storyAspect < 1.2);
});
