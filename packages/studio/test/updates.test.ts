import assert from "node:assert/strict";
import { test } from "node:test";
import { newer, newestApp } from "../src/model/updates.ts";

test("versions are compared by number, and a beta comes before its version", () => {
  for (const [a, b] of [["0.10.0", "0.9.2"], ["0.2.0", "0.1.9"], ["0.2.0", "0.2.0-beta.3"], ["0.2.0-beta.10", "0.2.0-beta.9"], ["0.2.1-beta.1", "0.2.0"]] as const) {
    assert.ok(newer(a, b), `${a} after ${b}`);
    assert.ok(!newer(b, a), `${b} not after ${a}`);
  }
  assert.ok(!newer("0.1.0", "0.1.0"));
  assert.ok(!newer("0.2.0-beta.1", "0.2.0-beta.1"));
  assert.ok(!newer("nonsense", "0.1.0"));
});

test("only the app is offered, and a beta only to someone who has one", () => {
  const release = (tag_name: string, draft = false) => ({ tag_name, draft, html_url: `https://example.org/${tag_name}` });
  const list = [release("@stemblocks/core@9.0.0"), release("desktop-v0.4.0", true), release("desktop-v0.3.0-beta.1"), release("desktop-v0.1.0"), release("desktop-v0.2.0")];
  assert.deepEqual(newestApp(list, "0.1.0"), { version: "0.2.0", url: "https://example.org/desktop-v0.2.0" });
  assert.equal(newestApp(list, "0.2.0-beta.1")?.version, "0.3.0-beta.1");
  assert.equal(newestApp([...list, release("desktop-v0.3.0")], "0.3.0-beta.1")?.version, "0.3.0");
  assert.equal(newestApp([release("@stemblocks/core@9.0.0"), {}], "0.1.0"), undefined);
});
