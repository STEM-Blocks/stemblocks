import "../styles/docs.css";
import "../styles/pages.css";
import skill from "virtual:skill";
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { lazy, Suspense } from "react";
import type { MetaArgs } from "react-router";
import { word } from "../i18n/word.ts";
import { Link } from "../ui/link.tsx";
import { Said, useSay } from "@sulur/stemblocks-studio/ui/words";
import { full, head, ON_NPM, REPO } from "../site.ts";
import { Copy } from "@sulur/stemblocks-studio/ui/copy";
import { CodeBlock, snippet } from "../ui/code.tsx";

const SkillDemo = lazy(() => import("../ui/skill-demo.tsx").then((m) => ({ default: m.SkillDemo })));

export const meta = (at: MetaArgs) => head(at, "Agent skill for physics simulations", "Teach Claude Code, Codex, Cursor and other coding agents to write physics models that are right, and to look at them before they say so.");

const TOOL = snippet("sh", `npx skills add sulurdotdev/stemblocks`);
const PLUGINS = [
  { name: "Claude Code", code: snippet("sh", `claude plugin marketplace add sulurdotdev/stemblocks
claude plugin install stemblocks@stemblocks`) },
  { name: "Codex", code: snippet("sh", `codex plugin marketplace add sulurdotdev/stemblocks
codex plugin add stemblocks@stemblocks`) },
];
const AGENTS = [
  { name: "Claude Code", folder: ".claude/skills", call: word("Call it with <c>/stemblocks</c>, or describe the task and let Claude find it."), code: snippet("sh", `git clone https://github.com/sulurdotdev/stemblocks
mkdir -p .claude/skills
cp -r stemblocks/skills/stemblocks .claude/skills/`) },
  { name: "Codex", folder: ".agents/skills", call: word("Call it with <c>$stemblocks</c>, or describe the task."), code: snippet("sh", `git clone https://github.com/sulurdotdev/stemblocks
mkdir -p .agents/skills
cp -r stemblocks/skills/stemblocks .agents/skills/`) },
  { name: "Cursor", folder: ".cursor/skills", call: word("Call it with <c>/stemblocks</c> in the chat, or describe the task."), code: snippet("sh", `git clone https://github.com/sulurdotdev/stemblocks
mkdir -p .cursor/skills
cp -r stemblocks/skills/stemblocks .cursor/skills/`) },
  { name: word("Others"), folder: "", call: word("Any agent that reads files can use it. The whole skill is also one Markdown file, so a link in your instructions is enough."), code: snippet("md", `Before you write or edit a StemBlocks document, read
${full("/skill.md")}`) },
];
/** What the skill makes an agent do. Each has its reason, since an agent without it does the opposite. */
const TEACHES = [
  [word("Start from the wrong idea"), word("First it writes down what the student gets wrong today. The block then shows that, and not only the topic.")],
  [word("Physics before pictures"), word("It writes the model and its laws, and runs the check until they hold. Only then does it draw.")],
  [word("Look at the result"), word("It renders every view and every step of the story, and reads the pictures. A block can pass the check and still be hard to see.")],
  [word("Ask before it shows"), word("The story lets the student predict, then runs the model. Each answer explains why somebody would choose it.")],
  [word("Change only what changes"), word("It sends an edit of a few lines, not the whole document again.")],
  [word("Take numbers from the model"), word("It calculates with the equations of the block. It does not guess.")],
];
export default function Skills() {
  const say = useSay();
  const lines = skill.trim().split("\n");
  return (
    <main id="main" className="page skills" tabIndex={-1}>
      <div className="skills-hero">
        <div className="page-head">
          <h1>{say("Agent skill")}</h1>
          <p>{say("Agents write JSON well. They are less good at physics that holds and pictures that can be read. This skill teaches them how to work: {n} lines that they read when they need them.", { n: lines.length })}</p>
        </div>
        <Suspense fallback={<div className="skill-demo skill-demo-wait" />}><SkillDemo /></Suspense>
      </div>
      <section className="pair skills-install" aria-labelledby="get">
        <div>
          <h2 id="get">{say("Install it")}</h2>
        </div>
        <div className="stack">
          <p>{say("For Claude Code and Codex, the plugin installs from GitHub and brings the skill together with the tools that check and draw. You need Node 22.18 or later, with no clone and no npm:")}</p>
          <Tabs defaultValue="Claude Code" className="tab-group">
            <TabsList className="tabs" aria-label={say("Your agent")}>{PLUGINS.map((p) => <TabsTab key={p.name} value={p.name}>{p.name}</TabsTab>)}<TabsIndicator /></TabsList>
            <div className="way">{PLUGINS.map((p) => <TabsPanel key={p.name} value={p.name} keepMounted><CodeBlock file={say("Terminal")} code={p.code} /></TabsPanel>)}</div>
          </Tabs>
          <p>{say("Then start the assistant in the folder where you want to save your blocks, and ask for one.")}</p>
          <p><Said of="For the skill alone, the <a>skills</a> tool finds your agent and puts the files in the right folder:" with={{ a: (t) => <a href="https://github.com/vercel-labs/skills">{t}</a> }} /></p>
          <CodeBlock code={TOOL} />
          <p>{say("Or copy it yourself, in the folder of your project:")}</p>
          <Tabs defaultValue="Claude Code" className="tab-group">
            <TabsList className="tabs" aria-label={say("Your agent")}>{AGENTS.map((a) => <TabsTab key={a.name} value={a.name}>{say(a.name)}</TabsTab>)}<TabsIndicator /></TabsList>
            <div className="way">{AGENTS.map((a) => <TabsPanel key={a.name} value={a.name} keepMounted><CodeBlock file={a.folder ? say("Terminal") : "AGENTS.md"} code={a.code} wrap={!a.folder} /><p><Said of={a.call} with={{ c: (t) => <code>{t}</code> }} /></p></TabsPanel>)}</div>
          </Tabs>
          {!ON_NPM && <p className="soon">{say("Without the plugin, the skill checks and draws with the command line, which is not on npm yet. Until then, tell the agent where your clone of the repository is.")} <Link to="/docs/agents/skills" viewTransition>{say("How to do that")}</Link></p>}
        </div>
      </section>
      <section className="pair" aria-labelledby="teaches">
        <h2 id="teaches">{say("What it teaches")}</h2>
        <dl className="teaches">{TEACHES.map(([a, b]) => <div key={a}><dt>{say(a)}</dt><dd>{say(b)}</dd></div>)}</dl>
      </section>
      <section className="source" aria-labelledby="text">
        <div>
          <h2 id="text">{say("The text itself")}</h2>
          <p>{say("Read it before you install it. It is instructions only, without scripts.")}</p>
          <p><a href={`${REPO}/blob/main/skills/stemblocks/SKILL.md`}>{say("Read it on GitHub")}</a></p>
          <p className="off"><Copy text={skill}>{say("Copy the skill")}</Copy></p>
        </div>
        <CodeBlock file="SKILL.md" lang="md" code={skill.trim()} lines={36} wrap />
      </section>
      <p className="after"><Said of="An assistant on your own page needs no skill. It gets <a>four tools</a>. Without a terminal, use the <b>MCP server</b>." with={{ a: (t) => <Link to="/docs/agents/page-tools" viewTransition>{t}</Link>, b: (t) => <Link to="/docs/agents/mcp" viewTransition>{t}</Link> }} /></p>
    </main>
  );
}
