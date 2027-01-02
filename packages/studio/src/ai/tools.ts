/** What the assistant can do in the Studio. It works on the same document as the person. */
import { applyPatch, formatOf, moreErrors, noFormat, partOf, print, proofInWords, SECTIONS, tooLarge, type Issue, type Patch, type Proof, type StemDoc } from "../model/core.ts";
import { isObj } from "../model/paths.ts";
import { contents, guideFor, topicOf, type Guide } from "./guides.ts";
import type { Tool } from "./loop.ts";
import type { Result, Schema } from "./types.ts";

export type Law = { about: string; settings: number; worst: number };
export type Shot = { t?: number; beat?: string; view?: "2d" | "iso" | "3d"; set?: Record<string, number>; marks?: boolean; /** Several moments on one sheet */ times?: number[]; /** Every beat on one sheet */ beats?: boolean; /** Start, middle, end and the ends of the controls on one sheet */ review?: boolean };
export type Question = { exprs: string[]; set?: Record<string, number>; t?: number; over?: { name: string; from: number; to: number; steps?: number } };
export type DataAsk = { kelvin?: number; property?: string; as?: string; curve?: string };
/** The part of the Studio that the tools use. */
export type Bench = {
  /** The document, or why there is none at this moment */
  read(): { doc: StemDoc; /** The same as long as the person changes nothing */ rev: unknown; slip?: string; /** The text with its mistake */ raw?: string };
  /** Puts a document in place when it has no new errors */
  apply(doc: StemDoc, signal: AbortSignal): Promise<{ ok: boolean; issues: Issue[] }>;
  check(doc: StemDoc, signal: AbortSignal): Promise<{ ok: boolean; issues: Issue[]; laws: Law[] }>;
  /** Which formulas could be wrong without a check that fails */
  prove(doc: StemDoc, signal: AbortSignal): Promise<Proof>;
  /** Properties and constants with their sources, and conversions of units */
  data(query: string, ask: DataAsk): Promise<unknown>;
  describe(doc: StemDoc, signal: AbortSignal): Promise<string>;
  compute(doc: StemDoc, q: Question, signal: AbortSignal): Promise<{ columns: string[]; units: (string | undefined)[]; rows: number[][] }>;
  look(doc: StemDoc, shot: Shot, signal: AbortSignal): Promise<{ image: NonNullable<Result["image"]>; notes: string[] }>;
  blocks: { id: string; title: string }[];
  block(id: string): Promise<StemDoc>;
  guides: readonly Guide[];
  /** What the format guide has explained in this conversation. It is not said twice */
  told: Set<string>;
};
/** What is still open while the assistant works on one question. */
export type Open = {
  /** The document with the change that was refused. The next patch goes on top of it, so nothing need be sent again */
  refused: StemDoc | null;
  /** The document of the person when it was refused. With another one the draft is out of date */
  over: StemDoc | null;
  /** The state of the block that the assistant knows. It may not replace another one as a whole */
  seen?: unknown;
  /** The scene has changed since the assistant last looked at it */
  unseen: boolean;
};
export const nothingOpen = (seen?: unknown): Open => ({ refused: null, over: null, unseen: false, seen });
/** What the assistant should still do before it ends, or null. */
export const leftOver = (o: Open): string | null =>
  o.refused ? "<studio>\nNot finished: your last change was refused, so the person still sees the block without it. Fix the errors with patch_block, or drop the change with drop. If you cannot, say so plainly.\n</studio>"
  : o.unseen ? "<studio>\nNot finished: you have changed the scene and not looked at it since. Look now, at the moments that matter, in one go. Fix what a reader would stumble over. Then give your whole answer again, because this one is not shown.\n</studio>"
  : null;

const obj = (properties: Record<string, unknown>, required: string[] = []): Schema => ({ type: "object", properties, required, additionalProperties: false });
const NUMBERS = { type: "object", additionalProperties: { type: "number" } };
const line = (i: Issue) => `${i.level} at ${i.path || "the document"}: ${i.message}${i.hint ? `. ${i.hint}` : ""}`;
const lines = (all: readonly Issue[]) => all.slice(0, 40).map(line).join("\n") + (all.length > 40 ? `\nand ${all.length - 40} more` : "");
const num = (v: number) => (Number.isFinite(v) ? String(+v.toPrecision(5)) : "no value");

/** What can change the picture: all but the words about the block and its checks. */
const picture = (doc: StemDoc): string => {
  const { id: _id, title: _title, topics: _topics, checks: _checks, ...rest } = doc;
  return JSON.stringify(rest, (k, v: unknown) => (k === "about" ? undefined : v));
};
const part = (doc: StemDoc, only: unknown) => print(partOf(doc, only as string[]));
/** What an example is read for: how the model and the scene are written. The rest is asked for by name */
const LONG = ["learn", "story", "equations", "log", "ui", "topics"];
function sampleOf(doc: StemDoc): string {
  const left = LONG.filter((k) => Object.hasOwn(doc, k));
  const beats = doc.story?.map((b) => b.id).join(", ");
  return `${print(Object.fromEntries(Object.entries(doc).filter(([k]) => !left.includes(k))))}${left.length ? `Left out: ${left.join(", ")}${beats ? `. The story has the beats ${beats}` : ""}. Read them with only` : ""}`;
}
const ONLY = { type: "array", items: { type: "string" }, minItems: 1, maxItems: 24, description: 'Only these sections or entries, as in ["params", "nodes.spring"]' };
const SHOT = { t: { type: "number", description: "Time. 0 by default" }, beat: { type: "string", description: "A story beat, at its end" }, times: { type: "array", items: { type: "number" }, maxItems: 9, description: "Several moments on one sheet, such as [0, 1.5, 4]. Costs little more than one picture" }, beats: { type: "boolean", description: "Every beat of the story on one sheet, and each question before its answer" }, review: { type: "boolean", description: "Start, middle, end and the ends of the controls on one sheet. Use before finishing to catch framing and scale faults" }, view: { type: "string", enum: ["2d", "iso", "3d"] }, set: { ...NUMBERS, description: "Parameters for this picture only" }, marks: { type: "boolean", description: "Puts numbers on the parts and says which is which" } };
const LOOK = { ...obj(SHOT), description: "Draws the result in the same step, when the change is accepted. The fields are those of the tool look" };

export function tools(b: Bench, open: Open = nothingOpen()): Tool[] {
  /** A draft must not wipe out what the person has changed since it was refused. */
  const fresh = () => {
    const { doc, slip } = b.read();
    if (!open.refused || (doc === open.over && !slip)) return;
    open.refused = open.over = null;
    throw new Error("The person has changed the block since your change was refused, so that change is gone and nothing was done. Read the block again and work on top of it");
  };
  const now = (): StemDoc => {
    fresh();
    if (open.refused) return open.refused;
    const { doc, slip } = b.read();
    if (slip) throw new Error(`The person is editing the JSON, and it has a mistake at the moment: ${slip}. Tell them, or read their text with read_block and then repair it with write_block`);
    return doc;
  };
  const draw = async (shot: Shot, signal: AbortSignal) => {
    const { image, notes } = await b.look(now(), shot, signal);
    if (!open.refused) open.unseen = false;
    return { text: notes.length ? notes.join("\n") : "The picture. No words cover each other", image };
  };
  const put = async (doc: StemDoc, signal: AbortSignal, whole: boolean, shot?: Shot): Promise<string | { text: string; image: NonNullable<Result["image"]> }> => {
    const large = tooLarge(doc);
    if (large) throw new Error(large);
    fresh();
    const { doc: over, rev } = b.read();
    if (whole && open.seen !== rev) throw new Error("The person has changed the block since you read it, or you have not read it. Nothing was changed. Call read_block without only, then work on top of that document, best with patch_block");
    const before = picture(over);
    const { ok, issues } = await b.apply(doc, signal);
    if (!ok) {
      [open.refused, open.over] = [doc, over];
      const errors = issues.filter((i) => i.level === "error");
      const more = moreErrors(doc, errors);
      return `The block on the screen has not changed. Fix all of these in one patch:\n${lines([...errors, ...more])}\nYour change is kept aside. Send only the fixes with patch_block: they go on top of it, and null takes out what is wrong. Do not send the change again`;
    }
    open.refused = open.over = null;
    // After a patch it knows the block only if it knew the one before
    if (open.seen === rev) open.seen = b.read().rev;
    if (before !== picture(doc)) open.unseen = true;
    const said = `Done. The person sees the change.${issues.length ? `\n${lines(issues)}` : " No errors and no warnings"}`;
    if (!shot) return said;
    try {
      const { text, image } = await draw(shot, signal);
      return { text: `${said}\n${text}`, image };
    } catch (e) {
      if (signal.aborted) throw e;
      return `${said}\nIt could not be drawn: ${(e as Error).message}`;
    }
  };
  return [
    {
      name: "read_block",
      description: "Reads the block that the person has open. document: its JSON. words: parameters, equations, parts and story in words, which is shorter. The question already holds the document, so read it only when you no longer know a part of it, and then with only.",
      schema: obj({ what: { type: "string", enum: ["document", "words"], description: "document by default" }, only: ONLY }),
      run: async (a, signal) => {
        const { slip, raw, rev } = b.read();
        if (slip && raw !== undefined && a.what !== "words" && !a.only) {
          open.refused = open.over = null;
          open.seen = rev;
          return `The person is editing this text, and it has a mistake: ${slip}. Only write_block can change it now. Keep what they have written.\n${raw}`;
        }
        const doc = now();
        if (a.what !== "words" && !a.only) open.seen = rev;
        return `${open.refused ? "This is the document with your refused change, not the one on the screen.\n" : ""}${a.what === "words" ? await b.describe(doc, signal) : a.only ? part(doc, a.only) : print(doc)}`;
      },
    },
    {
      name: "format_guide",
      description: 'Explains the document format. A topic is a section ("states"), a node type ("spring"), "nodes" (what every node takes), "paint" (colour, lines and labels, it comes along), "formulas" (operators and functions), "fluids", a guide ("optics"), or a name of a part, style, tone or map that this block defines itself. The guide of a field comes with the first of its node types. Do not guess a field: ask for all topics you need at once.',
      schema: obj({ topics: { type: "array", items: { type: "string" }, maxItems: 16 } }),
      run: async (a) => {
        const topics = (a.topics as string[] | undefined) ?? [];
        if (!topics.length) return `Sections: ${SECTIONS.join(", ")}\n${contents(b.guides)}`;
        const doc = now();
        const out: string[] = [];
        const guides = new Set<Guide>();
        let paint = false;
        const once = (t: string) => {
          if (b.told.has(t)) return;
          b.told.add(t);
          out.push(formatOf(t, doc)!);
        };
        for (const t of new Set(topics)) {
          const guide = guideFor(b.guides, t);
          if (guide) guides.add(guide);
          // What a block defines itself can change, so only the words of the format are said once
          const own = [doc.parts, doc.styles, doc.tones, doc.maps].some((x) => x && Object.hasOwn(x, t));
          if (!own && b.told.has(t)) {
            out.push(`${t}: explained above`);
            continue;
          }
          const text = formatOf(t, doc);
          // What many types share is said once, and not with each of them
          if (text?.includes("See: format paint")) paint = true;
          if (text) out.push(text.replace(/ See: format (?:paint|nodes)$/gm, ""));
          else if (guide?.topic !== topicOf(t)) out.push(noFormat(t, doc));
          if (text && !own) b.told.add(t);
        }
        if (paint) once("paint");
        for (const g of guides) {
          if (b.told.has(`guide ${g.topic}`)) {
            if (topics.some((t) => topicOf(t) === g.topic && !formatOf(t, doc))) out.push(`${g.topic}: explained above`);
            continue;
          }
          b.told.add(`guide ${g.topic}`);
          out.push(g.text);
        }
        return out.join("\n\n");
      },
    },
    {
      name: "example",
      description: "Reads a finished block that comes with StemBlocks. find looks for blocks by words of the title, such as \"lens focus\". id reads its model and its scene, about 4000 tokens. With only it is much shorter, and gives the story too. One close example shows how a good block is written.",
      schema: obj({ find: { type: "string" }, id: { type: "string" }, only: ONLY }),
      run: async (a) => {
        if (a.id === undefined) {
          const words = String(a.find ?? "").toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
          const hits = b.blocks.map((x) => ({ x, n: words.filter((w) => `${x.id} ${x.title}`.toLowerCase().includes(w)).length })).filter((h) => h.n).sort((p, q) => q.n - p.n).slice(0, 8);
          return (hits.length ? hits.map((h) => h.x) : b.blocks).map((x) => `${x.id}: ${x.title}`).join("\n");
        }
        if (!b.blocks.some((x) => x.id === a.id)) throw new Error(`There is no block "${String(a.id)}". Look for one with find`);
        const doc = await b.block(a.id as string);
        return a.only ? part(doc, a.only) : sampleOf(doc);
      },
    },
    {
      name: "check_block",
      description: "Checks the whole block: names, units, its physical laws over many settings, whether its words can be read, and which formulas could be wrong without a check that notices. patch_block and write_block check by themselves, so use this at the end.",
      schema: obj({}),
      run: async (_, signal) => {
        const doc = now();
        const r = await b.check(doc, signal);
        let proof: string[] = [];
        if (r.ok && r.laws.length) try {
          proof = [proofInWords(await b.prove(doc, signal))];
        } catch (e) {
          // The report still counts without it
          if (signal.aborted) throw e;
        }
        return [r.ok ? "It passes" : "It does not pass", ...(r.issues.length ? [lines(r.issues)] : ["No errors and no warnings"]), ...r.laws.map((l) => `Tested: ${l.about}, with ${l.settings} settings, largest relative error ${num(l.worst)}`), ...proof].join("\n");
      },
    },
    {
      name: "data",
      description: "Properties of metals, woods, soils, liquids, gases, elements and more, with units, conditions and sources, and constants of nature. \"g, R, k_B\" gives hidden parameters to patch in. \"100 psi in kPa\" converts. Search by words, such as \"copper conductivity\", then give the exact id, with kelvin for a fluid. property and as give a hidden parameter, and curve (such as \"T\") a function of temperature in K for fns. Take every such value from here, not from memory.",
      schema: obj({ query: { type: "string" }, kelvin: { type: "number" }, property: { type: "string" }, as: { type: "string", description: "Its name in the block, such as air_mu" }, curve: { type: "string" } }, ["query"]),
      run: async ({ query, ...ask }) => JSON.stringify(await b.data(String(query), ask as DataAsk)),
    },
    {
      name: "compute",
      description: 'Works out formulas from the model of the block, for any setting and any time. Use it for every number in an answer. over gives a table over t or over a parameter.',
      schema: obj({
        exprs: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 16 }, set: { ...NUMBERS, description: "Parameters for this question only" }, t: { type: "number", description: "0 by default" },
        over: obj({ name: { type: "string" }, from: { type: "number" }, to: { type: "number" }, steps: { type: "integer" } }, ["name", "from", "to"]),
      }, ["exprs"]),
      run: async (a, signal) => {
        const r = await b.compute(now(), a as unknown as Question, signal);
        return [r.columns.map((c, i) => (r.units[i] ? `${c} [${r.units[i]}]` : c)).join(" | "), ...r.rows.map((x) => x.map(num).join(" | "))].join("\n");
      },
    },
    {
      name: "patch_block",
      description: 'Changes the block with a JSON Merge Patch: send only what changes, null deletes. Story beats go by id ({"story": {"beat-id": {...}}}), other lists by position ({"checks": {"0": {...}}}), and a list sent as a list replaces the old one. With a new type, or another way to give the same shape, the old fields go by themselves. It is checked first: with an error the screen stays, your change is kept aside, and the next patch goes on top of it. The person sees the old scene turn into the new one.',
      schema: obj({ patch: { type: "object", description: "The merge patch" }, why: { type: "string", description: "What this changes, for the person, in at most eight words. As in: Add a second spring" }, look: LOOK, drop: { type: "boolean", description: "true forgets a refused change first, and this patch goes on top of the block on the screen" } }, ["patch", "why"]),
      run: async (a, signal) => {
        if (a.drop) open.refused = open.over = null;
        const next = applyPatch(now(), a.patch as Patch);
        return put(next, signal, false, a.look as Shot | undefined);
      },
    },
    {
      name: "write_block",
      description: "Replaces the whole document. Only for a new block or a rewrite: for a change use patch_block. It is checked first: with an error nothing changes.",
      schema: obj({ document: { type: "object", description: "The whole StemBlocks document" }, why: { type: "string", description: "What this is, for the person, in at most eight words" }, look: LOOK }, ["document", "why"]),
      run: async (a, signal) => {
        if (!isObj(a.document)) throw new Error("Give the document as an object");
        return put(a.document as unknown as StemDoc, signal, true, a.look as Shot | undefined);
      },
    },
    {
      name: "look",
      description: "Draws what a reader sees, as a picture, and lists words that cover each other or leave the picture. Look after every change that can be seen: the first, a middle and the last moment with `times`, the whole story with `beats`, and each view.",
      schema: obj(SHOT),
      run: (a, signal) => draw(a as Shot, signal),
    },
  ];
}
