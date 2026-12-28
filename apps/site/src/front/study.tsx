import type { Stem } from "@stemblocks/core";
import { StemControls, StemEquations, StemPlots, StemStory } from "@stemblocks/react";
import { useState, useSyncExternalStore } from "react";
import { entries } from "../blocks.ts";
import { Ask, useAsk } from "./ask.tsx";
import { End, Facts, FrontStage, Head, Live, Subjects, useMaybe } from "./parts.tsx";

const COARSE = "(pointer: coarse)";
const useTouch = () => useSyncExternalStore(() => () => {}, () => matchMedia(COARSE).matches, () => false);

function Inside() {
  return (
    <section className="sec" aria-labelledby="inside">
      <Live id="front-engine" className="split" ratio={1.12} scene={<FrontStage />}>{(stem) => <InsideWords stem={stem} />}</Live>
    </section>
  );
}
function InsideWords({ stem }: { stem: Stem | null }) {
  const cut = (useMaybe(stem, (s) => s.params.open) ?? 0) > 0.5, apart = (useMaybe(stem, (s) => s.explode) ?? 0) > 0.5, flat = useMaybe(stem, (s) => s.mode) === "2d";
  const touch = useTouch();
  return (
    <div className="words">
      <h2 id="inside">Look inside the machine</h2>
      <p>A drawing in a book shows one side. This engine opens up. Turn it, cut it, take it apart, or see it as the drawing you know from class.</p>
      <div className="row">
        <button type="button" className="button" disabled={!stem} aria-pressed={cut} onClick={() => stem!.set({ open: cut ? 0 : 1 }, 700)}>Cut it open</button>
        <button type="button" className="button" disabled={!stem} aria-pressed={apart} onClick={() => { if (flat) stem!.look("3d"); stem!.explode(apart ? 0 : 1); }}>Take it apart</button>
        <button type="button" className="button" disabled={!stem} aria-pressed={flat} onClick={() => { if (!flat) stem!.explode(0, 300); stem!.look(flat ? "3d" : "2d"); }}>See the drawing</button>
      </div>
      <p className="note">{touch ? "Drag to turn it. Slide it with two fingers." : "Drag to turn it. Hold the middle mouse button to slide it."}</p>
    </div>
  );
}
function Guess() {
  const ask = useAsk("rolling-vs-sliding-ramp");
  return (
    <section className="sec" aria-labelledby="guess">
      <Live id="rolling-vs-sliding-ramp" className="split" ratio={1.6} waits scene={<FrontStage />}>
        {(stem) => <div className="words"><h2 id="guess">Guess first. A wrong guess is a good start.</h2><Ask stem={stem} ask={ask} until={2.2} before="The model waits for your answer. Nobody counts points." /></div>}
      </Live>
    </section>
  );
}
/** The second question of the plank: its answer is a curve. */
const toCurve = (s: Stem) => s.goto("why");
function DrawIt() {
  return (
    <section className="sec" aria-labelledby="draw">
      <Head id="draw" title="Draw what you expect">Some answers are a shape, not a word. Draw the curve with your finger or the mouse. Then the model draws the real one over yours.</Head>
      <Live id="front-plank" className="duo" ratio={1.5} waits start={toCurve} scene={<FrontStage />}>{(stem) => (stem ? <figure data-slot="stem"><StemStory /></figure> : <div />)}</Live>
    </section>
  );
}
const ONLY = { damping: ["c"], curve: ["motion"], law: ["damp"] };
const worn = (s: Stem) => {
  s.set({ c: 200 });
  s.pin({}, "Worn");
  s.set({ c: 1500 });
};
function Compare() {
  return (
    <section className="sec" aria-labelledby="compare">
      <Head id="compare" title="Change one thing and compare">The dashed curve is a car with a worn shock absorber. Yours is the solid one. Move the slider: the car, the curve and the equation change together.</Head>
      <Live id="front-car" className="duo" ratio={1.6} start={worn} scene={<><FrontStage /><StemControls only={ONLY.damping} /></>}>
        {(stem) => <figure data-slot="stem" className="side">{stem && <><StemPlots only={ONLY.curve} /><StemEquations only={ONLY.law} /></>}<p className="note">Point at a letter in the equation. The part it belongs to lights up in the car.</p></figure>}
      </Live>
    </section>
  );
}
export default function Study() {
  return (
    <>
      <Inside />
      <Guess />
      <DrawIt />
      <Compare />
      <Subjects title="Find the topic you are stuck on">{entries.length} models. Most of them start with a question you can answer without a formula.</Subjects>
      <Facts title="Before you start" rows={[
        ["Free", "No account. The code is open."],
        ["Opens in the browser", "On a laptop or a phone. There is nothing to install."],
        ["Ready for your report", "Copy the numbers of a chart as CSV, or download the chart as SVG."],
        ["Your units", "Show a pressure in kPa or bar, a temperature in °C or K."],
        ["Simple English", "Short sentences, written for readers with English as a second language."],
      ]} />
      <End title="Start with one that surprises you" main={["Open the race on the ramp", "/blocks/rolling-vs-sliding-ramp"]} other={[`See all ${entries.length} models`, "/blocks"]} />
    </>
  );
}
