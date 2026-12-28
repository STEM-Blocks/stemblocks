import "@stemblocks/react/styles.css";
import "../styles/live.css";
import "../styles/docs.css";
import "../styles/pages.css";
import logs from "virtual:changelog";
import { Suspense, use } from "react";
import type { MetaArgs } from "react-router";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { Link } from "../ui/link.tsx";
import { Said, useSay } from "@stemblocks/studio/ui/words";
import { head, REPO } from "../site.ts";
import { Markdown } from "../ui/markdown.tsx";
import { slug } from "../ui/slug.ts";
import { Still } from "../ui/still.tsx";
import { live } from "../ui/wake.tsx";

export const meta = (at: MetaArgs) => head(at, "Changelog", "What is new in StemBlocks, version by version, and which changes ask you to change your own documents.");

/** "0.1.0, 24 December 2026" or "0.1.0" */
const cut = (src: string) => src.split(/^## /m).slice(1).map((s) => {
  const [line, ...rest] = s.split("\n");
  const [name, ...date] = line.replace(/[[\]]/g, "").split(/,\s*|\s+-\s+/);
  return { name: name.trim(), date: date.join(", ").trim(), text: rest.join("\n").trim() };
}).filter((v) => v.text);

function VersionSample({ id }: { id: string }) {
  const { LiveBlock } = use(live());
  return <LiveBlock id={id} hide={["title", "story", "controls", "readouts", "plots", "equations"]} />;
}

const HIGHLIGHTS: Record<string, { block: string; caption: string; examples: [string, string][] }> = {
  "0.1.0": {
    block: "rc-circuit",
    caption: word("Circuits in 3D and 2D with moving charge, one of the main additions in 0.1.0."),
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
  const all = logs.map((l) => ({ from: l.from, versions: cut(l.text) })).filter((l) => l.versions.length);
  return (
    <main id="main" className="page changelog" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("Changelog")}</h1>
        <p>{say("All packages share one version number. Until 1.0 the document format can still change, and such a change is marked as breaking.")}{lang !== "en" && ` ${say("The notes themselves are in English.")}`}</p>
      </div>
      {all.map((l) => (
        <div key={l.from}>
          {all.length > 1 && <h2 className="log-of">{l.from}</h2>}
          {l.versions.map((v) => {
            const sample = HIGHLIGHTS[v.name];
            return (
              <section key={v.name} aria-labelledby={slug(v.name)}>
                <header>
                  <h2 id={slug(v.name)}><a href={`#${slug(v.name)}`}>{v.name}</a></h2>
                  {v.date && <p>{v.date}</p>}
                  {sample && (
                    <div className="changelog-sample">
                      <Suspense fallback={<Still name={sample.block} aspect={1.6} now />}>
                        <VersionSample id={sample.block} />
                      </Suspense>
                      <p className="changelog-caption">{say(sample.caption)}</p>
                      <ul className="changelog-links">
                        {sample.examples.map(([to, label]) => <li key={to}><Link to={to} viewTransition>{say(label)}</Link></li>)}
                      </ul>
                    </div>
                  )}
                </header>
                <div className="prose" lang="en"><Markdown text={v.text} /></div>
              </section>
            );
          })}
        </div>
      ))}
      {!all.length && <p><Said of="Nothing has been released yet. The <a>commits on GitHub</a> show what is being made." with={{ a: (t) => <a href={`${REPO}/commits/main`}>{t}</a> }} /></p>}
    </main>
  );
}
