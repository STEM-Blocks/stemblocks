import { say } from "./say.ts";
/** The plain editor: a large scene, and one panel with what a teacher changes. The whole editor is one click away. */
import "./styles/simple.css";
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { remove, step } from "./actions.ts";
import { Assistant } from "./assistant.tsx";
import { useDesk, useStudio } from "./context.tsx";
import { Icon } from "./icons.tsx";
import type { StemDoc } from "./model/core.ts";
import { addBeat, badParam, beatRows, draftSteps, insertValue, namePart, paramRows, setCopies, setLabel, partRow, plainIssue, screenRows, setBeat, setLook, setParam, setScreen, setSize, showParam, valueRows, type BeatRow, type ParamRow } from "./model/simple.ts";
import { split } from "./model/paths.ts";
import { Group, Scene, usePlaces, type Pane, type Panes } from "./panes.tsx";
import { Fold } from "./ui/fold.tsx";
import { CheckField, SelectField } from "./ui/select.tsx";

const beside46 = () => matchMedia("(width >= 46rem)");
const useBeside = () => useSyncExternalStore((f) => {
  const m = beside46();
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
}, () => beside46().matches);

type SimpleProps = { panes: Panes; big: boolean; stage: ReactNode; /** The place for what stands beside the scene */ slot: (el: HTMLElement | null) => void; chat: boolean; onChat: (on: boolean) => void };
export function Simple({ panes, big, stage, slot, chat, onChat }: SimpleProps) {
  const { talk } = useStudio();
  const row = useBeside();
  const [beside, setBeside] = useState(false);
  const tab = chat ? "assistant" : beside && !big ? "reader" : "edit";
  const { panel } = usePlaces();
  const reader = <><p className="st-note st-preview">{say("This is what students see. Values that you try here are not saved. Change them in Edit to keep them.")}</p><div ref={slot} className="st-slot" /></>;
  const scene: Pane = { id: "scene", min: 30, children: big ? <Scene panes={panes} stage={stage} size={32} grip={say("Size of what students have at the scene")}><section className="st-simple-beside" aria-label={say("What students have at the scene")}>{reader}</section></Scene> : stage };
  const side: Pane = { id: "right", size: row ? 30 : 58, min: row ? "18rem" : 20, grip: row ? say("Width of the side panel") : say("Height of the scene"), children: (
    <Tabs className="st-tabs st-simple-panel" value={tab} onValueChange={(t) => t && (onChat(t === "assistant"), setBeside(t === "reader"))}>
      <TabsList aria-label={say("Edit the block")}><TabsTab value="edit">{say("Edit")}</TabsTab>{!big && <TabsTab value="reader">{say("Students see")}</TabsTab>}<TabsTab value="assistant">{say("Assistant")}</TabsTab><TabsIndicator /></TabsList>
      <TabsPanel value="edit" keepMounted><Edit /></TabsPanel>
      {!big && <TabsPanel value="reader" keepMounted>{reader}</TabsPanel>}
      {/* The chat goes on while the other panel is in front */}
      <TabsPanel value="assistant" keepMounted><Assistant key={talk.id} /></TabsPanel>
    </Tabs>
  ) };
  return (
    <Group name={row ? "simple" : "simple-small"} by="cols" panes={panes} column={!row} className="st-simple" all={row && panel === "left" ? [side, scene] : [scene, side]} />
  );
}

function Edit() {
  const { desk, stem } = useStudio();
  const v = useDesk();
  const { doc } = v;
  const params = useMemo(() => paramRows(doc), [doc]);
  const [shown, hidden] = [params.filter((p) => p.shown), params.filter((p) => !p.shown)];
  const screen = screenRows(doc, !!stem && stem.block.legend.length + (stem.block.keys?.length ?? 0) > 0);
  const off = !!v.slip;
  /** One setting shows all it has. The others are a line with a name and a value */
  const [open, setOpen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /** A row that moves to the other list takes the keyboard with it. */
  const give = (p: ParamRow, on: boolean) => {
    desk.edit(showParam(doc, p.id, on), `${on ? say("Show") : say("Hide")} ${p.label}`);
    setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-param="${CSS.escape(p.id)}"] [role="checkbox"], [data-hidden] .fold-trigger`)?.focus(), 30);
  };
  return (
    <div className="st-plain" ref={box}>
      <Mistake />
      <fieldset disabled={off}>
        <section aria-labelledby="st-can">
          <h2 id="st-can">{say("What students can change")}</h2>
          {shown.length > 0 && <div>{shown.map((p) => <Param key={p.id} p={p} open={open === p.id} onOpen={() => setOpen(open === p.id ? null : p.id)} onShown={(on) => give(p, on)} />)}</div>}
          {!shown.length && <p className="st-note">{params.length ? say("Nothing yet. Choose a value below and let students change it.") : say("This block has no values to change yet. Ask the assistant for one, for example: let students change the mass.")}</p>}
          {hidden.length > 0 && (
            <div data-hidden>
              <Fold summary={say("Values that students do not see ({a})", { a: hidden.length })}>
                {hidden.map((p) => <Param key={p.id} p={p} open={open === p.id} onOpen={() => setOpen(open === p.id ? null : p.id)} onShown={(on) => give(p, on)} />)}
              </Fold>
            </div>
          )}
        </section>
        <Steps />
        <Part />
        {screen.length > 0 && (
          <section aria-label={say("What is on the screen")}>
            <Fold summary={<><b>{say("What is on the screen")}</b> <span className="st-of">{say("{a} of {b}", { a: screen.filter((s) => s.on).length, b: screen.length })}</span></>}><div className="st-plain-checks">{screen.map((s) => <CheckField key={s.id} checked={s.on} disabled={off} label={s.label} onCheckedChange={(on) => desk.edit(setScreen(doc, s.id, on), `${on ? say("Show") : say("Leave out")} ${s.label.toLowerCase()}`)} />)}</div></Fold>
          </section>
        )}
      </fieldset>
    </div>
  );
}

/** What is wrong, and the two ways out. */
function Mistake() {
  const { desk, show } = useStudio();
  const v = useDesk();
  const wrong = v.issues.filter((i) => i.level === "error");
  const s = v.slip ? say("The text of this block has a mistake in line {a}, so it cannot be changed here.", { a: v.slip.line }) : v.state === "held" && wrong.length ? plainIssue(v.doc, wrong[0]) : null;
  return (
    <div role="status" className="st-mistake" data-on={s ? true : undefined}>
      {s && (
        <>
          <p><Icon name="alert" /><span><b>{v.partial ? say("This block has a mistake.") : say("The scene still shows the version before this change.")}</b> {s}</span></p>
          <div>
            {v.undo !== null && <button type="button" className="st-button" onClick={() => desk.undo()}><Icon name="undo" />{say("Undo the last change")}</button>}
            <button type="button" className="st-button" onClick={() => show("problems")}>{say("Open all tools")}</button>
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ fields

/** A text that grows with its words. The document follows while it is typed. */
function Words({ id, value, label, one, onChange, field }: { id?: string; value: string; label?: string; one?: boolean; onChange: (s: string) => void; field?: { current: HTMLTextAreaElement | null } }) {
  const [text, setText] = useState<string | null>(null);
  const own = useRef<HTMLTextAreaElement>(null);
  const mine = useOutside(value, () => setText(null));
  const now = text ?? value;
  useEffect(() => {
    const el = own.current!;
    const fit = () => {
      el.style.height = "0";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    // A panel that was out of sight or gets another width
    let width = el.clientWidth;
    const eye = new ResizeObserver(() => el.clientWidth !== width && ((width = el.clientWidth), fit()));
    eye.observe(el);
    return () => eye.disconnect();
  }, [now]);
  return <textarea ref={(el) => { own.current = el; if (field) field.current = el; }} id={id} rows={1} aria-label={label} value={now} onKeyDown={(e) => one && e.key === "Enter" && e.preventDefault()} onChange={(e) => { const s = one ? e.target.value.replace(/\n/g, " ") : e.target.value; setText(s); mine(); onChange(s); }} onBlur={() => setText(null)} />;
}

/** Runs when the value changes by something else than this field, such as undo. Gives the function that says "this change is mine". */
function useOutside(value: unknown, f: () => void) {
  const mine = useRef(false);
  const was = useRef(value);
  useEffect(() => {
    if (was.current !== value && !mine.current) f();
    was.current = value;
    mine.current = false;
  });
  return () => void (mine.current = true);
}
const NUMBER = /^-?(?:\d+[.,]?\d*|[.,]\d+)(?:[eE][+-]?\d+)?$/;
const read = (s: string) => (NUMBER.test(s.trim()) ? Number(s.trim().replace(",", ".")) : Number.NaN);
/** A plain number. One that does not fit is said, and never reaches the document. */
function Number_({ label, quiet, value, unit, step: by, check, onChange }: { label: string; /** The name stands beside it already */ quiet?: boolean; value: number; unit?: string; step?: number | null; check: (n: number) => string | null; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  /** What was not taken, said after the field was left */
  const [left, setLeft] = useState<string | null>(null);
  const mine = useOutside(value, () => (setText(null), setBad(null), setLeft(null)));
  const id = useId();
  const now = text ?? String(value);
  const set = (s: string) => {
    setText(s);
    const n = read(s);
    const why = Number.isNaN(n) ? say("Write a number") : check(n);
    setBad(why);
    setLeft(null);
    if (!why && n !== value) {
      mine();
      onChange(n);
    }
  };
  const nudge = (e: KeyboardEvent) => {
    const n = read(now);
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || Number.isNaN(n)) return;
    e.preventDefault();
    const digits = /[.,](\d+)/.exec(now)?.[1].length ?? 0;
    const unit = (by || 10 ** -digits) * (e.shiftKey ? 10 : 1);
    set(String(+(n + (e.key === "ArrowUp" ? unit : -unit)).toPrecision(12)));
  };
  return (
    <span className="st-num">
      {!quiet && <label htmlFor={id}>{label}</label>}
      <span><input id={id} aria-label={quiet ? label : undefined} inputMode="decimal" autoComplete="off" value={now} aria-invalid={!!bad || undefined} aria-describedby={bad ? `${id}-e` : undefined} onChange={(e) => set(e.target.value)} onKeyDown={nudge} onBlur={() => (setText(null), setBad(null), bad && setLeft(say("Not changed. {a}", { a: bad })))} />{unit && <i>{unit}</i>}</span>
      {bad && <span className="st-bad" id={`${id}-e`} role="alert">{bad}</span>}
      {!bad && left && <span className="st-bad" role="status">{left}</span>}
    </span>
  );
}

/** A setting is one line: its name and the value it starts with. A click on the name shows its limits, and who can change it. */
function Param({ p, open, onOpen, onShown }: { p: ParamRow; open: boolean; onOpen: () => void; onShown: (on: boolean) => void }) {
  const { desk, show } = useStudio();
  const off = useDesk((v) => !!v.slip);
  const id = useId();
  const number = (k: "value" | "min" | "max", label: string, value: number) => (
    <Number_ label={label} quiet={k === "value"} value={value} unit={k === "value" ? p.unit : undefined} step={p.step} check={(n) => badParam(desk.view.doc, p.id, { [k]: n })}
      onChange={(n) => desk.edit(setParam(desk.view.doc, p.id, { [k]: n }), say("Change {a}", { a: p.label }), { key: `params.${p.id}.${k}` })} />
  );
  return (
    <div className="st-param" data-param={p.id} data-open={open || undefined} role="group" aria-label={p.label}>
      <div className="st-param-line">
        <button type="button" className="st-param-name" aria-expanded={open} aria-controls={open ? id : undefined} title={open ? undefined : say("Name, limits, and who can change it")} onClick={onOpen}><Icon name="next" /><span>{p.label}</span></button>
        {p.value === null ? <span className="st-note">{say("follows a formula")}</span>
          : p.options ? <SelectField aria-label={say("{a}: starts with", { a: p.label })} disabled={off} value={String(p.value)} options={p.options.map((o) => ({ value: String(o.value), label: o.label }))} onValueChange={(s) => desk.edit(setParam(desk.view.doc, p.id, { value: Number(s) }), say("Change {a}", { a: p.label }))} />
          : number("value", `${p.label}: ${p.shown ? say("starts at") : "value"}`, p.value)}
      </div>
      {open && (
        <div className="st-param-more" id={id}>
          {p.shown && <span className="st-num"><span>{say("Name")}</span><Words one label={say("Name of the setting")} value={p.words || p.label} onChange={(s) => desk.edit(setParam(desk.view.doc, p.id, { label: s }), say("Rename {a}", { a: p.label }), { key: `params.${p.id}.label` })} /></span>}
          {p.value !== null && !p.options && p.shown && (p.min !== null || p.max !== null) && (
            <div className="st-param-row">
              {p.min !== null && number("min", say("Smallest"), p.min)}
              {p.max !== null && number("max", say("Largest"), p.max)}
            </div>
          )}
          {p.value === null ? <p className="st-note"><button type="button" className="st-link st-plain-link" onClick={() => show("inspector")}>{say("Open all tools to change the formula")}</button></p>
            : <CheckField checked={p.shown} disabled={off} label={say("Students can change this")} onCheckedChange={onShown} />}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ steps

function Steps() {
  const { desk, stem, talk, show } = useStudio();
  const v = useDesk();
  const rows = useMemo(() => beatRows(v.doc), [v.doc]);
  const [section, key] = split(v.selected ?? "");
  // The step stays open while a part of the scene is looked at
  const [open, setOpen] = useState<number | null>(section === "story" ? +key : null);
  useEffect(() => {
    if (section === "story") setOpen(+key);
  }, [section, key]);
  const list = useRef<HTMLOListElement>(null);
  const to = (i: number) => {
    if (open === i) {
      setOpen(null);
      desk.select(null);
      return stem?.goto(null);
    }
    setOpen(i);
    desk.select(`story.${i}`);
    // The scene may have gone on by itself since this step was chosen
    if (stem && rows[i] && stem.snap.beat !== rows[i].id) stem.goto(rows[i].id);
  };
  const add = () => {
    const r = addBeat(desk.view.doc);
    desk.edit(r.doc, say("Add a step"), { select: r.at });
    setTimeout(() => list.current?.querySelector<HTMLTextAreaElement>("li:last-child textarea")?.select(), 40);
  };
  return (
    <section aria-labelledby="st-steps">
      <h2 id="st-steps">{say("Steps of the explanation")}</h2>
      {rows.length > 0 ? (
        <ol className="st-steps" ref={list}>
          {rows.map((b) => (
            <li key={b.id} data-open={open === b.index || undefined}>
              <button type="button" aria-expanded={open === b.index} onClick={() => to(b.index)}><span>{b.index + 1}</span><b>{b.title || say("Step without a title")}</b></button>
              {open === b.index && <Beat b={b} last={b.index === rows.length - 1} onGone={() => setOpen(null)} />}
            </li>
          ))}
        </ol>
      ) : <p className="st-note">{say("You can teach with this block already. Steps lead the class through it, one idea at a time. Start with suggested ones, and change their words.")}</p>}
      <p className="st-steps-ways">
        {!rows.length && Object.keys(v.doc.nodes ?? {}).length > 0 && <>
          <button type="button" className="st-button" onClick={() => desk.edit(draftSteps(desk.view.doc), say("Suggest steps"))}>{say("Suggest steps")}</button>
          <button type="button" className="st-button" onClick={() => (talk.write("Make steps for teaching with this block, with one question that my students answer first."), show("assistant"))}>{say("Ask the assistant")}</button>
        </>}
        <button type="button" className="st-button" onClick={add}><Icon name="plus" />{say("Add a step")}</button>
      </p>
    </section>
  );
}
const never = () => () => {};
function Beat({ b, last, onGone }: { b: BeatRow; last: boolean; onGone: () => void }) {
  const { desk, tell, stem, show } = useStudio();
  const asking = useSyncExternalStore(stem?.subscribe ?? never, () => !!stem?.asking);
  const doc = useDesk((v) => v.doc);
  const off = useDesk((v) => !!v.slip);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const [turn, setTurn] = useState(0);
  const id = useId();
  const at = `story.${b.index}`;
  const values = useMemo(() => valueRows(doc), [doc]);
  const put = (d: StemDoc, what: "title" | "say") => desk.edit(d, say("Change step {a}", { a: b.index + 1 }), { key: `${at}.${what}` });
  const insert = (name: string) => {
    const el = field.current!;
    const r = insertValue(b.say, name, el.selectionStart ?? b.say.length, el.selectionEnd ?? b.say.length);
    desk.edit(setBeat(desk.view.doc, b.index, { say: r.text }), say("Put a value into step {a}", { a: b.index + 1 }));
    // The field starts again with the new text, and the cursor stands behind the value
    setTurn((n) => n + 1);
    setTimeout(() => (field.current?.focus(), field.current?.setSelectionRange(r.at, r.at)), 60);
  };
  return (
    <div className="st-beat">
      <label htmlFor={`${id}-t`}>{say("Title")}</label>
      <Words id={`${id}-t`} one value={b.title} onChange={(s) => put(setBeat(desk.view.doc, b.index, { title: s }), "title")} />
      <label htmlFor={`${id}-s`}>{say("Text")}</label>
      <Words key={turn} id={`${id}-s`} field={field} value={b.say} onChange={(s) => put(setBeat(desk.view.doc, b.index, { say: s }), "say")} />
      {values.length > 0 && <SelectField action value="" disabled={off} aria-label={say("Put a value of the block into the text")} placeholder={say("Put in a value")} options={values.map((v) => ({ value: v.name, label: v.label, note: v.unit || undefined }))} onValueChange={insert} />}
      <p className="st-note">{say("A value in { } is a number that follows the scene.")}{/\]\(/.test(b.say) && say(" Words in [ ] point at a part of the scene. Leave the ( ) behind them as it is.")}</p>
      {b.asks && <p className="st-note">{say("This step asks the students a question first. The text comes with the answer. ")}<button type="button" className="st-plain-link" onClick={() => show("inspector")}>{say("Open all tools to change the question")}</button></p>}
      {b.asks && asking && <p><button type="button" className="st-button" onClick={() => stem?.answer("skipped")}>{say("Show the answer")}</button></p>}
      <div className="st-beat-ways">
        <button type="button" className="st-swap" disabled={b.index === 0} onClick={() => step(desk, at, -1)}><Icon name="up" />{say("Earlier")}</button>
        <button type="button" className="st-swap" disabled={last} onClick={() => step(desk, at, 1)}><Icon name="down" />{say("Later")}</button>
        <button type="button" className="st-swap" onClick={() => {
          tell(say("{a}. Undo brings it back", { a: remove(desk, at) ?? "" }));
          desk.select(null);
          stem?.goto(null);
          onGone();
          document.getElementById("main")?.focus({ preventScroll: true });
        }}><Icon name="bin" />{say("Delete")}</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the part

function Part() {
  const { desk, show, add } = useStudio();
  const v = useDesk();
  const [section, id] = split(v.selected ?? "");
  const p = section === "nodes" ? partRow(v.doc, id) : null;
  const box = useRef<HTMLElement>(null);
  // A click in the scene brings its fields into sight
  useEffect(() => {
    if (section === "nodes") box.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [section, id]);
  return (
    <section ref={box} aria-labelledby="st-part">
      <h2 id="st-part">{say("Selected part")}</h2>
      {!p ? <p className="st-note">{say("Click a part in the scene to change its name, colour or size.")}</p> : (
        <div className="st-part" key={p.id}>
          {p.about && <p className="st-note">{p.about}</p>}
          {p.label !== null && <span className="st-num st-num-wide"><span>{say("Label in the scene")}</span><Words one label={say("Label in the scene")} value={p.label} onChange={(s) => desk.edit(setLabel(desk.view.doc, p.id, s), say("Change the label of {a}", { a: p.name }), { key: `nodes.${p.id}.label` })} /></span>}
          <PartName id={p.id} name={p.name} />
          {p.look && <span className="st-num st-num-wide"><span>{say("Material or colour")}</span><SelectField aria-label={say("Material or colour")} disabled={!!v.slip} value={p.look.value} placeholder={say("As the scene gives it")} options={p.look.options} onValueChange={(to) => desk.edit(setLook(v.doc, p.id, to), say("Change the colour of {a}", { a: p.name }))} /></span>}
          {p.sizes.length > 0 && <div className="st-param-row">{p.sizes.map((s) => <Number_ key={s.path} label={s.label} value={s.value} check={(n) => (n > 0 ? null : say("Choose more than 0"))} onChange={(n) => desk.edit(setSize(desk.view.doc, p.id, s.path, n), say("Change the size of {a}", { a: p.name }), { key: `nodes.${p.id}.${s.path}` })} />)}</div>}
          {p.copies !== null && <CheckField checked={p.copies} disabled={!!v.slip} label={say("Show pale copies of where it was")} onCheckedChange={(on) => desk.edit(setCopies(desk.view.doc, p.id, on), say("{a} copies of {b}", { a: on ? say("Show") : say("Leave out"), b: p.name }))} />}
          {(p.formula || (!p.look && !p.sizes.length)) && <p className="st-note">{p.formula ? say("This part follows a formula.") : say("This part has more settings.")} <button type="button" className="st-plain-link" onClick={() => show("inspector")}>{say("Open all tools to change it")}</button></p>}
        </div>
      )}
      <p><button type="button" className="st-button" onClick={add}><Icon name="plus" />{say("Add a part")}</button></p>
    </section>
  );
}
function PartName({ id, name }: { id: string; name: string }) {
  const { desk } = useStudio();
  const [text, setText] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const field = useId();
  const keep = () => {
    if (text === null) return;
    try {
      const r = namePart(desk.view.doc, id, text);
      if (r.id !== id) desk.edit(r.doc, say("Rename {a}", { a: name }), { select: `nodes.${r.id}` });
      setText(null);
      setBad(null);
    } catch (e) {
      setBad((e as Error).message);
    }
  };
  return (
    <span className="st-num st-num-wide">
      <label htmlFor={field}>{say("Name in the lists")}</label>
      <input id={field} value={text ?? name} autoComplete="off" aria-invalid={!!bad || undefined} onChange={(e) => (setText(e.target.value), setBad(null))} onBlur={keep} onKeyDown={(e) => e.key === "Enter" && keep()} />
      {bad && <span className="st-bad" role="alert">{bad}</span>}
    </span>
  );
}
