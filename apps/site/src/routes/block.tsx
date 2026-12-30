import "@sulur/stemblocks-react/styles.css";
import "../styles/live.css";
import "../styles/docs.css";
import "../styles/pages.css";
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import type { Ui } from "@sulur/stemblocks";
import { levelsIn, type Level } from "../../../../packages/core/src/levels.ts";
import { lazy, Suspense, use, useMemo, useState, type MouseEvent } from "react";
import { useHydrated } from "@sulur/stemblocks-studio/ui/hooks";
import { useParams, useSearchParams, type MetaArgs } from "react-router";
import { embedSnippet, embedUrl, type EmbedTheme } from "@sulur/stemblocks-studio/embed";
import { Copy } from "@sulur/stemblocks-studio/ui/copy";
import { Fold } from "@sulur/stemblocks-studio/ui/fold";
import { useRole } from "../front/roles.ts";
import { inLang, langOf, type Lang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { Link } from "../ui/link.tsx";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import credits from "virtual:credits";
import { docOf, entriesIn, entryOf, fieldsOf, levelOf, levelsOf, titlesOf, wordsOf } from "../blocks.ts";
import { reviewIssueUrl, type CreditPerson } from "../credits.ts";
import { blockAt, LEVEL_NAMES, stillAt } from "../levels.ts";
import { leadOf, TRY } from "../try.ts";
import { facts, full, head, REPO, sayAt, trail, url } from "../site.ts";
import { CodeBlock, snippet } from "../ui/code.tsx";
import { startOf } from "../stills.ts";
import { subjectOf } from "../subjects.ts";
import { capital } from "../ui/capital.ts";
import { json } from "../ui/json.ts";
import { Still } from "../ui/still.tsx";
import { live, Wake } from "../ui/wake.tsx";
import Lost from "./lost.tsx";

/** The model. Its first line says what to do first: it runs by itself, so the line names a setting, and that one is the first of all. */
function LiveBlock({ id, level }: { id: string; level: Level }) {
  const say = useSay();
  const { LiveBlock: Live } = use(live());
  const doc = use(docOf(id, useLang(), level));
  const lead = leadOf(id, doc);
  const name = lead && doc.params![lead].label;
  return <Live key={level} id={id} level={level} heading={1} ui={BESIDE} lead={lead} hint={typeof name === "string" ? <Hint lead={lead!} name={name} /> : undefined} />;
}
/** The name leads to its setting. On a phone that stands below a tall picture, which stays in sight. */
function Hint({ lead, name }: { lead: string; name: string }) {
  const [before, after] = useSay()("Change “{name}” and see what happens.").split("{name}");
  const go = (e: MouseEvent<HTMLElement>) => {
    const setting = e.currentTarget.closest("[data-slot=stem]")?.querySelector(`[data-slot=stem-control][data-path="params.${lead}"]`);
    if (!setting) return;
    setting.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setting.querySelector<HTMLElement>("input[type=range], [role=slider], button")?.focus({ preventScroll: true });
  };
  return <>{before}<button type="button" className="to-setting" onClick={go}>{name}</button>{after}</>;
}
/** The settings stand beside the picture, so that they are in the first screen of a laptop */
const BESIDE: Ui = { controls: { place: "beside", order: 1 } };
const Dare = lazy(() => import("../ui/try.tsx").then((m) => ({ default: m.Dare })));
const Try = lazy(() => import("../ui/try.tsx").then((m) => ({ default: m.Try })));

export function meta(at: MetaArgs) {
  const lang = langOf(at.location.pathname);
  const say = sayAt(at);
  const e = entriesIn(lang).find((x) => x.id === at.params.id);
  if (!e) return [{ title: `${say("No such block")} | StemBlocks` }];
  const path = `/blocks/${e.id}`;
  // Search results cut a title at about 60 characters
  const long = say("{name}: interactive simulation", { name: e.name });
  const title = `${long} | StemBlocks`.length > 60 ? say("{name}: simulation", { name: e.name }) : long;
  return [
    // People search for the topic. The name of the block stands in the description, and in links that are shared
    ...head(at, title, `${e.title} ${e.about}`, `/og/${e.id}.png`, e.title),
    trail(at, [[say("Models"), "/blocks"], [capital(e.name), path]]),
    facts({
      "@type": "LearningResource", name: capital(e.name), alternativeHeadline: e.title, description: e.about, url: full(inLang(path, lang)), image: full(`/og/${e.id}.png`),
      inLanguage: lang, learningResourceType: "Simulation", interactivityType: "active", isAccessibleForFree: true, license: `${REPO}/blob/main/LICENSE`,
      publisher: { "@type": "Organization", name: "StemBlocks", url: full("/") },
    }),
  ];
}
export default function Block() {
  const { id = "" } = useParams();
  return entryOf(id) ? <Page key={id} id={id} /> : <Lost />;
}
function Page({ id }: { id: string }) {
  const say = useSay();
  const lang = useLang();
  const entries = entriesIn(lang);
  const e = entries.find((x) => x.id === id)!;
  const role = useRole();
  const subjects = fieldsOf(id).flatMap((f) => subjectOf(f) ?? []);
  // The page is written once, at the level of the document. Another one comes with the address
  const [params] = useSearchParams();
  const wanted = useHydrated() ? params.get("level") : null;
  const level = levelOf(id, wanted);
  const asked = wanted === level;
  const own = level === e.own;
  // Who came for one level goes on in it
  const row = asked ? entries.filter((x) => x.levels.includes(level)) : entries;
  const at = row.indexOf(e);
  const next = [1, 2, 3].map((n) => row[(at + n) % row.length]).filter((n, k, all) => n !== e && all.indexOf(n) === k);
  return (
    <main id="main" className="page block-page" tabIndex={-1}>
      <div className="block-head">
      <nav className="trail" aria-label={say("Where you are")}>
        <span><Link to={asked ? `/blocks?level=${level}` : "/blocks"} viewTransition>{say("Models")}</Link> / <span aria-current="page">{capital(e.name)}</span></span>
      </nav>
      <Suspense fallback={<div className="levels" />}><Levels id={id} level={level} /></Suspense>
      </div>
      <Suspense fallback={<div className="block-wait">{own && <><h1>{e.title}</h1><Still name={startOf(id)} aspect={e.aspect || 1.6} now /></>}</div>}><LiveBlock id={id} level={level} /></Suspense>
      <div className="then">
        {own ? TRY[id] && <Ideas key={level} id={id} idea={TRY[id]} /> : <Suspense><LevelIdeas key={level} id={id} level={level} /></Suspense>}
        <section aria-labelledby="own">
          <h2 id="own">{say("Make it your own")}</h2>
          <p>{say("Change the text, the numbers and the picture in a copy, or show the model in class.")}</p>
          <Link className="button" to={`/studio?block=${id}${own ? "" : `&level=${level}`}`}>{say("Edit or teach this model")}</Link>
          <EmbedFold id={id} level={own ? undefined : level} title={e.title} />
        </section>
      </div>
      <BlockCredits id={id} level={level} />
      <section className="more" aria-labelledby="more">
        <h2 id="more">{say("Go on with")}</h2>
        <ul className="shelf">
          {next.map((n) => <li key={n.id}><Wake className="card" to={blockAt(n, asked ? level : null)} name={stillAt(n, asked ? level : null)} block={n.id} level={asked ? level : undefined} aspect={1.6}><span className="card-words"><strong>{asked && level !== n.own ? <Suspense fallback={n.title}><Title id={n.id} level={level} /></Suspense> : n.title}</strong></span></Wake></li>)}
        </ul>
        {subjects.length > 0 && <p className="subjects-of">{say("More simulations in")} {subjects.map((s, k) => <span key={s.slug}>{k ? ", " : ""}<Link to={`/subjects/${s.slug}`} viewTransition>{say(s.field)}</Link></span>)}.</p>}
      </section>
      <Fold key={role} className="inside" defaultOpen={role === "developers"} summary={say("For developers: use this model in your app, edit it as JSON")}>
        <div className="pair">
          <section aria-labelledby="use">
            <h2 id="use">{say("Use it")}</h2>
            <Use id={id} level={own ? undefined : level} title={e.title} />
          </section>
          <section aria-labelledby="change">
            <h2 id="change">{say("Change it")}</h2>
            <p>{say("Write only what should change. The block checks the edit first, and refuses it when a law would no longer hold.")}</p>
            <Suspense fallback={<div className="desk" />}><Try key={level} id={id} idea={own ? TRY[id] : undefined} /></Suspense>
          </section>
        </div>
        <section className="source" aria-labelledby="source">
          <div>
            <h2 id="source">{say("The whole document")}</h2>
            <p>{say("Everything above comes from this text: the model, the parts, the plots, the story and the laws that it is checked against.")}</p>
            <p><a href={`${REPO}/blob/main/blocks/json/${id}.json`}>{say("Read it on GitHub")}</a></p>
          </div>
          <Suspense fallback={<div className="code" style={{ minHeight: "40rem" }} />}><Source id={id} level={level} /></Suspense>
        </section>
      </Fold>
    </main>
  );
}
/** People credited for this block, or a quiet invitation for teachers to review it. */
function People({ list }: { list: CreditPerson[] }) {
  return (
    <>
      {list.map((p, i) => (
        <span key={`${p.github ?? p.name}-${i}`}>
          {i > 0 ? ", " : ""}
          {p.github ? <a href={`https://github.com/${p.github}`} target="_blank" rel="noreferrer">{p.name}</a> : p.name}
          {p.affiliation ? ` (${p.affiliation})` : ""}
        </span>
      ))}
    </>
  );
}
function BlockCredits({ id, level }: { id: string; level: Level }) {
  const say = useSay();
  const credit = credits[id];
  const reviewers = credit?.reviewers ?? [];
  const authors = credit?.authors ?? [];
  const levels = credit?.levels ?? [];
  const translators = credit?.translators ?? [];
  const reviewUrl = reviewIssueUrl(REPO, id, level);
  return (
    <section className="block-credits" aria-label={say("Credits and review")}>
      {reviewers.length > 0 ? (
        <p>{say("Reviewed by")} <People list={reviewers} />.</p>
      ) : (
        <p>{say("No outside teacher has reviewed this model yet.")}</p>
      )}
      {authors.length > 0 && <p>{say("Authored by")} <People list={authors} />.</p>}
      {levels.length > 0 && <p>{say("School levels by")} <People list={levels} />.</p>}
      {translators.length > 0 && <p>{say("Translated by")} <People list={translators} />.</p>}
      <p className="block-credits-links">
        <a href={reviewUrl} target="_blank" rel="noreferrer">{say("Review this model")}</a>
        <Link to="/contributors" viewTransition>{say("Contributors")}</Link>
      </p>
    </section>
  );
}
/** The levels of the block as links, and where the open one is taught. */
function Levels({ id, level }: { id: string; level: Level }) {
  const say = useSay();
  const e = entryOf(id)!;
  const file = use(levelsOf(id));
  const words = use(wordsOf(id, useLang()));
  const courses = file?.levels[level]?.courses ?? [];
  return (
    <div className="levels">
      <span aria-hidden="true">{say("School level")}</span>
      <nav aria-label={say("School level")}>
        {(file ? levelsIn(file) : e.levels).map((l) => <Link key={l} to={`/blocks/${id}?level=${l}`} replace preventScrollReset title={say(LEVEL_NAMES[l].who)} aria-current={l === level ? "true" : undefined}>{say(LEVEL_NAMES[l].name)}</Link>)}
      </nav>
      {courses.length > 0 && <p>{courses.map((c) => words[c] ?? c).join(" · ")}</p>}
    </div>
  );
}
/** What another block is called at this level */
function Title({ id, level }: { id: string; level: Level }) {
  const lang = useLang();
  return use(titlesOf(lang))[id]?.[level]?.title ?? entriesIn(lang).find((x) => x.id === id)!.title;
}
type Idea = { say: string; patch: unknown };
function LevelIdeas({ id, level }: { id: string; level: Level }) {
  const idea = use(levelsOf(id))?.levels[level]?.try;
  return idea ? <Ideas id={id} idea={idea} /> : null;
}
function Ideas({ id, idea }: { id: string; idea: Idea }) {
  const say = useSay();
  return (
    <section aria-labelledby="dare">
      <h2 id="dare">{say("Try this")}</h2>
      <Suspense fallback={<p>{idea.say}</p>}><Said id={id} text={idea.say} /></Suspense>
      <Suspense fallback={<div className="actions" />}><Dare id={id} idea={idea} /></Suspense>
    </section>
  );
}
function Said({ id, text }: { id: string; text: string }) {
  return <p>{use(wordsOf(id, useLang()))[text] ?? text}</p>;
}
function Source({ id, level }: { id: string; level: Level }) {
  return <CodeBlock file={`${id}.json`} code={json(use(docOf(id, useLang(), level)), 100)} lines={32} />;
}
/** The same block in the language of the reader */
const LANGUAGE: Partial<Record<Lang, (typeof WAYS)[number]>> = {
  id: { name: "React", file: "page.tsx", code: snippet("tsx", `import { indonesian, StemBlock, translate } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/BLOCK_ID.json";
import words from "@sulur/stemblocks-blocks/BLOCK_ID.id.json";

const block = translate(doc, words);

export default function Page() {
  return <StemBlock doc={block} locale="id" strings={indonesian} />;
}`) },
};
/** Coloured when the site is built. The id goes in later, in the place of BLOCK_ID. */
const WAYS = [
  { name: "React", file: "page.tsx", code: snippet("tsx", `import { StemBlock } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/BLOCK_ID.json";

export default function Page() {
  return <StemBlock doc={doc} />;
}`) },
  { name: word("Coding agent"), file: word("A request"), code: snippet("md", `Read skills/stemblocks/SKILL.md.
Copy blocks/json/BLOCK_ID.json and change the copy
so that it shows ...

Run the check, and look at the pictures.`) },
  { name: word("Terminal"), file: word("Terminal"), code: snippet("sh", `pnpm stem check blocks/json/BLOCK_ID.json
pnpm stem render blocks/json/BLOCK_ID.json -o block.png
pnpm stem render blocks/json/BLOCK_ID.json -o story.png --beats`) },
];
function EmbedFold({ id, level, title }: { id: string; level?: Level; title: string }) {
  const say = useSay();
  const lang = useLang();
  const [theme, setTheme] = useState<"auto" | EmbedTheme>("auto");
  const code = useMemo(
    () => embedSnippet(embedUrl(full("/"), { base: url("/"), block: id, level, lang, theme: theme === "auto" ? undefined : theme }), title),
    [id, level, lang, theme, title],
  );
  return (
    <Fold className="embed-fold" summary={say("Embed on a web page")}>
      <div className="embed-fold-body">
        <p>{say("Paste this HTML into Moodle, Google Sites, Notion or any web page.")}</p>
        <div className="embed-theme" role="group" aria-label={say("Theme")}>
          <button type="button" aria-pressed={theme === "auto"} onClick={() => setTheme("auto")}>{say("Auto")}</button>
          <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>{say("Light")}</button>
          <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>{say("Dark")}</button>
        </div>
        <div className="embed-line">
          <input readOnly aria-label={say("Embed code for this block")} value={code} onFocus={(e) => e.target.select()} />
          <Copy text={code}>{say("Copy embed code")}</Copy>
        </div>
      </div>
    </Fold>
  );
}
function Use({ id, level, title }: { id: string; level?: Level; title: string }) {
  const say = useSay();
  const lang = useLang();
  const embedCode = useMemo(
    () => embedSnippet(embedUrl(full("/"), { base: url("/"), block: id, level, lang }), title),
    [id, level, lang, title],
  );
  const ways = useMemo(() => {
    const own = (t: string) => t.replaceAll("BLOCK_ID", id);
    return [LANGUAGE[lang] ?? WAYS[0], ...WAYS.slice(1)].map((w) => ({ ...w, code: { ...w.code, code: own(w.code.code), lines: w.code.lines.map(own) } }));
  }, [id, lang]);
  return (
    <Tabs defaultValue="React" className="tab-group">
      <TabsList className="tabs" aria-label={say("Ways to use it")}>
        <TabsTab value="React">{say(ways[0].name)}</TabsTab>
        <TabsTab value="Embed">{say("Embed")}</TabsTab>
        {ways.slice(1).map((w) => <TabsTab key={w.name} value={w.name}>{say(w.name)}</TabsTab>)}
        <TabsIndicator />
      </TabsList>
      <div className="way">
        <TabsPanel value="React" keepMounted><CodeBlock file={say(ways[0].file)} code={ways[0].code} /></TabsPanel>
        <TabsPanel value="Embed" keepMounted><CodeBlock file="index.html" code={embedCode} lang="html" wrap /></TabsPanel>
        {ways.slice(1).map((w) => <TabsPanel key={w.name} value={w.name} keepMounted><CodeBlock file={say(w.file)} code={w.code} /></TabsPanel>)}
      </div>
    </Tabs>
  );
}
