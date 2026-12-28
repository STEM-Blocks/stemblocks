import { say } from "../say.ts";
/** A lesson as a list: models in their order, each with a title and a note for the teacher. */
import "../styles/lessons.css";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Host } from "../host/host.ts";
import { Icon } from "../icons.tsx";
import { useStudio } from "../context.tsx";
import { Copied, Still } from "../pictures.tsx";
import { ago } from "../dialogs.tsx";
import { compileBlock, tooLarge, type StemDoc } from "../model/core.ts";
import { Drafts, type Draft } from "../model/drafts.ts";
import { clean, fileOf, itemsOf, MOST, newKey, writeLesson, type Lesson, type LessonItem, type Lessons } from "../model/lesson.ts";
import { isObj } from "../model/paths.ts";
import type { TeachItem } from "./teach.tsx";

const storage = () => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};
const moved = <T,>(list: readonly T[], from: number, to: number): T[] => {
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
};

export function LessonEditor({ id, lessons, host, onTeach, onClose }: { id: string; lessons: Lessons; host: Host; onTeach: (items: TeachItem[], start: number) => void; onClose: () => void }): ReactNode {
  const [lesson, setLesson] = useState<Lesson | null>(() => lessons.get(id));
  const [said, announce] = useState("");
  const [bad, setBad] = useState(false);
  const { tell } = useStudio();
  const [sure, setSure] = useState(false);
  const [gone, setGone] = useState<{ item: LessonItem; at: number } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const goal = useRef<string | null>(null);

  // ---------------------------------------------------------------- keeping it
  const latest = useRef(lesson);
  /** Changes that wait to be saved. They are made again on what another tab has saved, so that both stay */
  const waiting = useRef<((l: Lesson) => Lesson)[]>([]);
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(() => {
    if (late.current === undefined) return;
    clearTimeout(late.current);
    late.current = undefined;
    // Only on what the browser has. What this page holds has the changes already
    const now = lessons.stored(id);
    if (now) setLesson((latest.current = clean(waiting.current.reduce<Lesson>((l, f) => f(l), now))));
    if (!latest.current) return;
    const kept = lessons.save(latest.current);
    // Without room they wait on, and are made again with the next try
    if (kept) waiting.current = [];
    setBad(!kept);
    const app = host.kind === "desktop";
    announce(kept ? (app ? say("Saved in the app") : say("Saved in this browser only")) : say("{a}. Save it to a file to keep it", { a: app ? say("There is no room to keep this lesson") : say("The browser could not save this lesson") }));
  }, [id, lessons, host]);
  const change = (f: (l: Lesson) => Lesson) => {
    if (!latest.current) return;
    latest.current = f(latest.current);
    waiting.current.push(f);
    setLesson(latest.current);
    clearTimeout(late.current);
    late.current = setTimeout(flush, 400);
  };
  useEffect(() => {
    const own = lessons.get(id);
    latest.current = own;
    waiting.current = own && lessons.isHeld(id) ? [() => own] : [];
    setLesson(own);
    setGone(null);
    // What another tab has changed comes in, unless something here still waits to be saved
    const off = lessons.subscribe(() => {
      if (late.current !== undefined) return;
      latest.current = lessons.get(id);
      setLesson(latest.current);
    });
    addEventListener("pagehide", flush);
    return () => {
      off();
      removeEventListener("pagehide", flush);
      flush();
    };
  }, [id, lessons, flush]);

  const items = lesson?.items ?? [];
  const put = (f: (list: LessonItem[]) => LessonItem[]) => change((l) => ({ ...l, items: f(l.items) }));
  const set = (key: string, part: { title?: string; note?: string }) => put((all) => all.map((x) => (x.key === key ? { ...x, ...part } : x)));
  /** A button that has moved, or that has gone, gives the focus on. */
  const focusNext = (selector: string) => void (goal.current = selector);
  useLayoutEffect(() => {
    if (goal.current === null) return;
    const el = list.current?.querySelector<HTMLElement>(goal.current);
    goal.current = null;
    el?.focus({ preventScroll: true });
    el?.closest("li")?.scrollIntoView({ block: "nearest" });
  });
  const move = (from: number, to: number, focus?: string) => {
    if (to < 0 || to >= items.length || from === to) return;
    const { key, title } = items[from];
    put((all) => {
      const at = all.findIndex((x) => x.key === key);
      return at < 0 ? all : moved(all, at, Math.min(to, all.length - 1));
    });
    setGone(null);
    // At an end one of the two buttons rests, so the other one takes the focus
    if (focus) focusNext(`[data-key="${key}"] [data-do="${to === 0 ? "down" : to === items.length - 1 ? "up" : focus}"]`);
    announce(say("{a} is now number {b} of {c}", { a: title, b: to + 1, c: items.length }));
  };
  const add = (x: { title: string } & ({ block: string } | { doc: StemDoc })) => {
    if (items.length >= MOST.items) return announce(say("A lesson can have {a} blocks", { a: MOST.items }));
    const key = newKey();
    put((all) => (all.length >= MOST.items ? all : [...all, { ...x, key, title: x.title.slice(0, MOST.title) } as LessonItem]));
    setGone(null);
    announce(say("{a} is now number {b}", { a: x.title, b: items.length + 1 }));
    requestAnimationFrame(() => list.current?.lastElementChild?.scrollIntoView({ block: "nearest" }));
  };
  const remove = (at: number) => {
    const item = items[at];
    setGone({ item, at });
    put((all) => all.filter((x) => x.key !== item.key));
    focusNext("[data-do=undo]");
  };
  const undo = () => {
    if (!gone) return;
    put((all) => (all.length >= MOST.items ? all : all.toSpliced(gone.at, 0, gone.item)));
    setGone(null);
    focusNext(`[data-key="${gone.item.key}"] [data-do=remove]`);
  };
  const teach = (start: number) => {
    flush();
    if (latest.current) onTeach(itemsOf(latest.current, host), start);
  };
  const erase = () => {
    // What still waits to be saved would bring the lesson back when this page closes
    clearTimeout(late.current);
    late.current = undefined;
    waiting.current = [];
    lessons.remove(id);
    onClose();
    tell(say("Deleted {a}", { a: lesson?.title.trim() || say("the lesson") }));
  };
  const save = async () => {
    flush();
    if (!latest.current) return;
    const text = writeLesson(latest.current);
    const name = fileOf(latest.current);
    if (text.length > MOST.file) return announce(say("This lesson is too large for a file, which can have 8 MB. Remove one of your own blocks and try again"));
    if (host.files) {
      try {
        const r = await host.files.save(null, name, text);
        if (r) announce(say("Saved as {a}", { a: r.name }));
      } catch (e) {
        announce(e instanceof Error ? e.message : String(e));
      }
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce(say("Saved as {a}", { a: name }));
  };

  // ---------------------------------------------------------------- moving by hand
  const [drag, setDrag] = useState<{ from: number; to: number; y: number } | null>(null);
  const hold = useRef<{ y: number; scroll: number; mids: number[] } | null>(null);
  const grab = (e: PointerEvent<HTMLElement>, from: number) => {
    if (e.button !== 0 || items.length < 2) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = scroller();
    hold.current = { y: e.clientY, scroll: box?.scrollTop ?? 0, mids: rows().map((r) => r.getBoundingClientRect()).map((r) => r.top + r.height / 2) };
    setGone(null);
    setDrag({ from, to: from, y: 0 });
  };
  const rows = () => [...(list.current?.querySelectorAll<HTMLElement>(":scope > [data-key]") ?? [])];
  const scroller = () => list.current?.closest<HTMLElement>(".st-lesson-list");
  const pull = (e: PointerEvent<HTMLElement>) => {
    const h = hold.current;
    if (!h || !drag) return;
    const box = scroller();
    if (box) {
      const r = box.getBoundingClientRect();
      if (e.clientY < r.top + 48) box.scrollTop -= 12;
      else if (e.clientY > r.bottom - 48) box.scrollTop += 12;
    }
    const y = e.clientY - h.y + (box?.scrollTop ?? 0) - h.scroll;
    const at = h.mids[drag.from] + y;
    setDrag({ from: drag.from, y, to: h.mids.filter((m, i) => i !== drag.from && m < at).length });
  };
  const drop = (e: PointerEvent<HTMLElement>) => {
    if (!hold.current || !drag) return;
    hold.current = null;
    setDrag(null);
    if (e.type === "pointerup") move(drag.from, drag.to);
  };
  const stop = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !drag) return;
    e.stopPropagation();
    hold.current = null;
    setDrag(null);
  };

  if (!lesson) return (
    <section className="st-lesson" aria-label={say("Lesson")}>
      <div className="st-lesson-none"><p>{say("This lesson is not here any more.")}</p><button type="button" className="st-button" onClick={onClose}>{say("Close")}</button></div>
    </section>
  );
  const undone = gone && (
    <li key="gone" className="st-lesson-gone"><span>{gone.item.title || say("The block")}{say(" was removed.")}</span><button type="button" className="st-button" data-do="undo" onClick={undo}>{say("Undo")}</button></li>
  );
  return (
    <section className="st-lesson" aria-label={say("Lesson")} onKeyDown={stop}>
      <header className="st-lesson-bar">
        <button type="button" className="st-tool" aria-label={say("Close the lesson")} title={say("Close")} onClick={onClose}><Icon name="cross" /></button>
        <input className="st-lesson-name" aria-label={say("Title of the lesson")} placeholder={say("Title of the lesson")} maxLength={MOST.title} value={lesson.title} onChange={(e) => change((l) => ({ ...l, title: e.target.value }))} />
        <p className="st-note" role="status" data-bad={bad || undefined}>{said}</p>
        {sure ? (
          <span className="st-lesson-sure" role="group" aria-label={say("Delete this lesson?")} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setSure(false))}>
            <button type="button" className="st-swap st-bad" autoFocus onClick={erase}>{say("Delete permanently")}</button>
            <button type="button" className="st-swap" onClick={() => setSure(false)}>{say("Keep")}</button>
          </span>
        ) : <button type="button" className="st-swap" onClick={() => setSure(true)}>{say("Delete")}</button>}
        <button type="button" className="st-button" onClick={() => void save()}>{say("Save to a file")}</button>
        <button type="button" className="st-button st-main" disabled={!items.length} onClick={() => teach(0)}>{say("Teach")}</button>
      </header>
      <div className="st-lesson-cols">
        <div className="st-lesson-list">
          {!items.length && !gone && (
            <div className="st-lesson-none">
              <h2>{say("Start with one block")}</h2>
              <p>{say("Choose a block from the list. Add more in the order in which you want to show them. Then press Teach.")}</p>
            </div>
          )}
          <ol ref={list} data-drag={drag ? "" : undefined}>
            {items.map((x, i) => [
              gone?.at === i && undone,
              <li key={x.key} data-key={x.key} data-held={drag?.from === i || undefined} data-drop={drag && drag.to !== drag.from && drag.to === i ? (drag.to < drag.from ? "before" : "after") : undefined} style={drag?.from === i ? { translate: `0 ${drag.y}px` } : undefined}>
                <span className="st-lesson-grip" title={say("Drag to move")} aria-hidden="true" onPointerDown={(e) => grab(e, i)} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}><i /><b>{i + 1}</b></span>
                {"block" in x ? <Still id={x.block} host={host} /> : <Copied doc={x.doc} />}
                <div className="st-lesson-words">
                  <input aria-label={say("Title of block {a}", { a: i + 1 })} placeholder={say("Title")} maxLength={MOST.title} value={x.title} onChange={(e) => set(x.key, { title: e.target.value })} />
                  <textarea aria-label={say("Your note for block {a}", { a: i + 1 })} aria-describedby="st-lesson-mirror" placeholder={say("Your note")} rows={2} maxLength={MOST.note} value={x.note ?? ""} onChange={(e) => set(x.key, { note: e.target.value })} />
                  {!("block" in x) && <small>{say("A copy of your block")}</small>}
                </div>
                <div className="st-lesson-do">
                  <button type="button" className="st-tool" data-do="up" disabled={i === 0} aria-label={say("Move {a} up", { a: x.title })} title={say("Move up")} onClick={() => move(i, i - 1, "up")}><Icon name="up" /></button>
                  <button type="button" className="st-tool" data-do="down" disabled={i === items.length - 1} aria-label={say("Move {a} down", { a: x.title })} title={say("Move down")} onClick={() => move(i, i + 1, "down")}><Icon name="down" /></button>
                  <button type="button" className="st-tool" data-do="remove" aria-label={say("Remove {a}", { a: x.title })} title={say("Remove")} onClick={() => remove(i)}><Icon name="bin" /></button>
                  <button type="button" className="st-swap" aria-label={say("Teach from {a}", { a: x.title })} onClick={() => teach(i)}>{say("Teach from here")}</button>
                </div>
              </li>,
            ])}
            {gone && gone.at >= items.length && undone}
          </ol>
          {items.length > 0 && <p id="st-lesson-mirror" className="st-note">{say("Notes stay hidden while you teach. Press N to see them. If the projector shows your screen, the class sees them too.")}</p>}
        </div>
        <Shelf host={host} items={items} onAdd={add} onSay={announce} />
      </div>
    </section>
  );
}

/** Everything that can go into a lesson. */
function Shelf({ host, items, onAdd, onSay }: { host: Host; items: readonly LessonItem[]; onAdd: (x: { title: string } & ({ block: string } | { doc: StemDoc })) => void; onSay: (s: string) => void }) {
  const [query, setQuery] = useState("");
  const [drafts] = useState(() => new Drafts(storage()));
  const [mine, setMine] = useState<Draft[]>([]);
  useEffect(() => {
    const look = () => setMine(drafts.all());
    look();
    // Another window may have saved one
    addEventListener("focus", look);
    return () => removeEventListener("focus", look);
  }, [drafts]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (s: string) => words.every((w) => s.toLowerCase().includes(w));
  const blocks = useMemo(() => host.blocks.filter((b) => fits(`${b.title} ${b.id.replaceAll("-", " ")} ${b.topics.join(" ")}`)), [host, query]);
  const own = mine.filter((d) => fits(d.title));
  const has = useMemo(() => new Set(items.flatMap((x) => ("block" in x ? x.block : []))), [items]);
  const take = (d: Draft) => {
    try {
      const doc = JSON.parse(d.text) as unknown;
      if (tooLarge(doc) || !isObj(doc) || !isObj(doc.nodes) || typeof doc.id !== "string") throw new Error();
      if (compileBlock(doc as unknown as StemDoc).issues.some((i) => i.level === "error")) throw new Error();
      onAdd({ title: d.title, doc: doc as unknown as StemDoc });
    } catch {
      onSay(say("{a} has a mistake in it. Open it in the editor and repair it first", { a: d.title }));
    }
  };
  return (
    <div className="st-lesson-shelf" role="region" aria-label={say("Blocks to add")}>
      <div className="st-lesson-find"><input type="search" value={query} aria-label={say("Find a block")} placeholder={say("Find a block")} onChange={(e) => setQuery(e.target.value)} /></div>
      {own.length > 0 && (
        <section>
          <h3>{say("Your blocks")}</h3>
          <p className="st-note">{say("The lesson gets a copy. If you change the block later, add it again.")}</p>
          <ul>{own.map((d) => <li key={d.id}><button type="button" data-plain="" onClick={() => take(d)}><span>{d.title}<small>{say("Changed ")}{ago(d.at)}</small></span><Icon name="plus" /></button></li>)}</ul>
        </section>
      )}
      {blocks.length > 0 && (
        <section>
          {own.length > 0 && <h3>{say("Finished blocks")}</h3>}
          <ul>{blocks.map((b) => <li key={b.id}><button type="button" onClick={() => onAdd({ title: b.title, block: b.id })}><Still id={b.id} host={host} /><span>{b.title}{has.has(b.id) && <small>{say("In this lesson")}</small>}</span><Icon name="plus" /></button></li>)}</ul>
        </section>
      )}
      {!blocks.length && !own.length && <p className="st-note">{say("There is no block for \"")}{query.trim()}{say("\". Try one word, such as \"wave\" or \"force\".")}</p>}
    </div>
  );
}
