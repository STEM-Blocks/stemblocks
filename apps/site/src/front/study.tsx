import type { Stem } from "@stemblocks/core";
import { StemControls, StemEquations, StemPlots, StemStory } from "@stemblocks/react";
import { useState, useSyncExternalStore } from "react";
import { entries } from "../blocks.ts";
import { Ask, useAsk } from "./ask.tsx";
import { useSay } from "@stemblocks/studio/ui/words";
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
  const say = useSay();
  const cut = (useMaybe(stem, (s) => s.params.open) ?? 0) > 0.5, apart = (useMaybe(stem, (s) => s.explode) ?? 0) > 0.5, flat = useMaybe(stem, (s) => s.mode) === "2d";
  const touch = useTouch();
  return (
    <div className="words">
      <h2 id="inside">{say("Look inside the machine")}</h2>
      <p>{say("A drawing in a book shows one side. This engine opens up. Turn it, cut it, take it apart, or see it as the drawing you know from class.")}</p>
      <div className="row">
        <button type="button" className="button" disabled={!stem} aria-pressed={cut} onClick={() => stem!.set({ open: cut ? 0 : 1 }, 700)}>{say("Cut it open")}</button>
        <button type="button" className="button" disabled={!stem} aria-pressed={apart} onClick={() => { if (flat) stem!.look("3d"); stem!.explode(apart ? 0 : 1); }}>{say("Take it apart")}</button>
        <button type="button" className="button" disabled={!stem} aria-pressed={flat} onClick={() => { if (!flat) stem!.explode(0, 300); stem!.look(flat ? "3d" : "2d"); }}>{say("See the drawing")}</button>
      </div>
      <p className="note">{touch ? say("Drag to turn it. Slide it with two fingers.") : say("Drag to turn it. Hold the middle mouse button to slide it.")}</p>
    </div>
  );
}
function Guess() {
  const say = useSay();
  const ask = useAsk("rolling-vs-sliding-ramp");
  return (
    <section className="sec" aria-labelledby="guess">
      <Live id="rolling-vs-sliding-ramp" className="split" ratio={1.6} waits scene={<FrontStage />}>
        {(stem) => <div className="words"><h2 id="guess">{say("Guess first. A wrong guess is a good start.")}</h2><Ask stem={stem} ask={ask} until={2.2} before={say("The model waits for your answer. Nobody counts points.")} /></div>}
      </Live>
    </section>
  );
}
/** The second question of the plank: its answer is a curve. */
const toCurve = (s: Stem) => s.goto("why");
function DrawIt() {
  const say = useSay();
  return (
    <section className="sec" aria-labelledby="draw">
      <Head id="draw" title={say("Draw what you expect")}>{say("Some answers are a shape, not a word. Draw the curve with your finger or the mouse. Then the model draws the real one over yours.")}</Head>
      <Live id="front-plank" className="duo" ratio={1.5} waits start={toCurve} scene={<FrontStage />}>{(stem) => (stem ? <figure data-slot="stem"><StemStory /></figure> : <div />)}</Live>
    </section>
  );
}
const ONLY = { damping: ["c"], curve: ["motion"], law: ["damp"] };
const worn = (label: string) => (s: Stem) => {
  s.set({ c: 200 });
  s.pin({}, label);
  s.set({ c: 1500 });
};
function Compare() {
  const say = useSay();
  return (
    <section className="sec" aria-labelledby="compare">
      <Head id="compare" title={say("Change one thing and compare")}>{say("The dashed curve is a car with a worn shock absorber. Yours is the solid one. Move the slider: the car, the curve and the equation change together.")}</Head>
      <Live id="front-car" className="duo" ratio={1.6} start={worn(say("Worn"))} scene={<><FrontStage /><StemControls only={ONLY.damping} /></>}>
        {(stem) => <figure data-slot="stem" className="side">{stem && <><StemPlots only={ONLY.curve} /><StemEquations only={ONLY.law} /></>}<p className="note">{say("Point at a letter in the equation. The part it belongs to lights up in the car.")}</p></figure>}
      </Live>
    </section>
  );
}
export default function Study() {
  const say = useSay();
  return (
    <>
      <Inside />
      <Guess />
      <DrawIt />
      <Compare />
      <Subjects title={say("Find the topic you are stuck on")}>{say("{n} models. Most of them start with a question you can answer without a formula.", { n: entries.length })}</Subjects>
      <Facts title={say("Before you start")} rows={[
        [say("Free"), say("No account. The code is open.")],
        [say("Opens in the browser"), say("On a laptop or a phone. There is nothing to install.")],
        [say("Ready for your report"), say("Copy the numbers of a chart as CSV, or download the chart as SVG.")],
        [say("Your units"), say("Show a pressure in kPa or bar, a temperature in °C or K.")],
        [say("Simple English"), say("Short sentences, written for readers with English as a second language.")],
      ]} />
      <End title={say("Start with one that surprises you")} main={[say("Open the race on the ramp"), "/blocks/rolling-vs-sliding-ramp"]} other={[say("See all {n} models", { n: entries.length }), "/blocks"]} />
    </>
  );
}
