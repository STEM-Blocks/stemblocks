import "@sulur/stemblocks-react/styles.css";
import "../styles/live.css";
import "../styles/pages.css";
import { useParams, type MetaArgs } from "react-router";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { entriesIn, fieldsOf } from "../blocks.ts";
import { inLang, langOf, type Lang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";
import { facts, full, head, sayAt, trail } from "../site.ts";
import { SUBJECTS } from "../subjects.ts";
import { capital } from "../ui/capital.ts";
import { Link } from "../ui/link.tsx";
import { SubjectLinks } from "../ui/subjects.tsx";
import { ModelCard } from "../ui/shelves.tsx";
import Lost from "./lost.tsx";

const find = (slug = "") => SUBJECTS.find((s) => s.slug === slug);
const modelsOf = (field: string, lang: Lang) => entriesIn(lang).filter((e) => fieldsOf(e.id).includes(field));

export function meta(at: MetaArgs) {
  const lang = langOf(at.location.pathname);
  const say = sayAt(at);
  const s = find(at.params.slug);
  if (!s) return [{ title: `${say("No such subject")} | StemBlocks` }];
  const list = modelsOf(s.field, lang);
  return [
    ...head(at, s.title, s.about, `/og/${list[0].id}.png`),
    trail(at, [[say("Models"), "/blocks"], [say(s.title), `/subjects/${s.slug}`]]),
    facts({ "@type": "ItemList", name: say(s.title), numberOfItems: list.length, itemListElement: list.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: capital(e.name), url: full(inLang(`/blocks/${e.id}`, lang)) })) }),
  ];
}
/** All models of one subject, each with the name of its topic. */
export default function Subject() {
  const say = useSay();
  const lang = useLang();
  const s = find(useParams().slug);
  if (!s) return <Lost />;
  // One sentence before the models, the rest after them
  const [lead, ...rest] = say(s.about).split(/(?<=\.) /);
  return (
    <main id="main" className="page gallery subject" tabIndex={-1} key={s.slug}>
      <nav className="trail" aria-label={say("Where you are")}><span><Link to="/blocks" viewTransition>{say("Models")}</Link> / <span aria-current="page">{say(s.field)}</span></span></nav>
      <div className="page-head">
        <h1>{say(s.title)}</h1>
        <p>{lead}</p>
      </div>
      <ul className="shelf">
        {modelsOf(s.field, lang).map((e, i) => (
          <li key={e.id}>
            <ModelCard e={e} now={i < 6} note={capital(e.name)} />
          </li>
        ))}
      </ul>
      {rest.length > 0 && <p className="after">{rest.join(" ")}</p>}
      <SubjectLinks title={say("Other subjects")} not={s.slug} />
    </main>
  );
}
