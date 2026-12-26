import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { forOne, isScan, overview, somePages, type Attached } from "../src/ai/attach.ts";
import { planQuestion, readPlan, requestFor } from "../src/ai/plan.ts";
import { categoriesIn, categoriesOf, listed, type Entry } from "../src/catalog.ts";
import { briefOf, CLASS, readClass } from "../src/model/brief.ts";
import { find } from "../src/model/find.ts";
import { readSketch } from "../src/model/sketch.ts";

const dir = new URL("../../../blocks/json/", import.meta.url);
const blocks: Entry[] = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => {
  const d = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
  return { id: f.slice(0, -5), title: String(d.title), topics: d.topics ?? [] };
});
const of = (id: string) => categoriesOf(blocks.find((b) => b.id === id)!);

test("every finished block stands in a category, and the lists name only blocks that exist", () => {
  const ids = blocks.map((b) => b.id);
  assert.deepEqual(listed().filter((id) => !ids.includes(id)), []);
  assert.deepEqual(ids.filter((id) => !listed().includes(id)), []);
  assert.ok(!categoriesIn(blocks).includes("Other"));
});
test("a block can stand in several categories", () => {
  for (const c of ["Mechanics", "Civil and Earth", "Materials"]) assert.ok(of("beam-deflection").includes(c), c);
  assert.ok(of("laminar-pipe-velocity-shear-profile").includes("Life sciences"));
  assert.deepEqual(categoriesOf({ topics: ["structural analysis", "heat transfer"] }), ["Civil and Earth", "Heat and energy"]);
  assert.deepEqual(categoriesOf({ topics: ["knots"] }), ["Other"]);
});
test("a block is found by the Indonesian name of its topic", () => {
  assert.ok(find(blocks, "getaran").length > 4);
  assert.equal(find(blocks, "lentur")[0].id, "beam-deflection");
  assert.ok(find(blocks, "penukar kalor").some((b) => b.id === "heat-exchanger"));
});

const pages = (n: number, size: number) => Array.from({ length: n }, (_, i) => `[Page ${i + 1}]\n${"x".repeat(size)} end${i + 1}`).join("\n\n");
const pdf = (text: string): Attached => ({ id: "f", name: "book.pdf", kind: "pdf", text, pictures: [{ mime: "image/jpeg", base64: "" }] });
test("a list sees the start of every page, and a block gets its own pages whole", () => {
  const long = pdf(pages(200, 2000));
  const [short] = overview([long]);
  assert.ok(short.text!.length < 125_000);
  assert.equal(short.text!.match(/\[Page/g)!.length, 200);
  assert.deepEqual(short.pictures, []);
  assert.equal(overview([pdf(pages(3, 50))])[0].text, pages(3, 50));
  const some = somePages(long, "3, 7-8")!.text!;
  assert.deepEqual(some.match(/end\d+/g), ["end3", "end7", "end8"]);
  assert.deepEqual(somePages(long, "Chapter 1, 2 to 4")!.text!.match(/end\d+/g), ["end2", "end3", "end4"]);
  assert.equal(somePages(long, "900"), null);
  assert.ok(somePages(long, undefined)!.text!.endsWith("[The rest is left out]"));
  assert.ok(forOne(long).text!.length < 61_000);
});
test("scanned pages are seen as pictures", () => {
  assert.ok(isScan(pages(4, 5)) && !isScan(pages(4, 500)) && !isScan("plain text"));
  assert.equal(overview([pdf(pages(4, 5))])[0].pictures.length, 1);
});
test("what a model lists is read with care", () => {
  const p = readPlan(`Here it is:\n\`\`\`json\n{"project":"Waves","blocks":[{"title":"A","learn":"b","file":"BOOK.pdf","pages":12,"sketch":["box 0 0 1 1",5]},{"learn":"no title"},null]}\n\`\`\``, ["book.pdf"])!;
  assert.deepEqual(p, { project: "Waves", blocks: [{ title: "A", learn: "b", file: "book.pdf", pages: "12", sketch: ["box 0 0 1 1", "5"] }] });
  for (const s of ["", "I cannot", "{}", '{"blocks":[]}', '{"blocks":"no"}']) assert.equal(readPlan(s), null, s);
  assert.equal(readPlan(JSON.stringify({ blocks: Array(40).fill({ title: "x" }) }))!.blocks.length, 12);
  assert.match(planQuestion({ text: "More", files: [], have: ["A"] }), /do not propose them again: A/);
  assert.match(requestFor(p.blocks[0], briefOf(CLASS)), /book\.pdf, pages 12[\s\S]*box 0 0 1 1[\s\S]*main formula/);
});
test("a sketch draws what it can read, and leaves out the rest", () => {
  const s = readSketch(["ground 0 0 10", "circle 3 0.6 0.6", "spring 3 1 3 3", "damper 4 1 4 3", "box 5 3 7 1", "arrow 5 4 5 5", "curve 0 0 1 1 2 0", "text 5 5 up and down", "nonsense 1 2", "box 1", "line 1 1 1 1", "circle 1e9 0 1"])!;
  assert.deepEqual(s.shapes.map((x) => x.t), ["ground", "circle", "path", "path", "box", "path", "path", "text"]);
  assert.ok(s.box.every(Number.isFinite) && s.box[2] > 10);
  assert.ok(!JSON.stringify(s).includes("null"));
  assert.equal(readSketch(["hello"]), null);
  // A label may start with a number
  assert.deepEqual(readSketch(["text 1 2 10 N", "text 3 3 5"])!.shapes.map((x) => x.t === "text" && x.s), ["10 N", "5"]);
});
test("what a class needs is kept, and nonsense falls back", () => {
  assert.deepEqual(readClass(undefined), CLASS);
  assert.deepEqual(readClass({ goals: ["prevent", "x"], level: "toString", language: "Klingon" }), { goals: ["prevent"], level: "course", language: "" });
  assert.match(briefOf({ goals: [], level: "first", language: "Indonesian" }), /first year[\s\S]*in Indonesian/);
});
