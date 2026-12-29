import { StemControls, StemPlayer, StemPlots, StemStage } from "@sulur/stemblocks-react";
import { Suspense, useState, type CSSProperties } from "react";
import { Copy } from "@sulur/stemblocks-studio/ui/copy";
import { Agent } from "../home/agent.tsx";
import { Kit } from "../home/kit.tsx";
import { Starter } from "../home/starter.tsx";
import { word } from "../i18n/word.ts";
import { GitHub } from "../ui/icons.tsx";
import { Link } from "../ui/link.tsx";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { ON_NPM, REPO } from "../site.ts";
import { Facts, Live, Tour } from "./parts.tsx";

const SKINS: { name: string; colours: Record<string, string>; scheme?: "light" | "dark" }[] = [
  { name: word("Ours"), colours: {} },
  { name: word("Night"), scheme: "dark", colours: { "--background": "#111418", "--foreground": "#eef1f4", "--muted": "#23282e", "--muted-foreground": "#aab2bb", "--border": "#38404a", "--primary": "#7cc4ff", "--primary-foreground": "#08131d" } },
  { name: word("Paper"), scheme: "light", colours: { "--background": "#fbf7ec", "--foreground": "#2a2418", "--muted": "#ede5d0", "--muted-foreground": "#665b45", "--border": "#d6cab0", "--primary": "#2f5d3a", "--primary-foreground": "#ffffff" } },
];
const ONLY = { damping: ["c"], curve: ["motion"] };
function Skin() {
  const say = useSay();
  const [at, setAt] = useState(0);
  const s = SKINS[at];
  return (
    <>
      <div className="lead">
        <h3>{say("It looks like your site")}</h3>
        <p>{say("The interface takes its colours from the names shadcn/ui uses. Use the whole block, or place the scene, the player and the sliders yourself.")}</p>
        <div className="row" role="group" aria-label={say("Colours")}>{SKINS.map((x, i) => <button key={x.name} type="button" className="button" aria-pressed={i === at} onClick={() => setAt(i)}>{say(x.name)}</button>)}</div>
      </div>
      <div className="skin" data-own={s.scheme} style={{ ...s.colours, colorScheme: s.scheme } as CSSProperties}>
        <Live key={at} id="front-car" className="duo" ratio={1.6} scene={<><StemStage /><StemPlayer /></>}>{(stem) => <figure data-slot="stem" className="side">{stem && <><StemPlots only={ONLY.curve} /><StemControls only={ONLY.damping} /></>}</figure>}</Live>
      </div>
    </>
  );
}
const TERM = `$ pnpm stem check blocks/json/coupled-carts.json
ok   blocks/json/coupled-carts.json, 6 laws tested over 27 settings

$ pnpm stem render my-block.json --beats -o out.png
$ pnpm stem compute my-block.json "m*v^2/2" --t 1.2
$ pnpm stem data "g, R, k_B"`;
const Term = () => {
  const say = useSay();
  return (
  <div className="duo">
    <div className="words"><h3>{say("Test a model like you test code")}</h3><p>{say("The command line checks names, units, laws and the layout without a browser, so it runs in CI. It draws pictures too.")}</p></div>
    <pre tabIndex={0} role="group" aria-label={say("Commands")}><code>{TERM}</code></pre>
  </div>
  );
};
const INDEX: [string, string, string][] = [
  [word("Your first block"), word("Install it, show a model, change it"), "/docs/first-block"],
  [word("Elements"), word("Every part a scene can have, with its fields and a live example"), "/elements"],
  [word("Agent skill and MCP"), word("Let an assistant write, check and draw a block"), "/skills"],
  [word("React and core API"), word("All components, and the scene without React"), "/docs/reference/react"],
  [word("Document format"), word("Every field, with its JSON schema"), "/docs/reference/document"],
  [word("Changelog"), word("What changed, month by month"), "/changelog"],
];
const COMMAND = ON_NPM ? "pnpm add @sulur/stemblocks-react" : `git clone ${REPO}`;
export default function Build() {
  const say = useSay();
  return (
    <>
      <Suspense><Starter /></Suspense>
      <Tour id="ways" title={say("What else it can do")} items={[
        { id: "agent", name: say("AI tutor"), show: Agent },
        { id: "kit", name: say("Controls"), show: Kit },
        { id: "skin", name: say("Your colours"), show: Skin },
        { id: "term", name: say("Command line"), show: Term },
      ]} />
      <Facts title={say("What you do not have to write")} rows={[
        [say("The solver"), say("Adaptive, order 5(4), with events such as an impact.")],
        [say("Units"), say("Each formula is checked for its units before it runs.")],
        [say("The 2D view"), say("Each element has a second look, as a drawing. A spring is a zigzag there.")],
        [say("The first picture"), say("A server sends the scene as SVG, before any script runs.")],
        [say("Keyboard and speech"), say("Buttons, sliders and options work without a mouse, and a screen reader hears the values.")],
        [say("Safety"), say("A document holds no code, so you can open one from a stranger or a model.")],
      ]} />
      <section className="sec" aria-labelledby="docs"><h2 id="docs">{say("Everything else is in the docs")}</h2><div className="ways-in">{INDEX.map(([name, about, to]) => <Link key={to} to={to} viewTransition><strong>{say(name)}</strong><span>{say(about)}</span></Link>)}</div></section>
      <section className="sec end" aria-labelledby="start">
        <h2 id="start">{ON_NPM ? say("Add it to your app") : say("Version 0.1, not on npm yet")}</h2>
        {!ON_NPM && <p>{say("Use it from the repository today. The document format can still change.")}</p>}
        <div className="command"><code tabIndex={0} role="group" aria-label={say("Command")}>{COMMAND}</code><Copy text={COMMAND} label={say("Copy the command")} /></div>
        <div className="row"><Link className="button main" to="/docs" viewTransition>{say("Read the docs")}</Link><a className="button" href={REPO}><GitHub />{say("View on GitHub")}</a></div>
      </section>
    </>
  );
}
