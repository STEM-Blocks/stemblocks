/** Texts in another language. Pages of the site say them through ui/words.tsx, the Studio through say() below. */
/** The words of a page in another language, by the English ones. A sentence that is missing stays English. */
export type Dictionary = Readonly<Record<string, string>>;
/** say("{n} blocks", { n: 3 }) */
export type Say = (english: string, values?: Readonly<Record<string, string | number>>) => string;

export const sayer = (words: Dictionary = {}): Say => (english, values) => {
  const s = (Object.hasOwn(words, english) && words[english]) || english;
  return values ? s.replace(/\{(\w+)\}/g, (all, k: string) => (Object.hasOwn(values, k) ? String(values[k]) : all)) : s;
};
/** Marks a sentence in a table that is said later, so that the check of the translations finds it. */
export const word = <T extends string>(english: T): T => english;

/** Each language is loaded only by the people who read it. */
const PACKS: Readonly<Record<string, () => Promise<Dictionary>>> = {
  id: () => import("./i18n/id.json").then((m) => m.default),
};
let now: Say = sayer();
/** For the Studio only: there is one on a page, so its language is a setting of the module, and models and callbacks can use it too.
 * Never call it while a module loads: the language is not known yet. Mark a sentence in a table with word('...'), and say it where it is shown. */
export const say: Say = (english, values) => now(english, values);

const got = new Map<string, Promise<Say>>();
/** Loads a language, and speaks it from then on. */
export function speak(lang = "en"): Promise<Say> {
  let p = got.get(lang);
  if (!p) got.set(lang, (p = (PACKS[lang]?.() ?? Promise.resolve({})).catch((): Dictionary => ({})).then(sayer)));
  return p;
}
export const speaks = (s: Say): void => void (now = s);
