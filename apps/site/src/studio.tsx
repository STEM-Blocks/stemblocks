/** The Studio on the site: the shared package, with what a browser can give it. */
import Studio from "@sulur/stemblocks-studio";
import type { Host } from "@sulur/stemblocks-studio/host";
import { skill } from "@sulur/stemblocks-studio/skill";
import { docOf, entriesIn } from "./blocks.ts";
import { useLang } from "./i18n/pack.ts";
import { inLang, type Lang } from "./i18n/langs.ts";
import { ON_NPM, url } from "./site.ts";
import { useMemo } from "react";

const hostIn = (lang: Lang): Host => ({
  kind: "web",
  lang,
  blocks: entriesIn(lang),
  // A link from the page of a block brings the level that was open there
  block: (id) => {
    const q = new URLSearchParams(location.search);
    return docOf(id, lang, q.get("block") === id ? q.get("level") : null);
  },
  still: (id, theme) => url(`/stills/${lang === "en" ? "" : `${lang}-`}${id}-${theme}.webp`),
  skill,
  page: () => location.href,
  app: url(`${inLang("/download", lang)}/`),
  onNpm: ON_NPM,
});
export default function Page() {
  const lang = useLang();
  const host = useMemo(() => hostIn(lang), [lang]);
  return <Studio key={lang} host={host} />;
}
