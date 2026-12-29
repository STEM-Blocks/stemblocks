import type { Stem, StemDoc } from "@sulur/stemblocks";
import { StemControls, StemRoot, StemValue, useSnap, useStem } from "@sulur/stemblocks-react";
import { use, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { docOf, entriesIn } from "../blocks.ts";
import { toolOf } from "../home/edit.tsx";
import { two, useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { ON_NPM } from "../site.ts";
import { startOf } from "../stills.ts";
import { behind, Still } from "../ui/still.tsx";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { Ask, beatOf } from "./ask.tsx";
import { FrontStage, useSight } from "./parts.tsx";

const PHONE = "(width < 40rem)";
const usePhone = () => useSyncExternalStore((f) => {
  const m = matchMedia(PHONE);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
}, () => matchMedia(PHONE).matches, () => false);

/** The machine of the first screen, and what a visitor can do with it. The same block goes on when the answer or the use changes. */
export function Hero({ use: id, block }: { use?: string; block: string }) {
  const [lesson, setLesson] = useState(LESSON[1]);
  const shown = id === "lesson" ? lesson : block;
  const own = use(docOf(shown, useLang()));
  const phone = usePhone();
  const swings = id === "first" || id === "formula";
  const doc = useMemo(() => (phone && shown === "galvanic-cell" ? withoutLens(own) : swings ? seenBack(own) : own), [own, phone, shown, swings]);
  return (
    <StemRoot key={shown} doc={doc}>
      <Stage doc={doc} waits={id === "ask"} hall={id === "hall"} />
      {id && <Panel key={id} id={id} doc={doc} lesson={lesson} onLesson={setLesson} />}
    </StemRoot>
  );
}
/** A softer spring than this gives the motion back only after the run has ended */
const seenBack = (doc: StemDoc): StemDoc => ({ ...doc, params: { ...doc.params, kc: { ...doc.params!.kc, min: 15 } } });
/** On a phone the lens would cover the cell */
const withoutLens = (doc: StemDoc): StemDoc => {
  const { magnify: _, ...lens } = doc.nodes.lens as unknown as Record<string, unknown>;
  return { ...doc, nodes: { ...doc.nodes, lens: { ...lens, show: "0" } } as unknown as StemDoc["nodes"] };
};
function Stage({ doc, waits, hall }: { doc: StemDoc; waits: boolean; /** Its panel has the button that stops it */ hall: boolean }) {
  const stem = useStem();
  const lang = useLang();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => stem.goto(null), [stem]);
  useSight(stem, box, waits);
  return <div className="front-stage" ref={box}><figure data-slot="stem" data-stem={doc.id} style={behind(startOf(doc.id), lang)}><FrontStage still={hall} /></figure></div>;
}

/** Back to the block as it is in the library, with these settings. A running one does not stop for it. */
function begin(stem: Stem, doc: StemDoc, set: Record<string, number> = {}) {
  if (stem.snap.canUndo) while (stem.undo());
  stem.setSpeed(1);
  if (stem.snap.mode !== (doc.view?.mode ?? "3d")) stem.look(doc.view?.mode ?? "3d", 0);
  stem.set({ ...Object.fromEntries(Object.entries(doc.params ?? {}).map(([k, p]) => [k, p.value as number])), ...set });
}
type PanelProps = { stem: Stem; doc: StemDoc; lesson: string; onLesson: (id: string) => void };
function Panel({ id, ...props }: Omit<PanelProps, "stem"> & { id: string }) {
  const One = PANELS[id];
  return <div className="front-panel"><One stem={useStem()} {...props} /></div>;
}
const Say = ({ children }: { children: ReactNode }) => <p className="note" role="status">{children}</p>;

const ONLY_SPRING = ["kc"];
/** The first thing that a new visitor can do: one slider, and one number that follows it. */
function First({ stem, doc }: PanelProps) {
  const say = useSay();
  useEffect(() => begin(stem, doc), [stem, doc]);
  return (
    <>
      <p><strong>{say("Try it: drag the slider.")}</strong> {say("A stiff middle spring passes the motion on sooner.")}</p>
      <figure data-slot="stem"><StemControls only={ONLY_SPRING} /></figure>
      <p className="note">{say("All the motion is back in cart 1 after")} <StemValue name="Tb" /></p>
    </>
  );
}

// ------------------------------------------------------------------ students

function Formula({ stem, doc }: PanelProps) {
  const say = useSay();
  useEffect(() => begin(stem, doc), [stem, doc]);
  return (
    <>
      <figure data-slot="stem"><StemControls only={ONLY_SPRING} /></figure>
      <p className="formula"><i>T</i><sub>b</sub> = 2π / (<i>ω</i><sub>2</sub> − <i>ω</i><sub>1</sub>) = <StemValue name="Tb" /></p>
      <p className="note">{say("The time until all the motion is back in cart 1. Make the middle spring softer and watch the time grow.")}</p>
    </>
  );
}
const EXERCISE = { V: 9, R: 10, C: 0.2 };
function Answer({ stem, doc }: PanelProps) {
  const say = useSay();
  const lang = useLang();
  const [mine, setMine] = useState(() => (0.5).toLocaleString(lang));
  const [said, setSaid] = useState(() => say("Fill in your own result, or try with this one."));
  useEffect(() => begin(stem, doc, EXERCISE), [stem, doc]);
  const check = (e: FormEvent) => {
    e.preventDefault();
    const v = Number.parseFloat(mine.replace(",", "."));
    // tau = R C, and the block gives R in kilo-ohm and C in millifarad
    const T = stem.sim.get("tc");
    if (!Number.isFinite(v)) return setSaid(say("Write a number, such as 0.5."));
    setSaid(Math.abs(v - T) / T < 0.01 ? say("The model gives {t} s. Your answer agrees.", { t: two(T, lang) }) : say("The model gives {t} s, and you have {v} s. Look again at the resistance and the capacitance.", { t: two(T, lang), v: v.toLocaleString(lang, { maximumSignificantDigits: 6 }) }));
    stem.seek(0);
    if (!stem.calm) stem.play();
  };
  return (
    <form onSubmit={check}>
      <p>{say("A 9 V battery fills a 0.2 mF capacitor through 10 kΩ. How long is the time constant?")}</p>
      <div className="row"><label className="field"><input inputMode="decimal" aria-label={say("Your answer in seconds")} value={mine} onChange={(e) => setMine(e.target.value)} /> s</label><button type="submit" className="button main">{say("Check")}</button></div>
      <Say>{said}</Say>
    </form>
  );
}
const ONLY_LIFE = ["th"];
type Run = { life: number; mean: number };
function Data({ stem, doc }: PanelProps) {
  const say = useSay();
  const lang = useLang();
  const [runs, setRuns] = useState<Run[]>([]);
  const [said, setSaid] = useState("");
  const read = (): Run => ({ life: stem.snap.params.th, mean: stem.sim.get("mean") });
  useEffect(() => {
    // Two runs to begin with, so that the table shows what it is for
    setRuns([4, 6].map((th) => {
      begin(stem, doc, { th });
      return read();
    }));
    begin(stem, doc);
  }, [stem, doc]);
  const save = () => {
    const r = read();
    if (runs.some((x) => x.life === r.life)) return setSaid(say("That run is in the table already. Change the half-life first."));
    setRuns([...runs, r].slice(-6));
    setSaid(say("The run is saved."));
  };
  const copy = () => navigator.clipboard.writeText([[say("Run"), `${say("half-life")} (h)`, `${say("mean level")} (mg/L)`].join("\t"), ...runs.map((r, i) => `${i + 1}\t${r.life.toLocaleString(lang)}\t${two(r.mean, lang)}`)].join("\n")).then(() => setSaid(say("Copied. Paste it into a spreadsheet or your report.")), () => setSaid(say("The browser did not allow copying.")));
  return (
    <>
      <figure data-slot="stem"><StemControls only={ONLY_LIFE} /></figure>
      <div className="row"><button type="button" className="button main" onClick={save}>{say("Save this run")}</button><button type="button" className="button quiet" onClick={() => void copy()}>{say("Copy the table")}</button></div>
      <Say>{said}</Say>
      <table>
        <thead><tr><th>{say("Run")}</th><th>{say("You changed: half-life, h")}</th><th>{say("Came out: mean level, mg/L")}</th></tr></thead>
        <tbody>{runs.map((r, i) => <tr key={r.life}><td>{i + 1}</td><td>{r.life.toLocaleString(lang)}</td><td>{two(r.mean, lang)}</td></tr>)}</tbody>
      </table>
    </>
  );
}

// ------------------------------------------------------------------ teachers

function Question({ stem, doc }: PanelProps) {
  const say = useSay();
  const beat = beatOf(doc);
  useEffect(() => {
    begin(stem, doc, beat.ask.set);
    stem.pause();
    stem.seek(0);
  }, [stem, doc, beat]);
  return <Ask stem={stem} ask={beat} before={say("The model stands still until somebody chooses.")} />;
}
function Hall({ stem, doc }: PanelProps) {
  const say = useSay();
  const on = useSnap(stem, (s) => s.playing);
  const speed = useSnap(stem, (s) => s.speed);
  useEffect(() => begin(stem, doc), [stem, doc]);
  return (
    <>
      <div className="row"><button type="button" className="button main" onClick={() => stem.toggle()}>{on ? say("Pause") : say("Play")}</button><button type="button" className="button" onClick={() => stem.setSpeed(speed === 1 ? 0.25 : 1)}>{speed === 1 ? say("Slower") : say("Normal speed")}</button></div>
      <p className="note">{say("Red blood cells run through one heart beat after another. Press Slower when the valves open.")}</p>
    </>
  );
}
const LESSON = ["simple-harmonic-phase", "coupled-carts", "forced-resonance-phase"];
function Lesson({ stem, doc, lesson, onLesson }: PanelProps) {
  const say = useSay();
  const all = entriesIn(useLang());
  useEffect(() => begin(stem, doc), [stem, doc]);
  return (
    <>
      <p>{say("Lesson: from one swing to resonance")}</p>
      <ol className="lesson">
        {LESSON.map((id) => <li key={id}><button type="button" aria-pressed={id === lesson} onClick={() => onLesson(id)}><Still name={startOf(id)} aspect={1.7} /><span>{all.find((e) => e.id === id)?.title}</span></button></li>)}
      </ol>
    </>
  );
}

// ------------------------------------------------------------------ developers

function InReact({ stem, doc }: PanelProps) {
  const say = useSay();
  useEffect(() => begin(stem, doc), [stem, doc]);
  return (
    <>
      <pre tabIndex={0} role="group" aria-label={say("A page in React")}><code>{`import { StemBlock } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/coupled-carts.json";

export default function Page() {
  return <StemBlock doc={doc} />;
}`}</code></pre>
      {!ON_NPM && <p className="note">{say("Version 0.1. Not on npm yet, so run it from the repository.")}</p>}
    </>
  );
}
const CALLS: [string, string, (s: Stem) => void][] = [
  ["stem.set({ kc: 120 }, 600)", word("Stiffer spring"), (s) => s.set({ kc: 120 }, 600)],
  ['stem.look("2d")', word("As a drawing"), (s) => s.look("2d")],
  ["stem.orbit(0.6, 0.1)", word("Turn it"), (s) => { if (s.snap.mode === "2d") s.look("3d", 0); s.orbit(0.6, 0.1); }],
  ["stem.seek(0)", word("From the start"), (s) => s.seek(0)],
];
function Code({ stem, doc }: PanelProps) {
  const say = useSay();
  useEffect(() => begin(stem, doc), [stem, doc]);
  return <div className="calls">{CALLS.map(([code, name, run]) => <button key={code} type="button" onClick={() => run(stem)}><code>{code}</code><span>{say(name)}</span></button>)}</div>;
}
const patchOf = (label: string) => ({ params: { m: { value: 3.5 } }, nodes: { springC: { r: 0.04, label } } });
function Patch({ stem, doc }: PanelProps) {
  const say = useSay();
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => begin(stem, doc), [stem, doc]);
  const apply = async () => {
    setBusy(true);
    setSaid(say("Testing the units and the laws …"));
    // The words come on the screen before the test takes the thread
    await new Promise((f) => setTimeout(f, 60));
    const text = await toolOf(stem, "stem_patch")({ patch: patchOf(say("Soft spring")) });
    setSaid(/^(Nothing changed|Failed)/.test(text) ? text.split("\n")[0] : say("Applied. All laws still hold, and the model runs with it."));
    setBusy(false);
    if (!stem.calm) stem.play();
  };
  return (
    <>
      <p>{say("“Make the carts heavier, and the middle spring wider with a name.”")}</p>
      <pre tabIndex={0} role="group" aria-label={say("The patch")}><code>{`{
  "params": { "m": { "value": 3.5 } },
  "nodes": { "springC": { "r": 0.04, "label": "${say("Soft spring")}" } }
}`}</code></pre>
      <div className="row"><button type="button" className="button main" disabled={busy} onClick={() => void apply()}>{say("Apply the patch")}</button></div>
      <Say>{said}</Say>
    </>
  );
}
const PANELS: Record<string, (p: PanelProps) => ReactNode> = { first: First, formula: Formula, answer: Answer, data: Data, ask: Question, hall: Hall, lesson: Lesson, react: InReact, code: Code, patch: Patch };
