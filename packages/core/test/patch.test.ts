import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { check, checkForm } from "../src/check.ts";
import { formatOf } from "../src/format.ts";
import { applyPatch, partOf } from "../src/patch.ts";
import { moreErrors } from "../src/repair.ts";
import type { StemDoc } from "../src/types.ts";

const doc = JSON.parse(readFileSync(new URL("../../../blocks/json/rc-circuit.json", import.meta.url), "utf8")) as StemDoc;
const tube = { ...doc, nodes: { a: { type: "tube", points: [[0, 0, 0], [1, 0, 0]], r: 0.1, material: "steel", about: "A pipe" } } } as unknown as StemDoc;

test("another type takes out what it does not know, and another way takes out the old one", () => {
  const ball = applyPatch(tube, { nodes: { a: { type: "sphere" } } }).nodes.a;
  assert.deepEqual(ball, { type: "sphere", r: 0.1, material: "steel", about: "A pipe" });
  const curve = { over: { s: [0, 1, 20] }, at: ["s", 0, 0] };
  assert.deepEqual(Object.keys(applyPatch(tube, { nodes: { a: { curve } } }).nodes.a).sort(), ["about", "curve", "material", "r", "type"]);
  const rod = { ...doc, nodes: { a: { type: "cylinder", r: 0.1, from: [0, 0, 0], to: [1, 0, 0] } } } as unknown as StemDoc;
  assert.deepEqual(applyPatch(rod, { nodes: { a: { h: 2 } } }).nodes.a, { type: "cylinder", r: 0.1, h: 2 });
  // What the patch itself says stays, so that the checker can speak about it
  assert.equal(applyPatch(tube, { nodes: { a: { type: "sphere", closed: true } } }).nodes.a.closed, true);
  assert.deepEqual(applyPatch(doc, {}), doc);
});
test("parts of a document are read by name", () => {
  const id = doc.story![0].id;
  const part = partOf(doc, ["params", `story.${id}`]) as { params: unknown; story: unknown };
  assert.deepEqual(part.params, doc.params);
  assert.match(JSON.stringify(part.story), new RegExp(id));
  assert.throws(() => partOf(doc, ["nodes.nothing"]), /nothing/);
});
test("errors behind the first ones come along, and not what follows from them", () => {
  const wrong = { ...doc, vars: { ...doc.vars, bad: "2*zz", next: "2*bad" }, nodes: { ...doc.nodes, odd: { type: "box", sise: 1 } }, checks: [...(doc.checks ?? []), { about: "x", expr: "qq", constant: true }] } as unknown as StemDoc;
  const first = check(wrong).issues;
  const all = [...first, ...moreErrors(wrong, first)].filter((i) => i.level === "error");
  const text = all.map((i) => `${i.path}: ${i.message}`).join("\n");
  for (const w of ["sise", "zz", "qq"]) assert.match(text, new RegExp(w));
  assert.ok(text.includes(`checks.${doc.checks?.length ?? 0}.`), "the place is that of the document");
  assert.doesNotMatch(text, /"bad"/);
  assert.deepEqual(moreErrors(doc, check(doc).issues), []);
});
test("one mistake is one mistake, also where much depends on it", () => {
  for (const id of ["collision", "projectile-independence", "least-squares-orthogonal-projection", "galvanic-cell"]) {
    const good = JSON.parse(readFileSync(new URL(`../../../blocks/json/${id}.json`, import.meta.url), "utf8")) as Record<string, Record<string, unknown>>;
    for (const section of ["params", "vars", "fns", "states", "nodes", "events", "readouts", "plots", "time"]) {
      if (!good[section]) continue;
      const wrong = structuredClone(good);
      const [key] = Object.keys(wrong[section]);
      const entry = wrong[section][key];
      if (section === "time") wrong.time.foo = 1;
      else if (typeof entry === "object") (entry as Record<string, unknown>).foo = 1;
      else wrong[section][key] = "1 +";
      const first = checkForm(wrong as unknown as StemDoc);
      assert.ok(first.some((i) => i.level === "error"), `${id} ${section}`);
      assert.deepEqual(moreErrors(wrong as unknown as StemDoc, first), [], `${id} ${section}`);
    }
  }
});
test("the format says what is shared once, and where it stands", () => {
  assert.match(formatOf("paint")!, /material/);
  assert.match(formatOf("sphere")!, /format paint/);
  assert.ok(formatOf("ui")!.length < 4000);
  assert.ok(formatOf("ui", undefined, true)!.length < 1000);
  assert.ok(formatOf("plots", undefined, true)!.length < formatOf("plots.all")!.length);
  assert.match(formatOf("plots.polar")!, /clockwise/);
  assert.match(formatOf("formulas.more")!, /erf/);
  // Every function that the format names is there
  assert.doesNotMatch(readFileSync(new URL("../schema.json", import.meta.url), "utf8"), /randn/);
});
