import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { check } from "@sulur/stemblocks/node";
import { rootsOf } from "../src/files.ts";
import { brief, PIECES, pieceText, whole } from "../src/pieces.ts";
import { piecesFor, planGaps, skeleton, stage, unwritten, type Plan } from "../src/plan.ts";
import { Pool } from "../src/pool.ts";
import { createServer } from "../src/server.ts";

const plan: Plan = {
  title: "How a parachute sets the speed of a fall", reader: "first-year students who know Newton's laws", wrong: "They think that a jumper gets faster and faster until the ground",
  controls: [{ name: "A", label: "Canopy area", value: 20, min: 5, max: 40, step: 1, unit: "m^2" }],
  parts: [{ name: "drag", type: "arrow", is: "air drag" }, { name: "weight", type: "arrow", is: "the weight" }, { name: "canopy", type: "lathe", is: "the canopy" }],
  ideas: [
    { id: "grow", idea: "Drag grows until it equals the weight.", because: "Each bit of speed pushes more air aside, so less force is left.", part: "drag", does: "grows upwards", from: "no arrow", to: "as long as the weight" },
    { id: "area", idea: "A larger canopy gives a slower fall.", because: "It pushes more air aside at the same speed, so {D} balances earlier.", part: "canopy", does: "gets wider", from: "a small one", to: "a large one" },
  ],
  asks: [{ ask: "the steady speed", by: "grow" }, { ask: "a slider for the area", by: "A" }],
};
const gaps = (p: Partial<Plan>) => planGaps({ ...plan, ...p }).join("\n");

test("every ready piece compiles, holds and stays short", () => {
  for (const id of Object.keys(PIECES)) {
    const r = check(whole(id));
    assert.equal(r.ok, true, `${id}: ${r.issues.map((i) => i.message).join("; ")}`);
    assert.ok(r.laws.length, `${id} tests no law`);
    // A change over time cannot be seen before play. Nothing else may be wrong
    assert.deepEqual(r.issues.filter((i) => !i.message.startsWith("Before play is pressed")).map((i) => `${id} ${i.path}: ${i.message}`), []);
    assert.deepEqual(JSON.parse(`{${brief(PIECES[id].part)}}`), JSON.parse(JSON.stringify(PIECES[id].part)), id);
    assert.ok(pieceText(id).length < 1900 && pieceText(id).split("\n").length <= 32, `${id} is long`);
  }
});

test("a plan says what it lacks, and a whole one lacks nothing", () => {
  assert.equal(gaps({}), "");
  assert.match(gaps({ ideas: [{ ...plan.ideas[0], part: "chute" }, plan.ideas[1]] }), /nothing shows it\. There is no part "chute"/);
  assert.match(gaps({ ideas: [{ ...plan.ideas[0], to: "No arrow!" }, plan.ideas[1]] }), /nothing to see/);
  assert.match(gaps({ ideas: [{ ...plan.ideas[0], does: "is shown" }, plan.ideas[1]] }), /nothing that a part does/);
  assert.match(gaps({ ideas: [{ ...plan.ideas[0], because: "Because of drag" }, plan.ideas[1]] }), /gives no reason/);
  assert.match(gaps({ asks: [{ ask: "the time to land", by: "land" }] }), /nothing answers "the time to land"/);
  assert.match(gaps({ parts: [...plan.parts, { name: "x", type: "arow", is: "x" }] }), /Close to it: arrow/);
  assert.match(gaps({ controls: [{ name: "A", label: "Area", value: 50, min: 5, max: 40 }] }), /outside 5 to 40/);
});

test("the pieces that fit a plan come from its words, in any field", () => {
  const of = (title: string, idea: Partial<Plan["ideas"][0]>) => piecesFor({ title, parts: [], asks: [], ideas: [{ ...plan.ideas[0], idea: "", because: "", does: "", from: "", to: "", ...idea }] });
  assert.equal(piecesFor(plan)[0], "forces-on-a-body");
  assert.equal(of("How heat leaves a wall", { idea: "The temperature profile across the wall is symmetric", does: "bends down at both sides" })[0], "profile-across");
  assert.equal(of("How a drug leaves the body", { idea: "The amount inside settles when outflow equals inflow", because: "The balance of what goes in and out" })[0], "flow-through-a-region");
  assert.equal(of("How two tones make a beat", { idea: "The sum of two waves swells", because: "The parts add up by superposition" })[0], "sum-with-its-parts");
  assert.equal(of("How a radar scans the sky", { idea: "A sweep leaves a trace", does: "turns and leaves a surface behind" })[0], "swept-shape");
  assert.deepEqual(of("Why leaves are green", { idea: "Green light is reflected" }), []);
});

test("the skeleton holds only its plan, and names the stages one after the other", () => {
  const doc = skeleton(plan);
  assert.equal(check(doc).ok, true, JSON.stringify(check(doc).issues));
  assert.deepEqual([doc.id, Object.keys(doc.params!), doc.story!.map((b) => b.id), doc.learn!.map((l) => l.beat)], ["how-a-parachute-sets-the-speed-of-a-fall", ["A"], ["look", "grow", "area", "rule"], ["grow", "area"]]);
  assert.deepEqual(doc.nodes, {});
  assert.ok(unwritten(doc).some((x) => x.path === "story.rule.say"));
  assert.match(stage(doc)!, /the model/);
  const model = { ...doc, checks: [{ about: "a", expr: "A", equals: "A" }] };
  assert.match(stage(model)!, /the scene[\s\S]*"grow"/);
  const scene = { ...model, nodes: { b: { type: "sphere", r: 1 } } } as typeof doc;
  assert.match(stage(scene)!, /"beat": "grow"[\s\S]*1 more/);
  const told = { ...scene, story: scene.story!.map((b) => (b.id === "grow" || b.id === "area" ? { ...b, say: "Look." } : b)) };
  assert.match(stage(told)!, /story\.look\.title/);
  assert.equal(stage({ ...doc, about: "A", story: [], learn: [] }), undefined);
});

const top = mkdtempSync(join(tmpdir(), "stem-plan-"));
const pool = new Pool({ seconds: 20 });
const client = new Client({ name: "test", version: "1" });
before(async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([createServer({ roots: rootsOf([top], top), pool, write: true }).connect(a), client.connect(b)]);
});
after(async () => { await client.close(); await pool.close(); rmSync(top, { recursive: true, force: true }); });
const call = async (name: string, args: object) => {
  const r = await client.callTool({ name, arguments: args as Record<string, unknown> }) as unknown as { isError?: boolean; content: { text?: string }[] };
  return { bad: !!r.isError, text: r.content.map((c) => c.text ?? "").join("\n") };
};

test("from the plan to the file, with each answer naming the next stage", async () => {
  assert.match((await call("stem_plan", { title: "x" })).text, /lacks "reader"/);
  const first = await call("stem_plan", { ...plan, asks: [{ ask: "the steady speed", by: "vt" }] });
  const name = /plan-\w+/.exec(first.text)![0];
  assert.match(first.text, /NOT WHOLE[\s\S]*PIECE "forces-on-a-body"[\s\S]*lathe: /);
  assert.ok((await call("stem_scaffold", { plan: name, save_to: "b.json" })).bad, "a plan with gaps makes no file");
  const again = await call("stem_plan", { plan: name, asks: plan.asks });
  assert.match(again.text, /is whole/);
  assert.ok(again.text.length < 1000, "a repair does not send the fields again");
  assert.match((await call("stem_guide", { topics: ["lathe"] })).text, /already shown/);
  assert.match((await call("stem_scaffold", { plan: name, save_to: "b.json" })).text, /NEXT, the model/);
  assert.equal(JSON.parse(readFileSync(join(top, "b.json"), "utf8")).title, plan.title);
  const held = await call("stem_patch", { path: "b.json", save_to: "b.json", patch: { vars: { D: { expr: "2*A", unit: "m^2", label: "Twice" } }, checks: [{ about: "Twice the area", expr: "D/A", equals: "2" }] } });
  assert.match(held.text, /NEXT, the scene/);
  assert.doesNotMatch(held.text, /NOT FINISHED/);
  const drawn = await call("stem_patch", { path: "b.json", save_to: "b.json", patch: { nodes: { c: { type: "box", size: ["sqrt(A)", 1, 1], about: "Canopy" } } } });
  assert.match(drawn.text, /not seen this change yet[\s\S]*one idea at a time/);
  assert.ok((await call("stem_scaffold", { plan: name, archetype: "graph" })).bad);
  assert.match((await call("stem_guide", { topics: ["pieces", "pieces.event-and-end"] })).text, /Ready pieces[\s\S]*PIECE "event-and-end"/);
});
