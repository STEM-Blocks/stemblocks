import "@sulur/stemblocks-react/styles.css";
import "../styles/live.css";
import "../styles/docs.css";
import "../styles/pages.css";
import months from "virtual:changelog";
import { Fragment, Suspense, use } from "react";
import type { MetaArgs } from "react-router";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { Link } from "../ui/link.tsx";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { head } from "../site.ts";
import { Markdown } from "../ui/markdown.tsx";
import { Still } from "../ui/still.tsx";
import { live } from "../ui/wake.tsx";

export const meta = (at: MetaArgs) => head(at, "Changelog", "What is new in StemBlocks, month by month, and which changes ask you to change your own documents.");

/** The headings in CHANGELOG.md, for the languages of the site */
const KINDS: Record<string, string> = { Breaking: word("Breaking"), New: word("New"), Better: word("Better"), Repaired: word("Repaired") };

function MonthSample({ id }: { id: string }) {
  const { LiveBlock } = use(live());
  return <LiveBlock id={id} hide={["title", "story", "controls", "readouts", "plots", "equations"]} />;
}

const HIGHLIGHTS: Record<string, { block: string; caption: string; examples: [string, string][] }> = {
  "2026-12": {
    block: "rc-circuit",
    caption: word("Circuits in 3D and 2D with moving charge, one of the main additions of the month."),
    examples: [
      ["/blocks/rc-circuit", word("RC circuit")],
      ["/blocks/slider-crank", word("Slider-crank")],
      ["/blocks/coupled-carts", word("Coupled carts")],
      ["/blocks", word("All models")],
    ],
  },
};

export default function Changelog() {
  const say = useSay();
  const lang = useLang();
  return (
    <main id="main" className="page changelog" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("Changelog")}</h1>
        <p>{say("The site and its Studio change on the day that is named, the apps with their next version. “Breaking” means that you have to do something, or that a document has to change.")}{lang !== "en" && ` ${say("The notes themselves are in English.")}`}</p>
      </div>
      {months.map(({ id, month, kinds }) => {
        const sample = HIGHLIGHTS[month];
        return (
          <section key={id} aria-labelledby={id}>
            <header>
              <h2 id={id}><a href={`#${id}`}>{new Date(`${month}-01T00:00:00Z`).toLocaleDateString(lang, { month: "long", year: "numeric", timeZone: "UTC" })}</a></h2>
              {sample && (
                <div className="changelog-sample">
                  <Suspense fallback={<Still name={sample.block} aspect={1.6} now />}>
                    <MonthSample id={sample.block} />
                  </Suspense>
                  <p className="changelog-caption">{say(sample.caption)}</p>
                  <ul className="changelog-links">
                    {sample.examples.map(([to, label]) => <li key={to}><Link to={to} viewTransition>{say(label)}</Link></li>)}
                  </ul>
                </div>
              )}
            </header>
            <div className="prose">
              {kinds.map(({ kind, text }) => (
                <Fragment key={kind}>
                  <h3>{say(KINDS[kind] ?? kind)}</h3>
                  <div lang="en"><Markdown text={text} /></div>
                </Fragment>
              ))}
            </div>
          </section>
        );
      })}
    </main>
  );
}
