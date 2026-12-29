import "@stemblocks/react/styles.css";
import "../styles/live.css";
import "../styles/pages.css";
import { isLevel, LEVELS } from "../../../../packages/core/src/levels.ts";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useHydrated } from "@stemblocks/studio/ui/hooks";
import { useSearchParams, type MetaArgs } from "react-router";
import { useLang } from "../i18n/pack.ts";
import { Link } from "../ui/link.tsx";
import { Said, useSay } from "@stemblocks/studio/ui/words";
import type { LevelTitles } from "../../build/content.ts";
import { entriesIn, fields, fieldsOf, titlesOf } from "../blocks.ts";
import { blockAt, LEVEL_NAMES, stillAt } from "../levels.ts";
import { head } from "../site.ts";
import { Search } from "../ui/icons.tsx";
import { SiftRow } from "../ui/sift.tsx";
import { SubjectLinks } from "../ui/subjects.tsx";
import { Wake } from "../ui/wake.tsx";

export const meta = (at: MetaArgs) => head(at, "Physics, engineering and maths simulations", "Browse interactive simulations by subject: mechanics, circuits, heat, chemistry, statistics and more. All run in the browser, free, no account.");

export default function Blocks() {
  const say = useSay();
  const lang = useLang();
  const all = entriesIn(lang);
  const [params, setParams] = useSearchParams();
  // The prerendered gallery always starts with all subjects and levels.
  const here = useHydrated();
  const [requested, asked] = here ? [params.get("field"), params.get("level")] : [null, null];
  const field = requested && fields.includes(requested) ? requested : "";
  const level = isLevel(asked) ? asked : "";
  const [titles, setTitles] = useState<{ lang: string; of: LevelTitles }>();
  useEffect(() => {
    if (!level) return;
    let gone = false;
    titlesOf(lang).then((of) => gone || setTitles({ lang, of }), () => {});
    return () => void (gone = true);
  }, [level, lang]);
  /** The blocks of the level, under the names that they have there */
  const entries = useMemo(() => {
    if (!level) return all;
    const of = titles?.lang === lang ? titles.of : undefined;
    return all.filter((e) => e.levels.includes(level)).map((e) => ({ ...e, ...of?.[e.id]?.[level] }));
  }, [all, level, titles, lang]);
  const choose = (key: "field" | "level", next: string) => {
    const query = new URLSearchParams(params);
    if (next) query.set(key, next);
    else query.delete(key);
    setParams(query, { preventScrollReset: true, flushSync: true });
  };
  const [text, setText] = useState("");
  const words = useDeferredValue(text);
  const active = useRef<ViewTransition | null>(null);
  const sortId = useRef(0);
  const shown = useMemo(() => {
    const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
    return entries.filter((e) => (!field || fieldsOf(e.id).includes(field)) && parts.every((w) => `${e.name} ${e.title} ${e.about} ${e.topics.join(" ")} ${e.id}`.toLowerCase().includes(w)));
  }, [entries, field, words]);
  /** The pictures that stay glide to their new places. */
  const pick = (key: "field" | "level", next: string) => {
    if (next === (key === "field" ? field : level)) return;
    const go = () => choose(key, next);
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return go();
    active.current?.skipTransition();
    const id = ++sortId.current;
    document.documentElement.dataset.sort = "";
    const t = document.startViewTransition(go);
    active.current = t;
    void t.finished.catch(() => {}).finally(() => {
      if (sortId.current !== id) return;
      active.current = null;
      delete document.documentElement.dataset.sort;
    });
  };
  const levels = useMemo(() => ["", ...LEVELS].map((l) => ({
    value: l, name: l ? say(LEVEL_NAMES[l as keyof typeof LEVEL_NAMES].name) : say("All levels"), title: l ? say(LEVEL_NAMES[l as keyof typeof LEVEL_NAMES].who) : undefined,
    count: all.filter((e) => (!l || (e.levels as string[]).includes(l)) && (!field || fieldsOf(e.id).includes(field))).length,
  })), [all, field, say]);
  const topics = useMemo(() => ["", ...fields].map((f) => ({ value: f, name: f ? say(f) : say("All"), count: f ? entries.filter((e) => fieldsOf(e.id).includes(f)).length : entries.length })).filter((t) => t.count || !t.value || t.value === field), [entries, field, say]);
  return (
    <main id="main" className="page gallery" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("Models")}</h1>
        <p>{say("Point at a model to see it run. Open it to change its numbers and compare what comes out.")}</p>
      </div>
      <div className="sift">
        <SiftRow label={say("Level")} now={level} pick={(l) => pick("level", l)} all={levels} />
        <label><Search /><span className="said">{say("Search the models")}</span><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={say("Search the models")} /></label>
        <SiftRow label={say("Topic")} now={field} pick={(f) => pick("field", f)} all={topics} />
      </div>
      <p className="said" role="status">{shown.length === 1 ? say("1 model") : say("{n} models", { n: shown.length })}</p>
      <ul className="shelf">
        {shown.map((e, i) => (
          <li key={e.id} style={{ viewTransitionName: `at-${e.id}` }}>
            <Wake to={blockAt(e, level)} name={stillAt(e, level)} block={e.id} level={level || undefined} aspect={1.6} now={i < 6}
              head={<span className="wake-head"><strong>{e.title}</strong><small>{fieldsOf(e.id).map((x) => say(x)).join(", ")}</small></span>}>
              <span>{e.about}</span>
            </Wake>
          </li>
        ))}
      </ul>
      {!shown.length && (
        <div className="none">
          <p>{!text ? (level ? say("No models for this level in this topic yet.") : say("No models match this topic.")) : field ? say("No models match “{text}” in {field}.", { text, field: say(field) }) : say("No models match “{text}”.", { text })}</p>
          <button type="button" className="button" onClick={() => { setText(""); setParams({}, { preventScrollReset: true }); }}>{say("Show all models")}</button>
        </div>
      )}
      <SubjectLinks title={say("Simulations by subject")} />
      <p className="after"><Said of="<a>Write your first block</a> or install the <b>Agent skill</b> to help an AI assistant write the JSON." with={{ a: (t) => <Link to="/docs/first-block" viewTransition>{t}</Link>, b: (t) => <Link to="/skills" viewTransition>{t}</Link> }} /></p>
    </main>
  );
}
