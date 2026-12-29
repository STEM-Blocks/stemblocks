/**
 * CHANGELOG.md is made from the files in changes/, one for each change that a user notices.
 *   node scripts/changelog.ts            checks the files and writes CHANGELOG.md
 *   node scripts/changelog.ts --check    writes nothing, and fails when CHANGELOG.md is not what the files say
 * CONTRIBUTING.md says when a change needs a file.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const REPO = "https://github.com/sulurdotdev/stemblocks";
/** In the order of the page */
export const KINDS = { breaking: "Breaking", new: "New", better: "Better", fixed: "Repaired" } as const;
export const PLACES = { site: "Site", studio: "Studio", blocks: "Blocks", format: "Format", desktop: "Desktop app", android: "Android app", agents: "Agents" } as const;
/** Longer than this is a page of the docs, not a note */
const MOST = 600;

export type Change = { file: string; date: string; kind: keyof typeof KINDS; where: (keyof typeof PLACES)[]; pull: string[]; text: string };

/** One file as a change, or what is wrong with it. */
export function parse(file: string, src: string): { change: Change; bad: string[] } {
  const [, head = "", body = ""] = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/.exec(src) ?? [];
  const fields = new Map(head.split(/\r?\n/).filter((l) => l.trim()).map((l) => [l.split(":")[0].trim(), l.slice(l.indexOf(":") + 1).trim()]));
  const date = fields.get("date") ?? "", kind = fields.get("kind") ?? "";
  const where = (fields.get("where") ?? "").split(",").map((s) => s.trim());
  const pull = fields.get("pull")?.split(",").map((s) => s.trim()) ?? [];
  const text = body.trim().replace(/\s+/g, " ");
  const bad: string[] = [];
  const day = new Date(`${date}T00:00:00Z`);
  if (!head) bad.push('has to start with "---", the fields date, kind and where, and "---"');
  else {
    for (const k of fields.keys()) if (!["date", "kind", "where", "pull"].includes(k)) bad.push(`unknown field "${k}"`);
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(+day) || day.toISOString().slice(0, 10) !== date) bad.push('"date" has to be a day, such as 2027-01-31');
    else if (!file.startsWith(`${date}-`)) bad.push(`the name has to start with the date, ${date}-`);
    if (!Object.hasOwn(KINDS, kind)) bad.push(`"kind" has to be one of ${Object.keys(KINDS).join(", ")}`);
    if (where.some((w) => !Object.hasOwn(PLACES, w))) bad.push(`"where" has to be one or more of ${Object.keys(PLACES).join(", ")}`);
    if (pull.some((p) => !/^\d+$/.test(p))) bad.push('"pull" has to be the number of a pull request, or left out');
  }
  if (!text) bad.push("has no text");
  if (text.length > MOST) bad.push(`has ${text.length} characters, and ${MOST} are the most`);
  if (/^\s*([-*#>]|\d+\.) /m.test(body)) bad.push("has to be plain sentences, without lists and headings");
  if (/\]\((?!https?:)/.test(text)) bad.push("a link has to be a whole address, https://...");
  return { change: { file, date, kind, where, pull, text } as Change, bad: bad.map((b) => `changes/${file}: ${b}`) };
}

const day = (date: string, o: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });

/** The whole CHANGELOG.md: the newest month first, in it by kind, in that the newest day first. */
export function write(all: Change[]): string {
  const months = [...new Set(all.map((c) => c.date.slice(0, 7)))].sort().reverse();
  const line = (c: Change) => `- **${c.where.map((w) => PLACES[w]).join(", ")}:** ${c.text} (${day(c.date, { day: "numeric", month: "short" })}${c.pull.map((p) => `, [#${p}](${REPO}/pull/${p})`).join("")})`;
  const order = (a: Change, b: Change) => (a.date === b.date ? (a.file < b.file ? -1 : 1) : a.date < b.date ? 1 : -1);
  return [
    "# Changelog",
    "<!-- Made by `pnpm changelog` from the files in changes/. Do not edit it by hand. -->",
    "What is new in StemBlocks, month by month. The site and the Studio on it change on the day that is named. The apps get a change with their next version, and the packages with their next release on npm.",
    "**Breaking** means that you have to do something, or that a document has to change. The document format can change in any 0.x version.",
    ...months.flatMap((m) => [
      `## ${day(`${m}-01`, { month: "long", year: "numeric" })}`,
      ...(Object.keys(KINDS) as Change["kind"][]).flatMap((k) => {
        const some = all.filter((c) => c.kind === k && c.date.startsWith(m)).sort(order);
        return some.length ? [`### ${KINDS[k]}`, some.map(line).join("\n")] : [];
      }),
    ]),
  ].join("\n\n") + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL("../", import.meta.url);
  const page = new URL("CHANGELOG.md", root);
  const files = readdirSync(new URL("changes/", root)).sort();
  const read = files.map((f) => parse(f, readFileSync(new URL(`changes/${f}`, root), "utf8")));
  const bad = read.flatMap((r) => r.bad);
  if (!bad.length) {
    const text = write(read.map((r) => r.change));
    if (!process.argv.includes("--check")) writeFileSync(page, text);
    else if (readFileSync(page, "utf8").replaceAll("\r\n", "\n") !== text) bad.push("CHANGELOG.md is not what changes/ says. Run: pnpm changelog");
  }
  for (const b of bad) console.error(b);
  console.log(`${files.length} changes, ${bad.length} problems`);
  if (bad.length) process.exitCode = 1;
}
