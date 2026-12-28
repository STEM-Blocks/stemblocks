import site from "virtual:site";
import type { MetaDescriptor } from "react-router";
import { bare, inLang, langOf, langs } from "./i18n/langs.ts";
import { packOf } from "./i18n/pack.ts";

export const REPO = "https://github.com/STEM-Blocks/stemblocks";
export const SPONSOR = "https://github.com/sponsors/soezyxstt";
export { ON_NPM } from "./release.ts";

/** An address on this site that a file or a plain link can use, with the base path in it. */
export const url = (path: string) => site.base + path.replace(/^\//, "");
/** The full address, for search engines and previews. Pages end with a slash, as the files are served. */
export const full = (path: string) => site.origin + url(path) + (path === "/" || /\.\w+$/.test(path) ? "" : "/");

/** What `meta` of a route gets */
type At = { location: { pathname: string } };
export const sayAt = (at: At) => packOf(langOf(at.location.pathname)).say;
/** Search results cut a description at about 160 characters. This one ends with a whole sentence, or else with a whole word. */
export function brief(text: string, most = 160): string {
  if (text.length <= most) return text;
  const cut = text.slice(0, most);
  const end = Math.max(...[". ", "? ", "! "].map((s) => cut.lastIndexOf(s)));
  return end > most * 0.7 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}
/** Facts for search engines, as schema.org writes them. */
export const facts = (data: Record<string, unknown>): MetaDescriptor => ({ "script:ld+json": { "@context": "https://schema.org", ...data } }) as MetaDescriptor;
/** The way to a page from the first one, which search results show in place of the address. Names in the language of the page, paths without it. */
export const trail = (at: At, steps: [name: string, path: string][]): MetaDescriptor =>
  facts({ "@type": "BreadcrumbList", itemListElement: steps.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: full(inLang(path, langOf(at.location.pathname))) })) });
/** Title, description and preview of the page that is open, in its language. Give the title and the description in English. `shared` is the title of a link in a chat, where another one is better there. */
export function head(at: At, title: string, description: string, image = "/og/home.png", shared = title): MetaDescriptor[] {
  const lang = langOf(at.location.pathname);
  const path = bare(at.location.pathname).replace(/(.)\/$/, "$1");
  const say = sayAt(at);
  const [own, about] = [say(title), brief(say(description))];
  const here = full(inLang(path, lang));
  return [
    { title: path === "/" ? own : `${own} | StemBlocks` },
    { name: "description", content: about },
    { tagName: "link", rel: "canonical", href: here },
    ...langs.map((l) => ({ tagName: "link", rel: "alternate", hrefLang: l, href: full(inLang(path, l)) }) as MetaDescriptor),
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: full(path) },
    { property: "og:type", content: "website" }, { property: "og:site_name", content: "StemBlocks" }, { property: "og:locale", content: lang === "id" ? "id_ID" : "en_GB" },
    { property: "og:title", content: say(shared) }, { property: "og:description", content: about }, { property: "og:url", content: here },
    { property: "og:image", content: full(image) }, { property: "og:image:width", content: "1200" }, { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}
