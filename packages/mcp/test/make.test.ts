/** One call for a whole block, and short answers after it. */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { skill } from "../src/assets.ts";

const example = () => JSON.parse(/```json\n([\s\S]*?)```/.exec(skill())![1]) as Record<string, any>;

test("one call makes, saves and shows a block, a patch needs no path, and then it says stop", async () => {
  const root = mkdtempSync(join(tmpdir(), "stem-make-"));
  const client = new Client({ name: "test", version: "0" });
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = (await client.callTool({ name, arguments: args })) as unknown as { isError?: boolean; content: { type: string; text?: string }[] };
    return { bad: !!r.isError, pictures: r.content.filter((c) => c.type === "image").length, said: r.content.map((c) => c.text ?? "").join("\n") };
  };
  const file = () => JSON.parse(readFileSync(join(root, "a.json"), "utf8"));
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL("../src/cli.ts", import.meta.url)), "--root", root, "--write"], stderr: "ignore" }));
    const first = await call("stem_make", { ...example(), save_to: "a.json" });
    assert.deepEqual([first.bad, first.pictures], [false, 1], first.said);
    assert.match(first.said, /Saved to a\.json[\s\S]*Finished\. Stop here/);
    assert.ok(first.said.length < 1200, first.said);
    assert.ok(!("lesson" in file()) && file().story.length === 5);
    // Two errors at once. The file stays as it was, and only the repair is sent
    const bad = await call("stem_patch", { patch: { vars: { v: { expr: "sqrt(2*gg*h)" } }, nodes: { jet: { vec: ["vv", 0, 0] } } } });
    assert.equal(bad.bad, true);
    assert.match(bad.said, /gg[\s\S]*vv/);
    assert.equal(file().nodes.jet.vec[0], "v");
    const good = await call("stem_patch", { path: "a.json", patch: { vars: { v: { expr: "sqrt(2*g*max(h, 0))" } }, nodes: { jet: { vec: ["v", 0, 0], label: "fast jet" } } } });
    assert.match(good.said, /Saved to a\.json[\s\S]*Finished\. Stop here\./);
    assert.equal(file().nodes.jet.label, "fast jet");
    // With the path as well, a refused change is not lost
    await call("stem_patch", { path: "a.json", patch: { about: "Kept words.", vars: { v: { expr: "sqrt(2*gg*h)" } } } });
    await call("stem_patch", { path: "a.json", patch: { vars: { v: { expr: "sqrt(2*g*max(h, 0))" } } } });
    assert.equal(file().about, "Kept words.");
    // The lesson may be changed after it was written out, and a picture that is asked for changes no answer
    const told = await call("stem_patch", { path: "a.json", patch: { lesson: { look: { say: "The tank is still full." } } }, render: { review: true } });
    assert.equal(told.bad, false, told.said);
    assert.equal(file().story[0].say, "The tank is still full.");
    assert.equal(file().story.length, 5);
    assert.equal(file().nodes.jet.label, "fast jet");
    assert.ok(Object.values(file().nodes as Record<string, { show?: string }>).every((n) => !/beat.*beat/.test(String(n.show))));
    // At most three things, and nothing that only costs turns
    const poor = example();
    for (const i of poor.lesson.ideas) delete i.holds;
    delete poor.checks;
    const left = await call("stem_make", { ...poor, save_to: "b.json" });
    assert.match(left.said, /1\. checks: No physics is checked/);
    assert.ok(!/^4\. /m.test(left.said));
    assert.doesNotMatch(left.said, /stem_review|stem_plan|stem_check/);
    await call("stem_patch", { patch: { title: "How a tank empties" } });
    assert.match((await call("stem_patch", { patch: { title: "How a tank gets empty" } })).said, /Finished\. Stop here\./);
    // A refused first call, and a repair that brings a part of the document along
    const typo = example();
    typo.vars.v.expr = "sqrt(2*gg*h)";
    assert.equal((await call("stem_make", { ...typo, save_to: "c.json" })).bad, true);
    const mended = await call("stem_patch", { document: { title: "How a tank runs dry" }, patch: { vars: { v: { expr: "sqrt(2*g*max(h, 0))" } } } });
    assert.match(mended.said, /Saved to c\.json/);
    // The rule stands still on purpose, and a control may be watched there
    const still = example();
    still.lesson.rule.try = "Widen the hole and watch the level.";
    assert.doesNotMatch((await call("stem_make", { ...still, save_to: "e.json" })).said, /stands still/);
    // A file without a story: the one call that is missing is named, and it needs the lesson alone
    const { lesson, ...plain } = example();
    writeFileSync(join(root, "d.json"), JSON.stringify({ stem: 1, id: "d", ...plain }));
    for (const [tool, args] of [["stem_check", {}], ["stem_patch", { patch: { title: "How a tank gets dry" }, save_to: "d.json" }]] as const) {
      const said = (await call(tool, { path: "d.json", ...args })).said;
      assert.match(said, /stem_make[^\n]*path[^\n]*d\.json[^\n]*lesson/, said);
    }
    const led = await call("stem_make", { path: "d.json", lesson });
    assert.deepEqual([led.bad, led.pictures], [false, 1], led.said);
    const full = JSON.parse(readFileSync(join(root, "d.json"), "utf8"));
    assert.deepEqual([full.story.length, full.title], [5, "How a tank gets dry"]);
    // A file that somebody else wrote is not written over
    const other = await call("stem_make", { ...example(), save_to: "../x.json" });
    assert.equal(other.bad, true);
    // Optional lesson fields passed as null are ignored cleanly instead of failing Zod validation
    const withNullOpt = example();
    withNullOpt.lesson.predict = null;
    withNullOpt.lesson.why = null;
    withNullOpt.lesson.compare = null;
    withNullOpt.lesson.rule = null;
    withNullOpt.lesson.keep = null;
    const okNull = await call("stem_make", { ...withNullOpt, save_to: "f.json" });
    assert.equal(okNull.bad, false, okNull.said);
    // Required lesson fields (look / ideas) passed as null return a clear actionable hint
    const withNullReq = example();
    withNullReq.lesson = { look: null, ideas: [null, null], predict: null, compare: null, rule: null };
    const badNull = await call("stem_make", { ...withNullReq, save_to: "g.json" });
    assert.equal(badNull.bad, true);
    assert.match(badNull.said, /Each lesson field must be an object.*not null.*do not skip stem_make/);
  } finally {
    await client.close();
    rmSync(root, { recursive: true, force: true });
  }
});
