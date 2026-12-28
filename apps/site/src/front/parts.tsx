/** What the sections of the front pages share. */
import type { Snap, Stem, StemDoc } from "@stemblocks/core";
import { StemHome, StemRoot, StemStage, useSnap, useStem } from "@stemblocks/react";
import { Suspense, use, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { Link, type To } from "react-router";
import { docOf, entries, fields, fieldsOf } from "../blocks.ts";
import { startOf } from "../stills.ts";
import { behind, Still } from "../ui/still.tsx";
import { FRONT } from "./docs.ts";

const never = () => () => {};
/** Like `useSnap`, for words that are there before their model. */
export const useMaybe = <T,>(stem: Stem | null, pick: (s: Snap) => T): T | undefined => {
  const get = () => (stem ? pick(stem.snap) : undefined);
  return useSyncExternalStore(stem?.subscribe ?? never, get, get);
};

const made = new Map<string, Promise<StemDoc>>();
/** A document of the front pages, or a block of the library. The same promise each time, for `use`. */
export const frontDoc = (id: string): Promise<StemDoc> => {
  const own = FRONT[id];
  if (!own) return docOf(id);
  if (!made.has(id)) made.set(id, docOf(own.of).then(own.make));
  return made.get(id)!;
};
const pictureOf = (id: string) => (FRONT[id] ? id : startOf(id));

/** Runs the model only while its scene is in sight. One that waits for an answer starts when it gets one. */
export function useSight(stem: Stem, box: RefObject<HTMLElement | null>, waits?: boolean) {
  useEffect(() => {
    let run = !waits;
    const sight = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        if (run && !stem.calm) stem.play();
      } else if (stem.snap.playing || !stem.begun) {
        run ||= stem.snap.playing;
        stem.pause();
      } else run = false;
    }, { threshold: 0.3 });
    sight.observe(box.current!.querySelector("[data-slot=stem-stage]") ?? box.current!);
    return () => sight.disconnect();
  }, [stem, box, waits]);
}
/** The scene with what lies on it: a button that stops it while it runs by itself, and the way back once a hand has moved it. */
export function FrontStage({ still }: { /** Another part has the button already */ still?: boolean }) {
  const stem = useStem();
  const on = useSnap(stem, (s) => s.playing);
  const [ran, setRan] = useState(false);
  // One that waits for an answer has nothing to stop before that
  if (on && !ran) setRan(true);
  return (
    <StemStage>
      <StemHome />
      {!still && ran && <button type="button" className="hold" aria-label={on ? "Pause" : "Play"} title={on ? "Pause" : "Play"} onClick={() => stem.toggle()}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path fill="currentColor" d={on ? "M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" : "M3 1.2 10.5 6 3 10.8z"} /></svg></button>}
    </StemStage>
  );
}
/** A model that is made when it comes near the window. Until then its picture stands in its place, and all the words are there. */
export function Live({ id, className = "", ratio, waits, start, scene, children }: { id: string; className?: string; /** Of the scene */ ratio: number; waits?: boolean; /** Runs once, before anything is seen */ start?: (s: Stem) => void; /** What goes with the scene in its figure */ scene: ReactNode; /** The words, and the controls. They also stand there before the model does, without working */ children: (stem: Stem | null) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const sight = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      sight.disconnect();
      setNear(true);
    }, { rootMargin: "600px 0px" });
    sight.observe(box.current!);
    return () => sight.disconnect();
  }, []);
  const still = <><figure data-slot="stem"><Still name={pictureOf(id)} aspect={ratio} /></figure>{children(null)}</>;
  return <div ref={box} className={className}>{near ? <Suspense fallback={still}><Woken id={id} start={start} waits={waits} box={box} scene={scene}>{children}</Woken></Suspense> : still}</div>;
}
function Woken({ id, scene, children, ...on }: { id: string; box: RefObject<HTMLDivElement | null>; start?: (s: Stem) => void; waits?: boolean; scene: ReactNode; children: (stem: Stem | null) => ReactNode }) {
  return (
    <StemRoot doc={use(frontDoc(id))}>
      <Awake {...on} />
      <figure data-slot="stem" style={behind(pictureOf(id))}>{scene}</figure>
      <Rest>{children}</Rest>
    </StemRoot>
  );
}
function Awake({ box, start, waits }: { box: RefObject<HTMLDivElement | null>; start?: (s: Stem) => void; waits?: boolean }) {
  const stem = useStem();
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    stem.goto(null);
    start?.(stem);
    if (waits) {
      stem.pause();
      // A step of the story has its own moment
      if (stem.snap.beat === null) stem.seek(0);
    }
  }, [stem, start, waits]);
  useSight(stem, box, waits);
  return null;
}
const Rest = ({ children }: { children: (stem: Stem | null) => ReactNode }) => children(useStem());

export const Head = ({ id, title, children }: { id: string; title: string; children?: ReactNode }) => <div className="sec-head"><h2 id={id}>{title}</h2>{children && <p>{children}</p>}</div>;
export const Facts = ({ title, rows }: { title: string; rows: [string, ReactNode][] }) => (
  <section className="sec facts" aria-labelledby="facts"><h2 id="facts">{title}</h2><dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section>
);
export const End = ({ title, main, other }: { title: string; main: [string, To]; other: [string, To] }) => (
  <section className="sec end"><h2>{title}</h2><div className="row"><Link className="button main" to={main[1]} viewTransition>{main[0]}</Link><Link className="button" to={other[1]} viewTransition>{other[0]}</Link></div></section>
);
/** All subjects, and a few models of the one that is chosen. No model stands under two of them. */
export function Subjects({ title, children }: { title: string; children: ReactNode }) {
  const [at, setAt] = useState(0);
  const list = useMemo(() => {
    const seen = new Set<string>();
    return fields.map((name) => {
      const own = entries.filter((e) => fieldsOf(e.id).includes(name));
      const top = [...own.filter((e) => !seen.has(e.id)), ...own.filter((e) => seen.has(e.id))].slice(0, 4);
      top.forEach((e) => seen.add(e.id));
      return { name, n: own.length, top };
    });
  }, []);
  const s = list[at];
  return (
    <section className="sec" id="subjects" aria-labelledby="subjects-title">
      <Head id="subjects-title" title={title}>{children}</Head>
      <div className="subjects">
        <ul>{list.map((x, i) => <li key={x.name}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)}><span>{x.name}</span><small>{x.n}</small></button></li>)}</ul>
        <div className="four">
          {s.top.map((x) => <Link to={`/blocks/${x.id}`} key={x.id} viewTransition prefetch="intent"><Still name={x.id} aspect={1.75} /><strong>{x.title}</strong></Link>)}
          <Link to={`/blocks?field=${encodeURIComponent(s.name)}`} className="four-all" viewTransition>{s.n === 1 ? `The model in ${s.name}` : `All ${s.n} models in ${s.name}`}</Link>
        </div>
      </div>
    </section>
  );
}
