import "@stemblocks/react/styles.css";
import "../styles/live.css";
import "../styles/pages.css";
import elements from "virtual:elements";
import type { MetaArgs } from "react-router";
import { word } from "../i18n/word.ts";
import { sayAt } from "../site.ts";
import { Link } from "../ui/link.tsx";
import { useSay } from "@stemblocks/studio/ui/words";
import { GROUPS } from "../elements/groups.ts";
import { DEMOS } from "../elements/demos.ts";
import { head } from "../site.ts";
import { slug } from "../ui/slug.ts";
import { Wake } from "../ui/wake.tsx";

export const meta = (at: MetaArgs) => head(at, "3D elements for physics scenes in React", sayAt(at)("The {n} parts that a scene is built from: machine parts, circuits, arrows, surfaces and fields. Each with a live example and all its fields.", { n: elements.length }));

export default function Elements() {
  const say = useSay();
  const known = new Set(GROUPS.flatMap((g) => g.types));
  const rest = elements.filter((e) => !known.has(e.type)).map((e) => e.type);
  const groups = [...GROUPS, ...(rest.length ? [{ name: word("More"), about: "", types: rest }] : [])];
  return (
    <main id="main" className="page elements" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("Elements")}</h1>
        <p>{say("A scene is a list of these {n} types. Point at one to see what it does. Every number in them can be a formula, so any of them can move.", { n: elements.length })}</p>
      </div>
      {groups.map((g) => (
        <section key={g.name} aria-labelledby={slug(g.name)}>
          <div>
            <h2 id={slug(g.name)}>{say(g.name)}</h2>
            <p>{say(g.about)}</p>
          </div>
          <ul>
            {g.types.flatMap((t) => elements.find((e) => e.type === t) ?? []).map((e) => (
              <li key={e.type}>
                {DEMOS[e.type] ? <Wake to={`/elements/${e.type}`} name={`el-${e.type}`} element={e.type} aspect={1.5}><strong>{e.type}</strong></Wake> : <Link className="wake" to={`/elements/${e.type}`} viewTransition><strong>{e.type}</strong><span>{say(e.doc)}</span></Link>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
