import assert from "node:assert/strict";
import { test } from "node:test";
import { project } from "../src/camera.ts";
import { clampLabel, gesture, mountStage, settle, uniqueHandles } from "../src/stage.ts";
import { boxOf } from "../src/dodge.ts";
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

test("clampLabel keeps rendered DOM label boxes strictly inside the viewport and comparison halves", () => {
  const [cx, cy] = clampLabel("left", 50, 100, 110, 18, 700, 400, {}, "vacuumPath#1");
  const b = boxOf("left", 50 + cx, 100 + cy, 110, 18, [0, 0, 0, 0]);
  assert.ok(b[0] >= 4 && b[2] <= 696, `left-edge label clipped: ${b}`);
  // Side-by-side comparison keeps left half inside [4, 346] and right half inside [354, 696]
  const cam = { offset: [-0.25, 0, 0.5] as [number, number, number], across: true };
  const [lx] = clampLabel("right", 330, 150, 60, 18, 700, 400, cam, "axes#1n0");
  const lb = boxOf("right", 330 + lx, 150, 60, 18, [0, 0, 0, 0]);
  assert.ok(lb[2] <= 346, `left-half label bled into right half: ${lb}`);
  const [rx] = clampLabel("left", 370, 150, 60, 18, 700, 400, cam, "pin:axes#1");
  const rb = boxOf("left", 370 + rx, 150, 60, 18, [0, 0, 0, 0]);
  assert.ok(rb[0] >= 354, `right-half label bled into left half: ${rb}`);
});

test("mountStage renders labels immediately on Frame 0 even while whole-run places are still pending", async () => {
  const g = globalThis as Record<string, unknown>;
  const saved = {
    document: g.document, getComputedStyle: g.getComputedStyle, ResizeObserver: g.ResizeObserver,
    IntersectionObserver: g.IntersectionObserver, MutationObserver: g.MutationObserver, matchMedia: g.matchMedia,
    cancelAnimationFrame: g.cancelAnimationFrame,
  };
  const makeEl = (tag: string) => {
    const styleMap = new Map<string, string>();
    const style = new Proxy({
      setProperty: (k: string, v: string) => styleMap.set(k, v),
      getPropertyValue: (k: string) => styleMap.get(k) ?? "",
      removeProperty: (k: string) => styleMap.delete(k),
    } as Record<string, unknown>, {
      get: (t, k: string) => (k in t ? t[k] : styleMap.get(k) ?? ""),
      set: (t, k: string, v: string) => (styleMap.set(k, String(v)), true),
    });
    const el: Record<string, unknown> = {
      tagName: tag.toUpperCase(),
      dataset: {} as Record<string, string>,
      style,
      children: [] as unknown[],
      clientWidth: 720,
      clientHeight: 450,
      offsetWidth: 60,
      offsetHeight: 18,
      innerHTML: "",
      parentElement: null,
      append(...nodes: unknown[]) {
        for (const n of nodes) (this.children as unknown[]).push(n);
      },
      appendChild<T>(n: T): T {
        (this.children as unknown[]).push(n);
        return n;
      },
      after() {},
      remove() {},
      replaceChildren() { (this.children as unknown[]).length = 0; },
      setAttribute() {},
      removeAttribute() {},
      addEventListener() {},
      removeEventListener() {},
      closest() { return null; },
      getContext() { return null; },
    };
    return el;
  };
  let onResize: (() => void) | undefined;
  let onIntersect: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
  g.document = {
    createElement: (tag: string) => makeEl(tag),
    createElementNS: (_ns: string, tag: string) => makeEl(tag),
    createTextNode: (data: string) => ({ data }),
    documentElement: makeEl("html"),
    body: makeEl("body"),
  };
  g.getComputedStyle = () => ({ color: "rgb(20, 20, 20)", getPropertyValue: () => "" });
  g.ResizeObserver = class { constructor(cb: () => void) { onResize = cb; } observe() {} disconnect() {} };
  g.IntersectionObserver = class { constructor(cb: (e: { isIntersecting: boolean }[]) => void) { onIntersect = cb; } observe() {} disconnect() {} };
  g.MutationObserver = class { observe() {} disconnect() {} };
  g.matchMedia = () => ({ addEventListener() {}, removeEventListener() {} });
  g.cancelAnimationFrame = () => {};

  try {
    const stem = new Stem({
      stem: 1, id: "frame0", title: "Frame 0", about: "Animated block with 3D labels.",
      time: { duration: 5, autoplay: false },
      view: { mode: "3d" },
      nodes: {
        beam: { type: "box", at: [0, "0.2*sin(t)", 0], size: [2, 0.2, 0.2], label: "beam" },
        span: { type: "dimension", from: [-1, -0.5, 0], to: [1, -0.5, 0], label: "L = 2 m" },
      },
    } as unknown as StemDoc, { calm: true });
    const host = makeEl("div");
    const off = mountStage(stem, host as unknown as HTMLElement);
    // Let vector painter (svg.ts) dynamic import resolve
    await new Promise((r) => setTimeout(r, 30));
    onIntersect?.([{ isIntersecting: true }]);
    onResize?.();
    const layer = (host.children as Record<string, unknown>[]).find((c) => (c.dataset as Record<string, string>).slot === "stem-labels")!;
    const labels = (layer.children as Record<string, unknown>[]).filter((c) => (c.dataset as Record<string, string>).slot === "stem-label");
    assert.equal(stem.nameless, true, "places lookAhead has not settled yet on Frame 0");
    assert.ok(labels.length >= 2, `expected at least 2 labels on Frame 0, got ${labels.length}`);
    for (const el of labels) {
      assert.equal((el.style as Record<string, string>).opacity, "1", `label ${(el.dataset as Record<string, string>).node} was hidden on Frame 0`);
    }
    off();
  } finally {
    Object.assign(g, saved);
  }
});
