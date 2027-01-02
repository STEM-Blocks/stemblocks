/**
 * The plan of a block, before any of it is written: who reads it, which ideas they take home, and what they must SEE for
 * each. It is checked for what is missing, answered with what it needs, and turned into a skeleton that holds nothing but itself.
 */
import type { StemDoc } from "@sulur/stemblocks";
import { nearest } from "@sulur/stemblocks/internal";
import { NODE_TYPES } from "@sulur/stemblocks/node";
import * as z from "zod/v4";
import { PIECES } from "./pieces.ts";

const line = (most = 400) => z.string().max(most);
const number = z.number().finite();
export const planFields = {
  title: line(200).describe('The mechanism, as in "How a capacitor charges"'),
  reader: line().describe("Age or year, what they know already, and which words or symbols they do not know"),
  wrong: line().describe("What these readers get wrong today. The question of the story comes from it"),
  controls: z.array(z.strictObject({
    name: z.string().max(40), label: line(80), value: number, min: number.optional(), max: number.optional(), step: number.optional(), unit: z.string().max(30).optional(),
    options: z.array(z.strictObject({ value: number, label: line(80) })).max(12).optional(),
  })).max(12).describe("What the reader can change: names, ranges and start values exactly as the task gives them"),
  parts: z.array(z.strictObject({ name: z.string().max(40).describe("Its id in the scene"), type: z.string().max(40).describe('A node type, such as "box", "arrow", "surface". stem_guide without topics lists all'), is: line(200).describe("What it is for the reader") })).max(24).describe("What is drawn: every object that the task names, and the marks that an idea needs"),
  ideas: z.array(z.strictObject({
    id: z.string().max(40), idea: line().describe("One sentence that the reader can say afterwards"), because: line().describe("What acts on what, and why that gives the result"),
    part: z.string().max(40).describe("The name of the part in which it is SEEN"), does: line(200).describe("What that part does on the screen, with a verb"),
    from: line(200).describe("How it looks at first, or in the case it is compared with"), to: line(200).describe("How it looks at the end"),
  })).max(6).describe("Two to four. Each becomes one step of the story"),
  asks: z.array(z.strictObject({ ask: line(200), by: z.string().max(60).describe("The name of the part, control or idea that answers it") })).max(40).describe("Every single thing that the task asks for, one entry each"),
};
export type Plan = z.infer<z.ZodObject<typeof planFields>>;
export const FIELDS = Object.keys(planFields) as (keyof Plan)[];

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** "turning", "turned" and "turns" are one word here */
const stem = (w: string) => w.replace(/(?:ing|ed|es|s)$/, "").replace(/e$/, "");
const same = (a: string, b: string) => words(a).join(" ") === words(b).join(" ");

/** What a plan lacks. Each line says what to send. */
export function planGaps(p: Plan): string[] {
  const out: string[] = [];
  const parts = p.parts.map((x) => x.name), controls = p.controls.map((c) => c.name), ideas = p.ideas.map((i) => i.id);
  if (/\?\s*$/.test(p.title)) out.push("title: name the mechanism. It is not a question");
  if (words(p.reader).length < 3) out.push("reader: say the age or year, and what they know");
  if (words(p.wrong).length < 4) out.push("wrong: say in one sentence what these readers believe that is not so");
  if (p.ideas.length < 2) out.push("ideas: a lesson needs two to four");
  for (const [what, list] of [["parts", parts], ["controls", controls], ["ideas", ideas]] as const) {
    const twice = list.find((x, i) => list.indexOf(x) !== i);
    if (twice !== undefined) out.push(`${what}: "${twice}" is there twice`);
    const odd = list.find((x) => !(what === "controls" ? /^[A-Za-z_]\w*$/ : /^[A-Za-z][\w-]*$/).test(x) || (what === "controls" && x === "t"));
    if (odd !== undefined) out.push(`${what}: "${odd}" cannot be a name. Use letters and digits${what === "controls" ? ", and not t, which is the time" : ""}`);
  }
  for (const x of p.parts) if (!NODE_TYPES.includes(x.type)) {
    const close = nearest(x.type, NODE_TYPES);
    out.push(`parts.${x.name}: there is no node type "${x.type}"${close ? `. Close to it: ${close}` : ". stem_guide without topics lists all"}`);
  }
  for (const c of p.controls) {
    if (c.options) { if (!c.options.some((o) => o.value === c.value)) out.push(`controls.${c.name}: it starts at ${c.value}, which is none of its options`); }
    else if (c.min === undefined || c.max === undefined || !(c.min < c.max)) out.push(`controls.${c.name}: give min and max`);
    else if (c.value < c.min || c.value > c.max) out.push(`controls.${c.name}: it starts at ${c.value}, outside ${c.min} to ${c.max}`);
  }
  for (const i of p.ideas) {
    if (!parts.includes(i.part)) out.push(`ideas.${i.id}: nothing shows it. There is no part "${i.part}"${parts.length ? ` (parts: ${parts.join(", ")})` : ""}. Name one, or add it to parts`);
    if (same(i.from, i.to) || !words(i.from).length || !words(i.to).length) out.push(`ideas.${i.id}: "from" and "to" are the same, so there is nothing to see. Say what changes, or from which other case it differs`);
    if (/^(?:is |are )?(?:shown|visible|drawn|displayed|there|labell?ed)\b/i.test(i.does.trim()) || !words(i.does).length) out.push(`ideas.${i.id}: "${i.does}" is nothing that a part does. Say how it moves, grows, turns, splits or changes colour`);
    if (words(i.because).length < 6 || same(i.because, i.idea)) out.push(`ideas.${i.id}: "because" gives no reason yet. Say what acts on what, and why that leads to the result`);
  }
  if (!p.asks.length) out.push("asks: list every single thing that the task asks for, and the part, control or idea that answers it");
  const all = [...parts, ...controls, ...ideas];
  for (const a of p.asks) if (!all.includes(a.by)) out.push(`asks: nothing answers "${a.ask}", because there is no part, control or idea "${a.by}". Add one, or name another`);
  return out;
}

const KEYS = new Map(Object.entries(PIECES).map(([id, p]) => [id, new Set(words(p.words).map(stem))]));
/** The pieces whose words a plan uses most. A word that stands for one piece only says more than one that stands for five. */
export function piecesFor(p: Pick<Plan, "title" | "parts" | "ideas" | "asks">, most = 3): string[] {
  const said = new Set(words([p.title, ...p.parts.map((x) => `${x.name} ${x.is}`), ...p.ideas.flatMap((i) => [i.idea, i.because, i.does, i.from, i.to]), ...p.asks.map((a) => a.ask)].join(" ")).map(stem));
  const weight = (w: string) => 1 / [...KEYS.values()].filter((k) => k.has(w)).length;
  const fit = [...KEYS].map(([id, k]) => ({ id, n: [...said].reduce((n, w) => n + (k.has(w) ? weight(w) : 0), 0) }))
    .sort((a, b) => b.n - a.n);
  return fit.filter((x) => x.n >= 2 && x.n >= fit[0].n * 0.5).slice(0, most).map((x) => x.id);
}

/** Words of a plan in a text of the document: no live values and no links, which would point at nothing yet. */
const plain = (s: string) => s.replace(/[{}[\]$]/g, "").trim();
const end = (s: string) => plain(s).replace(/[.!]+$/, "");
const TODO = "TODO:";

/** The plan as a document. Everything in it comes from the plan, and what is still to be written says so. */
export function skeleton(p: Plan, id?: string): StemDoc {
  const first = p.controls[0];
  // The other end of the first control, as the case to compare with
  const other = first && (first.options ? first.options.find((o) => o.value !== first.value)?.value : first.value !== first.max ? first.max : first.min);
  const beats = p.ideas.map((i, n) => ({
    id: i.id, title: end(i.idea),
    say: `${TODO} show how the ${plain(i.part)} ${end(i.does)}, from ${end(i.from)} to ${end(i.to)}. Then the reason: ${end(i.because)}.`,
    ...(n === 0 && { ask: { question: `${TODO} a question that tests this belief: ${end(p.wrong)}.`, options: [{ text: `${TODO} the belief`, reply: `${TODO} why it is not so` }, { text: `${TODO} the right answer`, right: true, reply: `${TODO} why it is so` }] } }),
    ...(n > 0 && n === p.ideas.length - 1 && first && other !== undefined && { set: { [first.name]: other }, pin: { set: { [first.name]: first.value }, label: `${TODO} name of this case` } }),
  }));
  return {
    stem: 1,
    id: id ?? (words(p.title).join("-").replace(/[^a-z0-9-]/g, "").slice(0, 48).replace(/^-+|-+$/g, "") || "block"),
    title: plain(p.title),
    about: `${TODO} two sentences for this reader (${end(p.reader)}): what it is, and what to try first. Not the answer.`,
    params: Object.fromEntries(p.controls.map(({ name, ...c }) => [name, { ...c, label: plain(c.label) }])),
    nodes: {},
    learn: p.ideas.map((i) => ({ idea: plain(i.idea), because: plain(i.because), beat: i.id })),
    story: [
      { id: "look", title: `${TODO} the scene in a few words`, say: `${TODO} name the ${plain(p.parts[0]?.name ?? "main part")} and say what to watch. No result yet.` },
      ...beats,
      { id: "rule", title: `${TODO} the rule in a few words`, say: `${TODO} the rule, each symbol in it in words, and one thing to find out with a control.` },
    ],
  } as unknown as StemDoc;
}

/** Where a document still says what is to be written. */
export function unwritten(v: unknown, path = ""): { path: string; what: string }[] {
  if (typeof v === "string") return v.startsWith(TODO) ? [{ path, what: v.slice(TODO.length).trim() }] : [];
  if (typeof v !== "object" || !v) return [];
  return Object.entries(v).flatMap(([k, x]) => unwritten(x, `${path}${path && "."}${(x as { id?: string } | null)?.id && Array.isArray(v) ? (x as { id: string }).id : k}`));
}

/** The next stage of a document that began as a skeleton. One step, and what to look at after it. */
export function stage(doc: StemDoc): string | undefined {
  const open = unwritten(doc);
  if (!open.length) return undefined;
  const beats = (doc.story ?? []).filter((b) => b.id !== "look" && b.id !== "rule" && typeof b.say === "string" && b.say.startsWith(TODO));
  const say = (b: { id: string; say: unknown }) => `"${b.id}": ${String(b.say).slice(TODO.length).trim()}`;
  if (!Object.keys(doc.nodes ?? {}).length) return doc.checks?.length
    ? `NEXT, the scene: one stem_patch with only the nodes of the first idea, and "render" in the same call. ${beats[0] ? say(beats[0]) : ""}`.trim()
    : "NEXT, the model: one stem_patch with vars, states, time and two or more checks that would fail if the science were wrong. No nodes yet";
  if (beats.length) return `NEXT, one idea at a time: one stem_patch with the nodes that it needs and the words of its beat, and "render": {"beat": "${beats[0].id}"}. Is it SEEN in the picture, without the words? ${say(beats[0])}${beats.length > 1 ? ` (${beats.length - 1} more after it)` : ""}`;
  return `NEXT, the words that are still missing, in one stem_patch with "render": {"beats": true}: ${open.map((o) => `${o.path} (${o.what})`).join("; ")}`;
}

/** Warnings that come too early: about what the document itself still marks as not written. Errors always stay. */
export function early(doc: StemDoc, i: { level: string; path: string }): boolean {
  if (i.level === "error" || !unwritten(doc).length) return false;
  if (!Object.keys(doc.nodes ?? {}).length) return /^(?:nodes|story|learn|params|view|checks)\b/.test(i.path);
  const at = /^(story|learn)\.(\d+)/.exec(i.path);
  if (!at) return false;
  const k = +at[2], beat = at[1] === "story" ? doc.story?.[k] : doc.story?.find((b) => b.id === doc.learn?.[k]?.beat);
  return unwritten(beat).length > 0;
}
