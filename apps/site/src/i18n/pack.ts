/** What a language brings. The layout of the language puts it here before a page of it is shown, so that other readers never load it. */
import { sayer, type Dictionary, type Say } from "@sulur/stemblocks-studio/ui/words";
import { useLocation } from "react-router";
import type { DocMeta } from "../../build/content.ts";
import { langOf, type Lang } from "./langs.ts";

export type Titles = Readonly<Record<string, { name: string; title: string; about: string }>>;
type Pack = { words: Record<string, string>; say: Say; blocks: Titles; docs?: readonly DocMeta[] };
const packs = new Map<Lang, Pack>();
export const packOf = (lang: Lang): Pack => {
  let p = packs.get(lang);
  if (!p) {
    const words: Record<string, string> = {};
    packs.set(lang, (p = { words, say: sayer(words), blocks: {} }));
  }
  return p;
};
export function bring(lang: Lang, { words, ...more }: { words?: Dictionary; blocks?: Titles; docs?: readonly DocMeta[] }): void {
  const p = packOf(lang);
  Object.assign(p.words, words);
  Object.assign(p, more);
}
export const useLang = (): Lang => langOf(useLocation().pathname);
/** A number with two decimals, as the language writes it. */
export const two = (v: number, lang: Lang): string => v.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The words for texts inside a document that the site itself makes. Undefined in English. */
export const wordsIn = (lang: Lang): Dictionary | undefined => (lang === "en" ? undefined : packOf(lang).words);
