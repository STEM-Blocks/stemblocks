import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "../src/check.ts";
import { light } from "../src/look.ts";
import { sceneView } from "../src/preview.ts";
import { Stem } from "../src/stem.ts";
import { toSvg } from "../src/svg.ts";
import { math } from "../src/text.ts";
import type { StemDoc } from "../src/types.ts";

const base = (more: Partial<StemDoc>): StemDoc => ({
  stem: 1,
  id: "test-scale",
  title: "Scale and size test",
  about: "A minimal model used to verify framing, large fraction labels, real-unit controls, and arrow spacing.",
  checks: [{ about: "Identity holds", expr: "1", equals: "1" }],
  view: { mode: "2d", modes: ["2d"] },
  nodes: {},
  ...more,
});

test("wide and low 2D scenes (including with layout) get a flatter frame", () => {
  const plain = new Stem(base({
    nodes: {
      a: { type: "box", at: [0, 0, 0], size: [6, 0.6, 0.1], tone: "accent" },
      b: { type: "box", at: [0, 1.0, 0], size: [6, 0.6, 0.1], tone: "force" },
    },
  }));
  assert.ok(plain.aspect > 2.4, `expected flatter aspect > 2.4, got ${plain.aspect}`);

  const laid = new Stem(base({
    nodes: {
      row: { type: "group", layout: "row", gap: 0.3 },
      a: { type: "box", in: "row", size: [3, 0.6, 0.1], tone: "accent" },
      b: { type: "box", in: "row", size: [3, 0.6, 0.1], tone: "force" },
    },
  }));
  assert.ok(laid.aspect > 2.4, `expected laid-out row aspect > 2.4, got ${laid.aspect}`);
});

test("fitcheck warns with numbers when a flat scene is mostly empty, and passes when full", () => {
  const sparse = base({
    nodes: {
      bar: { type: "box", at: [2, 2, 0], size: [4, 0.5, 0.1], tone: "accent" },
      note: { type: "label", at: [4.5, 2, 0], side: "right", text: "A very long explanation sentence that holds the frame wide open.", tone: "ink" },
    },
  });
  const bad = check(sparse);
  const w = bad.issues.find((i) => i.message.includes("fill only") && i.hint?.includes("%"));
  assert.ok(w, `expected flat-fill warning with numbers, got: ${JSON.stringify(bad.issues)}`);

  const full = base({
    nodes: {
      a: { type: "box", at: [0, 0, 0], size: [6, 0.8, 0.1], tone: "accent" },
      b: { type: "box", at: [0, 1.1, 0], size: [6, 0.8, 0.1], tone: "force" },
    },
  });
  const ok = check(full);
  assert.ok(!ok.issues.some((i) => i.message.includes("fill only")), `unexpected flat-fill warning: ${JSON.stringify(ok.issues)}`);
});

test("large fraction labels render real fraction bars in SVG, PNG, and HTML, and overlaps are caught", () => {
  const doc = base({
    params: {
      a: { value: 3, min: 1, max: 5, step: 1, unit: "1", label: "First" },
      c: { value: 2, min: 1, max: 5, step: 1, unit: "1", label: "Second" },
      parts: { value: 6, min: 2, max: 12, step: 1, unit: "1", label: "Parts" },
    },
    nodes: {
      bar: { type: "box", at: [0, 0, 0], size: [6, 0.7, 0.1], tone: "accent" },
      sum: { type: "label", at: [0, 1.4, 0], side: "center", size: 2.2, text: "$\\frac{{a}}{{parts}} + \\frac{{c}}{{parts}} = \\frac{{a+c}}{{parts}}$", tone: "ink" },
    },
  });
  const s = new Stem(doc);
  const svg = toSvg(s.items(), s.camera(), { width: 720, theme: light, env: s.env, background: "#ffffff" });
  assert.ok(/<line /.test(svg), "SVG must draw real fraction bars as <line>");
  assert.ok(!svg.includes("3/6"), "SVG must not flatten \\frac into 3/6");

  const pngView = sceneView(s, { width: 720, background: "#ffffff" });
  assert.ok(pngView.words.some((w) => w.node === "sum" && w.box[3] - w.box[1] > 40), "PNG must render tall large fraction");

  const html = math("\\frac{\\text{3}}{\\text{6}} + \\frac{\\text{2}}{\\text{6}} = \\frac{\\text{5}}{\\text{6}}");
  assert.ok(html.includes('data-t="frac"'), "HTML math must render fraction bars");

  const overlapping = base({
    ...doc,
    nodes: {
      ...doc.nodes,
      clash: { type: "label", at: [0, 1.38, 0], side: "center", size: 2.2, text: "$\\frac{{a}}{{parts}} + \\frac{{c}}{{parts}}$", tone: "force" },
    },
  });
  const rep = check(overlapping);
  assert.ok(rep.issues.some((i) => i.message.includes("Words overlap") && i.message.includes("sum") && i.message.includes("clash")), `expected overlap warning, got: ${JSON.stringify(rep.issues)}`);
});

test("sight warns when a control changes readouts but almost nothing in the main scene", () => {
  const norm = base({
    params: { L: { value: 50, min: 10, max: 200, step: 5, unit: "mm", label: "Length" } },
    vars: { area: { expr: "L*L", unit: "mm^2", label: "Area" } },
    readouts: [{ expr: "area", label: "Area", unit: "mm^2" }],
    checks: [{ about: "Root of area is length", expr: "sqrt(area)", equals: "L" }],
    nodes: {
      bar: { type: "box", at: [0.5, 0, 0], size: [1, 0.4, 0.1], tone: "accent" },
    },
  });
  const bad = check(norm);
  const w = bad.issues.find((i) => i.path === "params.L" && i.hint === "draw it in real units on a fixed scale, so that the change is seen");
  assert.ok(w, `expected readout-only control warning, got: ${JSON.stringify(bad.issues)}`);

  const real = base({
    ...norm,
    nodes: {
      bar: { type: "box", at: ["L/2", 0, 0], size: ["L", 20, 1], tone: "accent" },
    },
  });
  const ok = check(real);
  assert.ok(!ok.issues.some((i) => i.hint === "draw it in real units on a fixed scale, so that the change is seen"), `unexpected warning: ${JSON.stringify(ok.issues)}`);
});

test("fitcheck catches repeated arrow profiles running through the tails of the next profile", () => {
  const make = (lenExpr: string) => base({
    nodes: {
      profiles: {
        type: "arrow",
        repeat: { i: 12 },
        let: { col: "floor(i/3)", row: "i - 3*floor(i/3)" },
        at: ["0.25*col", "row*0.3", 0],
        vec: [1, 0, 0],
        len: lenExpr,
        tone: "velocity",
      },
    },
  });
  const bad = check(make("0.38"));
  const w = bad.issues.find((i) => i.path === "nodes.profiles.len" && i.message.includes("run through the tails"));
  assert.ok(w && w.hint?.includes('"len"'), `expected arrow-overlap warning with scale hint, got: ${JSON.stringify(bad.issues)}`);

  const ok = check(make("0.18"));
  assert.ok(!ok.issues.some((i) => i.message.includes("run through the tails")), `unexpected arrow-overlap warning: ${JSON.stringify(ok.issues)}`);
});
