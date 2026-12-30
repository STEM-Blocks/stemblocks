import { literal } from "../literal.ts";

/**
 * The languages of the site. English stands at the root and each other one below its code: /id/blocks. A new language is a line here,
 * a route in routes.ts, a layout such as id.tsx and its files.
 */
export const LANGS = {
  en: { name: "English", zones: [] },
  id: { name: "Bahasa Indonesia", zones: ["Asia/Jakarta", "Asia/Pontianak", "Asia/Makassar", "Asia/Jayapura"] },
} satisfies Record<string, { name: string; /** Where people read it, for those whose device speaks another language */ zones: string[] }>;
export type Lang = keyof typeof LANGS;
export const langs = Object.keys(LANGS) as Lang[];
export const others = langs.filter((l) => l !== "en");
const PREFIX = new RegExp(`^/(${others.join("|")})(?=/|$)`);

export const langOf = (path: string): Lang => (PREFIX.exec(path)?.[1] as Lang | undefined) ?? "en";
/** The address without its language: /id/blocks and /blocks are the same page. */
export const bare = (path: string): string => path.replace(PREFIX, "") || "/";
export const inLang = (path: string, lang: Lang): string => {
  const own = bare(path);
  return lang === "en" ? own : `/${lang}${own === "/" ? "" : own}`;
};

const KEY = "lang";
/** A choice counts more than the language of the device, on every later visit. */
export function choose(lang: Lang): void {
  // Someone who came by the footer needs the switch from now on, to get back
  const { dataset } = document.documentElement;
  if (lang !== "en") dataset.langs = [...new Set(["en", ...(dataset.langs?.split(" ") ?? []), lang])].join(" ");
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Without storage the address keeps the language
  }
}
/**
 * Runs in the head before anything is painted. An address without a language opens in the one that the reader chose, or that the device
 * speaks. An address with one is kept, unless the reader has chosen another. The languages that make sense here go to the switch.
 * The language it goes to also stands on the page, for the script after this one (front/roles.ts).
 */
export const first = (base: string): string => `(function(d,base,zones){var all=Object.keys(zones),p=location.pathname.slice(base.length),m=p.match(/^(${others.join("|")})(?=\\/|$)/),here=m?m[1]:"en",c=null,zone="";if(/[?&]b=/.test(location.search)||/^(?:(?:${others.join("|")})\\/)?embed(?:\\/|$)/.test(p))return;try{c=localStorage.getItem("${KEY}")}catch(e){}try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){}if(all.indexOf(c)<0)c=null;var own=(navigator.languages||[navigator.language||""]).map(function(l){return l.slice(0,2).toLowerCase()}).filter(function(l){return all.indexOf(l)>=0});var near=all.filter(function(l){return l==="en"||l===here||l===c||own.indexOf(l)>=0||zones[l].indexOf(zone)>=0});if(near.length>1)d.dataset.langs=near.join(" ");var to=c||(here==="en"?own[0]:here)||here;if(to!==here)d.lang=to,location.replace(base+(to==="en"?"":to+"/")+(m?p.slice(m[0].length+1):p)+location.search+location.hash)})(document.documentElement,${literal(base)},${literal(Object.fromEntries(langs.map((l) => [l, LANGS[l].zones])))})`;
/** Shows the languages of the switch that `first` found. */
export const SHOW = langs.map((l) => `:root[data-langs~="${l}"] .langs [lang="${l}"]`).join(",") + "{display:inline-flex}";
