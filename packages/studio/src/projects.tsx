import { say, word } from "./say.ts";
/** The projects of a person: their conversations and the versions of the block. In a column beside the block, and on the first screen. */
import "./styles/projects.css";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useStudio } from "./context.tsx";
import { Icon } from "./icons.tsx";
import { partOf, partsOf, type Part, type Project } from "./model/projects.ts";
import type { TeachItem } from "./teach/teach.tsx";

export function useProjects(): Project[] {
  const { ws } = useStudio();
  return useSyncExternalStore(ws.projects.subscribe, ws.projects.all);
}
type State = "name" | "sure" | null;
type LineProps = {
  title: string; note?: ReactNode; /** It is on the screen */ on?: boolean; /** What an answer does there, in words */ mark?: "busy" | "news" | null;
  open: () => void; rename?: (s: string) => void; duplicate?: () => void; remove?: () => void; focus?: string; expanded?: boolean;
  /** A picture before the title */ art?: ReactNode; /** Buttons that are always there, before the menu */ also?: ReactNode;
};
const MARKS = { busy: word("The assistant is working"), news: word("The assistant has finished") };

/** One line with a menu. A new name is typed in its place, and to delete it asks once more there. */
export function Line({ title, note, on, mark, open, rename, duplicate, remove, focus, expanded, art, also }: LineProps) {
  const [state, setState] = useState<State>(null);
  const line = useRef<HTMLDivElement>(null);
  const back = (s: State = null) => {
    setState(s);
    if (!s) setTimeout(() => line.current?.querySelector<HTMLElement>("button")?.focus(), 30);
  };
  if (state === "name") return <div ref={line} className="st-pline">{art}<Naming title={title} done={(s) => (s !== null && rename?.(s), back())} /></div>;
  if (state === "sure") return (
    <div ref={line} className="st-pline" role="group" aria-label={say("Delete {a}?", { a: title })} onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), back())}>
      {art}<button type="button" className="st-swap st-bad" autoFocus onClick={() => (setState(null), remove?.())}>{say("Delete permanently")}</button><button type="button" className="st-swap" onClick={() => back()}>{say("Keep")}</button>
    </div>
  );
  return (
    <div ref={line} className="st-pline" data-on={on || undefined}>
      <button type="button" className="st-pline-open" data-key={focus} title={title} aria-current={on || undefined} aria-expanded={expanded} onClick={open} onDoubleClick={() => rename && setState("name")}>
        {art}<span>{title}</span>{note && <small>{note}</small>}
        {mark && <i data-mark={mark} title={say(MARKS[mark])}><span className="said">{say(MARKS[mark])}</span></i>}
      </button>
      {also}
      {(rename || duplicate || remove) && (
        <Menu>
          <MenuTrigger className="st-tool" aria-label={say("More for {a}", { a: title })}><Icon name="more" /></MenuTrigger>
          <MenuContent className="menu st-menu" align="end" sideOffset={4} aria-label={say("More for {a}", { a: title })}>
            {rename && <MenuItem value="name" onSelect={() => setTimeout(() => setState("name"), 60)}>{say("Rename")}</MenuItem>}
            {duplicate && <MenuItem value="copy" onSelect={duplicate}>{say("Duplicate")}</MenuItem>}
            {remove && <><MenuSeparator className="st-rule" /><MenuItem value="bin" onSelect={() => setTimeout(() => setState("sure"), 60)}>{say("Delete")}</MenuItem></>}
          </MenuContent>
        </Menu>
      )}
    </div>
  );
}
function Naming({ title, done }: { title: string; done: (s: string | null) => void }) {
  const [text, setText] = useState(title);
  const over = useRef(false);
  const end = (s: string | null) => {
    if (over.current) return;
    over.current = true;
    done(s === title ? null : s);
  };
  return <input aria-label={say("Name")} autoFocus value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => end(text)}
    onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && (e.preventDefault(), e.stopPropagation(), end(e.key === "Enter" ? text : null))} />;
}

/** What can be done with a project, the same in both places. */
export function useProjectWays() {
  const { ws, tell, home, enter, view } = useStudio();
  return (p: Project) => ({
    rename: (s: string) => ws.rename(p.id, s),
    duplicate: () => void ws.duplicate(p.id).then((made) => {
      tell(made?.missed ? say("Made a copy of {a}, without {b} that could not be read", { a: p.title, b: made.missed === 1 ? say("one conversation") : say("{a} conversations", { a: made.missed }) }) : made ? say("Made a copy of {a}", { a: p.title }) : say("The block of this project is not here any more"));
      // Who copies what they work on wants to go on with the copy
      if (made && view === "edit" && ws.view.project === p.id) void enter(made.id);
    }),
    remove: () => {
      if (view === "edit" && ws.view.project === p.id) home();
      ws.remove(p.id);
      tell(say("Deleted {a}", { a: p.title }));
    },
  });
}

/** The same for a lesson. */
export function useLessonWays() {
  const { lessons, tell } = useStudio();
  const full = say("There is no room to keep this lesson. Open it and save it to a file");
  return (l: { id: string; title: string }) => ({
    rename: (s: string) => lessons.rename(l.id, s) === false && tell(full),
    duplicate: () => {
      const made = lessons.copy(l.id);
      tell(!made ? say("This lesson is not here any more") : made.kept ? say("Made a copy of {a}", { a: l.title }) : full);
    },
    remove: () => {
      lessons.remove(l.id);
      tell(say("Deleted {a}", { a: l.title }));
    },
  });
}

/** The version that was last open of each block, known by its first one */
const last = new Map<string, string>();
const UNNAMED = word("Untitled block");
/** The blocks of the open project, and where the person is among them */
export function useBlocks() {
  const { ws, desk, enter, teach, tell } = useStudio();
  const all = useProjects();
  const project = useSyncExternalStore(ws.subscribe, () => ws.view.project);
  const draft = useSyncExternalStore(desk.subscribe, () => desk.view.draft);
  const p = all.find((x) => x.id === project) ?? null;
  const parts = p ? partsOf(p) : [];
  const now = p ? partOf(p, draft) : undefined;
  const titleOf = (x: Part) => x.title ?? ws.titleOf(x.versions.at(-1)!.id) ?? say(UNNAMED);
  const open = (x: Part) => void enter(p!.id, { block: (x.versions.find((v) => v.id === last.get(x.versions[0].id)) ?? x.versions.at(-1)!).id });
  useEffect(() => void (now && draft && last.set(now.versions[0].id, draft)));
  const teachAll = () => {
    desk.flush();
    const missed: string[] = [];
    const items = parts.flatMap((x): TeachItem[] => {
      const doc = ws.worksOf(x.versions.at(-1)!.id);
      if (doc) return [{ id: x.id || "first", title: titleOf(x), doc }];
      missed.push(titleOf(x));
      return [];
    });
    if (items.length && missed.length) tell(say("Left out, because nothing in it works yet: {a}", { a: missed.join(", ") }));
    if (items.length) teach(items);
    else tell(say("There is no finished block in this project yet"));
  };
  return { p, parts, at: now ? parts.findIndex((x) => x.id === now.id) : -1, titleOf, open, teachAll };
}

/** The column. `onOpen` runs when something was chosen, so that a window can close. */
export function ProjectList({ onNew, onOpen }: { onNew: () => void; onOpen?: () => void }) {
  const { ws, enter, show } = useStudio();
  const all = useProjects();
  const { project, talk, desk, busy, news } = useSyncExternalStore(ws.subscribe, () => ws.view);
  const draft = useSyncExternalStore(desk.subscribe, () => desk.view.draft);
  const asked = useSyncExternalStore(talk.subscribe, () => talk.view.items.length > 0);
  const ways = useProjectWays();
  const { parts, at, titleOf, open, teachAll } = useBlocks();
  const now = parts[at];
  const mark = (id: string) => (busy.has(id) ? "busy" : news.has(id) ? "news" : null);
  const markOf = (p: Project) => (p.chats.some((c) => busy.has(c.id)) ? "busy" : p.chats.some((c) => news.has(c.id)) ? "news" : null);
  const list = useRef<HTMLDivElement>(null);
  // The open project comes into sight, for example after a reload
  useEffect(() => void list.current?.querySelector('[data-open="true"]')?.scrollIntoView({ block: "nearest" }), [project]);
  const go = (id: string, o: { chat?: string | null; block?: string } = {}) => {
    void enter(id, o);
    if (o.chat) show("assistant");
    onOpen?.();
  };
  return (
    <div className="st-projects" ref={list}>
      <div className="st-head"><h2>{say("Projects")}</h2><button type="button" className="st-tool" aria-label={say("New project")} title={say("New project")} onClick={onNew}><Icon name="plus" /></button></div>
      {!all.length && <p className="st-quiet">{say("A project starts with your first change to a block. It keeps your blocks, their versions and your conversations.")}</p>}
      <ul>
        {all.map((p) => {
          const on = p.id === project;
          return (
            <li key={p.id} data-open={on}>
              <Line title={p.title} on={on} expanded={on} mark={on ? null : markOf(p)} open={() => !on && go(p.id)} {...ways(p)} />
              {on && (
                <div className="st-project">
                  <div className="st-project-head"><h3>{say("Blocks")}</h3><span>
                    {parts.length > 1 && <button type="button" className="st-swap" title={say("Show all blocks to a class, in this order")} onClick={() => (onOpen?.(), teachAll())}>{say("Teach all")}</button>}
                    <button type="button" className="st-tool" aria-label={say("Add a block")} title={say("Add an empty block to this project")} onClick={() => void ws.addBlock().then((block) => block && go(p.id, { block }))}><Icon name="plus" /></button>
                  </span></div>
                  <ul>
                    {parts.map((x) => {
                      const own = p.chats.filter((c) => !c.plan && x.versions.some((v) => v.id === c.block));
                      return <li key={x.id}><Line title={titleOf(x)} on={x === now} mark={own.some((c) => busy.has(c.id)) ? "busy" : x !== now && own.some((c) => news.has(c.id)) ? "news" : null} open={() => x !== now && (open(x), onOpen?.())} remove={parts.length > 1 ? () => ws.removePart(p.id, x.id) : undefined} /></li>;
                    })}
                    {p.plan?.filter((x) => x.state === "yes" || x.state === "failed").map((x) => <li key={x.id}><Line title={x.title} note={x.state === "yes" ? say("Waits") : say("Failed")} open={() => go(p.id, { chat: x.chat })} /></li>)}
                  </ul>
                  <div className="st-project-head"><h3>{say("Conversations")}</h3><button type="button" className="st-tool" aria-label={say("New conversation")} title={say("New conversation")} disabled={!asked} onClick={() => (ws.newChat(), show("assistant"), onOpen?.())}><Icon name="plus" /></button></div>
                  {p.chats.some((c) => c.plan || now?.versions.some((v) => v.id === c.block)) ? <ul>{p.chats.filter((c) => c.plan || now?.versions.some((v) => v.id === c.block)).toSorted((a, b) => b.at - a.at).map((c) => (
                    <li key={c.id}><Line title={c.title} on={c.id === talk.id} mark={mark(c.id)} open={() => go(p.id, { chat: c.id })} rename={(s) => ws.renameChat(p.id, c.id, s)} remove={() => ws.removeChat(p.id, c.id)} /></li>
                  ))}</ul> : <p className="st-note">{say("Nothing was asked yet.")}</p>}
                  <div className="st-project-head"><h3>{say("Versions")}</h3><button type="button" className="st-tool" aria-label={say("New version")} title={say("Copy this version, to try something")} onClick={() => ws.newVersion()}><Icon name="plus" /></button></div>
                  <ul>{(now?.versions ?? []).map((v) => (
                    <li key={v.id}><Line title={v.name} on={v.id === draft} open={() => (ws.version(v.id), onOpen?.())} rename={(s) => ws.renameVersion(p.id, v.id, s)} remove={(now?.versions.length ?? 0) > 1 ? () => ws.removeVersion(p.id, v.id) : undefined} /></li>
                  ))}</ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
