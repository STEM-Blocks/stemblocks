/**
 * The levels of the blocks: blocks/levels/<block>.json says for which school levels a block is made, and what each level changes.
 *   node scripts/levels.ts                    checks the form and the words of all of them, in a second
 *   node scripts/levels.ts <block...>         checks these, with the physics and the layout of every level
 *   node scripts/levels.ts write <folder> [block...]   writes each level as a whole document, <block>.<level>.json, to check or draw
 *   node scripts/levels.ts list               a table of all blocks and their levels
 * docs/LEVELS.md says what a level should be like.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { check } from "../packages/core/src/check.ts";
import { atLevel, isLevel, LEVELS, levelsIn, type Level, type LevelFile } from "../packages/core/src/levels.ts";
import type { StemDoc } from "../packages/core/src/types.ts";

const root = new URL("../", import.meta.url);
const json = (p: string) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const ids = readdirSync(new URL("blocks/json/", root)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
const docOf = (id: string): StemDoc => json(`blocks/json/${id}.json`);
const fileOf = (id: string): LevelFile | undefined => (existsSync(new URL(`blocks/levels/${id}.json`, root)) ? json(`blocks/levels/${id}.json`) : undefined);

/** What a reader of this level can take at once. `words` is for one sentence. */
const MOST: Partial<Record<Level, { controls: number; charts: number; equations: number; beats: number; words: number }>> = {
  sd: { controls: 2, charts: 0, equations: 0, beats: 4, words: 14 },
  smp: { controls: 3, charts: 1, equations: 1, beats: 5, words: 20 },
  sma: { controls: 5, charts: 2, equations: 4, beats: 6, words: 26 },
};
/** Long sentences of the story, without the inside of values, links and maths */
const long = (text: string, most: number) => text.replace(/\{[^}]*\}|\$[^$]*\$/g, "5").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").split(/(?<=[.?!:;])\s+/).filter((s) => s.split(/\s+/).length > most);
type Beat = { id?: string; say?: string; show?: string[]; ask?: { question?: string; reply?: string; options?: { text?: string; reply?: string }[] } };

function form(id: string): string[] {
  const bad: string[] = [];
  const file = fileOf(id);
  if (!file) return [`${id}: has no blocks/levels/${id}.json`];
  if (!isLevel(file.own) || !file.levels?.[file.own]) return [`${id}: "own" has to be one of its levels`];
  for (const k of Object.keys(file)) if (k !== "own" && k !== "levels") bad.push(`${id}: unknown field "${k}"`);
  // People come because a mechanism confuses them. The name says which one, and the questions stand in the story
  for (const t of [docOf(id).title, ...Object.values(file.levels).map((e) => e.patch?.title)]) if (typeof t === "string" && t.trim().endsWith("?")) bad.push(`${id}: a title names what is explained, it does not ask: ${t}`);
  for (const [level, e] of Object.entries(file.levels)) {
    const at = `${id} ${level}`;
    if (!isLevel(level)) { bad.push(`${at}: is no level. The levels are ${LEVELS.join(", ")}`); continue; }
    for (const k of Object.keys(e)) if (!["courses", "patch", "try"].includes(k)) bad.push(`${at}: unknown field "${k}"`);
    if (!e.courses?.length || e.courses.some((c) => typeof c !== "string" || !c.trim())) bad.push(`${at}: "courses" has to say where it is taught`);
    if ("try" in e && (!e.try || typeof e.try.say !== "string" || !e.try.say.trim() || !e.try.patch || typeof e.try.patch !== "object" || Array.isArray(e.try.patch))) bad.push(`${at}: "try" needs a sentence in "say" and a "patch"`);
    if (level === file.own) {
      if (e.try) bad.push(`${at}: the change worth trying at this level stands in apps/site/src/try.ts`);
      if (e.patch) bad.push(`${at}: the document is written for this level, so change the document and not a patch`);
      continue;
    }
    if (!e.patch) { bad.push(`${at}: needs a "patch". Without one it is the same block with another name`); continue; }
    for (const k of ["title", "about", "story"]) if (!e.patch[k]) bad.push(`${at}: the patch has no "${k}" of its own`);
    for (const k of ["id", "stem", "$schema", "topics"]) if (k in e.patch) bad.push(`${at}: the patch must leave "${k}" alone`);
    if ((docOf(id) as StemDoc).learn && !e.patch.learn) bad.push(`${at}: the block has "learn", and the patch brings none for its own story`);
    let doc: StemDoc;
    try { doc = atLevel(docOf(id), file, level); } catch (x) { bad.push(`${at}: ${(x as Error).message}`); continue; }
    const most = MOST[level];
    const beats = (doc.story ?? []) as Beat[];
    if (!beats.some((b) => b.ask)) bad.push(`${at}: the story asks nothing`);
    if (!most) continue;
    const count = (what: string, n: number, max: number) => n > max && bad.push(`${at}: ${n} ${what}, and this level takes at most ${max}`);
    count("controls", Object.values(doc.params ?? {}).filter((p) => !p.hidden).length, most.controls);
    count("charts", Object.keys(doc.plots ?? {}).length, most.charts);
    count("equations", Object.keys(doc.equations ?? {}).length, most.equations);
    count("beats", beats.length, most.beats);
    const texts = [typeof doc.about === "string" ? doc.about : "", ...beats.flatMap((b) => [b.say, b.ask?.question, b.ask?.reply, ...(b.ask?.options ?? []).flatMap((o) => [o.text, o.reply])]), ...(doc.learn ?? []).flatMap((l) => [l.idea, l.because])].filter((t): t is string => !!t);
    for (const t of texts) {
      for (const s of long(t, most.words)) bad.push(`${at}: more than ${most.words} words in one sentence: ${s}`);
      if (level === "sd" && /\$/.test(t)) bad.push(`${at}: maths in a text: ${t}`);
    }
  }
  return bad;
}
function write(folder: string, some: string[]): void {
  mkdirSync(folder, { recursive: true });
  for (const id of some) {
    const file = fileOf(id);
    if (file) for (const l of levelsIn(file)) writeFileSync(`${folder}/${id}.${l}.json`, JSON.stringify(atLevel(docOf(id), file, l), null, 1));
  }
}

const [what, ...rest] = process.argv.slice(2);
if (what === "write") {
  if (!rest[0]) throw new Error("Say into which folder");
  write(rest[0], rest.length > 1 ? rest.slice(1) : ids);
} else if (what === "list") {
  for (const id of ids) {
    const f = fileOf(id);
    console.log(`${id.padEnd(44)}${LEVELS.map((l) => (!f?.levels[l] ? "." : l === f.own ? l.toUpperCase() : l).padEnd(5)).join("")}`);
  }
} else {
  const some = process.argv.slice(2);
  const bad = (some.length ? some : ids).flatMap(form);
  for (const f of readdirSync(new URL("blocks/levels/", root))) if (!ids.includes(f.replace(/\.json$/, ""))) bad.push(`blocks/levels/${f}: there is no such block`);
  if (some.length) for (const id of some) {
    const file = fileOf(id);
    if (file) for (const l of levelsIn(file)) {
      const r = check(atLevel(docOf(id), file, l));
      for (const i of r.issues) if (l !== file.own || i.level === "error") bad.push(`${id} ${l}: ${i.level} ${i.path}: ${i.message}${i.hint ? ` (${i.hint})` : ""}`);
    }
  }
  for (const b of bad) console.error(b);
  console.log(`${bad.length} problems`);
  if (bad.length) process.exitCode = 1;
}
