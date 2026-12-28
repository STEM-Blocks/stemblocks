import { StemControls, StemPlayer, StemPlots, StemStage } from "@stemblocks/react";
import { Suspense, useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { Copy } from "@stemblocks/studio/ui/copy";
import { Agent } from "../home/agent.tsx";
import { Kit } from "../home/kit.tsx";
import { Starter } from "../home/starter.tsx";
import { GitHub } from "../ui/icons.tsx";
import { ON_NPM, REPO } from "../site.ts";
import { Facts, Live } from "./parts.tsx";

const SKINS: { name: string; colours: Record<string, string>; scheme?: "light" | "dark" }[] = [
  { name: "Ours", colours: {} },
  { name: "Night", scheme: "dark", colours: { "--background": "#111418", "--foreground": "#eef1f4", "--muted": "#23282e", "--muted-foreground": "#aab2bb", "--border": "#38404a", "--primary": "#7cc4ff", "--primary-foreground": "#08131d" } },
  { name: "Paper", scheme: "light", colours: { "--background": "#fbf7ec", "--foreground": "#2a2418", "--muted": "#ede5d0", "--muted-foreground": "#665b45", "--border": "#d6cab0", "--primary": "#2f5d3a", "--primary-foreground": "#ffffff" } },
];
const ONLY = { damping: ["c"], curve: ["motion"] };
function Skin() {
  const [at, setAt] = useState(0);
  const s = SKINS[at];
  return (
    <section className="sec" aria-labelledby="skin">
      <div className="sec-head">
        <h2 id="skin">It looks like your site</h2>
        <p>The interface takes its colours from the names shadcn/ui uses. Use the whole block, or place the scene, the player and the sliders yourself.</p>
        <div className="row" role="group" aria-label="Colours">{SKINS.map((x, i) => <button key={x.name} type="button" className="button" aria-pressed={i === at} onClick={() => setAt(i)}>{x.name}</button>)}</div>
      </div>
      <div className="skin" data-own={s.scheme} style={{ ...s.colours, colorScheme: s.scheme } as CSSProperties}>
        <Live key={at} id="front-car" className="duo" ratio={1.6} scene={<><StemStage /><StemPlayer /></>}>{(stem) => <figure data-slot="stem" className="side">{stem && <><StemPlots only={ONLY.curve} /><StemControls only={ONLY.damping} /></>}</figure>}</Live>
      </div>
    </section>
  );
}
const TERM = `$ pnpm stem check blocks/json/coupled-carts.json
ok   blocks/json/coupled-carts.json, 6 laws tested over 27 settings

$ pnpm stem render my-block.json --beats -o out.png
$ pnpm stem compute my-block.json "m*v^2/2" --t 1.2
$ pnpm stem data "g, R, k_B"`;
const Term = () => (
  <section className="sec duo" aria-labelledby="term">
    <div className="words"><h2 id="term">Test a model like you test code</h2><p>The command line checks names, units, laws and the layout without a browser, so it runs in CI. It draws pictures too.</p></div>
    <pre tabIndex={0} role="group" aria-label="Commands"><code>{TERM}</code></pre>
  </section>
);
const INDEX: [string, string, string][] = [
  ["Your first block", "Install it, show a model, change it", "/docs/first-block"],
  ["Elements", "Every part a scene can have, with its fields and a live example", "/elements"],
  ["Agent skill and MCP", "Let an assistant write, check and draw a block", "/skills"],
  ["React and core API", "All components, and the scene without React", "/docs/reference/react"],
  ["Document format", "Every field, with its JSON schema", "/docs/reference/document"],
  ["Changelog", "What changed in each version", "/changelog"],
];
const COMMAND = ON_NPM ? "pnpm add @stemblocks/react" : `git clone ${REPO}`;
export default function Build() {
  return (
    <>
      <Suspense><Starter /></Suspense>
      <Suspense><Agent /></Suspense>
      <Suspense><Kit /></Suspense>
      <Skin />
      <Term />
      <Facts title="What you do not have to write" rows={[
        ["The solver", "Adaptive, order 5(4), with events such as an impact."],
        ["Units", "Each formula is checked for its units before it runs."],
        ["The 2D view", "Each element has a second look, as a drawing. A spring is a zigzag there."],
        ["The first picture", "A server sends the scene as SVG, before any script runs."],
        ["Keyboard and speech", "Buttons, sliders and options work without a mouse, and a screen reader hears the values."],
        ["Safety", "A document holds no code, so you can open one from a stranger or a model."],
      ]} />
      <section className="sec" aria-labelledby="docs"><h2 id="docs">Everything else is in the docs</h2><div className="ways-in">{INDEX.map(([name, say, to]) => <Link key={to} to={to} viewTransition><strong>{name}</strong><span>{say}</span></Link>)}</div></section>
      <section className="sec end" aria-labelledby="start">
        <h2 id="start">{ON_NPM ? "Add it to your app" : "Version 0.1, not on npm yet"}</h2>
        {!ON_NPM && <p>Use it from the repository today. The document format can still change.</p>}
        <div className="command"><code tabIndex={0} role="group" aria-label="Command">{COMMAND}</code><Copy text={COMMAND} label="Copy the command" /></div>
        <div className="row"><Link className="button main" to="/docs" viewTransition>Read the docs</Link><a className="button" href={REPO}><GitHub />View on GitHub</a></div>
      </section>
    </>
  );
}
