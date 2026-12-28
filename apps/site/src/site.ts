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
/** Title, description and preview of the page that is open, in its language. Give the title and the description in English. */
export function head(at: At, title: string, description: string, image = "/og/home.png"): MetaDescriptor[] {
  const lang = langOf(at.location.pathname);
  const path = bare(at.location.pathname).replace(/(.)\/$/, "$1");
  const say = sayAt(at);
  const [own, about] = [say(title), say(description)];
  const here = full(inLang(path, lang));
  return [
    { title: path === "/" ? own : `${own} | StemBlocks` },
    { name: "description", content: about },
    { tagName: "link", rel: "canonical", href: here },
    ...langs.map((l) => ({ tagName: "link", rel: "alternate", hrefLang: l, href: full(inLang(path, l)) }) as MetaDescriptor),
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: full(path) },
    { property: "og:type", content: "website" }, { property: "og:site_name", content: "StemBlocks" }, { property: "og:locale", content: lang === "id" ? "id_ID" : "en_GB" },
    { property: "og:title", content: own }, { property: "og:description", content: about }, { property: "og:url", content: here },
    { property: "og:image", content: full(image) }, { property: "og:image:width", content: "1200" }, { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}
