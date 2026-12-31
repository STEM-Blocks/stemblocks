import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { moment as agentMoment } from "../src/agent.ts";
import * as core from "../src/index.ts";
import * as internal from "../src/internal.ts";
import { NODES } from "../src/spec.ts";
import * as vocabs from "../src/vocabs.ts";
import { registerVocab, VOCABS, vocabOf, type Vocab } from "../src/vocabs.ts";
import { vocabulariesIn } from "../../../apps/site/build/vocabularies.ts";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

test("moment() is exported from @sulur/stemblocks and re-exported from @sulur/stemblocks/agent", () => {
  assert.equal(core.moment, agentMoment);
});

test("internal helpers live under @sulur/stemblocks/internal and work with root", () => {
  for (const name of ["bars", "edges", "open", "seen", "roomFinder", "compiled", "uiOf"]) {
    assert.equal(Object.hasOwn(core, name), false, `root should not export internal helper ${name}`);
    assert.equal(Object.hasOwn(internal, name), true, `internal should export ${name}`);
  }
  const doc = {
    stem: 1 as const,
    id: "state-share-test",
    title: "How a mass sits",
    about: "A box sits at rest.",
    nodes: { b: { type: "box", size: [1, 1, 1] } },
  };
  const block = core.compileBlock(doc);
  assert.equal(internal.compiled(block), true);
});

test("React root and headless entry have zero @sulur/stemblocks/agent or @ui-sdk imports", () => {
  const root = read("../../react/src/root.tsx");
  const stage = read("../../react/src/stage.tsx");
  const headless = read("../../react/src/headless.tsx");

  assert.doesNotMatch(root, /from\s+["']@sulur\/stemblocks\/agent["']/);
  for (const [name, src] of [["root.tsx", root], ["stage.tsx", stage], ["headless.tsx", headless]]) {
    assert.doesNotMatch(src, /from\s+["']@ui-sdk\//, `${name} must not import @ui-sdk/*`);
  }
});

test("core layout, arrange, scene, and routing do not import circuit.ts or signal.ts", () => {
  for (const file of ["../src/layout.ts", "../src/arrange.ts", "../src/scene.ts", "../src/routing.ts"]) {
    const src = read(file);
    assert.doesNotMatch(src, /from\s+["']\.\/(?:circuit|signal)\.ts["']/, `${file} must not import circuit.ts or signal.ts`);
  }
});

test("site vocabulary plugin lazy-loads circuits and signals (ALWAYS = [])", () => {
  const pluginSrc = read("../../../apps/site/build/vocabularies.ts");
  assert.match(pluginSrc, /const ALWAYS(?::\s*string\[\])?\s*=\s*\[\s*\];/);

  const doc = {
    nodes: {
      r1: { type: "resistor", from: [0, 0, 0], to: [1, 0, 0] },
      w1: { type: "wire", from: "r1.to", to: "g1.a" },
      g1: { type: "gate", kind: "and", at: [2, 0, 0] },
    },
  };
  const files = vocabulariesIn(doc);
  assert.ok(files.includes("circuit"), `expected circuit in ${JSON.stringify(files)}`);
  assert.ok(files.includes("signal"), `expected signal in ${JSON.stringify(files)}`);
});

test("@sulur/stemblocks/vocabs exposes built-in vocabularies and supports runtime registerVocab", () => {
  for (const removed of ["loadVocab", "loadVocabs", "VOCAB_LOADERS", "VOCAB_NAMES"]) {
    assert.equal(Object.hasOwn(vocabs, removed), false, `vocabs should not export ${removed}`);
  }
  assert.equal(vocabOf("resistor")?.name, "Circuit");
  assert.equal(vocabOf("gate")?.name, "Logic and control");

  const custom: Vocab = {
    name: "Test Custom",
    types: {
      __testCustomWidget: { doc: "Test widget", fields: {} },
    },
    draw: () => {},
  };
  const before = VOCABS.length;
  registerVocab(custom);
  registerVocab(custom); // idempotent
  assert.equal(VOCABS.length, before + 1);
  assert.equal(vocabOf("__testCustomWidget"), custom);
  assert.ok(Object.hasOwn(NODES, "__testCustomWidget"));
});
