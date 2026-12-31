/**
 * What the site and the blocks still lack in Indonesian, and what no longer fits its English.
 *   node scripts/translations.ts                 checks everything. Fails only when a translation is broken, not when one is missing
 *   node scripts/translations.ts todo <block>    prints the sentences of a block that have no translation yet, as JSON
 *   node scripts/translations.ts todo site        the same for the pages of the site. Also: elements, studio
 *   node scripts/translations.ts blocks <id...>  checks these blocks only
 */
import { existsSync, globSync, readdirSync, readFileSync } from "node:fs";
import { SUBJECTS } from "../apps/site/src/subjects.ts";
import { TRY } from "../apps/site/src/try.ts";
import { DEMOS, demoOf } from "../apps/site/src/elements/demos.ts";
import { GROUPS } from "../apps/site/src/elements/groups.ts";
import { firstBlock, STEPS } from "../apps/site/src/docs/first-block.ts";
import { KITS } from "../apps/site/src/home/kit.ts";
import { STARTER_DOC } from "../apps/site/src/home/starter-doc.ts";
import { AFTER_DOC, BEFORE_DOC } from "../apps/site/src/ui/skill-docs.ts";
import { common, docs, elements, names as topicNames, PAGES, sections, type FieldRow } from "../apps/site/build/content.ts";
import { BINDERS, BUILTINS } from "../packages/core/src/expr.ts";
import { categoriesIn } from "../packages/studio/src/catalog.ts";
import { compileBlock } from "../packages/core/src/block.ts";
import { atLevel, levelsIn, type LevelFile } from "../packages/core/src/levels.ts";
import { sentences, translate, type Dictionary } from "../packages/core/src/translate.ts";
import type { StemDoc } from "../packages/core/src/types.ts";

const root = new URL("../", import.meta.url);
const json = (p: string) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
/** Models that only the front pages of the site show */
const MODELS = "apps/site/src/front/models/";
const models = readdirSync(new URL(MODELS, root)).filter((f) => f.endsWith(".id.json")).map((f) => f.slice(0, -8));
const docOf = (id: string): StemDoc => json(models.includes(id) ? `${MODELS}${id}.json` : `blocks/json/${id}.json`);
const listOf = (id: string): Dictionary => {
  const f = models.includes(id) ? `${MODELS}${id}.id.json` : `blocks/id/${id}.id.json`;
  return existsSync(new URL(f, root)) ? json(f) : {};
};
const levelsOf = (id: string): LevelFile | undefined => (existsSync(new URL(`blocks/levels/${id}.json`, root)) ? json(`blocks/levels/${id}.json`) : undefined);
/** The block as each of its levels sees it */
const docsOf = (id: string): StemDoc[] => {
  const f = levelsOf(id);
  return f ? [docOf(id), ...levelsIn(f).filter((l) => l !== f.own).map((l) => atLevel(docOf(id), f, l))] : [docOf(id)];
};
const wanted = (id: string) => [...new Set([...docsOf(id).flatMap(sentences), ...(TRY[id] ? [TRY[id].say] : []), ...Object.values(levelsOf(id)?.levels ?? {}).flatMap((l) => [...l.courses, ...(l.try ? [l.try.say] : [])])])];

/** Values, links and maths have to come through untouched. Their order may change. */
const fixed = (s: string) => [...s.matchAll(/\{[^}\s][^}]*\}|\]\([^)]*\)|(?<!\\)\$(?:[^$\\]|\\[^])+\$|<\/?\w+\/?>/g)].map((m) => m[0].replace(/\\text\{[^}]*\}/g, "")).sort().join(" ");
const bad: string[] = [];
const fits = (where: string, en: string, id: string) => {
  if (fixed(en) !== fixed(id)) bad.push(`${where}: values, links or maths differ\n    ${en}\n    ${id}`);
  if (!id.trim()) bad.push(`${where}: is empty: ${en}`);
  if (/—/.test(id)) bad.push(`${where}: has an em dash: ${id}`);
};
function block(id: string) {
  const list = listOf(id);
  const all = wanted(id);
  for (const s of all) if (!Object.hasOwn(list, s)) bad.push(`${id}: not translated: ${s}`);
  for (const [en, to] of Object.entries(list)) all.includes(en) ? fits(id, en, to) : bad.push(`${id}: not in the block any more: ${en}`);
  // Compiling reads every text. The physics does not depend on the language, so it is not run again
  const errors = (d: StemDoc) => new Set(compileBlock(d).issues.map((i) => `${i.level} ${i.path}: ${i.message}`));
  for (const doc of docsOf(id)) {
    const was = new Set([...errors(doc)].map((e) => e.slice(0, e.indexOf(":"))));
    for (const e of errors(translate(doc, list))) if (!was.has(e.slice(0, e.indexOf(":")))) bad.push(`${id}: new in Indonesian: ${e}`);
  }
}
/** Sentences in the code: say("..."), a name in a table that is said later marked with word("..."), and <Said of="..."> */
function said(folder: string): Set<string> {
  const used = new Set<string>();
  for (const f of globSync(folder.endsWith(".tsx") ? folder : `${folder}/**/*.{ts,tsx}`, { cwd: root })) {
    const src = readFileSync(new URL(f, root), "utf8");
    for (const m of src.matchAll(/(?:\b(?:say|word|head)|\bsayAt\(at\)|\buseSay\(\))\(\s*(?:at, )?("(?:[^"\\]|\\.)*")(?:, ("(?:[^"\\]|\\.)*"))?|<Said\s+of=("[^"]*"|\{"(?:[^"\\]|\\.)*"\})/g))
      for (const s of [m[1], m[3]?.replace(/^\{|\}$/g, ""), src.startsWith("head", m.index) ? m[2] : undefined]) if (s) used.add(m[3]?.[0] === '"' ? s.slice(1, -1) : JSON.parse(s));
  }
  return used;
}
/** Compares them with the list of the language. */
function code(folder: string, files: string[], more: readonly string[] = [], open: string[] = []) {
  const lists = files.filter((f) => existsSync(new URL(f, root))).map((f): [string, Dictionary] => [f, json(f)]);
  const list: Dictionary = Object.assign({}, ...lists.map(([, l]) => l));
  // Each file on its own: when both have a sentence, one would hide the other
  for (const [f, l] of lists) for (const [en, to] of Object.entries(l)) fits(f, en, to);
  const used = new Set<string>(more);
  for (const s of said(folder)) used.add(s);
  for (const s of used) if (!Object.hasOwn(list, s)) open.push(s), bad.push(`${folder}: not translated: ${s}`);
  for (const s of Object.keys(list)) if (!used.has(s)) bad.push(`${folder}: not used any more: ${s}`);
  return open;
}
/** What the site says from tables: its small documents, and the names of categories and groups */
const tables = () => [
  ...KITS.flatMap((k) => [k.name, ...sentences(k.base as never), ...k.extras.flatMap((e) => [e.name, e.what, ...sentences(e.patch as never)])]),
  ...[STARTER_DOC, BEFORE_DOC, AFTER_DOC].flatMap(sentences),
  // Shared with the Studio: the theme switch, the copy button
  ...said("packages/studio/src/ui/{copy,theme}.tsx"), ...PAGES.flatMap(([, title, note]) => [title, note]), "Other",
  ...categoriesIn(ids.map((id) => ({ id, title: "", topics: docOf(id).topics ?? [] }))), ...docs().map((d) => d.group), ...GROUPS.flatMap((g) => [g.name, g.about]),
];
const inside = (r: FieldRow): string[] => [r.doc, ...r.type.split(", or "), ...(r.fields ?? []).flatMap(inside)];
/** The elements, their fields and demos, and the tables in the docs */
const parts = () => [
  ...elements().flatMap((e) => [e.doc, ...e.fields.flatMap(inside)]), ...[...common(), ...sections()].flatMap(inside),
  ...Object.entries(DEMOS).flatMap(([type, d]) => [d.say, ...sentences(demoOf(type) as StemDoc).filter((s) => s !== `The element ${type}` && s !== d.say.replace(/`/g, "")), ...(d.pick ?? []).flatMap((p) => [p.label, ...p.values.filter((v) => typeof v === "string").map((v) => v.replace(/^\w/, (c) => c.toUpperCase()))])]),
  ...STEPS.flatMap((_, i) => sentences(firstBlock(i + 1))),
  ...Object.values(BINDERS).map((d) => d.slice(d.indexOf(": ") + 2)),
  ...Object.entries(BUILTINS).map(([name, b]) => (b.units || b.doc.startsWith(`${name}(`) ? (b.doc.includes(":") ? b.doc.slice(b.doc.indexOf(":") + 2) : "x, kept between low and high") : b.doc)),
];
const site = (open?: string[]) => {
  // Only the docs and the elements load the second file
  const [near, far] = [json("apps/site/src/i18n/id.json"), json("apps/site/src/i18n/id-elements.json")] as Dictionary[];
  const own = new Set(parts());
  for (const s of [...said("apps/site/src"), ...tables()]) if (Object.hasOwn(far, s) && !Object.hasOwn(near, s) && !own.has(s)) bad.push(`id-elements.json: belongs into id.json: ${s}`);
  return code("apps/site/src", ["apps/site/src/i18n/id.json", "apps/site/src/i18n/id-elements.json"], [...new Set([...tables(), ...parts()])].filter((s) => /\p{L}{2}/u.test(s)), open);
};

const [what, ...names] = process.argv.slice(2);
const ids = readdirSync(new URL("blocks/json/", root)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
if (what === "todo" && (names[0] === "site" || names[0] === "elements" || names[0] === "studio")) {
  const all = names[0] === "studio" ? code("packages/studio/src", ["packages/studio/src/i18n/id.json"]) : site();
  const far = new Set(parts());
  const near = new Set(tables());
  console.log(JSON.stringify(Object.fromEntries(all.filter((s) => names[0] === "studio" || (far.has(s) && !near.has(s)) === (names[0] === "elements")).map((s) => [s, ""])), null, 2));
} else if (what === "todo") {
  const list = listOf(names[0]);
  console.log(JSON.stringify(Object.fromEntries(wanted(names[0]).filter((s) => !Object.hasOwn(list, s)).map((s) => [s, ""])), null, 2));
} else {
  const called = topicNames();
  for (const id of names.length ? names : ids) {
    block(id);
    for (const lang of ["en", "id"] as const) if (!called[id]?.[lang]) bad.push(`${id}: has no name for search engines (${lang}) in apps/site/src/i18n/names.json`);
  }
  if (!names.length) models.forEach(block);
  if (what !== "blocks") {
    const fields = categoriesIn(ids.map((id) => ({ id, title: "", topics: docOf(id).topics ?? [] })));
    for (const f of fields) if (f !== "Other" && !SUBJECTS.some((s) => s.field === f)) bad.push(`${f}: has no page in apps/site/src/subjects.ts`);
    for (const s of SUBJECTS) if (!fields.includes(s.field)) bad.push(`subjects.ts: no block is in the category ${s.field}`);
    site();
    code("packages/studio/src", ["packages/studio/src/i18n/id.json"]);
  }
  for (const b of bad) console.error(b);
  console.log(`${bad.length} problems`);
  // What is missing is shown in English, so it stops nobody who does not speak the language. What is broken does
  if (bad.some((b) => !/: not (?:translated|used any more|in the block any more): /.test(b))) process.exitCode = 1;
}
