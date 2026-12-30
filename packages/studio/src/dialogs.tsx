import { Said } from "./ui/words.tsx";
import { say, word } from "./say.ts";
import { dark, light, Stem } from "@sulur/stemblocks";
import { toSvg } from "@sulur/stemblocks/svg";
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy } from "./ui/copy.tsx";
import { Fold } from "./ui/fold.tsx";
import { SelectField } from "./ui/select.tsx";
import { useTheme } from "./ui/theme.tsx";
import { useDesk, useStudio } from "./context.tsx";
import { Icon } from "./icons.tsx";
import type { StemDoc } from "./model/core.ts";
import { MOST, newKey, type Lessons } from "./model/lesson.ts";
import { embedSnippet, embedUrl } from "./model/embed.ts";
import { fromHash, linkTo, LONG } from "./model/share.ts";
import { checkReadiness, libraryFileName, submissionSummary, submissionUrl } from "./model/submit.ts";
import type { Desk } from "./model/desk.ts";
import { titleWords } from "./model/simple.ts";
import { TEMPLATES } from "./model/templates.ts";

const STARTERS = [TEMPLATES[1], TEMPLATES[0], TEMPLATES[2]];
/** What a teacher gets, not how it is made */
const STARTER_SAY: Record<string, string> = { "spring-mass": word("A block on a spring moves to and fro, with a chart of its position."), pendulum: word("A ball swings on a rod. Students change its length and the starting angle."), circuit: word("A battery, a resistor and a lamp that gets brighter or darker.") };
const STARTER_T: Record<string, number> = { "spring-mass": 0.25, pendulum: 0.4, circuit: 0 };
const starterCache = new Map<string, string>();
function starterPicture(id: string, doc: StemDoc, theme: "light" | "dark"): string {
  const key = `${id} ${theme}`;
  let url = starterCache.get(key);
  if (url === undefined) {
    try {
      const s = new Stem(doc, { calm: true });
      const t = STARTER_T[id] ?? 0;
      if (t) s.seek(t);
      s.sim.at(s.t);
      const svg = toSvg(s.items(true), s.camera(), { env: s.env, width: 320, theme: theme === "dark" ? dark : light });
      url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    } catch {
      url = "";
    }
    starterCache.set(key, url);
  }
  return url;
}
function StarterArt({ id, doc }: { id: string; doc: StemDoc }) {
  const theme = useTheme();
  const [src, set] = useState(() => starterCache.get(`${id} ${theme}`) ?? "");
  useEffect(() => {
    const t = setTimeout(() => set(starterPicture(id, doc, theme)), 0);
    return () => clearTimeout(t);
  }, [id, doc, theme]);
  return <span className="st-starter-art" aria-hidden="true">{src ? <img src={src} alt="" /> : null}</span>;
}

export function Window({ title, open, onOpenChange, children, wide }: { title: string; open: boolean; onOpenChange: (o: boolean) => void; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="shade" />
      <DialogContent className="st-window" data-wide={wide || undefined}>
        <header><DialogTitle>{title}</DialogTitle><DialogClose className="st-tool" aria-label={say("Close")}><Icon name="cross" /></DialogClose></header>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  const f = new Intl.RelativeTimeFormat(say("en-GB"), { numeric: "auto" });
  return m < 1 ? say("just now") : m < 60 ? f.format(-m, "minute") : m < 1440 ? f.format(-Math.round(m / 60), "hour") : f.format(-Math.round(m / 1440), "day");
};
/** A new block: an empty one, or a small block that works already. */
export function NewBlock({ open, onOpenChange, onStart }: { open: boolean; onOpenChange: (o: boolean) => void; onStart: (id: string) => void }) {
  return (
    <Window title={say("New block")} open={open} onOpenChange={onOpenChange} wide>
      <div className="st-open">
        <div className="st-open-head">
          <p className="st-note">{say("Start with a small block that works, and change it. Or start with an empty scene.")}</p>
          <button type="button" className="st-button" onClick={() => onStart("empty")}><Icon name="plus" />{say("Empty block")}</button>
        </div>
        <div className="st-starters">
          {STARTERS.map((t) => (
            <button key={t.id} type="button" className="st-starter" onClick={() => onStart(t.id)}>
              <StarterArt id={t.id} doc={t.doc} />
              <b>{say(t.name)}</b>
              <small>{say(STARTER_SAY[t.id] ?? t.say)}</small>
            </button>
          ))}
        </div>
      </div>
    </Window>
  );
}

/** A file from the disk, one that is dropped here, or a text. `take` gives the reason when it cannot be opened. */
export function OpenFile({ open, onOpenChange, take, choose }: { open: boolean; onOpenChange: (o: boolean) => void; take: (text: string, name: string) => string | null; /** The dialog of the computer, in place of the file field */ choose?: () => void }) {
  const [bad, setBad] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) (setBad(null), setPasted(""));
  }, [open]);
  const put = (text: string, name: string) => {
    const why = take(text, name);
    if (why) setBad(why);
    else onOpenChange(false);
  };
  const read = async (f: File | undefined) => {
    if (!f) return;
    put(await f.text(), f.name);
  };
  return (
    <Window title={say("Open a file")} open={open} onOpenChange={onOpenChange}>
      <div className="st-open" onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()} onDrop={(e) => (e.preventDefault(), e.stopPropagation(), void read(e.dataTransfer.files[0]))}>
        {bad && <p className="st-bad" role="alert">{bad}</p>}
        <div className="st-import-row">
          <button type="button" className="st-button st-main" onClick={() => (choose ? (onOpenChange(false), choose()) : file.current?.click())}>{say("Choose a file")}</button>
          <input ref={file} type="file" accept=".json,.stemlesson,application/json" hidden onChange={(e) => (void read(e.target.files?.[0]), (e.target.value = ""))} />
          <span className="st-note">{say("A block or a lesson that you saved, or that somebody sent you. You can also drop it here.")}</span>
        </div>
        <Fold summary={say("Paste the text of a block")}>
          <label className="st-paste">{say("Text of the block")}<textarea rows={4} spellCheck={false} value={pasted} onChange={(e) => setPasted(e.target.value)} /></label>
          <p><button type="button" className="st-button" disabled={!pasted.trim()} onClick={() => put(pasted, say("the pasted text"))}>{say("Open the block")}</button></p>
        </Fold>
      </div>
    </Window>
  );
}

/** Puts one model into a lesson, or into a new one. */
type Item = { title: string } & ({ block: string } | { doc: StemDoc });
export function AddToLesson({ item }: { item: () => Item | Promise<Item | null> }) {
  const { lessons, tell, openLesson } = useStudio();
  const all = useLessons(lessons);
  const [said, setSaid] = useState("");
  const [into, setInto] = useState<string | null>(null);
  const add = async (to: string) => {
    const x = await item();
    if (!x) return setSaid(say("This block does not work yet. Repair the mistake first, then add it"));
    // A new lesson has the name of its first model until it gets a better one
    const l = to === "+" ? lessons.create(x.title) : lessons.get(to);
    if (!l) return;
    if (l.items.length >= MOST.items) return setSaid(say("\"{a}\" is full. A lesson can have {b} blocks", { a: l.title, b: MOST.items }));
    const kept = lessons.save({ ...l, items: [...l.items, { key: newKey(), ...x }] });
    const s = kept ? say("Added to \"{a}\"", { a: l.title }) : say("Added to \"{a}\", but the browser has no room to keep it", { a: l.title });
    setSaid(s);
    setInto(l.id);
    tell(s);
  };
  return (
    <span className="st-add">
      <SelectField action value="" aria-label={say("Add to a lesson")} placeholder={say("Add to a lesson")} onValueChange={(to) => void add(to)}
        options={[...all.map((l) => ({ value: l.id, label: l.title, note: count(l.items.length) })), { value: "+", label: say("New lesson"), separate: all.length > 0 }]} />
      <span className="st-note" role="status">{said}</span>
      {into && <button type="button" className="st-button" onClick={() => openLesson(into)}>{say("Open the lesson")}</button>}
    </span>
  );
}
/** The block for a lesson. With a mistake in it, the class gets the last version that works, as with Teach. Null when none has worked yet. */
export const copyOf = async (desk: Desk) => {
  await desk.rest();
  const v = desk.view;
  if (v.partial || !Object.keys(v.shown.nodes ?? {}).length) return null;
  const doc = v.state === "held" ? v.shown : v.doc;
  return { title: (titleWords(doc) || say("Untitled block")).slice(0, MOST.title), doc };
};
export const count = (n: number) => n === 1 ? say("{n} block", { n }) : say("{n} blocks", { n });
export function useLessons(lessons: Lessons) {
  const [all, set] = useState(() => lessons.all());
  useEffect(() => {
    set(lessons.all());
    return lessons.subscribe(() => set(lessons.all()));
  }, [lessons]);
  return all;
}

const react = (doc: StemDoc, text: string) => `import { StemBlock } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";

const doc = ${text.trim()};

export function ${(/^[a-z][\w-]*$/i.test(doc.id) ? doc.id : "block").replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase())}() {
  return <StemBlock doc={doc} />;
}
`;
export function Share({ open, onOpenChange, onSaveFile }: { open: boolean; onOpenChange: (o: boolean) => void; onSaveFile: () => void }) {
  const { host, desk, tell } = useStudio();
  const v = useDesk();
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    if (!open || v.slip) return;
    let on = true;
    setLink(null);
    linkTo(v.doc, host.page()).then((l) => on && setLink(l), () => on && setLink(""));
    return () => void (on = false);
  }, [open, v.doc, v.slip, host]);
  const errors = v.issues.some((i) => i.level === "error");
  const canSubmit = open && !v.slip && !errors;
  const readiness = canSubmit ? checkReadiness(v.doc) : null;
  const libraryFile = canSubmit ? libraryFileName(v.doc) : "";
  const shortLink = canSubmit && link && link.length <= LONG ? link : undefined;
  const issueUrl = canSubmit ? submissionUrl(v.doc, shortLink) : "";
  const packed = canSubmit && link ? (() => {
    try { return fromHash(new URL(link).hash); } catch { return null; }
  })() : null;
  const embedHref = packed ? embedUrl(host.page(), { packed, lang: host.lang }) : null;
  const embedCode = embedHref ? embedSnippet(embedHref, titleWords(v.doc) || say("StemBlocks model")) : null;
  const downloadLibraryFile = async () => {
    if (!host.files) return download(libraryFile, v.text);
    try {
      const r = await host.files.save(null, libraryFile, v.text);
      if (r) tell(say("Saved in {a}", { a: r.name }));
    } catch (e) {
      tell(e instanceof Error && e.message ? e.message : String(e));
    }
  };
  return (
    <Window title={say("Share")} open={open} onOpenChange={onOpenChange}>
      {v.slip ? <p className="st-bad">{say("The text of this block has a mistake in line {line}. Undo the last change, or open all tools to repair it. Then share the block.", { line: v.slip.line })}</p> : (
        <div className="st-share">
          {errors && <p className="st-bad">{say("This version has a mistake, so nobody can run it yet. Undo the last change, or repair it before you share it.")}</p>}
          <section>
            <h3>{say("Link")}</h3>
            <p>{say("Send it to students or put it in your course page. Whoever opens it gets a copy of the block as it is now. After a change, send a new link.")}</p>
            {link && link.length > LONG && <p>{say("This link is very long. Some mail and chat programs cut it. The file is safer.")}</p>}
            <div className="st-line"><input readOnly aria-label={say("Link to this block")} value={link ?? say("Making the link")} onFocus={(e) => e.target.select()} />{link && <Copy text={link}>{say("Copy link")}</Copy>}</div>
          </section>
          <section>
            <h3>{say("File")}</h3>
            <p>{say("Keep it with your teaching material, or send it to a colleague. It opens here again.")}</p>
            <div className="st-line"><button type="button" className="st-button" onClick={onSaveFile}>{say("Save as a file")}</button></div>
          </section>
          <section>
            <h3>{say("Lesson")}</h3>
            <p>{say("A lesson shows several blocks in an order, with your notes. It gets a copy of the block as it is now.")}</p>
            {/* The window starts fresh each time, so what was said last time is gone */}
            {open && <AddToLesson item={() => copyOf(desk)} />}
          </section>
          <section>
            <h3>{say("Submit to the library")}</h3>
            {errors ? (
              <p>{say("Repair the mistake above before you submit this block to the library.")}</p>
            ) : readiness ? (
              <>
                <p>{say("Download the JSON file, open the GitHub form and attach the file. No Git or Node needed.")}</p>
                {!readiness.ready && (
                  <ul className="st-hints">
                    {readiness.hints.map((h) => <li key={h}>{h}</li>)}
                  </ul>
                )}
                <div className="st-line">
                  <button type="button" className="st-button" onClick={() => void downloadLibraryFile()}>
                    {say("Download {name}", { name: libraryFile })}
                  </button>
                  {host.visit ? (
                    <button type="button" className="st-button" onClick={() => host.visit!(issueUrl)}>{say("Open GitHub submission")}<Icon name="out" /></button>
                  ) : (
                    <a className="st-button" href={issueUrl} target="_blank" rel="noreferrer">{say("Open GitHub submission")}<Icon name="out" /></a>
                  )}
                  <Copy text={() => submissionSummary(v.doc, shortLink)}>{say("Copy summary")}</Copy>
                </div>
              </>
            ) : null}
          </section>
          <Fold summary={say("For websites and developers")}>
            <div className="st-share">
              <section>
                <h3>{say("Embed")}</h3>
                {errors ? (
                  <p>{say("Repair the mistake above before you embed this block.")}</p>
                ) : (
                  <>
                    <p>{say("Paste this HTML into Moodle, Google Sites, Notion or any web page.")}</p>
                    {embedHref && embedHref.length > LONG && <p>{say("This embed link is very long. Some sites cut long iframe addresses.")}</p>}
                    <div className="st-line">
                      <input readOnly aria-label={say("Embed code for this block")} value={embedCode ?? (link === null ? say("Making the link") : "")} onFocus={(e) => e.target.select()} />
                      {embedCode && <Copy text={embedCode}>{say("Copy embed code")}</Copy>}
                    </div>
                  </>
                )}
              </section>
              <section>
                <h3>JSON</h3>
                <p>{say("The document itself, for a project that uses StemBlocks.")}</p>
                <div className="st-line"><Copy text={v.text}>{say("Copy JSON")}</Copy></div>
              </section>
              <section>
                <h3>React</h3>
                <p><Said of="A component with this block in it. It needs the package <code>@sulur/stemblocks-react</code>." with={{ code: (t) => <code>{t}</code> }} /></p>
                <div className="st-line"><Copy text={() => react(v.doc, v.text)}>{say("Copy React code")}</Copy></div>
              </section>
            </div>
          </Fold>
        </div>
      )}
    </Window>
  );
}
/** The name of the file of a block. */
export const fileName = (doc: StemDoc) => `${typeof doc.id === "string" && /^[\w-]+$/.test(doc.id) ? doc.id : "block"}.stem.json`;
export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const KEYS: [string, string][] = [["Ctrl Z", word("Undo")], ["Ctrl Shift Z", word("Redo")], ["Ctrl S", word("Save")], ["Ctrl B", word("Hide or show the side panel")], ["Ctrl J", word("Hide or show the panel at the scene")], [word("Space"), word("Play or pause, in the scene")], ["← →", word("Step through time, in the scene")], [word("Shift with an arrow"), word("Turn the scene")], ["Escape", word("Select nothing")], ["?", word("This list")]];
const FILE_KEYS: [string, string][] = [["Ctrl O", word("Open a file")], ["Ctrl Shift S", word("Save as another file")]];
const TOOL_KEYS: [string, string][] = [["Ctrl I", word("Add a part")], ["Ctrl D", word("Duplicate what is selected")], [word("Delete"), word("Delete what is selected")], ["F2", word("Rename it")], ["Alt ↑  Alt ↓", word("Move it up or down")], [word("Alt 1 to Alt 7"), word("Parts, Model, Inspector, Assistant, JSON, Problems, Reader")], ["Escape", word("Leave the JSON editor")]];
export function Help({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { host, view, simple } = useStudio();
  const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
  const list = (keys: [string, string][]) => <dl className="st-keys">{keys.map(([k, s]) => <div key={k}><dt><kbd>{mac ? say(k).replaceAll("Ctrl", "⌘").replaceAll("Alt", "⌥") : say(k)}</kbd></dt><dd>{say(s)}</dd></div>)}</dl>;
  return (
    <Window title={say("Keyboard keys")} open={open} onOpenChange={onOpenChange}>
      {list([...KEYS, ...(host.files ? FILE_KEYS : [])])}
      {view === "edit" && !simple && <><h3 className="st-keys-more">{say("With all tools")}</h3>{list(TOOL_KEYS)}</>}
    </Window>
  );
}
