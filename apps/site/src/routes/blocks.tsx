import "@stemblocks/react/styles.css";
import "../styles/live.css";
import "../styles/pages.css";
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useHydrated } from "@stemblocks/studio/ui/hooks";
import { useSearchParams, type MetaArgs } from "react-router";
import { useLang } from "../i18n/pack.ts";
import { Link } from "../ui/link.tsx";
import { Said, useSay } from "@stemblocks/studio/ui/words";
import { entriesIn, fields, fieldsOf } from "../blocks.ts";
import { head } from "../site.ts";
import { Search } from "../ui/icons.tsx";
import { SubjectLinks } from "../ui/subjects.tsx";
import { Wake } from "../ui/wake.tsx";

export const meta = (at: MetaArgs) => head(at, "Physics, engineering and maths simulations", "Browse interactive simulations by subject: mechanics, circuits, heat, chemistry, statistics and more. All run in the browser, free, no account.");

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function Blocks() {
  const say = useSay();
  const entries = entriesIn(useLang());
  const [params, setParams] = useSearchParams();
  // The prerendered gallery always starts with all subjects.
  const requested = useHydrated() ? params.get("field") : null;
  const field = requested && fields.includes(requested) ? requested : "";
  const setField = (next: string) => {
    const query = new URLSearchParams(params);
    if (next) query.set("field", next);
    else query.delete("field");
    setParams(query, { preventScrollReset: true, flushSync: true });
  };
  const [text, setText] = useState("");
  const words = useDeferredValue(text);
  const topics = useRef<HTMLDivElement>(null);
  const active = useRef<ViewTransition | null>(null);
  const sortId = useRef(0);
  const shown = useMemo(() => {
    const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
    return entries.filter((e) => (!field || fieldsOf(e.id).includes(field)) && parts.every((w) => `${e.name} ${e.title} ${e.about} ${e.topics.join(" ")} ${e.id}`.toLowerCase().includes(w)));
  }, [entries, field, words]);
  useIso(() => {
    const el = topics.current;
    if (!el) return;
    const place = () => {
      const b = el.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (b && (b.offsetLeft < el.scrollLeft || b.offsetLeft + b.offsetWidth > el.scrollLeft + el.clientWidth)) {
        el.scrollLeft = b.offsetLeft;
      }
      el.style.setProperty("--x", `${b?.offsetLeft ?? 0}px`);
      el.style.setProperty("--w", b ? String(b.offsetWidth) : "0");
    };
    place();
    void document.fonts?.ready.then(place);
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [field]);
  /** The pictures that stay glide to their new places. */
  const pick = (f: string) => {
    if (f === field) return;
    const go = () => setField(f);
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
  return (
    <main id="main" className="page gallery" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("Models")}</h1>
        <p>{say("Point at a model to see it run. Open it to change its numbers and compare what comes out.")}</p>
      </div>
      <div className="sift">
        <div ref={topics} role="group" aria-label={say("Topic")}>
          {["", ...fields].map((f) => <button key={f} type="button" aria-pressed={field === f} onClick={() => pick(f)}>{f ? say(f) : say("All")}<small>{f ? entries.filter((e) => fieldsOf(e.id).includes(f)).length : entries.length}</small></button>)}
        </div>
        <label><Search /><span className="said">{say("Search the models")}</span><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={say("Search the models")} /></label>
      </div>
      <p className="said" role="status">{shown.length === 1 ? say("1 model") : say("{n} models", { n: shown.length })}</p>
      <ul className="shelf">
        {shown.map((e, i) => (
          <li key={e.id} style={{ viewTransitionName: `at-${e.id}` }}>
            <Wake to={`/blocks/${e.id}`} name={e.id} block={e.id} aspect={1.6} now={i < 6}
              head={<span className="wake-head"><strong>{e.title}</strong><small>{fieldsOf(e.id).map((x) => say(x)).join(", ")}</small></span>}>
              <span>{e.about}</span>
            </Wake>
          </li>
        ))}
      </ul>
      {!shown.length && (
        <div className="none">
          <p>{!text ? say("No models match this topic.") : field ? say("No models match “{text}” in {field}.", { text, field: say(field) }) : say("No models match “{text}”.", { text })}</p>
          <button type="button" className="button" onClick={() => { setText(""); setField(""); }}>{say("Show all models")}</button>
        </div>
      )}
      <SubjectLinks title={say("Simulations by subject")} />
      <p className="after"><Said of="<a>Write your first block</a> or install the <b>Agent skill</b> to help an AI assistant write the JSON." with={{ a: (t) => <Link to="/docs/first-block" viewTransition>{t}</Link>, b: (t) => <Link to="/skills" viewTransition>{t}</Link> }} /></p>
    </main>
  );
}
