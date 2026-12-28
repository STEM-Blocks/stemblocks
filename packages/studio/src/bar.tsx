import { say } from "./say.ts";
/** The line above the editor: where you are, what is kept, and the way to the class. */
import "./styles/simple.css";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useDesk, useStudio } from "./context.tsx";
import { Icon } from "./icons.tsx";
import { PANE_KEYS, sayPane, usePlaces, type Panes, type Side } from "./panes.tsx";
import { titleOf } from "./model/desk.ts";
import type { OnDisk } from "./model/workspace.ts";
import { setTitle, titleWords } from "./model/simple.ts";
import { useBlocks } from "./projects.tsx";
import { UpdateButton } from "./update.tsx";
import { ThemeSwitch } from "./ui/theme.tsx";

/** What stands in the corner of the first page. The app on a computer has no header of a site, so the theme is here too. */
export function Corner({ onHelp }: { onHelp: () => void }) {
  const { host, settings } = useStudio();
  return (
    <>
      <UpdateButton />
      <button type="button" className="st-tool" aria-label={say("Settings")} title={say("Settings")} onClick={settings}><Icon name="gear" /></button>
      {host.kind === "desktop" && <ThemeSwitch />}
      <button type="button" className="st-tool st-help" aria-label={say("Keyboard keys")} title={say("Keyboard keys")} onClick={onHelp}>?</button>
    </>
  );
}

/** The title of the block. A click makes it a field. */
function Title() {
  const { desk } = useStudio();
  const v = useDesk();
  const [text, setText] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const words = titleWords(v.doc);
  const done = (keep: boolean) => {
    const s = text?.trim();
    if (keep && s && s !== words) desk.edit(setTitle(desk.view.doc, s), say("Change the title"));
    setText(null);
  };
  const was = useRef(false);
  useEffect(() => {
    if (was.current && text === null && document.activeElement === document.body) button.current?.focus();
    was.current = text !== null;
  }, [text]);
  if (text !== null) {
    return <input className="st-bar-title" aria-label={say("Title of the block")} autoFocus value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => done(true)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && (e.preventDefault(), e.stopPropagation(), done(e.key === "Enter"))} />;
  }
  const title = titleOf(v.doc);
  return <h1><button ref={button} type="button" className="st-bar-title" title={say("{a}. Click to change the title", { a: title })} disabled={!!v.slip} onClick={() => setText(words)}>{title}</button></h1>;
}

/** The projects, folded away until they are wanted. A dot says that an answer waits in one of them. */
function ProjectsButton({ panes, onWindow }: { panes: Panes; onWindow?: () => void }) {
  const { ws } = useStudio();
  const news = useSyncExternalStore(ws.subscribe, () => ws.view).news.size > 0;
  const projectLabel = `${onWindow ? say("Projects") : sayPane(panes, "projects", "below")}${news ? say(". An assistant has finished") : ""}`;
  return <button type="button" className="st-tool st-to-projects" data-news={news || undefined} aria-label={projectLabel} title={projectLabel} aria-expanded={onWindow ? undefined : !panes.folded.projects} onClick={onWindow ?? (() => panes.toggle("projects"))}><Icon name="list" /></button>;
}
/** One block at a time: which one of the project it is, and the way to the next */
function OfBlocks() {
  const { parts, at, titleOf, open } = useBlocks();
  if (parts.length < 2 || at < 0) return null;
  const to = (i: number, say: string) => {
    const x = parts[i];
    const words = x ? `${say}: ${titleOf(x)}` : say;
    return <button type="button" className="st-tool" disabled={!x} aria-label={words} title={words} onClick={() => open(x)}><Icon name="next" /></button>;
  };
  return <nav className="st-of-blocks" aria-label={say("Blocks of this project")}>{to(at - 1, say("Block before"))}<span>{say("{a} of {b}", { a: at + 1, b: parts.length })}</span>{to(at + 1, say("Next block"))}</nav>;
}
/** All that is needed now and then: panels, files, settings and keys. */
function More({ panes, sides, onHelp, onSave, onOpen }: Pick<BarProps, "panes" | "sides" | "onHelp" | "onSave" | "onOpen">) {
  const { host, settings } = useStudio();
  const { below } = usePlaces();
  const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
  // A window takes the keyboard after the menu has given it back
  const item = (value: string, label: string, act: () => void, keys?: string, wait = false) => (
    <MenuItem key={value} value={value} onSelect={() => (wait ? void setTimeout(act, 60) : act())}>{label}{keys && <kbd>{mac ? keys.replace("Ctrl", "⌘") : keys}</kbd>}</MenuItem>
  );
  return (
    <Menu>
      <MenuTrigger className="st-tool" aria-label={say("More")} title={say("Panels, files, settings and keys")}><Icon name="more" /></MenuTrigger>
      <MenuContent className="menu st-menu st-more-menu" align="end" sideOffset={4} aria-label={say("More")}>
        {sides.map((side) => item(side, sayPane(panes, side, below), () => panes.toggle(side), PANE_KEYS[side]))}
        {sides.length > 0 && <MenuSeparator className="st-rule" />}
        {host.files && <>{item("open", say("Open a file"), onOpen, "Ctrl O", true)}{item("save", say("Save"), () => onSave(false), "Ctrl S", true)}{item("save-as", say("Save as another file"), () => onSave(true), "Ctrl Shift S", true)}<MenuSeparator className="st-rule" /></>}
        {!host.files && <>{item("save-as", say("Save as a file"), () => onSave(true), undefined, true)}<MenuSeparator className="st-rule" /></>}
        {item("settings", say("Settings"), settings, undefined, true)}
        {item("keys", say("Keyboard keys"), onHelp, "?", true)}
      </MenuContent>
    </Menu>
  );
}

type BarProps = { panes: Panes; sides: readonly Side[]; said: string | null; file: OnDisk | null; /** A project or a conversation found no room */ full: boolean; /** Without room for the column, the projects open in a window */ onProjects?: () => void; onHelp: () => void; onShare: () => void; onSave: (as: boolean) => void; onOpen: () => void };
export function Bar({ panes, sides, said, file, full, onProjects, onHelp, onShare, onSave, onOpen }: BarProps) {
  const v = useDesk();
  const { desk, host, home, teachThis, simple, setSimple } = useStudio();
  const { origin } = v;
  const app = host.kind === "desktop";
  const state = v.saving === "failed" ? (app ? say("There is no room to keep this. Save it as a file") : say("The browser could not save this. Use Share to save a file"))
    : full ? say("There is no room for all projects and conversations. Delete some that you do not need")
    : file ? (file.text === v.text ? say("Saved in {a}", { a: file.name }) : say("Changed since the last save"))
    : v.forked && v.saving === "saved" ? say("Saved as a copy, because another tab changed this block")
    : v.saving === "saved" ? (app ? say("Saved in the app") : say("Saved in this browser only")) : v.saving === "soon" ? say("Saving")
    : origin.kind === "link" ? say("From a link, not changed yet") : origin.kind === "block" ? say("Your copy, not changed yet") : say("Not changed yet");
  return (
    <div className="st-bar">
      <button type="button" className="st-swap st-bar-home" onClick={home}><svg className="st-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9.75 3.5 5.25 8l4.5 4.5" /></svg>{say("Home")}</button>
      <ProjectsButton panes={panes} onWindow={onProjects} />
      <OfBlocks />
      <Title />
      <span className="st-pair" data-pulse={v.motion ? `${v.motion.kind}-${v.motion.n % 2}` : undefined}>
        <button type="button" className="st-tool" disabled={v.undo === null} aria-label={v.undo === null ? say("Undo") : say("Undo: {a}", { a: v.undo })} title={v.undo === null ? say("Nothing to undo") : say("Undo: {a}", { a: v.undo })} onClick={() => desk.undo()}><Icon name="undo" /></button>
        <button type="button" className="st-tool" disabled={v.redo === null} aria-label={v.redo === null ? say("Redo") : say("Redo: {a}", { a: v.redo })} title={v.redo === null ? say("Nothing to redo") : say("Redo: {a}", { a: v.redo })} onClick={() => desk.redo()}><Icon name="redo" /></button>
      </span>
      <p className="st-state" role="status" data-bad={v.saving === "failed" || full || undefined} title={file?.path ?? said ?? state}><span key={said ?? state}>{said ?? state}</span></p>
      <span className="st-bar-more">
        <UpdateButton />
        <button type="button" className="st-swap" onClick={() => setSimple(!simple)}>{simple ? say("All tools") : say("Simple view")}</button>
        <More panes={panes} sides={sides} onHelp={onHelp} onSave={onSave} onOpen={onOpen} />
        <button type="button" className="st-button" onClick={onShare}>{say("Share")}</button>
      </span>
      <button type="button" className="st-button st-main" onClick={teachThis}>{say("Teach")}</button>
    </div>
  );
}
