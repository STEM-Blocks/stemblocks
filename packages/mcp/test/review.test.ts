import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type { StemDoc } from "@sulur/stemblocks";
import { Reviews } from "../src/review.ts";
import { scaffold } from "../src/scaffold.ts";

const doc = { stem: 1, id: "a", title: "T", about: "A", nodes: { b: { type: "box", size: [1, 1, 1], label: "B" } }, story: [{ id: "x", title: "X", say: "S" }] } as unknown as StemDoc;
const answer = (missing: string, seen = "the box stands still all along") => [{ beat: "x", seen, missing }];

test("words alone need no second review, a change of the scene needs one, and two are enough", () => {
  const r = new Reviews();
  assert.throws(() => r.answer("f", doc, answer("nothing"), "f.json"), /no open review/);
  r.show("f", doc, ["x"]);
  assert.throws(() => r.answer("f", doc, [{ beat: "y", seen: "a b c d", missing: "" }], "f.json"), /no beat "y".*No answer for "x"/);
  assert.throws(() => r.answer("f", doc, answer("nothing", "ok"), "f.json"), /names nothing/);
  assert.equal(r.done("f", doc), false);
  assert.match(r.answer("f", doc, answer("Nothing."), "f.json"), /finished/);
  assert.equal(r.done("f", { ...doc, title: "Other", about: "New", learn: [] } as unknown as StemDoc), true);
  const moved = { ...doc, nodes: { b: { type: "box", size: [2, 1, 1] } } } as unknown as StemDoc;
  assert.equal(r.done("f", moved), false);
  r.show("f", moved, ["x"]);
  r.answer("f", moved, answer("nothing"), "f.json");
  assert.equal(r.done("f", doc), true);
});

test("what is missing has to be repaired, and nobody runs in circles", () => {
  const r = new Reviews();
  r.show("f", doc, ["x"]);
  assert.throws(() => r.answer("f", doc, answer("the lid"), "f.json"), /Not accepted[\s\S]*the lid[\s\S]*stem_patch/);
  assert.equal(r.done("f", doc), false);
  assert.match(r.answer("f", doc, answer("the lid"), "f.json"), /tell the user/);
  assert.equal(r.done("f", doc), true);
  r.show("g", doc, ["x"]);
  const mended = { ...doc, nodes: { ...doc.nodes, lid: { type: "box", size: [1, 0.1, 1] } } } as unknown as StemDoc;
  assert.match(r.answer("g", mended, answer("the lid"), "g.json"), /Accepted[\s\S]*without answers/);
  assert.equal(r.done("g", mended), false);
});

test("the check leads to the review, and the review opens the gate", async () => {
  const root = mkdtempSync(join(tmpdir(), "stem-review-"));
  const client = new Client({ name: "test", version: "0" });
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = (await client.callTool({ name, arguments: args })) as unknown as { isError?: boolean; content: { type: string; text?: string }[] };
    return { ...r, said: r.content.map((c) => c.text ?? "").join("\n") };
  };
  try {
    const d = scaffold("ode-2d") as StemDoc & { learn: { holds?: string; beat: string }[] };
    // True for every starter, whatever its model: a var or a state against a number that it never reaches
    const name = Object.keys({ ...d.states, ...d.vars })[0];
    d.learn.forEach((l) => (l.holds ??= `abs(${name}) < 1e12`));
    writeFileSync(join(root, "a.json"), JSON.stringify(d));
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL("../src/cli.ts", import.meta.url)), "--root", root, "--write"], stderr: "ignore" }));
    const saved = await call("stem_patch", { path: "a.json", patch: {}, save_to: "a.json" });
    assert.match(saved.said, /NOT FINISHED[\s\S]*Your one next call: stem_review with \{"path": "a\.json"\}/);
    const seen = await call("stem_review", { path: "a.json" });
    assert.ok(seen.content.filter((c) => c.type === "image").length >= 2, seen.said);
    assert.match(seen.said, /Measured in the picture:[\s\S]*Does the picture show what the words say/);
    const all = d.story!.map((b) => ({ beat: b.id, seen: "the parts move as the words say", missing: "nothing" }));
    assert.equal((await call("stem_review", { path: "a.json", answers: all.slice(1) })).isError, true);
    assert.match((await call("stem_review", { path: "a.json", answers: all })).said, /finished/);
    assert.doesNotMatch((await call("stem_patch", { path: "a.json", patch: { title: "A new title for it" }, save_to: "a.json" })).said, /stem_review/);
    assert.doesNotMatch((await call("stem_check", { path: "a.json" })).said, /NOT FINISHED/);
  } finally {
    await client.close();
    rmSync(root, { recursive: true, force: true });
  }
});
