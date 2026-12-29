/** Models in small: a picture, a name and at most one line. What a model is about stands on its own page. */
import { LEVELS } from "../../../../packages/core/src/levels.ts";
import { useMemo, type ReactNode } from "react";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { fields, fieldsOf, type entries } from "../blocks.ts";
import { blockAt, stillAt } from "../levels.ts";
import { Link } from "./link.tsx";
import { Wake } from "./wake.tsx";

type Entry = (typeof entries)[number];
export function ModelCard({ e, level, now, note }: { e: Entry; level?: string; /** In the first screen */ now?: boolean; note?: ReactNode }) {
  return (
    <Wake className="card" to={blockAt(e, level)} name={stillAt(e, level)} block={e.id} level={level || undefined} aspect={1.6} now={now}>
      <span className="card-words"><strong>{e.title}</strong>{note && <small>{note}</small>}</span>
    </Wake>
  );
}
/** The lowest school level that a model has: 0 is primary school */
const ease = (e: Entry) => Math.min(...e.levels.map((l) => LEVELS.indexOf(l)));
/** One row for each subject, with a few models and the way to all of them. A model stands in one row only, as long as there are others. The easiest come first, because somebody new looks here. */
export function Shelves({ entries: list, level, few = 4 }: { entries: readonly Entry[]; level?: string; few?: number }) {
  const say = useSay();
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return fields.flatMap((name) => {
      const own = list.filter((e) => fieldsOf(e.id).includes(name)).toSorted((a, b) => ease(a) - ease(b));
      const top = [...own.filter((e) => !seen.has(e.id)), ...own.filter((e) => seen.has(e.id))].slice(0, few);
      top.forEach((e) => seen.add(e.id));
      return own.length ? [{ name, n: own.length, top }] : [];
    });
  }, [list, few]);
  return rows.map((r, i) => {
    const to = `/blocks?${new URLSearchParams({ field: r.name, ...(level && { level }) })}`;
    return (
      <section key={r.name} className="shelves" aria-labelledby={`shelf-${i}`}>
        <div className="shelves-head">
          <h2 id={`shelf-${i}`}>{say(r.name)}</h2>
          <Link to={to} viewTransition aria-label={say("All {n} models in {field}", { n: r.n, field: say(r.name) })}>{say("See all {n}", { n: r.n })}</Link>
        </div>
        <ul className="shelf">{r.top.map((e) => <li key={e.id}><ModelCard e={e} level={level} now={!i} /></li>)}</ul>
      </section>
    );
  });
}
