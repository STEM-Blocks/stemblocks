import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { moment as agentMoment } from "../src/agent.ts";
import { moment as coreMoment } from "../src/index.ts";
import { NODES } from "../src/spec.ts";
import { loadVocab, loadVocabs, registerVocab, VOCAB_NAMES, VOCABS, vocabOf, type Vocab } from "../src/vocabs.ts";
import { vocabulariesIn } from "../../../apps/site/build/vocabularies.ts";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

test("moment() is exported from @sulur/stemblocks and re-exported from @sulur/stemblocks/agent", () => {
  assert.equal(coreMoment, agentMoment);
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

test("@sulur/stemblocks/vocabs supports loadVocab, loadVocabs, and runtime registerVocab", async () => {
  assert.ok(VOCAB_NAMES.includes("circuits"));
  assert.ok(VOCAB_NAMES.includes("signals"));
  assert.ok(VOCAB_NAMES.includes("optics"));

  const [circuits, signals] = await loadVocabs(["circuits", "signals"]);
  assert.equal(circuits.name, "Circuit");
  assert.equal(signals.name, "Logic and control");
  assert.equal(await loadVocab("circuits"), circuits);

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
