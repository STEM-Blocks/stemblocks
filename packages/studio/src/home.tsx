import { say } from "./say.ts";
/** The first screen: what a teacher looks for, what they were working on, and all the finished blocks. */
import "./styles/home.css";
import { lazy, Suspense, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { categoriesIn, categoriesOf, type Entry } from "./catalog.ts";
import { Corner } from "./bar.tsx";
import { useStudio } from "./context.tsx";
import { AddToLesson, ago, count, useLessons, Window } from "./dialogs.tsx";
import { find, findMine } from "./model/find.ts";
import { itemsOf } from "./model/lesson.ts";
import { wordsOf } from "./model/simple.ts";
import { Line, useLessonWays, useProjects, useProjectWays } from "./projects.tsx";
import { partsOf } from "./model/projects.ts";
import { TEMPLATES } from "./model/templates.ts";
import { plainMaths } from "@stemblocks/core";
import { useTheme } from "./ui/theme.tsx";

const LessonPicture = lazy(() => import("./pictures.tsx").then((m) => ({ default: m.LessonPicture })));
const OwnPicture = lazy(() => import("./pictures.tsx").then((m) => ({ default: m.OwnPicture })));

/** What the page keeps while another view is open, so that coming back is coming back. */
export type Memory = { query: string; /** Only the blocks of this category */ category: string; /** All finished blocks, also beside work of the person */ whole: boolean; scroll: number; /** The control that led away */ focus: string | null };
type HomeProps = {
  memory: Memory; said: string | null;
  onBlock: (id: string) => void; onLesson: (id: string) => void; onStarter: (id: string) => void;
  onNew: () => void; onFile: () => void; onPaste: () => void; /** An empty block with the assistant, and the first words for it */ onAsk: (words?: string) => void; onHelp: () => void;
};
const FEW = 3;
/** How many finished blocks stand below the work of the person, until all are asked for */
const FIRST = 12;

export function Home({ memory, said, onBlock, onLesson, onStarter, onNew, onFile, onPaste, onAsk, onHelp }: HomeProps) {
  const { host, teach, lessons } = useStudio();
  const theme = useTheme();
  const [query, setQuery] = useState(memory.query);
  const all = useMemo(() => categoriesIn(host.blocks), [host]);
  const [kept, setCategory] = useState(memory.category);
  const category = all.includes(kept) ? kept : "";
  const [look, setLook] = useState<Entry | null>(null);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const search = useDeferredValue(query);
  const found = useMemo(() => find(host.blocks, search).filter((e) => !category || categoriesOf(e).includes(category)), [host, search, category]);
  const starters = useMemo(() => (search.trim() ? find(TEMPLATES.map((t) => ({ id: t.id, title: say(t.name), topics: [] })), search) : []), [search]);
  const [whole, setWhole] = useState(memory.whole);
  // Who has work of their own comes back for that. The finished blocks are one click away
  const works = useProjects().length + useLessons(lessons).length > 0;
  const part = works && !whole && !search.trim() && !category && found.length > FIRST;
  Object.assign(memory, { query, category, whole });

  useLayoutEffect(() => {
    const el = box.current!;
    el.scrollTop = memory.scroll;
    if (memory.focus) el.querySelector<HTMLElement>(`[data-key="${CSS.escape(memory.focus)}"]`)?.focus({ preventScroll: true });
    memory.focus = null;
  }, [memory]);
  // The control that is used last is the place to come back to
  const from = (e: { target: EventTarget }) => (memory.focus = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key ?? memory.focus);
  const show = (e: Entry) => teach([{ id: e.id, title: e.title, doc: () => host.block(e.id) }]);
  const open = (e: Entry) => (setLook(e), setSeen(true));
  const card = (e: Entry) => (
    <li key={e.id}>
      <button type="button" className="st-shelf-art" data-key={`look ${e.id}`} aria-label={say("Look at {a}", { a: e.title })} onClick={() => open(e)}><img src={host.still(e.id, theme)} width={960} height={768} alt="" loading="lazy" decoding="async" onError={(x) => (x.currentTarget.style.visibility = "hidden")} /></button>
      <h3>{e.title}</h3>
      <p>{categoriesOf(e).map((c) => say(c)).join(", ")}</p>
      <span className="st-shelf-ways">
        <button type="button" data-key={`teach ${e.id}`} aria-label={say("Teach: {a}", { a: e.title })} onClick={() => show(e)}>{say("Teach")}</button>
        <button type="button" data-key={`edit ${e.id}`} aria-label={say("Edit a copy of {a}", { a: e.title })} onClick={() => onBlock(e.id)}>{say("Edit a copy")}</button>
      </span>
    </li>
  );
  return (
    <div ref={box} className="st-home" onScroll={(e) => (memory.scroll = e.currentTarget.scrollTop)} onClickCapture={from}>
      <header className="st-home-head">
        <div className="st-home-top">
          <h1><label htmlFor="st-search">{say("What do you teach today?")}</label></h1>
          <span className="st-home-corner"><Corner onHelp={onHelp} /></span>
        </div>
        <div className="st-home-ask">
          <input id="st-search" type="search" value={query} placeholder={say("Search, for example: resonance, getaran, heat exchanger")} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
          <span className="st-home-ways">
            <button type="button" className="st-button st-main" data-key="ask" onClick={() => onAsk()}>{say("Make your own")}</button>
            <button type="button" className="st-swap" data-key="new" onClick={onNew}>{say("New block")}</button>
            <button type="button" className="st-swap" data-key="lesson new" onClick={() => onLesson(lessons.create().id)}>{say("New lesson")}</button>
            <button type="button" className="st-swap" data-key="file" onClick={onFile}>{say("Open a file")}</button>
            {host.app && <a className="st-swap" href={host.app}>{say("Get the app")}</a>}
            {host.files && <button type="button" className="st-swap" data-key="paste" onClick={onPaste}>{say("Paste a block")}</button>}
          </span>
        </div>
      </header>
      <p className="st-home-said" role="status">{said}</p>
      <Mine query={search} onLesson={onLesson} />
      <section className="st-finished" aria-labelledby="st-blocks">
        <div className="st-home-line"><h2 id="st-blocks">{say("Finished blocks")}</h2><span className="st-note" role="status">{found.length === 1 ? say("1 block") : say("{n} blocks", { n: found.length })}</span></div>
        <div className="st-home-fields" role="group" aria-label={say("Category")}>
          {["", ...all].map((c) => <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c ? say(c) : say("All")}</button>)}
        </div>
        {starters.length > 0 && <p className="st-home-starters"><span className="st-note">{say("Start your own from")}</span>{starters.map((t) => <button key={t.id} type="button" className="st-button" data-key={`start ${t.id}`} onClick={() => onStarter(t.id)}>{t.title}</button>)}</p>}
        {found.length ? (
          <>
            <ul className="st-shelf">{(part ? found.slice(0, FIRST) : found).map(card)}</ul>
            {part && <button type="button" className="st-button st-home-more" onClick={() => setWhole(true)}>{say("Show all {n} finished blocks", { n: found.length })}</button>}
          </>
        ) : (
          <div className="st-home-none">
            <p>{say("There is no finished block about \"")}{search.trim()}"{category && say(" in {a}", { a: say(category) })}{say(". Make your own from your material: the assistant builds it, and you check it.")}</p>
            <span>
              <button type="button" className="st-button" onClick={() => onAsk(`Make a block about ${search.trim()}`)}>{say("Make one with the assistant")}</button>
              {category && <button type="button" className="st-button" onClick={() => setCategory("")}>{say("Look in all categories")}</button>}
            </span>
          </div>
        )}
      </section>
      <Window title={look?.title ?? ""} open={!!look && seen} onOpenChange={(o) => !o && setSeen(false)} wide>
        {look && (
          <div className="st-look">
            <img key={look.id} src={host.still(look.id, theme)} width={960} height={768} alt="" onError={(x) => (x.currentTarget.style.visibility = "hidden")} />
            <div>
              <About id={look.id} />
              <p className="st-note">{categoriesOf(look).map((c) => say(c)).join(", ")}</p>
              <div className="st-look-ways">
                <button type="button" className="st-button st-main" onClick={() => show(look)}>{say("Teach")}</button>
                <button type="button" className="st-button" onClick={() => onBlock(look.id)}>{say("Edit a copy")}</button>
              </div>
              <AddToLesson key={look.id} item={() => ({ title: look.title, block: look.id })} />
            </div>
          </div>
        )}
      </Window>
    </div>
  );
}

/** What the block shows, in its own words. A sentence with a live value waits for the running block. */
function About({ id }: { id: string }) {
  const { host } = useStudio();
  const [s, set] = useState("");
  useEffect(() => {
    let on = true;
    set("");
    host.block(id).then((d) => {
      const text = plainMaths(wordsOf(d.about).replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1"));
      if (on) set(text.split(/(?<=[.!?])\s+/).filter((x) => !/[{}]/.test(x)).join(" "));
    }, () => {});
    return () => void (on = false);
  }, [host, id]);
  return <p className="st-look-about">{s}</p>;
}

/** What the person made: the last projects, and the lessons. With a question only those that fit, and all of them. */
function Mine({ query, onLesson }: { query: string; onLesson: (id: string) => void }) {
  const { host, lessons, teach, ws, enter } = useStudio();
  const every = useProjects();
  const asks = !!query.trim();
  const mine = findMine(every, query, (p) => [p.title, ...partsOf(p).map((x) => x.title ?? ws.titleOf(x.versions.at(-1)!.id) ?? "")]);
  const { busy, news } = useSyncExternalStore(ws.subscribe, () => ws.view);
  const ways = useProjectWays();
  const lessonWays = useLessonWays();
  const [all, setAll] = useState(false);
  const [allLessons, setAllLessons] = useState(false);
  const own = findMine(useLessons(lessons), query, (l) => [l.title, ...l.items.map((x) => x.title)]);
  if (asks && !mine.length && !own.length) return null;
  const countNote = (n: number, one: string) => (n > 1 ? one === "block" ? say(", {n} blocks", { n }) : say(", {n} conversations", { n }) : "");
  const more = (n: number, on: boolean, set: (o: boolean) => void) => !asks && n > FEW && <button type="button" className="st-swap" aria-expanded={on} onClick={() => set(!on)}>{on ? say("Show fewer") : say("Show all {a}", { a: n })}</button>;
  return (
    <div className="st-mine-all">
      {(mine.length > 0 || !asks) && (
        <section aria-labelledby="st-continue">
          <div className="st-home-line"><h2 id="st-continue">{say("Your projects")}</h2>{more(mine.length, all, setAll)}</div>
          {mine.length ? (
            <ul className="st-drafts">
              {(all || asks ? mine : mine.slice(0, FEW)).map((p) => (
                <li key={p.id}>
                  <Line title={p.title} note={say("Changed {a}{b}{c}", { a: ago(p.at), b: countNote(partsOf(p).length, "block"), c: countNote(p.chats.length, "conversation") })} focus={`project ${p.id}`} open={() => void enter(p.id)}
                    art={<Art><OwnPicture version={`${p.block} ${p.at}`} text={() => ws.textOf(p.block)} host={host} /></Art>}
                    also={<button type="button" className="st-swap" data-key={`go ${p.id}`} aria-label={say("Edit {a}", { a: p.title })} onClick={() => void enter(p.id)}>{say("Edit")}</button>}
                    mark={p.chats.some((c) => busy.has(c.id)) ? "busy" : p.chats.some((c) => news.has(c.id)) ? "news" : null} {...ways(p)} />
                </li>
              ))}
            </ul>
          ) : <p className="st-note">{say("Your first change to a block makes a project. It waits here for you.")}</p>}
        </section>
      )}
      {(own.length > 0 || !asks) && (
        <section aria-labelledby="st-lessons">
          <div className="st-home-line"><h2 id="st-lessons">{say("Your lessons")}</h2>{more(own.length, allLessons, setAllLessons)}</div>
          {own.length ? (
            <ul className="st-drafts">
              {(allLessons || asks ? own : own.slice(0, FEW)).map((l) => {
                const title = l.title.trim() || say("Untitled lesson");
                return (
                  <li key={l.id}>
                    <Line title={title} note={say("{a}, changed {b}", { a: count(l.items.length), b: ago(l.at) })} focus={`lesson ${l.id}`} open={() => onLesson(l.id)}
                      art={<Art><LessonPicture lesson={l} host={host} /></Art>}
                      also={<>
                        <button type="button" className="st-swap" data-key={`change ${l.id}`} aria-label={say("Edit {a}", { a: title })} onClick={() => onLesson(l.id)}>{say("Edit")}</button>
                        <button type="button" className="st-swap" data-key={`run ${l.id}`} disabled={!l.items.length} aria-label={say("Teach: {a}", { a: title })} onClick={() => teach(itemsOf(l, host))}>{say("Teach")}</button>
                      </>} {...lessonWays({ id: l.id, title })} />
                  </li>
                );
              })}
            </ul>
          ) : <p className="st-note">{say("A lesson shows several blocks in an order, with your notes. Press New lesson to make one.")}</p>}
        </section>
      )}
    </div>
  );
}
/** The program that draws comes after the page. Its place is there from the start. */
const Art = ({ children }: { children: ReactNode }) => <Suspense fallback={<span className="st-lesson-art" />}>{children}</Suspense>;
