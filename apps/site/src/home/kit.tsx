import { merge, type StemDoc } from "@sulur/stemblocks";
import { StemBlock, useStem } from "@sulur/stemblocks-react";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { use, useEffect, useMemo, useRef, useState } from "react";
import type { Lang } from "../i18n/langs.ts";
import { useLang, wordsIn } from "../i18n/pack.ts";
import { Link } from "../ui/link.tsx";
import { translate } from "../../../../packages/core/src/translate.ts";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { docOf, forget } from "../blocks.ts";
import { needs } from "../needs.ts";
import { json } from "../ui/json.ts";
import { KITS, type Kit as Model } from "./kit.ts";

const begun = Object.fromEntries(KITS.map((k) => [k.block, k.extras.filter((e) => e.on).map((e) => e.id)]));

const loaded = (k: Model, lang: Lang) => Promise.all([docOf(k.block, lang), needs(k)]).catch((e: unknown) => {
  forget(k.block, lang);
  throw e;
});

/** One model, and what a document can put on it. Each switch is a patch, and the patch stands below. */
export function Kit() {
  const say = useSay();
  const [at, setAt] = useState(0);
  const [on, setOn] = useState<Record<string, string[]>>(begun);
  const [last, setLast] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState(0);
  const latest = useRef(0);
  const lang = useLang();
  const kit = KITS[at];
  // The old model stays until the other one has loaded, or the whole section waits and the page jumps. A transition
  // would do the same, but a model that plays on a slow device holds it up for seconds
  const pick = (i: number) => {
    setPicked(latest.current = i);
    loaded(KITS[i], lang).then(
      () => { if (latest.current === i) setAt(i); },
      // Without a connection the old model stays. Some browsers remember a file that failed until the page is loaded again
      () => { if (latest.current === i) setPicked(latest.current = at); },
    );
  };
  const active = on[kit.block];
  const now = kit.extras.find((e) => e.id === (last[kit.block] ?? "legend"))!;
  const flip = (id: string, yes: boolean) => {
    setOn((o) => ({ ...o, [kit.block]: yes ? [...o[kit.block], id] : o[kit.block].filter((x) => x !== id) }));
    setLast((l) => ({ ...l, [kit.block]: id }));
  };
  return (
    <section className="kit" aria-labelledby="kit">
      <div className="kit-head">
        <h3 id="kit">{say("Legends, controls and instruments")}</h3>
        <p>{say("Switch on the thermometer for the heat exchanger or the force arrows for the carts. Each switch shows the matching JSON below.")}</p>
      </div>
      <Shown key={kit.block} kit={kit} active={active} />
      <div className="kit-side">
        <div className="picks" role="group" aria-label={say("Model")}>
          {KITS.map((k, i) => <button key={k.block} type="button" className="button" aria-pressed={i === picked} onClick={() => pick(i)}>{say(k.name)}</button>)}
        </div>
        <ul>
          {kit.extras.map((e) => (
            <li key={e.id}>
              <label>
                <span>{say(e.name)}<small>{say(e.what)}</small></span>
                <Switch className="kit-switch" checked={active.includes(e.id)} onCheckedChange={(yes) => flip(e.id, yes)}><SwitchThumb className="kit-thumb" /></Switch>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <figure className="code kit-code" data-wrap="">
        <figcaption><span>{active.includes(now.id) ? say("Added") : say("Removed")}: {say(now.name)}</span><Link to="/elements" viewTransition>{say("Browse model elements")}</Link></figcaption>
        <pre><code>{json(translate(now.patch as unknown as StemDoc, wordsIn(lang) ?? {}), 88).lines.map((l, i) => <span key={i} className="line" data-mark={active.includes(now.id) ? "add" : "del"} dangerouslySetInnerHTML={{ __html: l }} />)}</code></pre>
      </figure>
    </section>
  );
}
/** The switches beside the picture need it where it is */
const STAYS = { scene: { full: false, float: false } };
function Shown({ kit, active }: { kit: Model; active: string[] }) {
  const lang = useLang();
  const own = use(docOf(kit.block, lang));
  use(needs(kit));
  const doc = useMemo(() => {
    const id = `kit-${kit.block}`;
    const words = wordsIn(lang) ?? {};
    const said = (x: unknown) => translate(x as StemDoc, words);
    return kit.extras.filter((e) => active.includes(e.id)).reduce((d, e) => merge(d, said(e.patch)), merge({ ...own, id }, said(kit.base))) as StemDoc;
  }, [own, kit, active, lang]);
  return <div className="kit-show"><StemBlock doc={doc} ui={STAYS} /><Run id={doc.id} /></div>;
}
/** Starts the model when it comes into sight, and loads the others, so that a press on their button shows them at once. */
function Run({ id }: { id: string }) {
  const stem = useStem(id);
  const lang = useLang();
  const seen = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!stem) return;
    const sight = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      sight.disconnect();
      if (!stem.calm) stem.play();
      // One that fails here is told when somebody chooses it: the old model stays
      for (const k of KITS) loaded(k, lang).catch(() => {});
    });
    sight.observe(seen.current!);
    return () => sight.disconnect();
  }, [stem, lang]);
  return <span ref={seen} aria-hidden="true" />;
}
