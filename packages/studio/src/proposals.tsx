import { say } from "./say.ts";
/** The list of blocks that an assistant proposes. The person looks at each sketch, takes it or not, and only then something is made. */
import "./styles/proposals.css";
import { memo, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { reason } from "./ai/agent.ts";
import { FIRST, lacking } from "./ai/keys.ts";
import { useStudio } from "./context.tsx";
import { Icon } from "./icons.tsx";
import { briefOf } from "./model/brief.ts";
import { prefs } from "./model/prefs.ts";
import { partsOf, type Planned, type Project } from "./model/projects.ts";
import { readSketch } from "./model/sketch.ts";
import { useProjects } from "./projects.tsx";
import { useSetup } from "./settings.tsx";

export const SketchView = memo(function SketchView({ lines }: { lines: readonly string[] }) {
  const s = useMemo(() => readSketch(lines), [lines]);
  if (!s) return <span className="st-sketch st-note">{say("No sketch")}</span>;
  const [, , w, h] = s.box;
  return (
    <svg className="st-sketch" viewBox={s.box.join(" ")} aria-hidden="true" fontSize={Math.max(w / 1.4, h) * 0.12}>
      {s.shapes.map((a, i) => a.t === "box" ? <rect key={i} x={a.x} y={a.y} width={a.w} height={a.h} />
        : a.t === "circle" ? <circle key={i} cx={a.x} cy={a.y} r={a.r} />
        : a.t === "text" ? <text key={i} x={a.x} y={a.y}>{a.s}</text>
        : a.t === "ground" ? <g key={i} data-t="ground"><path d={`M${a.x1} ${a.y}H${a.x2}`} /><path d={Array.from({ length: Math.min(40, Math.ceil((a.x2 - a.x1) / 0.5)) }, (_, k) => `M${a.x1 + (k + 1) * ((a.x2 - a.x1) / Math.min(40, Math.ceil((a.x2 - a.x1) / 0.5)))} ${a.y}l-0.3 0.3`).join("")} /></g>
        : <g key={i} data-t={a.arrow ? "arrow" : undefined}><path d={a.d} />{a.arrow && <path d={a.arrow} data-tip="" />}</g>)}
    </svg>
  );
});
const COUNT = new Intl.NumberFormat("en-GB", { notation: "compact", maximumSignificantDigits: 2 });
const blocks = (n: number) => `${n} ${n === 1 ? "block" : "blocks"}`;

export function Proposals({ from }: { from: string }) {
  const { ws, host, settings, tell } = useStudio();
  const all = useProjects();
  const { project: open, making, changing } = useSyncExternalStore(ws.subscribe, () => ws.view);
  const saved = useSetup();
  const lack = lacking(saved, !!host.agents);
  const setup = saved ?? FIRST;
  const p = all.find((x) => x.id === open);
  const list = p?.plan?.filter((x) => x.from === from) ?? [];
  if (!p || !list.length) return null;
  const runs = making.has(p.id);
  const ready = p.plan!.filter((x) => x.state === "yes" || (x.state === "making" && !runs));
  const left = list.filter((x) => x.state === "new").length;
  const made = p.plan!.filter((x) => x.tokens && x.state === "made");
  const mean = made.length ? made.reduce((s, x) => s + x.tokens!, 0) / made.length : 0;
  const now = p.plan!.find((x) => x.state === "making");
  const make = () => (lack ? settings() : void ws.make(p.id, setup, briefOf(prefs().class)).then((ok) => ok || tell(say("Another window is making these blocks"))));
  return (
    <section className="st-offers" aria-label={say("Blocks to make")}>
      <ol>{list.map((x) => <Card key={x.id} x={x} project={p} runs={runs} busy={changing.has(x.id)} again={() => (ws.judge(p.id, x.id, "yes"), make())}
        change={(words) => (lack ? settings() : void ws.change(p.id, x.id, words, setup).catch((e: unknown) => tell(say("{a}. The proposal stays as it was", { a: reason(e) }))))} />)}</ol>
      <div className="st-offers-end">
        {runs ? <><p role="status">{now ? say("Making {a}", { a: now.title }) : say("Making the blocks")}{ready.length > 0 && say(". {a} to go", { a: blocks(ready.length) })}</p><button type="button" className="st-button" onClick={() => ws.halt(p.id)}><Icon name="stop" />{say("Stop")}</button></>
          : <>{ready.length > 0 && <button type="button" className="st-button st-main" onClick={make}>{say("Make ")}{blocks(ready.length)}</button>}
            <p className="st-note">{!ready.length ? (left ? say("Approve what you want first. Nothing is made before that.") : say("All are done.")) : say("They are made one after another, and you can stop at any time. {a}", { a: mean ? say("The ones before took about {a} tokens each.", { a: COUNT.format(mean) }) : say("One block can use several hundred thousand tokens.") })}</p></>}
      </div>
    </section>
  );
}

function Card({ x, project, runs, busy, change, again }: { x: Planned; project: Project; runs: boolean; busy: boolean; change: (words: string) => void; again: () => void }) {
  const { ws, desk, enter } = useStudio();
  const here = useSyncExternalStore(desk.subscribe, () => desk.view.draft);
  const [words, setWords] = useState<string | null>(null);
  const change_ = useRef<HTMLButtonElement>(null);
  const part = partsOf(project).find((y) => y.id === x.part);
  const see = () => part && void enter(project.id, { block: part.versions.at(-1)!.id });
  const works = x.state === "making" && runs;
  const free = !works && x.state !== "made";
  /** One that was being made when the page closed waits again */
  const taken = x.state === "yes" || (x.state === "making" && !runs);
  const card = useRef<HTMLLIElement>(null);
  const close = () => (setWords(null), setTimeout(() => change_.current?.focus(), 30));
  const judge = (s: "yes" | "no") => ws.judge(project.id, x.id, (s === "yes" ? taken : x.state === s) ? "new" : s);
  return (
    <li ref={card} tabIndex={-1} className="st-offer" data-state={x.state} aria-busy={busy || undefined}>
      <figure><SketchView lines={x.sketch} /><figcaption>{say("Sketch")}</figcaption></figure>
      <div>
        <h3>{x.title}</h3>
        <p>{x.learn}</p>
        {x.file && <p className="st-note">{x.file}{x.pages && `, ${/^\d+$/.test(x.pages) ? "page" : "pages"} ${x.pages}`}</p>}
        {x.state === "failed" && <p className="st-bad">{x.why?.replace(/\.$/, "")}. <button type="button" className="st-swap" disabled={runs} onClick={again}>{say("Try again")}</button></p>}
        {works && <p className="st-wait" role="status">{say("Making it now")}</p>}
        {busy ? <p className="st-wait" role="status">{say("Changing the sketch")}</p> : words !== null && free ? (
          <form onSubmit={(e) => (e.preventDefault(), words.trim() && (change(words.trim()), setWords(null), card.current?.focus()))}>
            <input autoFocus aria-label={say("What to change in {a}", { a: x.title })} placeholder={say("For example: use a bicycle, not a car")} value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), close())} />
            <button type="submit" className="st-button" disabled={!words.trim()}>{say("Change")}</button>
          </form>
        ) : (
          <div className="st-offer-ways">
            {free && <>
              <button type="button" className="st-button" aria-pressed={taken} aria-label={say("Approve {a}", { a: x.title })} onClick={() => judge("yes")}>{taken && <Icon name="tick" />}{taken ? say("Approved") : say("Approve")}</button>
              <button ref={change_} type="button" className="st-swap" aria-label={say("Change {a}", { a: x.title })} onClick={() => setWords("")}>{say("Change")}</button>
              <button type="button" className="st-swap" aria-pressed={x.state === "no"} aria-label={`${x.state === "no" ? say("Take back") : say("Skip")} ${x.title}`} onClick={() => judge("no")}>{x.state === "no" ? say("Take back") : say("Skip")}</button>
            </>}
            {part && (works || x.state === "made") && (part.versions.some((v) => v.id === here) ? <span className="st-note">{say("In the scene")}</span> : <button type="button" className="st-button" aria-label={`${works ? say("Watch") : say("Open")} ${x.title}`} onClick={see}>{works ? say("Watch") : say("Open")}</button>)}
          </div>
        )}
      </div>
    </li>
  );
}
