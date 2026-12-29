import "@sulur/stemblocks-react/styles.css";
import "../styles/live.css";
import "../styles/docs.css";
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@ui-sdk/react/drawer";
import english from "virtual:docs";
import type { MDXContent } from "mdx/types";
import { use, useEffect, useState } from "react";
import { useParams, type MetaArgs } from "react-router";
import { langOf, type Lang } from "../i18n/langs.ts";
import { word } from "../i18n/word.ts";
import { packOf, useLang } from "../i18n/pack.ts";
import { Link } from "../ui/link.tsx";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import type { DocMeta, Heading } from "../../build/content.ts";
import { head, REPO, sayAt, trail } from "../site.ts";
import { Copy } from "@sulur/stemblocks-studio/ui/copy";
import { Bars, Cross } from "../ui/icons.tsx";
import { mdx } from "../ui/mdx.tsx";
import Lost from "./lost.tsx";
import { today } from "../release.ts";

const pages = import.meta.glob<MDXContent>("../../content/docs/**/*.mdx", { import: "default" });
const sources = import.meta.glob<string>("../../content/docs/**/*.mdx", { query: "?raw", import: "default" });
// Each language has its own table, with the names of the English files
const others = import.meta.glob<MDXContent>("../../content/*/docs/**/*.mdx", { import: "default" });
const otherSources = import.meta.glob<string>("../../content/*/docs/**/*.mdx", { query: "?raw", import: "default" });
const docsOf = (lang: Lang): readonly DocMeta[] => packOf(lang).docs ?? english;
/** Its place in the folder of the site */
const fileOf = (d: DocMeta, lang: Lang) => `content/${d.own ? `${lang}/` : ""}docs/${d.file}`;
const got = new Map<string, Promise<MDXContent>>();
const pageOf = (d: DocMeta, lang: Lang) => {
  const file = `../../${fileOf(d, lang)}`;
  const p = got.get(file) ?? (d.own ? others : pages)[file]();
  got.set(file, p);
  return p;
};
const at = (d: DocMeta) => `/docs${d.path ? `/${d.path}` : ""}`;
const find = (lang: Lang, path = "") => docsOf(lang).find((d) => d.path === path.replace(/\/$/, ""));

export function meta(at: MetaArgs) {
  const d = find(langOf(at.location.pathname), at.params["*"]);
  const say = sayAt(at);
  return d ? [
    ...head(at, d.path ? d.title : word("Docs: a React library for physics simulations"), d.description),
    ...(d.path ? [trail(at, [[say("Docs"), "/docs"], [d.title, `/docs/${d.path}`]])] : []),
  ] : [{ title: `${say("No such page")} | StemBlocks` }];
}
export default function Docs() {
  const lang = useLang();
  const d = find(lang, useParams()["*"]);
  return d ? <Page key={d.path} d={d} /> : <Lost />;
}
function Page({ d }: { d: DocMeta }) {
  const say = useSay();
  const lang = useLang();
  const docs = docsOf(lang);
  const Content = use(pageOf(d, lang));
  const i = docs.indexOf(d);
  const [prev, next] = [docs[i - 1], docs[i + 1]];
  const source = async () => {
    const src = today(await (d.own ? otherSources : sources)[`../../${fileOf(d, lang)}`]());
    return `# ${d.title}\n\n${d.description}\n\n${src.replace(/^---[\s\S]*?\n---\n*/, "")}`;
  };
  return (
    <div className="docs">
      <div className="docs-side"><Side now={d} /></div>
      <main id="main" className="docs-main" tabIndex={-1}>
        <Small now={d} />
        <header>
          <div className="docs-title-row">
            <h1>{d.title}</h1>
            <Copy text={source}>{say("Copy as Markdown")}</Copy>
          </div>
          {d.description && <p>{d.description}</p>}
        </header>
        {lang !== "en" && !d.own && <p className="note" data-kind="care">{say("This page is in English for now.")}</p>}
        {/* The page comes from a fixed table, one component for each file */}
        {/* oxlint-disable-next-line react/static-components */}
        <article className="prose" lang={d.own ? undefined : "en"}><Content components={mdx} /></article>
        <footer>
          <a href={`${REPO}/edit/main/apps/site/${fileOf(d, lang)}`}>{say("Edit this page on GitHub")}</a>
          <nav aria-label={say("Pages before and after")}>
            {prev ? <Link to={at(prev)} rel="prev" viewTransition prefetch="intent"><small>{say("Previous")}</small>{prev.title}</Link> : <span />}
            {next && <Link to={at(next)} rel="next" viewTransition prefetch="intent"><small>{say("Next")}</small>{next.title}</Link>}
          </nav>
        </footer>
      </main>
      <div className="docs-toc">{d.toc.length > 1 && <Toc toc={d.toc} />}</div>
    </div>
  );
}
function Side({ now }: { now: DocMeta }) {
  const say = useSay();
  const docs = docsOf(useLang());
  const groups = [...new Set(docs.map((d) => d.group))];
  return (
    <nav aria-label={say("Docs")}>
      {groups.map((g) => (
        <section key={g}>
          <h2>{g}</h2>
          <ul>{docs.filter((d) => d.group === g).map((d) => <li key={d.path}><Link to={at(d)} aria-current={d === now ? "page" : undefined} viewTransition prefetch="intent">{d.title}</Link></li>)}</ul>
        </section>
      ))}
    </nav>
  );
}
function Small({ now }: { now: DocMeta }) {
  const say = useSay();
  const [open, setOpen] = useState(false);
  return (
    <div className="docs-small">
      <Drawer side="left" open={open} onOpenChange={setOpen}>
        <DrawerTrigger className="tool"><Bars /><span>{now.group}</span></DrawerTrigger>
        <DrawerBackdrop className="shade" />
        <DrawerContent className="sheet">
          <div className="sheet-head"><DrawerTitle>{say("Docs")}</DrawerTitle><DrawerClose className="tool" aria-label={say("Close")}><Cross /></DrawerClose></div>
          <Side now={now} />
        </DrawerContent>
      </Drawer>
    </div>
  );
}
/** The heading that was last above the upper third of the window is the open one. */
function Toc({ toc }: { toc: Heading[] }) {
  const say = useSay();
  const [now, set] = useState<string | undefined>(toc[0]?.id);
  useEffect(() => {
    let wait = 0;
    const look = () => {
      wait = 0;
      const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const past = toc.filter((h) => (document.getElementById(h.id)?.getBoundingClientRect().top ?? Infinity) < innerHeight * 0.3);
      set((end ? toc.at(-1) : (past.at(-1) ?? toc[0]))?.id);
    };
    const later = () => void (wait ||= requestAnimationFrame(look));
    look();
    addEventListener("scroll", later, { passive: true });
    return () => {
      removeEventListener("scroll", later);
      cancelAnimationFrame(wait);
    };
  }, [toc]);
  return (
    <nav aria-label={say("On this page")}>
      <h2>{say("On this page")}</h2>
      <ul>{toc.map((h) => <li key={h.id} data-level={h.level}><a href={`#${h.id}`} aria-current={h.id === now ? "location" : undefined}>{h.text}</a></li>)}</ul>
    </nav>
  );
}
