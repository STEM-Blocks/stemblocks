import "@stemblocks/react/styles.css";
import "../styles/live.css";
import "../styles/docs.css";
import "../styles/pages.css";
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { lazy, Suspense, use, useMemo } from "react";
import { useParams, type MetaArgs } from "react-router";
import { Fold } from "@stemblocks/studio/ui/fold";
import { useRole } from "../front/roles.ts";
import { inLang, langOf, type Lang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { Link } from "../ui/link.tsx";
import { useSay } from "@stemblocks/studio/ui/words";
import { docOf, entriesIn, entryOf, fieldsOf, wordsOf } from "../blocks.ts";
import { TRY } from "../try.ts";
import { facts, full, head, REPO, sayAt, trail } from "../site.ts";
import { CodeBlock, snippet } from "../ui/code.tsx";
import { startOf } from "../stills.ts";
import { subjectOf } from "../subjects.ts";
import { capital } from "../ui/capital.ts";
import { json } from "../ui/json.ts";
import { Still } from "../ui/still.tsx";
import { live, Wake } from "../ui/wake.tsx";
import Lost from "./lost.tsx";

function LiveBlock({ id }: { id: string }) {
  const { LiveBlock: Live } = use(live());
  return <Live id={id} heading={1} />;
}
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
    // People search for the topic. The question of the block stands in the description, and in links that are shared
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
  const i = entries.indexOf(e);
  const subjects = fieldsOf(id).flatMap((f) => subjectOf(f) ?? []);
  const next = [1, 2, 3].map((n) => entries[(i + n) % entries.length]);
  return (
    <main id="main" className="page block-page" tabIndex={-1}>
      <nav className="trail" aria-label={say("Where you are")}>
        <span><Link to="/blocks" viewTransition>{say("Models")}</Link> / <span aria-current="page">{capital(e.name)}</span></span>
        <Link className="button" to={`/studio?block=${id}`}>{say("Open in Studio")}</Link>
      </nav>
      <Suspense fallback={<div className="block-wait"><h1>{e.title}</h1><Still name={startOf(id)} aspect={e.aspect || 1.6} now /></div>}><LiveBlock id={id} /></Suspense>
      {TRY[id] && (
        <section className="dare" aria-labelledby="dare">
          <h2 id="dare">{say("Try this")}</h2>
          <Suspense fallback={<p>{TRY[id].say}</p>}><Idea id={id} /></Suspense>
          <Suspense fallback={<div className="actions" />}><Dare id={id} /></Suspense>
        </section>
      )}
      <section className="more" aria-labelledby="more">
        <h2 id="more">{say("Go on with")}</h2>
        <ul className="shelf">
          {next.map((n) => <li key={n.id}><Wake to={`/blocks/${n.id}`} name={n.id} block={n.id} aspect={1.6}><strong>{n.title}</strong></Wake></li>)}
        </ul>
        {subjects.length > 0 && <p className="subjects-of">{say("More simulations in")} {subjects.map((s, k) => <span key={s.slug}>{k ? ", " : ""}<Link to={`/subjects/${s.slug}`} viewTransition>{say(s.field)}</Link></span>)}.</p>}
      </section>
      <Fold key={role} className="inside" defaultOpen={role === "developers"} summary={say("For developers: use this model in your app, edit it as JSON")}>
        <div className="pair">
          <section aria-labelledby="use">
            <h2 id="use">{say("Use it")}</h2>
            <Use id={id} />
          </section>
          <section aria-labelledby="change">
            <h2 id="change">{say("Change it")}</h2>
            <p>{say("Write only what should change. The block checks the edit first, and refuses it when a law would no longer hold.")}</p>
            <Suspense fallback={<div className="desk" />}><Try id={id} /></Suspense>
          </section>
        </div>
        <section className="source" aria-labelledby="source">
          <div>
            <h2 id="source">{say("The whole document")}</h2>
            <p>{say("Everything above comes from this text: the model, the parts, the plots, the story and the laws that it is checked against.")}</p>
            <p><a href={`${REPO}/blob/main/blocks/json/${id}.json`}>{say("Read it on GitHub")}</a></p>
          </div>
          <Suspense fallback={<div className="code" style={{ minHeight: "40rem" }} />}><Source id={id} /></Suspense>
        </section>
      </Fold>
    </main>
  );
}
function Idea({ id }: { id: string }) {
  const words = use(wordsOf(id, useLang()));
  const idea = TRY[id].say;
  return <p>{words[idea] ?? idea}</p>;
}
function Source({ id }: { id: string }) {
  return <CodeBlock file={`${id}.json`} code={json(use(docOf(id, useLang())), 100)} lines={32} />;
}
/** The same block in the language of the reader */
const LANGUAGE: Partial<Record<Lang, (typeof WAYS)[number]>> = {
  id: { name: "React", file: "page.tsx", code: snippet("tsx", `import { indonesian, StemBlock, translate } from "@stemblocks/react";
import "@stemblocks/react/styles.css";
import doc from "@stemblocks/blocks/BLOCK_ID.json";
import words from "@stemblocks/blocks/BLOCK_ID.id.json";

const block = translate(doc, words);

export default function Page() {
  return <StemBlock doc={block} locale="id" strings={indonesian} />;
}`) },
};
/** Coloured when the site is built. The id goes in later, in the place of BLOCK_ID. */
const WAYS = [
  { name: "React", file: "page.tsx", code: snippet("tsx", `import { StemBlock } from "@stemblocks/react";
import "@stemblocks/react/styles.css";
import doc from "@stemblocks/blocks/BLOCK_ID.json";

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
function Use({ id }: { id: string }) {
  const say = useSay();
  const lang = useLang();
  const ways = useMemo(() => {
    const own = (t: string) => t.replaceAll("BLOCK_ID", id);
    return [LANGUAGE[lang] ?? WAYS[0], ...WAYS.slice(1)].map((w) => ({ ...w, code: { ...w.code, code: own(w.code.code), lines: w.code.lines.map(own) } }));
  }, [id, lang]);
  return (
    <Tabs defaultValue="React" className="tab-group">
      <TabsList className="tabs" aria-label={say("Ways to use it")}>{ways.map((w) => <TabsTab key={w.name} value={w.name}>{say(w.name)}</TabsTab>)}<TabsIndicator /></TabsList>
      <div className="way">{ways.map((w) => <TabsPanel key={w.name} value={w.name} keepMounted><CodeBlock file={say(w.file)} code={w.code} /></TabsPanel>)}</div>
    </Tabs>
  );
}
