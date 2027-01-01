/** A whole block from a model, a scene and a short lesson. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { check, ends, lessonGaps, mend, relearned, written } from "../src/node.ts";
import { Stem, type StemDoc } from "../src/index.ts";

const skill = readFileSync(new URL("../../../skills/stemblocks/SKILL.md", import.meta.url), "utf8");
const example = () => JSON.parse(/```json\n([\s\S]*?)```/.exec(skill)![1]) as Record<string, any>;
const beat = (d: StemDoc, id: string) => d.story!.find((b) => b.id === id)!;

test("the example of the skill is a whole lesson without any fault", () => {
  const { doc, notes } = written(example());
  const r = check(doc);
  assert.deepEqual([notes, r.ok, r.issues, lessonGaps(doc)], [[], true, [], []]);
  assert.equal(doc.story!.length, 5);
});

test("every beat sets every control, and the answer waits behind the question", () => {
  const { doc } = written(example());
  for (const b of doc.story!) assert.deepEqual(Object.keys(b.set!).sort(), ["beat", "d", "h0"], b.id);
  const [, first, second] = doc.story!;
  assert.deepEqual([first.ask!.set!.beat, first.set!.beat, second.set!.beat], [0, 1, 2]);
  assert.deepEqual(first.focus, ["water", "quarter"]);
  assert.match(first.say as string, /The level is now \{h\}\. The full tank pushes hard/);
  assert.equal(first.ask!.options!.filter((o) => o.right).length, 1);
  const c = beat(doc, "compare");
  assert.deepEqual([c.set!.d, c.pin!.set, c.focus], [0.08, { d: 0.04 }, undefined]);
  assert.match(beat(doc, "rule").say as string, /\$h_0\$ is the first level and \$g\$ is gravity\. Widen/);
  // Out of sight while the question waits, there after it, and there outside the story
  const s = new Stem(doc, { calm: true });
  const there = () => s.items().some((i) => i.node === "quarter" && !(i.t === "label" && i.alpha < 0.05));
  s.goto(null);
  assert.equal(there(), true);
  s.goto(first.id);
  assert.equal(there(), false);
  s.answer("skipped");
  assert.equal(there(), true);
  assert.ok(ends(s, 120).picture.width > 300);
});

test("a part that has its own `show` keeps it, and a name that is taken is not taken again", () => {
  const e = example();
  e.nodes.quarter.show = "t > 1";
  e.params.beat = { label: "Beat", value: 1, min: 0, max: 2 };
  const { doc } = written(e);
  assert.equal(doc.nodes.quarter.show, "beat_now >= 1 ? (t > 1) : 0");
  assert.equal(doc.story![0].set!.beat, 1);
});

test("a change of the lesson writes only its own beats anew", () => {
  const e = example();
  const { doc } = written(e);
  (doc.story![2] as { say: string }).say = "Mine.";
  const now = structuredClone(e.lesson);
  now.ideas[0].say = "Look here.";
  const next = relearned(doc, e.lesson, now);
  assert.match(next.story![1].say as string, /^Look here\./);
  assert.equal(next.story![2].say, "Mine.");
  assert.deepEqual([next.story!.map((b) => b.id), next.nodes, next.params, next.learn], [doc.story!.map((b) => b.id), doc.nodes, doc.params, doc.learn]);
});

test("slips are taken, not refused", () => {
  const e = example();
  const { title: _, params, ...rest } = e;
  rest.lesson.predict.wrong = ["Half"];
  rest.lesson.compare.set = { set: { d: 0.08 } };
  const { doc, notes } = written({ ...rest, parameters: JSON.stringify(params), notes: "for me", asks: ["x"] });
  assert.equal(doc.title, "After half of the time a quarter is left");
  assert.match(notes.join(), /^title: /);
  assert.ok(!("notes" in doc) && !("parameters" in doc) && doc.params!.h0);
  assert.equal(beat(doc, "compare").set!.d, 0.08);
  assert.throws(() => written({ ...rest, nodes: "{ a" }), /"nodes" is a text that is not JSON/);
});

test("lists come in any shape, the view frames itself, and counted things are whole", () => {
  const e = example();
  e.readouts = { h: "The level", v: { digits: 2 } };
  e.view = { mode: "2d", width: 3, center: [0, 1] };
  e.vars.full = { expr: "4*floor(3*h/h0)/2", label: "Full sixths" };
  e.lesson.look.say = "{full} sixths are full.";
  e.lesson.rule.symbols = { rho: "the density", "$h_0$": "the first level" };
  e.lesson.ideas[0].idea = "After half of the time only a quarter of the water in it is left and the jet is slow";
  const { doc, notes } = mend(written(e).doc);
  assert.deepEqual(doc.view, { mode: "2d" });
  assert.deepEqual(doc.readouts!.slice(0, 2), ["h", { expr: "v", digits: 2 }]);
  assert.match(doc.story![0].say as string, /^\{full:0\} sixths/);
  assert.match(notes.join(), /\{full\}: whole numbers/);
  assert.match(beat(doc, "rule").say as string, /\$\\rho\$ is the density and \$h_0\$ is the first level/);
  assert.equal(doc.story![1].title, "After half of the time only a quarter of the water in it is left and the jet is slow".split(" and ")[0]);
});

test("a scene without any colour gets one for the parts of each idea", () => {
  const e = example();
  for (const n of Object.values(e.nodes) as Record<string, unknown>[]) for (const k of ["tone", "color", "material"]) delete n[k];
  const grey = mend(written(e).doc);
  assert.ok(grey.report.ok);
  assert.ok(Object.values(grey.doc.nodes).some((n) => n.tone === "accent"));
  e.nodes.tank.tone = "muted";
  assert.equal(written(e).doc.nodes.water.tone, undefined);
});

test("what has one clear repair is repaired and told, and nothing else", () => {
  const e = example();
  e.nodes.water.note = "mine";
  e.lesson.look.say = "The [tank](tankk) is full, and [this](nothing_like_it) too.";
  e.lesson.ideas[0].show = ["level", "T", "no_such_thing"];
  e.readouts = [{ id: "h", expr: "h" }, "v"];
  e.checks.push({ about: "It starts full", expr: "h", equals: "h0", with: { t: 0 } });
  const { doc, notes, report } = mend(written(e).doc);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const said = notes.join("\n");
  for (const part of [/nodes\.water\.note/, /"tankk" goes to "tank"/, /"nothing_like_it" is plain words/, /readouts: "T" added/, /"no_such_thing" taken out/, /checks\.1: the moment/]) assert.match(said, part);
  assert.match(doc.story![0].say as string, /^The \[tank\]\(tank\) is full, and this too\.$/);
  // `t` where a pure number is meant, and a word for a unit
  const time = example();
  time.params.one = { value: 1, unit: "m", hidden: true };
  Object.assign(time.vars, { way: { expr: "one*2*t^2", label: "Way", unit: "m" }, n: { expr: "floor(3*h/h0)", label: "Parts", unit: "parts" } });
  const good = mend(written(time).doc);
  assert.equal(good.report.ok, true, JSON.stringify(good.report.issues));
  const { way, n } = good.doc.vars as Record<string, { expr: string; unit?: string }>;
  assert.deepEqual([way.expr, n.unit], ["one*2*(t/t_unit)^2", undefined]);
  // A test that stands in the story goes to its idea
  const lost = written(example()).doc;
  const was = lost.learn![0].holds;
  delete lost.learn![0].holds;
  (lost.story![1] as unknown as Record<string, unknown>).holds = was;
  assert.equal(mend(lost).doc.learn![0].holds, was);
  // Physics is told and stays
  const wrong = example();
  wrong.states.h.rate = "-2*(d/D)^2*v";
  const after = mend(written(wrong).doc);
  assert.equal(after.report.ok, false);
  assert.equal(after.doc.states!.h.rate, "-2*(d/D)^2*v");
});
