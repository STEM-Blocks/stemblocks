import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { compileBlock, type Block } from "../src/block.ts";
import { Sim, snapped } from "../src/model.ts";
import type { StemDoc } from "../src/types.ts";

const JSONS = new URL("../../../blocks/json/", import.meta.url);

test("a setting that no equation reads keeps the solution, and everything else is as in a new run", () => {
  let kept = 0;
  for (const file of readdirSync(JSONS).filter((f) => f.endsWith(".json") && f !== "angle-of-repose.json")) {
    const doc = JSON.parse(readFileSync(new URL(file, JSONS), "utf8")) as StemDoc;
    const { program: p } = compileBlock(doc) as Block;
    if (!p.states.length && !p.fields.length) continue;
    const one = new Sim(p);
    const t = one.duration * 0.37;
    one.at(t);
    for (const { name } of p.params.filter((q) => !p.drives.has(q.slot))) {
      const q = doc.params![name];
      // What is counted stays whole, also where the document does not say so
      const far = q.options ? q.options.at(-1)!.value : Number.isInteger(q.value) ? q.value + 1 : q.value * 1.2;
      const to = snapped(q, far) === q.value ? 2 * q.value - far : far;
      const { run } = one;
      one.set(name, snapped(q, to));
      one.at(Math.min(t, one.duration));
      kept++;
      assert.equal(one.run, run, `${file}: ${name} solves again`);
    }
    // The same document compiled anew shares no solution with the first
    const fresh = (compileBlock(structuredClone(doc)) as Block).program;
    const two = new Sim(fresh);
    for (const { name, slot } of p.params) two.set(name, one.e[slot]);
    const at = Math.min(t, two.duration);
    one.at(at);
    two.at(at);
    for (const v of [...p.vars, ...p.states]) if (!p.scope.rows.has(v.name)) assert.ok(Object.is(one.e[v.slot], two.e[v.slot]), `${file}: ${v.name} is ${one.e[v.slot]}, not ${two.e[v.slot]}`);
  }
  assert.ok(kept > 20, `only ${kept} settings kept the solution`);
});
