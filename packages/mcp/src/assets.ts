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
const tokens = (s: string) => new Set(fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1));
const hasWord = (text: string, words: ReadonlySet<string>, w: string) => words.has(w) || (w.length >= 4 && text.includes(w));
/** Blocks with the words of a question, the best first. Whole-word matches count most, and short words never match inside unrelated words. */
export function search(query: string, head = false): readonly Sample[] {
  const words = fold(query).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).slice(0, 20);
  if (!words.length) return samples();
  return rank(words, head).map((x) => x.s);
}
function rank(words: readonly string[], head: boolean): { s: Sample; score: number; hits: number }[] {
  return samples()
    .map((s) => {
      const topText = fold([s.id, s.title, ...s.topics].join(" "));
      const restText = fold(`${s.about} ${Object.keys(s.doc).join(" ")} ${Object.values(s.doc.nodes).map((n) => n.type).join(" ")}`);
      const [topWords, restWords] = [tokens(topText), tokens(restText)];
      const score = words.reduce((n, w) => n + (topWords.has(w) ? 4 : hasWord(topText, topWords, w) ? 3 : !head && restWords.has(w) ? 2 : !head && hasWord(restText, restWords, w) ? 1 : 0), 0);
      return { s, score, hits: words.filter((w) => topWords.has(w)).length };
    })
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
}
/** Words that every title has */
const COMMON = new Set("how why what when the and its into from with that this for are does one two can more than out not has your you turns makes gets goes each other between through over under behind".split(" "));
/** The finished block that is about the same thing as a title, if there is one: two words of its own title or topics must fit. */
export const closest = (title: string): Sample | undefined => rank(fold(title).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !COMMON.has(w)), true).find((x) => x.hits >= 2)?.s;

/** The skill speaks of the command line of the repository. This says which tool does the same. */
const HERE = `> You are using StemBlocks through its MCP server. Use the MCP tools instead of \`pnpm stem\`:
> \`format\`/\`guides/<x>.md\` -> \`stem_guide\`; \`read\` -> \`stem_read\`; \`check\`/\`prove\` -> \`stem_check\`; \`render\` -> \`stem_render\`; \`compute\` -> \`stem_compute\`; \`describe\` -> \`stem_describe\`; \`data\` -> \`stem_data\`; \`blocks/json/<id>\` -> \`stem_blocks\`; \`patch\` -> \`stem_patch\`; the plan -> \`stem_plan\`, then \`stem_scaffold\`.

`;
let text: string | undefined;
export const skill = (): string => (text ??= readFileSync(new URL("SKILL.md", skillFolder), "utf8").replace(/^---\n[\s\S]*?\n---\n+/, (head) => `${head}${HERE}`));

let names: string[] | undefined;
export const guides = (): readonly string[] => (names ??= readdirSync(guideFolder).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort());
/** One guide of the skill, such as "optics" or "the-story". */
export const guide = (topic: string): string | undefined => (guides().includes(topic) ? readFileSync(new URL(`${topic}.md`, guideFolder), "utf8").trim() : undefined);
