import "@sulur/stemblocks-react/styles.css";
import "../styles/live.css";
import "../styles/pages.css";
import { isLevel, LEVELS } from "../../../../packages/core/src/levels.ts";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useHydrated } from "@sulur/stemblocks-studio/ui/hooks";
import { useSearchParams, type MetaArgs } from "react-router";
import { useLang } from "../i18n/pack.ts";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import type { LevelTitles } from "../../build/content.ts";
import { entriesIn, fields, fieldsOf, titlesOf } from "../blocks.ts";
import { LEVEL_NAMES } from "../levels.ts";
import { head } from "../site.ts";
import { ModelCard, Shelves } from "../ui/shelves.tsx";
import { Pick, Sift } from "../ui/sift.tsx";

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
  // The words also stand in the address: the first page sends them there, and a link or a reload keeps them
  const q = here ? (params.get("q") ?? "") : "";
  const [text, setText] = useState(q);
  const told = useRef(q);
  useEffect(() => {
    if (q === told.current) return;
    told.current = q;
    setText(q);
  }, [q]);
  useEffect(() => {
    if (text === told.current) return;
    // At once, or a model that is opened quickly would leave the old words behind for the way back
    told.current = text;
    setParams((now) => {
      const next = new URLSearchParams(now);
      if (text) next.set("q", text);
      else next.delete("q");
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [text, setParams]);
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
    value: l, name: l ? say(LEVEL_NAMES[l as keyof typeof LEVEL_NAMES].name) : say("All levels"),
    count: all.filter((e) => (!l || (e.levels as string[]).includes(l)) && (!field || fieldsOf(e.id).includes(field))).length,
  })), [all, field, say]);
  const topics = useMemo(() => ["", ...fields].map((f) => ({ value: f, name: f ? say(f) : say("All topics"), count: f ? entries.filter((e) => fieldsOf(e.id).includes(f)).length : entries.length })).filter((t) => t.count || !t.value || t.value === field), [entries, field, say]);
  // Without a question the gallery is a row for each subject, and not all models under each other
  const rows = !field && !words.trim();
  const reset = () => { setText(""); setParams({}, { preventScrollReset: true }); };
  return (
    <main id="main" className="page gallery" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("Models")}</h1>
        <p>{say("Search for a topic, or look through the subjects. Every model runs, and you can change its numbers.")}</p>
      </div>
      <Sift label={say("Search the models")} text={text} onText={setText}>
        <Pick label={say("School level")} now={level} pick={(l) => pick("level", l)} all={levels} />
        <Pick label={say("Topic")} now={field} pick={(f) => pick("field", f)} all={topics} />
      </Sift>
      <p className="said" role="status">{shown.length === 1 ? say("1 model") : say("{n} models", { n: shown.length })}</p>
      {rows ? <Shelves entries={entries} level={level} /> : shown.length > 0 && (
        <>
          <div className="found"><p aria-hidden="true">{shown.length === 1 ? say("1 model") : say("{n} models", { n: shown.length })}</p><button type="button" className="button" onClick={reset}>{say("Back to all subjects")}</button></div>
          <ul className="shelf">{shown.map((e, i) => <li key={e.id} style={{ viewTransitionName: `at-${e.id}` }}><ModelCard e={e} level={level} now={i < 6} note={field ? undefined : fieldsOf(e.id).map((x) => say(x)).join(", ")} /></li>)}</ul>
        </>
      )}
      {!rows && !shown.length && (
        <div className="none">
          <p>{!text ? (level ? say("No models for this level in this topic yet.") : say("No models match this topic.")) : field ? say("No models match “{text}” in {field}.", { text, field: say(field) }) : say("No models match “{text}”.", { text })}</p>
          <button type="button" className="button" onClick={reset}>{say("Back to all subjects")}</button>
        </div>
      )}
    </main>
  );
}
