import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import type { Field, Fields } from "../src/form.ts";
import { COMMON, DOC, KINDS, NODES, STYLE } from "../src/spec.ts";
import { NAMED, sentences, TEXTS, translate } from "../src/translate.ts";
import type { StemDoc } from "../src/types.ts";

const blocks = new URL("../../../blocks/", import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(new URL(p, blocks), "utf8"));

test("every field of the format that holds words is translated", () => {
  const missing = new Set<string>();
  const seen = new Set<unknown>();
  const unnamed = new Set<string>();
  const text = (f: Field): boolean => f.t === "text" || (!!f.of && text(f.of));
  const go = (fields: Fields, at: string) => {
    if (seen.has(fields)) return;
    seen.add(fields);
    for (const [k, f] of Object.entries(fields)) {
      if (text(f) && !TEXTS.has(k) && !k.endsWith("Label")) missing.add(`${at}.${k}`);
      if (f.t === "map" && !NAMED.has(k)) unnamed.add(`${at}.${k}`);
      for (let x: Field | undefined = f; x; x = x.of) if (x.fields) go(x.fields, `${at}.${k}`);
    }
  };
  go(DOC, "doc");
  go(COMMON, "node");
  go(STYLE, "style");
  for (const [k, f] of Object.entries(KINDS)) if (f.fields) go(f.fields, k);
  for (const [k, n] of Object.entries(NODES)) go(n.fields, k);
  // Values only, and elsewhere `reads` names a node
  assert.deepEqual([...missing], ["bars.reads"]);
  assert.deepEqual([...unnamed], []);
});
test("only the words change", () => {
  const doc = {
    stem: 1, title: "A spring", about: { en: "It pulls", es: "Tira" }, params: { k: { value: 2, label: "Stiffness", about: "How hard" } },
    nodes: { label: { type: "label", at: [0, 0, 0], text: "Force {k}", side: "top" }, title: { type: "sphere", r: 1, label: "A spring" } }, ui: { rows: [["title", "player"]] },
  } as unknown as StemDoc;
  const id = translate(doc, { "A spring": "Pegas", "It pulls": "Menarik", Stiffness: "Kekakuan", "Force {k}": "Gaya {k}", top: "atas", title: "judul", label: "teks" }) as unknown as typeof doc & Record<string, never>;
  assert.deepEqual(id, { ...doc, title: "Pegas", about: { en: "Menarik", es: "Tira" }, params: { k: { value: 2, label: "Kekakuan", about: "How hard" } },
    nodes: { label: { type: "label", at: [0, 0, 0], text: "Gaya {k}", side: "top" }, title: { type: "sphere", r: 1, label: "Pegas" } } });
  assert.deepEqual(sentences(doc).sort(), ["A spring", "Force {k}", "How hard", "It pulls", "Stiffness", "Tira"].sort());
});
test("formulas, names and choices stay, whatever they are called", () => {
  const doc = {
    stem: 1, title: "Name", vars: { label: "speed", name: { expr: "speed", tex: "n" } }, params: { speed: { value: 1 } },
    nodes: { a: { type: "sphere", r: 1, repeat: { key: "speed" }, let: { title: "speed" } } },
    plots: { label: { y: "speed", polar: { angles: "none" } } }, story: [{ say: "speed", set: { label: 2 } }],
  } as unknown as StemDoc;
  assert.deepEqual(sentences(doc), ["Name", "speed"]);
  assert.deepEqual(translate(doc, { Name: "Nama", speed: "laju", none: "tidak ada" }), { ...doc, title: "Nama", story: [{ say: "laju", set: { label: 2 } }] });
  // An empty translation is a missing one
  assert.equal(translate(doc, { Name: "" }).title, "Name");
});
test("words that a node gives to an own part are translated", () => {
  const doc = {
    stem: 1, title: "Gears", parts: { sign: { inputs: { word: { kind: "text" }, of: { kind: "place" } }, nodes: { it: { type: "label", at: "of", text: "{word}" } } } },
    nodes: { a: { type: "sign", word: "Engine: {n} turns", of: "Engine" }, b: { type: "sphere", r: 1, word: "Engine" } },
  } as unknown as StemDoc;
  assert.deepEqual(sentences(doc), ["Gears", "Engine: {n} turns"]);
  assert.deepEqual(translate(doc, { "Engine: {n} turns": "Mesin: {n} putaran", Engine: "Mesin" }).nodes, { a: { type: "sign", word: "Mesin: {n} putaran", of: "Engine" }, b: { type: "sphere", r: 1, word: "Engine" } });
});
test("the lists of the blocks keep every value and link", () => {
  const fixed = (s: string) => [...s.matchAll(/\{[^}]*\}|\]\([^)]*\)/g)].map((m) => m[0]).sort().join();
  const text = (s: string) => fixed(s.replace(/\\text\{[^}]*\}/g, ""));
  for (const f of readdirSync(new URL("json/", blocks))) {
    const own = `id/${f.replace(".json", ".id.json")}`;
    if (!existsSync(new URL(own, blocks))) continue;
    for (const [en, id] of Object.entries(read(own) as Record<string, string>)) assert.equal(text(id), text(en), `${f}: ${en}`);
  }
});
