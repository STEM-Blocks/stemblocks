/** Checks that what the Markdown files link to exists, that the README lists every block by its title, and that blocks name the schema of this repository. It does not go online. */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateCredits } from "../apps/site/src/credits.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "*.md"], { cwd: root, encoding: "utf8" }).split("\0").filter((f) => f && existsSync(join(root, f)));
/** Without code, where a link is only an example */
const prose = (s) => s.replace(/^ *(`{3,}|~{3,})[\s\S]*?^ *\1 *$/gm, "").replace(/`[^`\n]*`/g, "");
const slug = (s) => s.toLowerCase().replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
const anchors = (path) => new Set([...readFileSync(path, "utf8").matchAll(/^#{1,6} +(.+?) *#*$/gm)].map((m) => slug(m[1])));

const bad = [];
let count = 0;
for (const file of files) {
  const text = prose(readFileSync(join(root, file), "utf8"));
  const links = [...text.matchAll(/\]\(<?([^)\s>]+)>?(?: "[^"]*")?\)/g), ...text.matchAll(/\b(?:src|srcset|href)="([^"]+)"/g), ...text.matchAll(/^\[[^\]]+\]: +(\S+)/gm)].map((m) => m[1]);
  for (const link of links) {
    if (/^[a-z][a-z+.-]*:|^\/\//i.test(link)) continue;
    count++;
    const [path, hash] = link.split("#");
    const target = path ? resolve(root, dirname(file), decodeURIComponent(path)) : join(root, file);
    if (relative(root, target).startsWith("..") || !existsSync(target)) bad.push(`${file}: ${link} does not exist`);
    else if (hash && statSync(target).isFile() && target.endsWith(".md") && !anchors(target).has(hash)) bad.push(`${file}: ${link} has no such heading`);
  }
}
const SCHEMA = "https://raw.githubusercontent.com/sulurdotdev/stemblocks/main/packages/core/schema.json";
const readme = readFileSync(join(root, "README.md"), "utf8");
const blockFiles = readdirSync(join(root, "blocks/json")).filter((f) => f.endsWith(".json"));
for (const f of blockFiles) {
  const { title, $schema } = JSON.parse(readFileSync(join(root, "blocks/json", f), "utf8"));
  if ($schema?.startsWith("http") && $schema !== SCHEMA) bad.push(`blocks/json/${f}: $schema should be ${SCHEMA}`);
  if (!readme.includes(`[${title}](blocks/json/${f})`)) bad.push(`README.md: the table of blocks needs [${title}](blocks/json/${f}). Run: pnpm sync:blocks`);
}
const creditsPath = join(root, "blocks/credits.json");
if (existsSync(creditsPath)) {
  try {
    const parsed = JSON.parse(readFileSync(creditsPath, "utf8"));
    bad.push(...validateCredits(parsed, blockFiles.map((f) => f.slice(0, -5))));
  } catch (err) {
    bad.push(`blocks/credits.json: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
  }
}
for (const b of bad) console.error(b);
console.log(`${count} links in ${files.length} files, ${bad.length} problems`);
if (bad.length) process.exitCode = 1;
