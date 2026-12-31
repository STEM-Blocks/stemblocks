// Makes the plugin for Claude Code, Codex and others from the MCP server, the skill and the blocks. All that it needs
// is inside it, so a person installs it from this repository, without npm.
// Usage: pnpm build:plugin [folder]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const mcp = path.join(root, "packages/mcp");
const out = path.resolve(process.argv[2] ?? path.join(root, "plugins/stemblocks"));
const at = (...p) => path.join(out, ...p);
const { build } = await import(pathToFileURL(createRequire(path.join(mcp, "package.json")).resolve("tsdown")).href);

for (const d of ["server", "skills"]) fs.rmSync(at(d), { recursive: true, force: true });
await build({ cwd: mcp, config: false, entry: ["src/cli.ts", "src/worker.ts"], outDir: at("server"), format: "esm", platform: "node", target: "node22.18", dts: false, minify: true, clean: false, logLevel: "warn", deps: { alwaysBundle: [/.*/], onlyBundle: false }, outputOptions: { chunkFileNames: "shared.mjs", entryFileNames: "[name].mjs" } });

const copy = (from, to) => fs.cpSync(path.join(root, from), at(to), { recursive: true });
copy("blocks/json", "server/blocks");
copy("skills/stemblocks/SKILL.md", "server/SKILL.md");
copy("skills/stemblocks/guides", "server/guides");
copy("packages/mcp/THIRD-PARTY.md", "server/THIRD-PARTY.md");
copy("LICENSE", "LICENSE");
// The skill of the plugin starts with which tool does what, because there is no repository and no command line
const { skill } = await import(pathToFileURL(path.join(mcp, "src/assets.ts")).href);
fs.mkdirSync(at("skills/stemblocks"), { recursive: true });
fs.writeFileSync(at("skills/stemblocks/SKILL.md"), skill());
copy("skills/stemblocks/guides", "skills/stemblocks/guides");

const { version } = JSON.parse(fs.readFileSync(path.join(mcp, "package.json"), "utf8"));
for (const f of [".claude-plugin/plugin.json", ".codex-plugin/plugin.json"]) {
  const p = JSON.parse(fs.readFileSync(at(f), "utf8"));
  fs.writeFileSync(at(f), `${JSON.stringify({ ...p, version }, null, 2)}\n`);
}
const size = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).reduce((n, f) => n + fs.statSync(path.join(f.parentPath, f.name)).size, 0);
console.log(`${path.relative(process.cwd(), out)}: ${(size / 1e6).toFixed(1)} MB, version ${version}`);
