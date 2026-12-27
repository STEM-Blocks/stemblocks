import assert from "node:assert/strict";
import { test } from "node:test";
import { check, checkForm } from "../src/check.ts";
import { applyPatch } from "../src/patch.ts";
import { moreErrors, suggestFixes } from "../src/repair.ts";
import type { StemDoc } from "../src/types.ts";

const base: StemDoc = {
  stem: 1,
  id: "fall",
  title: "A ball falls",
  about: "A ball falls under gravity.",
  params: {
    g: { value: 9.81, min: 1, max: 20, unit: "m/s^2" },
    h: { value: 5, unit: "m", hidden: true },
  },
  states: {
    y: { init: "h", rate: "v", unit: "m" },
    v: { init: 0, rate: "-g", unit: "m/s" },
  },
  time: { duration: 1 },
  checks: [{ about: "energy is kept", expr: "g*y + v^2/2", equals: "g*h", tol: 0.001 }],
  nodes: {
    ball: { type: "sphere", r: 0.3, at: [0, "y", 0], about: "The ball" },
  },
};

test("suggestFixes returns no suggestions for a valid document", () => {
  const issues = checkForm(base);
  assert.deepEqual(suggestFixes(base, issues), []);
  assert.deepEqual(moreErrors(base, issues), []);
});

test("suggestFixes suggests renaming a close field typo and changing node type typo", () => {
  const wrongType = {
    ...base,
    nodes: {
      ball: { type: "bax", size: [1, 1, 1], at: [0, "y", 0], about: "The box" },
    },
  } as unknown as StemDoc;
  const typeFix = suggestFixes(wrongType, checkForm(wrongType)).find((f) => f.path === "nodes.ball.type");
  assert.ok(typeFix, "expected a fix for nodes.ball.type");
  assert.deepEqual(typeFix.patch, { nodes: { ball: { type: "box" } } });
  assert.equal(check(applyPatch(wrongType, typeFix.patch)).ok, true);

  const wrongField = {
    ...base,
    nodes: {
      ball: { type: "box", sise: [1, 1, 1], at: [0, "y", 0], about: "The box" },
    },
  } as unknown as StemDoc;
  const fieldFix = suggestFixes(wrongField, checkForm(wrongField)).find((f) => f.path === "nodes.ball.sise");
  assert.ok(fieldFix, "expected a fix for nodes.ball.sise");
  assert.deepEqual(fieldFix.patch, { nodes: { ball: { sise: null, size: [1, 1, 1] } } });
  assert.equal(check(applyPatch(wrongField, fieldFix.patch)).ok, true);
});

test("suggestFixes rewrites formula aliases (** -> ^, log -> ln) and close identifier typos", () => {
  const powDoc = {
    ...base,
    vars: { ke: "0.5 * v ** 2" },
  } as unknown as StemDoc;
  const powFixes = suggestFixes(powDoc, checkForm(powDoc));
  const powFix = powFixes.find((f) => f.path === "vars.ke");
  assert.ok(powFix);
  assert.deepEqual(powFix.patch, { vars: { ke: "0.5 * v ^ 2" } });
  assert.equal(check(applyPatch(powDoc, powFix.patch)).ok, true);

  const logDoc = {
    ...base,
    vars: { a: "log(1 + (y / h)^2)" },
  } as unknown as StemDoc;
  const logFixes = suggestFixes(logDoc, checkForm(logDoc));
  const logFix = logFixes.find((f) => f.path === "vars.a");
  assert.ok(logFix);
  assert.deepEqual(logFix.patch, { vars: { a: "ln(1 + (y / h)^2)" } });
  assert.equal(check(applyPatch(logDoc, logFix.patch)).ok, true);

  const typoDoc = {
    ...base,
    states: { ...base.states, v: { init: 0, rate: "-gg", unit: "m/s" } },
  } as unknown as StemDoc;
  const typoFixes = suggestFixes(typoDoc, checkForm(typoDoc));
  const typoFix = typoFixes.find((f) => f.path === "states.v.rate");
  assert.ok(typoFix);
  assert.deepEqual(typoFix.patch, { states: { v: { rate: "-g" } } });
  assert.equal(check(applyPatch(typoDoc, typoFix.patch)).ok, true);
});

test("suggestFixes suggests adding time.duration when states exist without time", () => {
  const { time: _omit, ...noTime } = base;
  const doc = noTime as unknown as StemDoc;
  const issues = checkForm(doc);
  const fixes = suggestFixes(doc, issues);
  const timeFix = fixes.find((f) => f.path === "time");
  assert.ok(timeFix, "expected time.duration fix");
  assert.deepEqual(timeFix.patch, { time: { duration: 10 } });
  assert.equal(checkForm(applyPatch(doc, timeFix.patch)).filter((i) => i.level === "error").length, 0);
});
