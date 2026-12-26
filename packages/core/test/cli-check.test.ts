import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "stem-check-"));
after(() => rmSync(dir, { recursive: true }));

const base = { stem: 1, title: "A ball", about: "Only here for a test.", params: { r: { value: 1, min: 0.5, max: 2, label: "Radius", about: "Of the ball" } }, nodes: { ball: { type: "sphere", r: "r" } } };
const file = (name: string, content: string) => {
  writeFileSync(join(dir, name), content);
  return name;
};
const good = (id: string) => file(`${id}.json`, JSON.stringify({ ...base, id }));
const run = (...files: string[]) => new Promise<{ code: number; out: string; err: string }>((done) => {
  execFile(process.execPath, [cli, "check", ...files], { cwd: dir }, (e, out, err) => done({ code: e ? Number(e.code) : 0, out, err }));
});

test("many files are checked at once, and the answers come in the order of the files", async () => {
  // The first one takes the longest, so its answer is ready last
  const slow = file("slow.json", JSON.stringify({ ...base, id: "slow", time: { duration: 1 }, nodes: { sand: { type: "grains", fill: [-1, 1], top: "1", count: 60 } } }));
  const wrong = file("wrong.json", JSON.stringify({ ...base, id: "wrong", nodes: { ball: { type: "sphere", r: "nope" } } }));
  const files = [slow, good("a"), wrong, good("b"), good("c")];
  const [all, ...each] = await Promise.all([run(...files), ...files.map((f) => run(f))]);
  assert.equal(all.out, each.map((r) => r.out).join(""));
  assert.match(all.out, /^FAIL wrong\.json/m);
  assert.deepEqual([all.code, ...each.map((r) => r.code)], [1, 0, 0, 1, 0, 0]);
});
test("a file that cannot be read ends the run after the ones before it", async () => {
  const r = await run(good("d"), file("broken.json", "{"), good("e"));
  assert.equal(r.code, 1);
  assert.match(r.out, /^ok {3}d\.json/);
  assert.doesNotMatch(r.out, /e\.json/);
  assert.match(r.err, /^broken\.json: /);
  const alone = await run(good("d"));
  for (const name of ["missing.json", "x".repeat(300), "."]) {
    const q = await run(good("d"), name, good("e"));
    // One line of words, not the trace of a crash
    assert.deepEqual([q.code, q.out, q.err.split("\n").length], [1, alone.out, 2], q.err);
    assert.ok(q.err.startsWith(`${name}: `));
  }
});
test("a deeply nested document gets the same answer beside others as alone", async () => {
  const deep = file("deep.json", "[".repeat(5000) + "0" + "]".repeat(5000));
  const [both, alone] = await Promise.all([run(deep, good("f")), run(deep)]);
  assert.match(alone.out, /^FAIL deep\.json/);
  assert.ok(both.out.startsWith(alone.out));
});
test("the answers before the standard input come without waiting for it", { timeout: 30_000 }, async (t) => {
  const p = spawn(process.execPath, [cli, "check", good("g"), "-"], { cwd: dir });
  t.after(() => p.kill());
  let out = "";
  const over = new Promise<number | null>((done) => p.on("close", done));
  await new Promise<void>((done) => p.stdout.on("data", (d) => {
    out += d;
    done();
  }));
  assert.match(out, /^ok {3}g\.json/);
  p.stdin.end(JSON.stringify({ ...base, id: "piped" }));
  assert.equal(await over, 0);
  assert.match(out, /^ok {3}-/m);
});
