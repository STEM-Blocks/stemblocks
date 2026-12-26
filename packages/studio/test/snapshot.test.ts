import assert from "node:assert/strict";
import { test } from "node:test";
import { compiled } from "../../core/src/block.ts";
import { check, checkBlock } from "../../core/src/check.ts";
import { Stem } from "../../core/src/stem.ts";
import type { StemDoc } from "../src/model/core.ts";
import { picture, reportOf, Snapshot } from "../src/model/snapshot.ts";

const doc: StemDoc = {
  stem: 1, id: "sample", title: "A sample", about: "A dot whose position follows the slider.",
  params: { x: { value: 0, min: -1, max: 1, step: 0.1 } },
  nodes: { dot: { type: "sphere", at: ["x", 0, 0], r: 0.1 } },
};

test("a cloned document reuses a report and frames, but starts a fresh player", () => {
  const cache = new Snapshot();
  const entry = cache.for(structuredClone(doc), true);
  const b = entry.block;
  assert.ok(compiled(b), JSON.stringify(b.issues));
  entry.report = checkBlock(b);
  assert.deepEqual(entry.report, check(doc));
  const first = new Stem(b.doc, { block: b, calm: true });
  first.set({ x: 1 });
  const next = cache.for(structuredClone(doc));
  assert.equal(next.block, b);
  assert.equal(cache.for(structuredClone(doc), true).report, entry.report);
  const second = new Stem(b.doc, { block: b, calm: true });
  assert.equal(second.snap.params.x, 0);
  assert.equal(first.snap.params.x, 1);
});

test("edits, including signed zero and key order, invalidate the snapshot", () => {
  const cache = new Snapshot();
  const first = cache.for(structuredClone(doc));
  const edited = structuredClone(doc);
  edited.params!.x.value = -0;
  assert.notEqual(cache.for(edited), first);
  const a = cache.for({ ...doc, nodes: { ...doc.nodes, other: doc.nodes.dot } });
  assert.notEqual(cache.for({ ...doc, nodes: { other: doc.nodes.dot, ...doc.nodes } }), a);
  const before = cache.for(structuredClone(doc));
  assert.notEqual(cache.for({ ...doc, title: "Changed" }), before);
});

test("a first check cannot inherit diagnostics from an earlier compute", () => {
  const cache = new Snapshot();
  const before = cache.for(structuredClone(doc));
  assert.notEqual(cache.for(structuredClone(doc), true).block, before.block);
});

test("only the same document and shot can reuse the previous PNG", async () => {
  const cache = new Snapshot();
  let calls = 0;
  const draw = async () => ({ mime: "image/png" as const, base64: String(++calls), notes: [] });
  const shot = { t: 2, set: { x: 1 } };
  const first = await picture(cache.for(doc), shot, draw);
  assert.equal(await picture(cache.for(structuredClone(doc)), structuredClone(shot), draw), first);
  await picture(cache.for(doc), { ...shot, marks: true }, draw);
  await picture(cache.for(doc), { ...shot, marks: true, set: { x: 0 } }, draw);
  await picture(cache.for({ ...doc, title: "New title" }), { ...shot, marks: true, set: { x: 0 } }, draw);
  assert.equal(calls, 4);
});

test("an invalid edit replaces a valid report and can be repaired", () => {
  const cache = new Snapshot();
  const good = cache.for(structuredClone(doc), true);
  good.report = checkBlock(good.block);
  const bad = { ...doc, vars: { broken: "missing + 1" } };
  const edited = cache.for(bad, true);
  edited.report = checkBlock(edited.block);
  assert.equal(edited.report.ok, false);
  assert.deepEqual(edited.report, check(bad));
  assert.equal(cache.for(structuredClone(bad), true).report, edited.report);
  const repaired = cache.for(structuredClone(doc), true);
  assert.equal(repaired.report, undefined);
  assert.deepEqual(checkBlock(repaired.block), good.report);
});
test("a document over the work limit gets a report, as from the checker itself", () => {
  const big = { stem: 1, id: "big", title: "Big", about: "Big.", nodes: { a: { type: "sphere", r: 0.1, repeat: { i: 200, j: 200 } } } } as unknown as StemDoc;
  const r = reportOf(new Snapshot(), big);
  assert.equal(r.ok, false);
  assert.deepEqual(r, check(big));
});
