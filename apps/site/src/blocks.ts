import type { StemDoc } from "@stemblocks/core";
import { translate } from "../../../packages/core/src/translate.ts";
import type { Lang } from "./i18n/langs.ts";
import { packOf } from "./i18n/pack.ts";
import list from "virtual:blocks";
import { categoriesIn, categoriesOf, inOrder } from "@stemblocks/studio/catalog";
import { keep } from "./ui/keep.ts";
import { needs } from "./needs.ts";

const files = new Map(Object.entries(import.meta.glob<StemDoc>("../../../blocks/json/*.json", { import: "default" })));

/** The sentences of a block in another language. A block without them stays English. */
const lists = new Map(Object.entries(import.meta.glob<Record<string, string>>("../../../blocks/id/*.id.json", { import: "default" })));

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
  const load = lang === "en" ? undefined : lists.get(`../../../blocks/${lang}/${id}.${lang}.json`);
  if (!load) return NONE;
  const p = words.get(`${lang}/${id}`) ?? load();
  words.set(`${lang}/${id}`, p);
  return keep(p);
}
const got = new Map<string, Promise<StemDoc>>();
/** The same promise each time, so that React can wait for it. */
export function docOf(id: string, lang: Lang = "en"): Promise<StemDoc> {
  const load = files.get(`../../../blocks/json/${id}.json`);
  const key = `${lang}/${id}`;
  const p = got.get(key) ?? (typeof load === "function" ? Promise.all([load(), wordsOf(id, lang)]) : undefined)?.then(([doc, w]) => (lang === "en" ? doc : translate(doc, w))).then((doc) => needs(doc).then(() => doc)) ?? Promise.reject(new Error(`There is no block "${id}"`));
  got.set(key, p);
  return keep(p);
}
/** After a failure, so that the next docOf() asks again. Not done by docOf() itself: use() would then ask without end. */
export function forget(id: string, lang: Lang): void {
  got.delete(`${lang}/${id}`);
  words.delete(`${lang}/${id}`);
}
