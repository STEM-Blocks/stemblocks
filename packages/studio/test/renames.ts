import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { compileBlock } from "../../core/src/block.ts";
import type { StemDoc } from "../../core/src/types.ts";
import { badName, rename } from "../src/model/names.ts";

const dir = new URL("../../../blocks/json/", import.meta.url);
const errors = (d: StemDoc) => compileBlock(d).issues.filter((i) => i.level === "error").map((i) => `${i.path}: ${i.message}`);

/** The files `renames-1` to `renames-4` share the blocks, because the test runner gives each file a core of its own. */
export const PARTS = 4;
export const renames = (part: number) => test(`every name in every bundled block can be renamed, and the block still compiles: part ${part} of ${PARTS}`, () => {
  const mine = readdirSync(dir).filter((f) => f.endsWith(".json")).sort().filter((_, i) => i % PARTS === part - 1);
  assert.ok(mine.length);
  for (const f of mine) {
    const doc: StemDoc = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    assert.deepEqual(errors(doc), [], doc.id);
    for (const section of ["params", "vars", "fns", "states", "lists", "fields", "nodes", "plots", "equations"]) {
      for (const name of Object.keys((doc as unknown as Record<string, object>)[section] ?? {})) {
        const to = `renamed_${name.replaceAll("-", "_")}`;
        const next = rename(doc, section, name, to);
        assert.deepEqual(errors(next), [], `${doc.id}: ${section}.${name}`);
        // And back again: nothing else has changed
        if (badName(next, section, name)) continue;
        assert.deepEqual(rename(next, section, to, name), doc, `${doc.id}: ${section}.${name} and back`);
      }
    }
  }
});
