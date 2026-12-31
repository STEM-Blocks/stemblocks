/** The skill and the blocks. The packed package has them in dist, and a clone has them in their places. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { pick, Stem, type StemDoc } from "@sulur/stemblocks";

const packed = new URL("./blocks/", import.meta.url);
const folder = existsSync(packed) ? packed : new URL("../../../blocks/json/", import.meta.url);
const skillFolder = existsSync(packed) ? new URL("./", import.meta.url) : new URL("../../../skills/stemblocks/", import.meta.url);
const guideFolder = new URL("guides/", skillFolder);

export type Sample = { id: string; title: string; about: string; topics: string[]; text: string; doc: StemDoc };
let all: Sample[] | undefined;
export const samples = (): readonly Sample[] => (all ??= readdirSync(folder).filter((f) => f.endsWith(".json")).sort().map((f) => {
  const text = readFileSync(new URL(f, folder), "utf8");
  const doc = JSON.parse(text) as StemDoc;
  const about = pick(doc.about, "en");
  return { id: doc.id, title: pick(doc.title, "en"), about: about.includes("{") ? new Stem(doc, { calm: true }).about : about, topics: doc.topics ?? [], text, doc };
}));

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Blocks with the words of a question, the best first. A word in the title or the topics counts most, and with `head` only those count. */
export function search(query: string, head = false): readonly Sample[] {
  const words = fold(query).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).slice(0, 20);
  if (!words.length) return samples();
  return samples()
    .map((s) => {
      const [top, rest] = [fold([s.id, s.title, ...s.topics].join(" ")), fold(`${s.about} ${Object.keys(s.doc).join(" ")} ${Object.values(s.doc.nodes).map((n) => n.type).join(" ")}`)];
      return { s, score: words.reduce((n, w) => n + (top.includes(w) ? 3 : !head && rest.includes(w) ? 1 : 0), 0) };
    })
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.s);
}

/** The skill speaks of the command line of the repository. This says which tool does the same. */
const HERE = `> You are using StemBlocks through its MCP server. Where this text says \`pnpm stem <command>\`, use the tool instead. No repository is needed.
>
> | In the text | Here |
> | --- | --- |
> | \`format\`, \`format nodes box\` | \`stem_guide\`, \`stem_guide\` with \`topics: ["nodes", "box"]\` |
> | \`guides/optics.md\` | \`stem_guide\` with \`topics: ["optics"]\` |
> | \`read file.json params nodes\` | \`stem_read\` with \`path\` and \`only: ["params", "nodes"]\`. For a bundled block give \`block\` |
> | \`check file.json\` | \`stem_check\` |
> | \`prove file.json\` | \`stem_check\` does it by itself for a few seconds. \`prove: true\` tries every formula |
> | \`render file.json --t 1.2 --beats --marks\` | \`stem_render\` with \`t\`, \`beats\`, \`marks\` and so on |
> | \`compute file.json "x" --over k:1:5:8\` | \`stem_compute\` with \`exprs\` and \`over\` |
> | \`describe file.json\` | \`stem_describe\` |
> | \`data copper conductivity\` | \`stem_data\` with \`query\` |
> | a file in \`blocks/json\` | \`stem_blocks\` with its \`id\` |
> | \`patch file.json edit.json --write\` | \`stem_patch\` with \`patch\` and \`save_to\` |
>
> \`stem_control\` exists only on a web page with a block. DESIGN.md is in the repository.

`;
let text: string | undefined;
export const skill = (): string => (text ??= readFileSync(new URL("SKILL.md", skillFolder), "utf8").replace(/^---\n[\s\S]*?\n---\n+/, (head) => `${head}${HERE}`));

let names: string[] | undefined;
export const guides = (): readonly string[] => (names ??= readdirSync(guideFolder).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort());
/** One guide of the skill, such as "optics" or "the-story". */
export const guide = (topic: string): string | undefined => (guides().includes(topic) ? readFileSync(new URL(`${topic}.md`, guideFolder), "utf8").trim() : undefined);
