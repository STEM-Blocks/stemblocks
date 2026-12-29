import type { Stem } from "@sulur/stemblocks";
import { StemControls, StemEquations, StemPlots, StemStory } from "@sulur/stemblocks-react";
import { useState, useSyncExternalStore } from "react";
import { Ask, useAsk } from "./ask.tsx";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { Facts, FrontStage, Lead, Live, Subjects, Tour, useMaybe } from "./parts.tsx";

const COARSE = "(pointer: coarse)";
const useTouch = () => useSyncExternalStore(() => () => {}, () => matchMedia(COARSE).matches, () => false);

function Inside() {
  return (
    <Live id="front-engine" className="split" ratio={1.4} scene={<FrontStage />}>{(stem) => <InsideWords stem={stem} />}</Live>
  );
}
function InsideWords({ stem }: { stem: Stem | null }) {
  const say = useSay();
  const cut = (useMaybe(stem, (s) => s.params.open) ?? 0) > 0.5, apart = (useMaybe(stem, (s) => s.explode) ?? 0) > 0.5, flat = useMaybe(stem, (s) => s.mode) === "2d";
  const touch = useTouch();
  return (
    <div className="words">
      <h3>{say("Look inside the machine")}</h3>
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
      <Live id="rolling-vs-sliding-ramp" className="split" ratio={1.6} waits scene={<FrontStage />}>
        {(stem) => <div className="words"><h3>{say("Guess first. A wrong guess is a good start.")}</h3><Ask stem={stem} ask={ask} until={2.2} before={say("The model waits for your answer. Nobody counts points.")} /></div>}
      </Live>
  );
}
/** The second question of the plank: its answer is a curve. */
const toCurve = (s: Stem) => s.goto("why");
function DrawIt() {
  const say = useSay();
  return (
    <>
      <Lead title={say("Draw what you expect")}>{say("Some answers are a shape, not a word. Draw the curve with your finger or the mouse. Then the model draws the real one over yours.")}</Lead>
      <Live id="front-plank" className="duo" ratio={1.5} waits start={toCurve} scene={<FrontStage />}>{(stem) => (stem ? <figure data-slot="stem"><StemStory /></figure> : <div />)}</Live>
    </>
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
    <>
      <Lead title={say("Change one thing and compare")}>{say("The dashed curve is a car with a worn shock absorber. Yours is the solid one. Move the slider: the car, the curve and the equation change together.")}</Lead>
      <Live id="front-car" className="duo" ratio={1.6} start={worn(say("Worn"))} scene={<><FrontStage /><StemControls only={ONLY.damping} /></>}>
        {(stem) => <figure data-slot="stem" className="side">{stem && <><StemPlots only={ONLY.curve} /><StemEquations only={ONLY.law} /></>}<p className="note">{say("Point at a letter in the equation. The part it belongs to lights up in the car.")}</p></figure>}
      </Live>
    </>
  );
}
export default function Study() {
  const say = useSay();
  return (
    <>
      <Subjects title={say("Find the topic you are stuck on")} />
      <Tour id="ways" title={say("Four ways to understand a model")} items={[
        { id: "inside", name: say("Look inside"), show: Inside },
        { id: "guess", name: say("Guess first"), show: Guess },
        { id: "draw", name: say("Draw a curve"), show: DrawIt },
        { id: "compare", name: say("Compare"), show: Compare },
      ]} />
      <Facts title={say("Before you start")} rows={[
        [say("Free"), say("No account. The code is open.")],
        [say("Opens in the browser"), say("On a laptop or a phone. There is nothing to install.")],
        [say("Ready for your report"), say("Copy the numbers of a chart as CSV, or download the chart as SVG.")],
      ]} />
    </>
  );
}
