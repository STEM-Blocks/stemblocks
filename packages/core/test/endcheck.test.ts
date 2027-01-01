import assert from "node:assert/strict";
import { test } from "node:test";
import { compileBlock, type Block } from "../src/block.ts";
import { endIssues } from "../src/endcheck.ts";

const fall = (o: { time?: unknown; show?: string; y?: string; readout?: string }) => endIssues(compileBlock({
  stem: 1, id: "fall", title: "A fall", about: "A ball falls.",
  params: { h: { label: "Height", value: 20, min: 5, max: 40, unit: "m" } },
  vars: { y: o.y ?? "h - 4.9*t^2", v: "9.8*t", step: "floor(t/2)" }, time: { duration: o.time ?? 4 },
  nodes: { ball: { type: "sphere", r: 0.5, at: [0, "y", "step"], ...(o.show && { show: o.show }) } },
  readouts: [o.readout ?? "v"],
} as never) as Block);

test("a body that is gone while the values go on asks for the end of the run", () => {
  const [issue, ...more] = fall({ show: "y >= 0" });
  assert.equal(more.length, 0);
  assert.equal(issue.path, "nodes.ball.show");
  assert.match(issue.message, /about 2(\.1)? s.*goes on to 4 s/);
  assert.match(issue.hint!, /duration/);
});

test("a run that ends there, a held state, values at rest and a phase that is over are fine", () => {
  assert.deepEqual(fall({ show: "y >= 0", time: "sqrt(h/4.9)" }), []);
  assert.deepEqual(fall({}), []);
  assert.deepEqual(fall({ show: "y > 0", y: "max(0, h - 4.9*t^2)" }), []);
  assert.deepEqual(fall({ show: "y >= 0", readout: "h" }), []);
  assert.deepEqual(fall({ show: "step < 1" }), []);
  assert.deepEqual(fall({ show: "t < 2" }), []);
});
