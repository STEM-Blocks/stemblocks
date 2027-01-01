import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMON, compileBlock, DOC, NODES, type StemDoc } from "../src/model/core.ts";
import { added } from "../src/model/added.ts";
import { addEntry, addNode, removeNode } from "../src/model/ops.ts";
import { get } from "../src/model/paths.ts";
import { partRow, setCopies, setLabel } from "../src/model/simple.ts";
import { EMPTY, TEMPLATES } from "../src/model/templates.ts";

const errors = (d: StemDoc) => compileBlock(d).issues.filter((i) => i.level === "error").map((i) => `${i.path}: ${i.message}`);
const pendulum = TEMPLATES[0].doc;
/** These mean something only together with other settings, and the message says which */
const NEEDS_MORE = new Set(["group.run", "group.pick", "box.pick", "arrow.pick", "label.pick", "axes.turn", "axes.wave", "plots.right", "equations.sum"]);

test("every type can be added to an empty and to a full block", () => {
  for (const doc of [EMPTY, pendulum]) for (const type of Object.keys(NODES)) assert.deepEqual(errors(addNode(doc, type).doc), [], type);
});
test("every setting of every type starts with a value that is right", () => {
  const start = { ...EMPTY, time: { duration: 4 }, params: pendulum.params } as StemDoc;
  const bad: string[] = [];
  for (const type of Object.keys(NODES)) {
    const made = addNode(start, type);
    const fields = { ...(["box", "arrow", "group", "label"].includes(type) ? COMMON : {}), ...NODES[type].fields };
    for (const [k, f] of Object.entries(fields)) {
      if (Object.hasOwn(get(made.doc, made.at) as object, k) || NEEDS_MORE.has(`${type}.${k}`)) continue;
      const e = errors(added(made.doc, made.at, k, f));
      if (e.length) bad.push(`${type}.${k}: ${e[0]}`);
    }
  }
  assert.deepEqual(bad, []);
});
test("so does every setting of the other sections", () => {
  const bad: string[] = [];
  for (const [section, f] of Object.entries(DOC)) {
    if ((f.t !== "map" && f.t !== "list") || !f.of?.fields || section === "nodes") continue;
    const made = addEntry(pendulum, section);
    const now = get(made.doc, made.at);
    if (typeof now !== "object" || !now) continue;
    for (const [k, x] of Object.entries(f.of.fields)) {
      if (Object.hasOwn(now, k) || NEEDS_MORE.has(`${section}.${k}`)) continue;
      const e = errors(added(made.doc, made.at, k, x));
      if (e.length) bad.push(`${section}.${k}: ${e[0]}`);
    }
  }
  assert.deepEqual([...bad, ...errors(added(pendulum, "", "ensemble", DOC.ensemble))], []);
});
test("a label can be seen at once, and names the part", () => {
  assert.equal(added(pendulum, "nodes.ball", "label", NODES.sphere.fields.label).nodes.ball.label, "Ball");
});
test("marks about a part go with it, and lists only lose its name", () => {
  let doc = addNode(pendulum, "ghosts", "ball").doc;
  assert.equal(doc.nodes.ghosts.of, "ball");
  doc = { ...doc, nodes: { ...doc.nodes, f1: { type: "arrow", vec: [0.1, 0, 0] }, f2: { type: "arrow", vec: [0, 0.1, 0] }, free: { type: "fbd", of: "rod", forces: ["f1", "f2"] } } } as StemDoc;
  const less = removeNode(doc, "f1");
  assert.deepEqual(less.nodes.free.forces, ["f2"]);
  const none = removeNode(less, "ball");
  assert.deepEqual([none.nodes.ghosts, errors(none)], [undefined, []]);
  assert.equal(removeNode(less, "rod").nodes.free, undefined);
});
test("ghosts bring a clock to a block that stands still", () => {
  const { doc } = addNode({ ...EMPTY, nodes: { a: { type: "sphere", r: 0.1 } } } as StemDoc, "ghosts", "a");
  assert.ok(doc.time);
  assert.deepEqual(errors(doc), []);
});
test("a teacher gives a part a label and pale copies", () => {
  const row = partRow(pendulum, "ball")!;
  assert.deepEqual([row.label, row.copies, partRow(pendulum, "beam")!.copies], ["", false, null]);
  const named = setLabel(pendulum, "ball", "The ball");
  assert.equal(partRow(named, "ball")!.label, "The ball");
  assert.equal(setLabel(named, "ball", "").nodes.ball.label, undefined);
  const pale = setCopies(pendulum, "ball", true);
  assert.deepEqual([partRow(pale, "ball")!.copies, errors(pale)], [true, []]);
  assert.deepEqual(setCopies(pale, "ball", false).nodes, pendulum.nodes);
});
