/** The plugin that people install from this repository. It was built with `pnpm build:plugin`, so it can be older than the sources, but it has to run by itself. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createServer } from "../src/server.ts";
import { Pool } from "../src/pool.ts";
import { InMemoryTransport } from "@modelcontextprotocol/server";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const json = (p: string) => JSON.parse(readFileSync(join(repo, p), "utf8"));
const top = mkdtempSync(join(tmpdir(), "stem-plugin-"));
const plugin = join(top, "plugin");
let client: Client;
before(async () => {
  // Far from the repository and its packages, as after an installation
  cpSync(join(repo, "plugins/stemblocks"), plugin, { recursive: true });
  writeFileSync(join(top, "mine.json"), readFileSync(join(repo, "blocks/json/collision.json")));
  client = new Client({ name: "test", version: "1" });
  const { command, args, cwd } = json("plugins/stemblocks/codex.mcp.json").mcpServers.stemblocks;
  await client.connect(new StdioClientTransport({ command, args, cwd: join(plugin, cwd) }));
});
after(async () => {
  await client?.close();
  rmSync(top, { recursive: true, force: true });
});
const words = (r: any): string => r.content.map((c: any) => c.text ?? "").join("\n");

test("the manifests agree with each other and with the server", () => {
  const [claude, codex] = [json("plugins/stemblocks/.claude-plugin/plugin.json"), json("plugins/stemblocks/.codex-plugin/plugin.json")];
  const { version } = json("packages/mcp/package.json");
  assert.deepEqual([claude.name, claude.version, codex.name, codex.version], ["stemblocks", version, "stemblocks", version], "run pnpm build:plugin");
  assert.equal(execFileSync(process.execPath, [join(repo, "packages/mcp/src/cli.ts"), "--version"], { encoding: "utf8" }).trim(), version);
  assert.equal(execFileSync(process.execPath, [join(plugin, "server/cli.mjs"), "--version"], { encoding: "utf8" }).trim(), version, "run pnpm build:plugin");
  assert.equal(json(".claude-plugin/marketplace.json").plugins[0].source, "./plugins/stemblocks");
  assert.equal(json(".agents/plugins/marketplace.json").plugins[0].source.path, "./plugins/stemblocks");
  const skill = readFileSync(join(plugin, "skills/stemblocks/SKILL.md"), "utf8");
  assert.match(skill, /^---\nname: stemblocks\n[\s\S]*?\n---\n+> You are using StemBlocks through its MCP server/);
  assert.deepEqual(readdirSync(join(plugin, "skills/stemblocks/guides")), readdirSync(join(repo, "skills/stemblocks/guides")), "run pnpm build:plugin");
  const notices = readFileSync(join(plugin, "server/THIRD-PARTY.md"), "utf8");
  for (const rel of ["packages/core/THIRD-PARTY.md", "packages/mcp/THIRD-PARTY.md"]) {
    for (const sec of readFileSync(join(repo, rel), "utf8").replaceAll("\r\n", "\n").split(/^(?=## )/m).slice(1)) {
      assert.ok(notices.includes(sec.trim()), `plugin THIRD-PARTY.md lacks a section from ${rel}. Run pnpm build:plugin`);
    }
  }
  for (const pkg of ["@modelcontextprotocol/server", "@modelcontextprotocol/node", "@modelcontextprotocol/core", "zod", "earcut"]) {
    assert.ok(notices.includes(pkg), `plugin THIRD-PARTY.md lacks notice for bundled package ${pkg}. Run pnpm build:plugin`);
  }
});

test("it runs without npm and has the tools of the server", async () => {
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  const pool = new Pool({ seconds: 20 });
  const now = new Client({ name: "test", version: "1" });
  await Promise.all([createServer({ roots: [], pool }).connect(ours), now.connect(theirs)]);
  const names = async (c: Client) => (await c.listTools()).tools.map((t) => t.name);
  assert.deepEqual(await names(client), await names(now), "run pnpm build:plugin");
  await Promise.all([now.close(), pool.close()]);
  assert.match(words(await client.callTool({ name: "stem_check", arguments: { block: "collision" } })), /tested/);
  const shot = await client.callTool({ name: "stem_render", arguments: { block: "collision", t: 1 } }) as any;
  assert.equal(shot.content.find((c: any) => c.type === "image")?.mimeType, "image/png");
});

test("files are read only in the folder that the app names with the call", async () => {
  const read = (_meta?: Record<string, unknown>, path = "mine.json") => client.callTool({ name: "stem_read", arguments: { path, only: ["id"] }, ...(_meta && { _meta }) }) as any;
  assert.match(words(await read()), /without a folder/);
  const here = { "codex/sandbox-state-meta": { sandboxCwd: top } };
  assert.match(words(await read(here)), /collision/);
  assert.match(words(await read(here, "../x.json")), /outside the folders/);
  assert.match(words(await read({ "codex/sandbox-state-meta": { sandboxCwd: "/" } })), /without a folder/);
});
