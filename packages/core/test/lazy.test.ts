import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Sim } from "../src/model.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc = JSON.parse(readFileSync(new URL("../../../blocks/json/slider-crank.json", import.meta.url), "utf8")) as StemDoc;
const seen = (s: Stem) => JSON.stringify([s.snap, s.t, s.pose, s.camera(), [...s.env], s.items()]);

test("a lazy block waits with the model and the camera until somebody looks", () => {
  const s = new Stem(doc, { lazy: true });
  assert.equal(s.id, "slider-crank");
  assert.ok(s.duration > 0);
  s.seek(0.1);
  s.select("rod");
  s.cite();
  assert.equal(s.started, false);
  assert.ok(Number.isFinite(s.sim.get("x")));
  assert.equal(s.started, false);
  assert.ok(s.pose.width > 0);
  assert.equal(s.started, true);
});

const ways: Record<string, (s: Stem) => unknown> = {
  nothing: () => {},
  "a moment": (s) => s.seek(0.1),
  settings: (s) => s.set({ l: 0.24 }),
  "another view": (s) => s.look("2d"),
  "taken apart": (s) => s.explode(1),
  "a beat": (s) => s.goto(doc.story![2].id),
  "a link": (s) => s.go("stem:slider-crank?t=0.2&l=0.2&view=2d&sel=rod"),
  "an edit": (s) => s.patch({ params: { l: { value: 0.22 } } }),
};
for (const [name, act] of Object.entries(ways)) test(`a lazy block shows the same after ${name}`, () => {
  const [a, b] = [new Stem(doc), new Stem(doc, { lazy: true })];
  act(a);
  act(b);
  for (const s of [a, b]) s.sim.at(s.t);
  assert.equal(seen(b), seen(a));
});
const warm = (s: Stem) => new Promise<void>((done) => void s.warm(done));
test("a block that starts bit by bit is the same as one that starts at once", async () => {
  for (const px of [900, 360]) {
    const [a, b] = [new Stem(doc), new Stem(doc, { lazy: true })];
    a.fit(px);
    b.expect(px);
    let there = false;
    const ready = warm(b).then(() => (there = true));
    assert.equal(b.started, false);
    await ready;
    assert.ok(there && b.started);
    b.fit(px);
    await Promise.resolve();
    for (const s of [a, b]) s.sim.at(s.t);
    assert.equal(seen(b), seen(a));
  }
});
test("whoever cannot wait gets the value, and whoever leaves is not called", async () => {
  const s = new Stem(doc, { lazy: true });
  let calls = 0;
  const forget = s.warm(() => calls++);
  const ready = warm(s);
  // A step or two are done, or none
  await new Promise((f) => setTimeout(f, 1));
  assert.ok(Number.isFinite(s.sim.get("x")));
  assert.equal(s.started, false);
  assert.ok(s.pose.width > 0);
  assert.equal(s.started, true);
  forget();
  await ready;
  assert.equal(calls, 0);
  s.warm(() => calls++);
  assert.equal(calls, 1);
});
test("settings that change while a block starts are the ones it shows", async () => {
  const [a, b] = [new Stem(doc), new Stem(doc, { lazy: true })];
  const ready = warm(b);
  await new Promise((f) => setTimeout(f, 1));
  for (const s of [a, b]) s.set({ l: 0.24 });
  await ready;
  for (const s of [a, b]) s.sim.at(s.t);
  assert.equal(seen(b), seen(a));
});
test("the text about a block does not start it, with numbers of the model or without", () => {
  for (const id of ["slider-crank", "faraday-lenz-induction", "water-polarity"]) {
    const d = JSON.parse(readFileSync(new URL(`../../../blocks/json/${id}.json`, import.meta.url), "utf8")) as StemDoc;
    const [a, b] = [new Stem(d), new Stem(d, { lazy: true })];
    assert.equal(b.about, a.about, id);
    assert.equal(b.started, false, id);
  }
});
test("places that a layout gives are found bit by bit, also when somebody asks for them in between", async () => {
  const d = JSON.parse(readFileSync(new URL("../../../blocks/json/water-polarity.json", import.meta.url), "utf8")) as StemDoc;
  const at = (s: Stem) => (s.sim.at(s.t), JSON.stringify([s.pose, s.camera(), [...s.block.scene.arranger!.slots].map(([id, k]) => [id, s.env[k], s.env[k + 1]])]));
  const plain = at(new Stem(d));
  const b = new Stem(d, { lazy: true });
  await warm(b);
  assert.equal(at(b), plain);
  const c = new Stem(d, { lazy: true });
  assert.ok(c.block.scene.arranger);
  const steps = c.block.scene.arranger!.prepare(new Sim(c.block.program, 2).at(0), false);
  for (let k = 0; k < 7; k++) assert.equal(steps.next().done, false);
  assert.equal(at(c), plain);
  while (!steps.next().done);
  assert.equal(at(c), plain);
});
