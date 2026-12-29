import { StemLink, StemPlayer, StemRoot, StemStage, StemValue, useSnap, useStem } from "@sulur/stemblocks-react";
import { use, useEffect, useRef, useState, type ReactNode } from "react";
import { docOf } from "../blocks.ts";
import { useHydrated } from "@sulur/stemblocks-studio/ui/hooks";
import { json } from "../ui/json.ts";
import { behind } from "../ui/still.tsx";
import { toolOf } from "./edit.tsx";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { Said, useSay } from "@sulur/stemblocks-studio/ui/words";

type Turn = { ask: string } | { tool: string; args: Record<string, unknown>; rows: number } | { say: () => ReactNode };
const MARK_T = 2.24;
const TURNS: Turn[] = [
  { ask: word("When does the right cart have nearly all the energy?") },
  { tool: "stem_compute", args: { exprs: ["E1", "E2"], over: { name: "t", from: 0, to: 4.48, steps: 4 } }, rows: 6 },
  { tool: "stem_control", args: { t: MARK_T }, rows: 1 },
  { say: () => <Said of="<a>At about {t} seconds</a>, the left cart barely moves. Energy then flows back to the left cart." values={{ t: new Intl.NumberFormat(useLang()).format(MARK_T) }} with={{ a: (t) => <StemLink href="stem:coupled-carts?t=2.24">{t}</StemLink> }} /> },
  { ask: word("What if we make the middle spring four times as stiff?") },
  { tool: "stem_patch", args: { patch: { params: { kc: { value: 120 } } } }, rows: 1 },
  { say: () => <Said of="With the stiffer spring, energy moves between the carts faster. The trip to the right cart and back takes <v/>." with={{ v: () => <StemValue name="Tb" /> }} /> },
];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A conversation that was written down. Its calls are made now, on this block, by the tools an agent gets. */
export function Agent() {
  return <StemRoot doc={use(docOf("coupled-carts", useLang()))}><Talk /></StemRoot>;
}
function Talk() {
  const say = useSay();
  const lang = useLang();
  const stem = useStem();
  const here = useHydrated();
  const edited = useSnap(stem, (s) => s.canUndo);
  const [step, setStep] = useState(TURNS.length);
  const [out, setOut] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [markX, setMarkX] = useState<number | null>(null);
  const run = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const playerBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = playerBox.current;
    if (!host) return;
    const place = () => {
      const range = host.querySelector<HTMLInputElement>('[data-slot="stem-range"]');
      if (!range || !stem.duration) return;
      const hr = host.getBoundingClientRect();
      const rr = range.getBoundingClientRect();
      const frac = MARK_T / stem.duration;
      setMarkX(rr.left - hr.left + 9 + (rr.width - 18) * frac);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(host);
    return () => ro.disconnect();
  }, [stem.duration, here]);

  const play = async (slow: boolean) => {
    const mine = ++run.current;
    if (stem.snap.canUndo) while (stem.undo());
    setOut({});
    setBusy(true);
    // Keep the first question visible at once so the column is never empty while tools run
    if (slow) {
      setStep(1);
      stem.seek(0);
      stem.play();
    }
    for (const [i, t] of TURNS.entries()) {
      if (slow && i > 0) {
        await pause("tool" in t ? 320 : "say" in t ? 350 : 1400);
        if (run.current !== mine) return;
        setStep(i + 1);
        if ("tool" in t) await pause(360);
      }
      if (run.current !== mine) return;
      if ("tool" in t) {
        const text = await toolOf(stem, t.tool)(t.args);
        if (run.current !== mine) return;
        setOut((o) => ({ ...o, [i]: text }));
        if (t.tool === "stem_patch" && slow) {
          stem.seek(0);
          stem.play();
        }
      }
    }
    setBusy(false);
  };
  const start = useRef(play);
  start.current = play;
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm && box.current!.getBoundingClientRect().top > innerHeight) setStep(1);
    const sight = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      sight.disconnect();
      void start.current(!calm);
    }, { rootMargin: "0px 0px -20% 0px" });
    sight.observe(box.current!);
    return () => {
      run.current++;
      sight.disconnect();
    };
  }, []);

  const marked = step >= 3;
  const at = new Intl.NumberFormat(lang).format(MARK_T);

  return (
    <section className="agent" aria-labelledby="agent">
      <div className="agent-head">
        <h3 id="agent">{say("How an AI tutor uses the cart model")}</h3>
        <p>{say("We wrote the dialogue in advance. The tool calls run on the carts below. They calculate each cart’s energy, pause the model and change the stiffness of the middle spring.")}</p>
      </div>
      <figure data-slot="stem" data-stem={stem.id} style={behind("coupled-carts", lang)}>
        <StemStage />
        <div className="agent-player" ref={playerBox}>
          <StemPlayer />
          {markX !== null && (
            <button type="button" className="timeline-mark" data-on={marked || undefined} style={{ transform: `translateX(${markX}px)` }} onClick={() => stem.seek(MARK_T)} aria-label={say("Jump to {t} s", { t: at })}>
              <i aria-hidden="true" />
              <span>{at} s</span>
            </button>
          )}
        </div>
      </figure>
      <div className="talk" ref={box}>
        <ol>
          {TURNS.map((t, i) => (
            <li key={i} data-on={i < step || undefined} data-who={"ask" in t ? "reader" : "tool" in t ? "tool" : "agent"}>
              {"ask" in t ? <p>{say(t.ask)}</p> : "say" in t ? <p><t.say /></p> : (
                <div className="call code">
                  <p><b>{t.tool}</b> <code dangerouslySetInnerHTML={{ __html: json(JSON.stringify(t.args).replace(/([:,])(?=\S)/g, "$1 ")).lines[0] }} /></p>
                  <pre style={{ minHeight: `${t.rows * 1.5}em` }}><code>{here ? (out[i] ?? (i < step ? say("Running…") : "")) : ""}</code></pre>
                </div>
              )}
            </li>
          ))}
        </ol>
        <button type="button" className="button" disabled={busy} onClick={() => void play(!matchMedia("(prefers-reduced-motion: reduce)").matches)}>{say("Play the conversation again")}</button>
        <span className="said" role="status">{edited ? say("The middle spring is now four times as stiff.") : ""}</span>
      </div>
    </section>
  );
}
