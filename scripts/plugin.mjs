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

const bundledPkgs = new Map();
const pkgOf = (file) => {
  let d = path.dirname(file);
  while (d !== path.dirname(d)) {
    const p = path.join(d, "package.json");
    if (fs.existsSync(p)) {
      const j = JSON.parse(fs.readFileSync(p, "utf8"));
      if (j.name) return { dir: d, name: j.name, version: j.version ?? "", license: j.license ?? "" };
    }
    d = path.dirname(d);
  }
  return null;
};

for (const d of ["server", "skills"]) fs.rmSync(at(d), { recursive: true, force: true });
await build({
  cwd: mcp,
  config: false,
  entry: ["src/cli.ts", "src/worker.ts"],
  outDir: at("server"),
  format: "esm",
  platform: "node",
  target: "node22.18",
  dts: false,
  minify: true,
  clean: false,
  logLevel: "warn",
  deps: { alwaysBundle: [/.*/], onlyBundle: false },
  outputOptions: { chunkFileNames: "shared.mjs", entryFileNames: "[name].mjs" },
  plugins: [{
    name: "collect-bundled-packages",
    generateBundle(_opts, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk" || !chunk.moduleIds) continue;
        for (const id of chunk.moduleIds) {
          const clean = id.split("?")[0];
          if (!/(?:^|[\\/])node_modules[\\/]/.test(clean)) continue;
          const pkg = pkgOf(clean);
          if (pkg && !pkg.name.startsWith("@sulur/")) bundledPkgs.set(`${pkg.name}@${pkg.version}`, pkg);
        }
      }
    },
  }],
});

const splitSections = (md) => md.replaceAll("\r\n", "\n").split(/^(?=## )/m).slice(1).map((s) => {
  const nl = s.indexOf("\n");
  return { heading: (nl === -1 ? s : s.slice(0, nl)).trim(), body: (nl === -1 ? "" : s.slice(nl + 1)).trim() };
});
const fence = (text) => {
  const runs = text.match(/`{3,}/g);
  const n = runs ? Math.max(...runs.map((r) => r.length)) + 1 : 3;
  return `${"`".repeat(n)}text\n${text.trim()}\n${"`".repeat(n)}`;
};
const buildThirdParty = () => {
  const sections = [];
  const byHeading = new Map();
  for (const rel of ["packages/core/THIRD-PARTY.md", "packages/mcp/THIRD-PARTY.md"]) {
    for (const sec of splitSections(fs.readFileSync(path.join(root, rel), "utf8"))) {
      const existing = byHeading.get(sec.heading);
      if (!existing) {
        const entry = { heading: sec.heading, bodies: [sec.body] };
        byHeading.set(sec.heading, entry);
        sections.push(entry);
      } else if (!existing.bodies.includes(sec.body)) {
        existing.bodies.push(sec.body);
      }
    }
  }
  const byNotice = new Map();
  for (const pkg of [...bundledPkgs.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))) {
    const files = fs.readdirSync(pkg.dir).filter((f) => /^(licen[cs]e|notice|copying)(\..+)?$/i.test(f)).sort();
    if (!files.length) throw new Error(`Bundled package ${pkg.name}@${pkg.version} has no licence or notice file in ${pkg.dir}`);
    const texts = files.map((f) => ({ file: f, text: fs.readFileSync(path.join(pkg.dir, f), "utf8").replaceAll("\r\n", "\n").trim() }));
    const key = JSON.stringify(texts);
    const group = byNotice.get(key) ?? { pkgs: [], texts };
    group.pkgs.push(pkg);
    byNotice.set(key, group);
  }
  const outParts = [
    `# Third-party material

This plugin bundles three kinds of material from others. Each keeps its own licence:

- **Outlines of characters**, for pictures that the server draws. They come from the fonts B612 and DejaVu Sans.
- **Data**, for \`stem_data\`: constants and properties of materials from \`@sulur/stemblocks-data\`. Some of them come from OpenStax, CoolProp and the Modelica Buildings Library, whose notices follow. The other sources are in the public domain, or gave only single published facts. [SOURCES.md](https://github.com/sulurdotdev/stemblocks/blob/main/packages/data/SOURCES.md) names them all.
- **JavaScript packages** bundled into \`server/\`, whose licences and notices follow below.

The R134a coefficients in \`fluids.ts\` also match those of CoolProp.`,
    ...sections.map((s) => `${s.heading}\n\n${s.bodies.join("\n\n")}`),
  ];
  for (const { pkgs, texts } of byNotice.values()) {
    const heading = `## ${pkgs.map((p) => p.name).join(", ")}`;
    const meta = pkgs.map((p) => `${p.name}@${p.version}${p.license ? ` (${p.license})` : ""}`).join(", ");
    const blocks = texts.map(({ file, text }) => (texts.length > 1 ? `### ${file}\n\n${fence(text)}` : fence(text))).join("\n\n");
    outParts.push(`${heading}\n\n${meta}\n\n${blocks}`);
  }
  return `${outParts.join("\n\n")}\n`;
};

const copy = (from, to) => fs.cpSync(path.join(root, from), at(to), { recursive: true });
copy("blocks/json", "server/blocks");
copy("skills/stemblocks/SKILL.md", "server/SKILL.md");
copy("skills/stemblocks/guides", "server/guides");
fs.writeFileSync(at("server/THIRD-PARTY.md"), buildThirdParty());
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
