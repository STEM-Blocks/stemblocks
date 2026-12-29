import type { Stem } from "@sulur/stemblocks";
import { useSnap, useStem } from "@sulur/stemblocks-react";
import { useEffect, useRef, useState } from "react";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { Outcome, useEdit } from "../home/edit.tsx";
import { useHydrated } from "@sulur/stemblocks-studio/ui/hooks";
import { pretty } from "./json.ts";

/** The change worth trying, for a reader who does not write JSON: one button does it, and one takes it back. */
type Idea = { say: string; patch: unknown };
export function Dare({ id, idea }: { id: string; idea: Idea }) {
  const stem = useStem(id);
  const here = useHydrated();
  return stem && here ? <DareButtons id={id} idea={idea} stem={stem} /> : null;
}
/** The settings of a change that only sets values. Such a change needs no new model, so the saved runs and "Reset" stay as they are. */
const valuesOf = (patch: unknown): Record<string, number> | null => {
  const { params = {}, ...rest } = patch as { params?: Record<string, Record<string, unknown>> };
  const all = Object.entries(params);
  if (!all.length || Object.keys(rest).length || !all.every(([, p]) => Object.keys(p).join() === "value" && typeof p.value === "number")) return null;
  return Object.fromEntries(all.map(([n, p]) => [n, p.value as number]));
};
function DareButtons({ id, idea, stem }: { id: string; idea: Idea; stem: Stem }) {
  const say = useSay();
  const { answer, apply, undo, clear } = useEdit(stem);
  const values = valuesOf(idea.patch);
  const [state, setState] = useState<"" | "busy" | "done">("");
  const before = useRef<Record<string, number>>({});
  const canUndo = useSnap(stem, (s) => s.canUndo);
  const runs = useSnap(stem, (s) => s.trials.length);
  const back = useRef<HTMLButtonElement>(null);
  // Whoever moves the control on can do it again
  const holds = useSnap(stem, (s) => !!values && Object.entries(values).every(([n, v]) => s.params[n] === v));
  const did = values ? state === "done" && holds : canUndo;
  const first = useRef<HTMLButtonElement>(null);
  const was = useRef(did);
  // Only one of the two buttons works at a time, so the keyboard goes on from that one
  useEffect(() => {
    if (was.current === did) return;
    was.current = did;
    // A hand that moves a slider to the same value keeps its place
    if ([document.body, first.current, back.current].includes(document.activeElement as HTMLButtonElement)) (did ? back : first).current?.focus({ preventScroll: true });
  }, [did]);
  const go = async () => {
    before.current = { ...stem.snap.params };
    if (values) stem.set(values, 400);
    else {
      setState("busy");
      const a = await apply(idea.patch);
      if (!a.ok) return setState("");
    }
    setState("done");
    stem.seek(0);
    if (!stem.calm) stem.play();
    toModel(stem, id);
  };
  const takeBack = async () => {
    clear();
    if (values) stem.set(before.current, 400);
    else {
      await undo();
      stem.set(before.current);
    }
    setState("");
  };
  return (
    <>
      <div className="actions">
        <button ref={first} type="button" className="button" aria-disabled={state === "busy" || undefined} disabled={did} onClick={() => { if (state !== "busy") void go(); }}>{say("Do it in the model")}</button>
        {did && <button ref={back} type="button" className="button quiet" disabled={state === "busy"} onClick={() => void takeBack()}>{say("Undo")}</button>}
      </div>
      {!values && runs > 0 && !did && <p className="answer">{say("This changes the model itself, so your saved runs are cleared. Copy the table first if you need it.")}</p>}
      {answer && !answer.ok ? <Outcome answer={answer} /> : <p className="answer" role="status">{state === "busy" ? say("Testing the change…") : did ? say("Done. The model shows it now.") : ""}</p>}
    </>
  );
}
/** The scene may be out of sight. The change is what the reader wants to see */
const toModel = (stem: Stem, id: string) => document.getElementById(id)?.scrollIntoView({ behavior: stem.calm ? "auto" : "smooth", block: "start" });

/** A place to edit a block that is on this page, with the tool that an agent has. */
export function Try({ id, idea }: { id: string; idea?: Idea }) {
  const stem = useStem(id);
  // On the server there is no running block, so the first render here has none either
  const here = useHydrated();
  return stem && here ? <Desk key={id} id={id} idea={idea} stem={stem} /> : null;
}
function Desk({ id, idea, stem }: { id: string; idea?: Idea; stem: Stem }) {
  const say = useSay();
  const first = Object.entries(stem.snap.doc.params ?? {}).find(([, p]) => !p.hidden);
  const { answer, apply, undo, clear } = useEdit(stem);
  const [slip, setSlip] = useState("");
  const [busy, setBusy] = useState(false);
  const canUndo = useSnap(stem, (s) => s.canUndo);
  const box = useRef<HTMLTextAreaElement>(null);
  const start = pretty(idea?.patch ?? { params: { [first?.[0] ?? "a"]: { value: first?.[1].value ?? 1 } } }, 34);
  const go = async () => {
    clear();
    setSlip("");
    let patch: unknown;
    try {
      patch = JSON.parse(box.current!.value);
    } catch (e) {
      return setSlip(say("This is not JSON yet: {error}", { error: (e as Error).message }));
    }
    setBusy(true);
    const a = await apply(patch);
    setBusy(false);
    if (a.ok) toModel(stem, id);
  };
  return (
    <div className="desk">
      <textarea ref={box} aria-label={say("The edit, as JSON")} defaultValue={start} spellCheck={false} rows={start.split("\n").length + 2} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void go(); }} />
      <div className="actions">
        <button type="button" className="button main" disabled={busy} onClick={() => void go()}>{say("Apply the edit")}</button>
        <button type="button" className="button" disabled={!canUndo || busy} onClick={() => { clear(); void undo(); }}>{say("Undo")}</button>
      </div>
      {slip ? <p className="answer" data-ok="false" role="alert">{slip}</p> : <Outcome answer={answer} />}
    </div>
  );
}
