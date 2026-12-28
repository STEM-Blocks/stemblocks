import "@stemblocks/react/styles.css";
import "../styles/live.css";
import "../styles/front.css";
import { lazy, startTransition, Suspense, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router";
import { docOf, entries } from "../blocks.ts";
import { arrive, Morph } from "../front/morph.tsx";
import { FIRST, remember, roleOf, ROLES, USES } from "../front/roles.ts";
import { langOf } from "../i18n/langs.ts";
import { startOf } from "../stills.ts";
import { NavLink } from "../ui/link.tsx";
import { Still } from "../ui/still.tsx";
import { useSay } from "@stemblocks/studio/ui/words";

// The model comes after the page: all words are there without it
const live = () => import("../front/live.ts");
if (typeof document !== "undefined") {
  void docOf(FIRST, langOf(location.pathname)).catch(() => {});
  void live().catch(() => {});
}
const Hero = lazy(() => live().then((m) => ({ default: m.Hero })));

/**
 * The question "What brings you here?" and the front page for each answer. This part stays while the address changes, so the machine
 * runs on and only moves to its new place. What stands below the first screen is the page of the answer.
 */
export default function Front() {
  const say = useSay();
  const who = roleOf(useLocation().pathname);
  const back = useNavigationType() === "POP";
  const [open, setOpen] = useState<Record<string, number>>({});
  const at = open[who] ?? 0;
  const uses = who ? USES[who] : [];
  const use = uses[at];
  useEffect(() => remember(who), [who]);
  const hero = useRef<HTMLDivElement>(null);
  const shown = useRef(use);
  useEffect(() => {
    // Another answer has its own way in (morph.tsx)
    if (shown.current && use && shown.current !== use && uses.includes(shown.current)) arrive([hero.current!.querySelector("h1"), hero.current!.querySelector(".front-panel")]);
    // On a phone the choices stand below the model, so what they changed is out of sight
    if (shown.current && use && shown.current !== use && hero.current!.getBoundingClientRect().top < 0 && matchMedia("(width < 60rem)").matches) scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    shown.current = use;
  }, [use, uses]);
  return (
    <Morph who={who} back={back}>
      <nav className="who" aria-label={say("What brings you here?")}>
        {ROLES.map((r) => <NavLink key={r.id} to={`/${r.id}`} prefetch="viewport"><strong>{say(r.name)}</strong><span>{say(r.say)}</span></NavLink>)}
      </nav>
      <div className="hero" ref={hero} data-room={use?.id === "hall" || undefined}>
        {use ? <h1>{say(use.title)}</h1> : <h1>{say("What brings you here?")}<small>{say("Try {n} interactive simulations, from bridges and circuits to the heart.", { n: entries.length })}</small></h1>}
        {use && (
          <ul className="uses">
            {uses.map((u, i) => (
              <li key={u.id}>
                <button type="button" aria-pressed={i === at} onClick={() => startTransition(() => setOpen((o) => ({ ...o, [who]: i })))}><strong>{say(u.name)}</strong>{u.field && <small>{say(u.field)}</small>}</button>
                {i === at && <p>{say(u.say)}</p>}
              </li>
            ))}
          </ul>
        )}
        <Suspense fallback={<div className="front-stage"><Still name={startOf(use?.block ?? FIRST)} aspect={1.75} now /></div>}><Hero use={use?.id} block={use?.block ?? FIRST} /></Suspense>
      </div>
      <Outlet />
    </Morph>
  );
}
