import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

test("stem_render with beats: true appends each beat's live words and the five review questions", async () => {
  const client = new Client({ name: "test", version: "0" });
  const transport = new StdioClientTransport({ command: process.execPath, args: [cli], stderr: "pipe" });
  await client.connect(transport);
  try {
    const res = await client.callTool({ name: "stem_render", arguments: { block: "collision", beats: true, width: 200 } });
    const text = (res.content as { type: string; text?: string }[]).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    assert.match(text, /pictures of collision/);
    assert.match(text, /^1\.\s/m);
    assert.match(text, /Read as a student and a teacher:/);
    assert.match(text, /1\. What is stated but not shown/);
    assert.match(text, /5\. Where in the scene would you point/);
    assert.match(text, /one stem_patch/);
  } finally {
    await client.close();
  }
});
