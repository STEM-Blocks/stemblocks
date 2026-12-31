import type { Level, LevelFile, StemDoc } from "@sulur/stemblocks";
import { atLevel } from "../../../packages/core/src/levels.ts";
import { translate } from "../../../packages/core/src/translate.ts";
import type { Lang } from "./i18n/langs.ts";
import { packOf } from "./i18n/pack.ts";
import list from "virtual:blocks";
import type { LevelTitles } from "../build/content.ts";
import { categoriesIn, categoriesOf, inOrder } from "@sulur/stemblocks-studio/catalog";
import { keep } from "./ui/keep.ts";
import { needs } from "./needs.ts";

const files = new Map(Object.entries(import.meta.glob<StemDoc>("../../../blocks/json/*.json", { import: "default" })));
/** Models that only the front pages show. They are not blocks of the library, so no list has them. */
const models = import.meta.glob<StemDoc>(["./front/models/*.json", "!./front/models/*.id.json"], { import: "default" });
const modelWords = import.meta.glob<Record<string, string>>("./front/models/*.id.json", { import: "default" });

/** The sentences of a block in another language. A block without them stays English. */
const lists = new Map(Object.entries(import.meta.glob<Record<string, string>>("../../../blocks/id/*.id.json", { import: "default" })));

/** What the other levels of a block change. Loaded only for a reader who picks one, or for the page of the block. */
const levelFiles = new Map(Object.entries(import.meta.glob<LevelFile>("../../../blocks/levels/*.json", { import: "default" })));

export const entries = inOrder(list);
export const entryOf = (id: string) => entries.find((e) => e.id === id);
const told = new Map<Lang, typeof entries>([["en", entries]]);
/** The same list with titles and descriptions in this language. */
export function entriesIn(lang: Lang): typeof entries {
  let all = told.get(lang);
  if (!all) {
    const { blocks } = packOf(lang);
    told.set(lang, (all = entries.map((e) => ({ ...e, ...blocks[e.id] }))));
  }
  return all;
}
const placed = new Map(entries.map((e) => [e.id, categoriesOf(e)]));
/** A block can stand in several */
export const fieldsOf = (id: string): string[] => placed.get(id) ?? [];
export const fields = categoriesIn(entries);

const NONE = keep(Promise.resolve({} as Record<string, string>));
const words = new Map<string, Promise<Record<string, string>>>();
export function wordsOf(id: string, lang: Lang): Promise<Record<string, string>> {
  const load = lang === "en" ? undefined : (lists.get(`../../../blocks/${lang}/${id}.${lang}.json`) ?? modelWords[`./front/models/${id}.${lang}.json`]);
  if (!load) return NONE;
  const p = words.get(`${lang}/${id}`) ?? load();
  words.set(`${lang}/${id}`, p);
  return keep(p);
}
const NO_FILE = keep(Promise.resolve(undefined));
const levelled = new Map<string, Promise<LevelFile | undefined>>();
/** The levels of a block, with their courses and patches. */
export function levelsOf(id: string): Promise<LevelFile | undefined> {
  const load = levelFiles.get(`../../../blocks/levels/${id}.json`);
  if (!load) return NO_FILE;
  const p = levelled.get(id) ?? load();
  levelled.set(id, p);
  return keep(p);
}
/** The level that a page asks for, if the block has it, and else its own. */
export const levelOf = (id: string, asked: string | null | undefined): Level => {
  const e = entryOf(id);
  return e?.levels.find((l) => l === asked) ?? e?.own ?? "s1";
};
const titles: Partial<Record<Lang, Promise<LevelTitles>>> = {};
/** What the blocks are called at levels other than their own. */
export const titlesOf = (lang: Lang): Promise<LevelTitles> => keep((titles[lang] ??= (lang === "id" ? import("virtual:levels.id") : import("virtual:levels")).then((m) => m.default)));
const got = new Map<string, Promise<StemDoc>>();
/** The same promise each time, so that React can wait for it. */
export function docOf(id: string, lang: Lang = "en", asked?: string | null): Promise<StemDoc> {
  const level = levelOf(id, asked);
  const own = level === entryOf(id)?.own;
  const load = files.get(`../../../blocks/json/${id}.json`) ?? models[`./front/models/${id}.json`];
  const key = `${lang}/${id}${own ? "" : `/${level}`}`;
  const p = got.get(key) ?? (typeof load === "function" ? Promise.all([load(), wordsOf(id, lang), own ? undefined : levelsOf(id)]) : undefined)?.then(([base, w, f]) => { const doc = f ? atLevel(base, f, level) : base; return lang === "en" ? doc : translate(doc, w); }).then((doc) => needs(doc).then(() => doc)) ?? Promise.reject(new Error(`There is no block "${id}"`));
  got.set(key, p);
  return keep(p);
}
/** After a failure, so that the next docOf() asks again. Not done by docOf() itself: use() would then ask without end. */
export function forget(id: string, lang: Lang): void {
  for (const k of got.keys()) if (k === `${lang}/${id}` || k.startsWith(`${lang}/${id}/`)) got.delete(k);
  levelled.delete(id);
  words.delete(`${lang}/${id}`);
}
