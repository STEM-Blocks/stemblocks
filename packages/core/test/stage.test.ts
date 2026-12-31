import assert from "node:assert/strict";
import { test } from "node:test";
import { project } from "../src/camera.ts";
import { gesture, settle, uniqueHandles } from "../src/stage.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

test("a vertical touch pan belongs to the page before pointercancel arrives", () => {
  assert.equal(gesture(1, -3, true), "wait");
  assert.equal(gesture(2, 100, true), "scroll");
  assert.equal(gesture(0, -100, true), "scroll");
  assert.equal(gesture(12, -3, true), "drag");
  // A handle or mouse can still move a part along the vertical axis.
  assert.equal(gesture(0, -100, false), "drag");
});

test("a new theme ends the fades of colour, and leaves what moves", () => {
  const ended: string[] = [];
  const all = ["color", "background-color", "box-shadow", "height", "translate", undefined].map((transitionProperty) => ({ transitionProperty, finish: () => ended.push(transitionProperty ?? "an animation") }));
  settle({ getAnimations: () => all as unknown as Animation[] });
  assert.deepEqual(ended, ["color", "background-color", "box-shadow"]);
  // An old browser, or a page of a test, has no animations to ask for
  settle({} as Element);
});

const crate = (): Stem => new Stem({
  stem: 1, id: "crate", title: "Crate", about: "A crate that can grow.",
  params: { a: { label: "Size", value: 1, min: 1, max: 9, step: 1, unit: "m" } },
  view: { modes: ["2d", "3d"] },
  nodes: { crate: { type: "box", size: ["a", "a", "a"] } },
} as unknown as StemDoc, { calm: true });

test("a slid picture follows the hand exactly, in 3D and in 2D", () => {
  for (const mode of ["3d", "2d"] as const) {
    const stem = crate();
    stem.look(mode, 0);
    const middle = stem.settled().center;
    stem.pan(0.2, -0.1);
    const [x, y] = project(stem.settled(), ...middle);
    assert.ok(Math.abs(x - 0.7) < 1e-6 && Math.abs(y - 0.4) < 1e-6, `${mode}: ${x}, ${y}`);
    assert.equal(stem.snap.turned, true);
    stem.look(mode, 0);
    assert.deepEqual(stem.settled().center, middle);
    assert.equal(stem.snap.turned, false);
  }
});

test("a slid picture is never lost, and keeps its place when a setting moves the camera back", () => {
  const stem = crate();
  const width = stem.settled().width;
  const middle = stem.settled().center;
  for (let i = 0; i < 50; i++) stem.pan(0.5, 0);
  const from = (at: readonly number[]): number => Math.hypot(...stem.settled().center.map((v, i) => v - at[i]));
  const far = from(middle);
  assert.ok(far > 0.5 * width && far < 1.5 * width, `${far} of ${width}`);
  stem.set({ a: 9 });
  assert.ok(stem.settled().width > width * 2, "the camera steps back");
  // The middle of the larger crate, as a reader sees it who has not slid anything
  const other = crate();
  other.set({ a: 9 });
  assert.ok(Math.abs(from(other.settled().center) - far) < 1e-6, `${from(other.settled().center)} is not ${far}`);
});

test("overlapping handles of the same parameter collapse to one, while distinct or distant handles stay", () => {
  const kept = uniqueHandles([
    { node: "wave", param: "xq", x: 200, y: 150 },
    { node: "sum", param: "xq", x: 203, y: 155 },
    { node: "far", param: "xq", x: 260, y: 150 },
    { node: "other", param: "y", x: 200, y: 150 },
  ]);
  assert.deepEqual(kept.map((h) => h.node), ["wave", "far", "other"]);
});
