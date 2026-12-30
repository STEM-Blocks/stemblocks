import "../styles/pages.css";
import credits from "virtual:credits";
import { useMemo } from "react";
import type { MetaArgs } from "react-router";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { entriesIn } from "../blocks.ts";
import { aggregateContributors, type CreditRole } from "../credits.ts";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { head, REPO } from "../site.ts";
import { Link } from "../ui/link.tsx";

export const meta = (at: MetaArgs) =>
  head(at, "Contributors", "Teachers, lecturers, students and developers who review, adapt, translate and build StemBlocks models.");

const ROLE_LABELS: Record<CreditRole, string> = {
  authors: word("Author"),
  reviewers: word("Reviewer"),
  levels: word("School levels"),
  translators: word("Translator"),
};

const TRACKS = [
  {
    title: word("Physics and pedagogy review"),
    body: word("Check a model against student misconceptions, physical laws, units and clarity in 2D and 3D. No Git or coding is needed."),
    cta: word("Open the review form"),
    to: `${REPO}/issues/new?template=6-review.yml`,
  },
  {
    title: word("School-level adaptation"),
    body: word("Adapt a university model for primary, lower secondary or upper secondary classes, with simpler words and fewer controls."),
    cta: word("Propose a school level"),
    to: `${REPO}/issues/new?template=7-level.yml`,
  },
  {
    title: word("Indonesian language and local context"),
    body: word("Improve Indonesian explanations so they read like a good teacher and use familiar textbook terms."),
    cta: word("Read the contributing guide"),
    to: "/docs/project/contributing",
  },
  {
    title: word("New models"),
    body: word("Propose a topic that students struggle with, build a model in the browser Studio or write one with an AI assistant."),
    cta: word("Propose a new model"),
    to: `${REPO}/issues/new?template=3-block.yml`,
  },
] as const;

export default function Contributors() {
  const say = useSay();
  const lang = useLang();
  const contributors = useMemo(() => aggregateContributors(credits), []);
  const blockTitles = useMemo(() => new Map(entriesIn(lang).map((e) => [e.id, e.title])), [lang]);

  return (
    <main id="main" className="page contributors" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("Contributors")}</h1>
        <p>{say("Everyone who reviews physics, adapts school levels, translates explanations or builds new models for the StemBlocks library.")}</p>
      </div>

      {contributors.length > 0 ? (
        <ul className="contributor-list">
          {contributors.map((c) => (
            <li key={c.github ? `gh:${c.github.toLowerCase()}` : JSON.stringify([c.name, c.affiliation ?? ""])}>
              <div className="contributor-who">
                <h2>
                  {c.github ? (
                    <a href={`https://github.com/${c.github}`} target="_blank" rel="noreferrer">{c.name}</a>
                  ) : c.name}
                </h2>
                {(c.affiliation || c.github) && (
                  <p className="contributor-meta">
                    {c.affiliation}
                    {c.affiliation && c.github ? " · " : ""}
                    {c.github && <a href={`https://github.com/${c.github}`} target="_blank" rel="noreferrer">@{c.github}</a>}
                  </p>
                )}
              </div>
              <div className="contributor-work">
                <p className="contributor-roles">{c.roles.map((r) => say(ROLE_LABELS[r])).join(" · ")}</p>
                <p className="contributor-blocks">
                  {c.blocks.map((id, i) => (
                    <span key={id}>
                      {i > 0 ? ", " : ""}
                      <Link to={`/blocks/${id}`} viewTransition>{blockTitles.get(id) ?? id}</Link>
                    </span>
                  ))}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <section className="contributor-empty" aria-labelledby="one-maintainer">
          <h2 id="one-maintainer">{say("Built by one maintainer so far")}</h2>
          <p>{say("StemBlocks is currently written and maintained by one person, and no outside teacher has been credited for a review yet. Teachers, lecturers, students and developers are welcome to become the first credited reviewers, school-level authors, translators or block authors.")}</p>
        </section>
      )}

      <section className="contributor-tracks" aria-labelledby="ways">
        <div className="contributor-tracks-head">
          <h2 id="ways">{say("Four ways to contribute")}</h2>
          <p>{say("You do not need to write code. Every accepted review, school-level adaptation, translation or new model is credited on its block page and listed here.")}</p>
        </div>
        <dl className="teaches">
          {TRACKS.map((track) => (
            <div key={track.title}>
              <dt>{say(track.title)}</dt>
              <dd>
                <p>{say(track.body)}</p>
                <p className="track-link">
                  {track.to.startsWith("/") ? (
                    <Link to={track.to} viewTransition>{say(track.cta)}</Link>
                  ) : (
                    <a href={track.to} target="_blank" rel="noreferrer">{say(track.cta)}</a>
                  )}
                </p>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
