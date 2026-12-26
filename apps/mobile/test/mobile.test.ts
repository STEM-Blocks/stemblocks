import assert from "node:assert/strict";
import { test } from "node:test";
import { LAST, opened, read, turned } from "../src/kept.ts";
import { target } from "../src/link.ts";

const known = (id: string) => id === "slider-crank";

test("a link opens the block or the document that it names", () => {
  for (const s of ["https://stemblocks.pages.dev/blocks/slider-crank", " https://stemblocks.pages.dev/blocks/slider-crank/ ", "stemblocks.pages.dev/blocks/slider-crank", "https://stemblocks.pages.dev/studio?block=slider-crank", "https://stemblocks.pages.dev/studio/?teach=slider-crank"]) {
    assert.deepEqual(target(s, known), { block: "slider-crank" }, s);
  }
  assert.deepEqual(target("https://stemblocks.pages.dev/studio/#doc=1.abc_-", known), { doc: "1.abc_-" });
});

test("any other text says why it opens nothing", () => {
  assert.match(target("hello", known) as string, /not a link/);
  for (const s of ["http://stemblocks.pages.dev/blocks/slider-crank", "https://stemblocks.pages.dev.example.org/blocks/slider-crank", "https://example.org/#doc=1.abc", "javascript:alert(1)"]) {
    assert.match(target(s, known) as string, /does not go to StemBlocks/, s);
  }
  assert.match(target("https://stemblocks.pages.dev/docs", known) as string, /no block/);
  assert.match(target("https://stemblocks.pages.dev/blocks/no-such-block", known) as string, /Update the app/);
});

test("the phone remembers favourites and the last blocks, each once", () => {
  let k = read(null);
  for (const id of ["a", "b", "a", "c", "d", "e", "f", "g"]) k = opened(k, id);
  assert.deepEqual(k.recent, ["g", "f", "e", "d", "c", "a"]);
  assert.equal(k.recent.length, LAST);
  k = turned(turned(k, "a"), "b");
  assert.deepEqual(k.favourites, ["b", "a"]);
  assert.deepEqual(turned(k, "a").favourites, ["b"]);
  assert.deepEqual(read(JSON.stringify(k)), k);
  for (const bad of ["nonsense", "null", "[]", '{"favourites":7,"recent":[1,"a","a"]}']) assert.ok(read(bad).favourites.length === 0, bad);
});
