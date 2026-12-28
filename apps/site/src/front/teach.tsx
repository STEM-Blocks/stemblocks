import type { Stem } from "@stemblocks/core";
import { useState } from "react";
import counts from "virtual:counts";
import { entries } from "../blocks.ts";
import { toolOf } from "../home/edit.tsx";
import { two, useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { REPO, url } from "../site.ts";
import { Link } from "../ui/link.tsx";
import { Said, useSay } from "@stemblocks/studio/ui/words";
import { End, Facts, FrontStage, Head, Live, Subjects } from "./parts.tsx";

/** Pictures of the Studio as it is. Take them again when its teaching view changes. */
const SHOTS = [
  { id: "ask", name: word("Ask before you show"), say: word("The model stands still and the answer stays out of sight. Give the class 30 seconds, then press Next on your clicker."), alt: word("Teaching view: a shower with a heat exchanger, a question with three answers, and a button that says Think first: 30 seconds") },
  { id: "pen", name: word("Draw on the running model"), say: word("Pen in three colours, a pointer, and a black screen for when they should look at you."), alt: word("Teaching view: two planks with bags of sand. A red pen circle marks the pile") },
  { id: "lesson", name: word("Plan the whole lesson"), say: word("Put models in order and write a note to yourself for each. The lesson can be saved to a file."), alt: word("Lesson editor: three models in order, each with a note, and a list of models to add") },
];
function Room() {
  const say = useSay();
  const [at, setAt] = useState(0);
  const s = SHOTS[at];
  return (
    <section className="sec" aria-labelledby="room">
      <Head id="room" title={say("Made for the front of the room")}><Said of="This is the <a>Studio</a>. It runs in the browser, and a <b>desktop app</b>, now in beta, keeps your files on your own computer." with={{ a: (t) => <Link to="/studio">{t}</Link>, b: (t) => <Link to="/download">{t}</Link> }} /></Head>
      <div className="shots">
        <ul className="uses">{SHOTS.map((x, i) => <li key={x.id}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)}><strong>{say(x.name)}</strong></button>{i === at && <p>{say(x.say)}</p>}</li>)}</ul>
        <img key={s.id} src={url(`/front/${s.id}.webp`)} alt={say(s.alt)} width="1280" height="800" loading="lazy" decoding="async" />
      </div>
    </section>
  );
}
const EDITS = [
  { say: word("Use a heavier truck, 90 kN"), patch: { params: { load: { value: 90 } } }, reply: word("The truck weighs 90 kN now. All forces grow by half.") },
  { say: word("Put one cable in the middle, no steel bar"), patch: { params: { kind: { value: 1 } } }, reply: word("The cable goes slack at the centre, and the bridge folds.") },
  { say: word("Cross two cables"), patch: { params: { kind: { value: 2 } } }, reply: word("One of the two cables always pulls, so the bridge holds.") },
];
const from = (stem: Stem) => { while (stem.undo()); };
function Own() {
  return (
    <section className="sec" aria-labelledby="own">
      <Live id="front-truss" className="split flip" ratio={1.7} scene={<FrontStage />}>{(stem) => <OwnWords stem={stem} />}</Live>
    </section>
  );
}
/** A law that the wrong sign breaks. The checks of a block are in English, for authors and agents */
word("Energy is only traded or turned into heat");
function OwnWords({ stem }: { stem: Stem | null }) {
  const say = useSay();
  const [at, setAt] = useState<number | null>(null);
  const edit = (i: number) => {
    from(stem!);
    stem!.patch(EDITS[i].patch);
    stem!.seek(0);
    stem!.play();
    setAt(i);
  };
  return (
    <div className="words">
      <h2 id="own">{say("Bring your own exercise sheet")}</h2>
      <p>{say("Give the AI assistant in the Studio a PDF, a picture or one sentence. It proposes models, you approve them, and it builds them. Then you change the result in plain words. Try it here, with three sentences that we wrote down:")}</p>
      <div className="opts">{EDITS.map((x, i) => <button key={x.say} type="button" disabled={!stem} aria-pressed={at === i} onClick={() => edit(i)}>“{say(x.say)}”</button>)}</div>
      <p className="note" role="status">{at === null ? say("The desktop app can use the Claude or ChatGPT plan you already pay for. In the browser the assistant needs an API key. Look at each result before you teach with it.") : say(EDITS[at].reply)}</p>
    </div>
  );
}
function Trust() {
  return (
    <section className="sec" aria-labelledby="trust">
      <Live id="front-carts" className="split" ratio={1.9} scene={<FrontStage />}>{(stem) => <TrustWords stem={stem} />}</Live>
    </section>
  );
}
function TrustWords({ stem }: { stem: Stem | null }) {
  const say = useSay();
  const lang = useLang();
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (patch: unknown, ok: string) => {
    setBusy(true);
    from(stem!);
    stem!.pause();
    setOut({ ok: true, text: say("Testing the laws of this model …") });
    // The words come on the screen before the test takes the thread
    await new Promise((f) => setTimeout(f, 60));
    const text = await toolOf(stem!, "stem_patch")({ patch });
    const law = text.match(/Does not hold: (.+?)\.+ At (t = [\d.]+): ([\d.]+) became (\d+(?:\.\d+)?)/);
    const refused = /^(Nothing changed|Failed)/.test(text);
    setOut(law ? { ok: false, text: say("Refused. “{law}” would no longer be true: at {t} s the energy goes from {a} J to {b} J.", { law: say(law[1]), t: lang === "en" ? law[2] : law[2].replace(/[\d.]+/, (n) => (+n).toLocaleString(lang)), a: two(+law[3], lang), b: two(+law[4], lang) }) } : { ok: !refused, text: refused ? say("Refused. One of the laws would no longer be true.") : ok });
    setBusy(false);
    if (!stem!.calm) stem!.play();
  };
  return (
    <div className="words">
      <h2 id="trust">{say("Try to break the physics")}</h2>
      <p>{say("Each model carries laws that must stay true, such as “energy is only traded or turned into heat”. The assistant cannot apply a change that breaks one.")}</p>
      <div className="row">
        <button type="button" className="button" disabled={!stem || busy} onClick={() => void run({ params: { m: { value: 3.5 } } }, say("Accepted. The carts are heavier now, and all the laws still hold."))}>{say("Make the carts heavier")}</button>
        <button type="button" className="button main" disabled={!stem || busy} onClick={() => void run({ vars: { a1: { expr: "(-k*x1 - kc*(x2 - x1) - c*v1)/m" } } }, say("Accepted."))}>{say("Turn a plus into a minus")}</button>
      </div>
      <p className="verdict" role="status" data-ok={out?.ok}>{out?.text ?? say("The second button puts a wrong sign into the equation of cart 1.")}</p>
      <p className="note"><Said of="The {n} models have {laws} such laws. They catch many mistakes, not all, and no outside teacher has reviewed the models yet. If you find an error, please <a>tell us</a>." values={{ n: entries.length, laws: counts.laws }} with={{ a: (t) => <a href={`${REPO}/issues`}>{t}</a> }} /></p>
    </div>
  );
}
export default function Teach() {
  const say = useSay();
  return (
    <>
      <Room />
      <Own />
      <Subjects title={say("Open with a question from your subject")}>{say("{n} questions are ready, and each answer has its own reply, also the wrong ones.", { n: counts.questions })}</Subjects>
      <Trust />
      <Facts title={say("Afterwards, give it to the class")} rows={[
        [say("Send a link"), say("Share in the Studio makes one. Whoever opens it gets a copy of your model as it is now.")],
        [say("Put it on your course page"), say("The link works there too, next to your slides and exercises.")],
        [say("Keep it as a file"), say("Save a model or a whole lesson, and give it to a colleague.")],
        [say("Free for teaching"), say("MIT licence. Change it, copy it, share it.")],
        [say("No student data"), say("No accounts and no tracking in the models.")],
      ]} />
      <End title={say("What do you teach next week?")} main={[say("Open the Studio"), "/studio"]} other={[say("Get the desktop app"), "/download"]} />
    </>
  );
}
