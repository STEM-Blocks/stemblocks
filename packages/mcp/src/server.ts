/** The tools, resources and prompts. The core does the work, and `Pool` keeps it in bounds. */
import { applyPatch, conversion, print, type Issue, type Patch, type StemDoc } from "@sulur/stemblocks";
import { defaultMode, nearest } from "@sulur/stemblocks/internal";
import { docSchema, formatList, formatOf, lessonGaps, noFormat, NODE_TYPES, partOf, proofInWords, ranked, SECTIONS, tooLarge, type Proof } from "@sulur/stemblocks/node";
import { completable, McpServer, ResourceNotFoundError, ResourceTemplate, type CallToolResult } from "@modelcontextprotocol/server";
import { AsyncLocalStorage } from "node:async_hooks";
import { fileURLToPath } from "node:url";
import * as z from "zod/v4";
import pkg from "../package.json" with { type: "json" };
import { guide as guideOf, guides, closest, samples, search, skill } from "./assets.ts";
import { fileOf, mayWrite, readText, rootsOf, writeText, type Roots } from "./files.ts";
import type { Pool } from "./pool.ts";
import { PIECES, pieceList, pieceText } from "./pieces.ts";
import { early, FIELDS, piecesFor, planFields, planGaps, skeleton, stage, type Plan } from "./plan.ts";
import type { Made } from "./jobs.ts";
import { Reviews } from "./review.ts";
import { ARCHETYPES, scaffold } from "./scaffold.ts";

export const VERSION: string = pkg.version;
export type Setup = { roots: Roots; pool: Pool; /** Files may be written */ write?: boolean; /** The app says with each call in which folder it works, and that one counts */ workspace?: boolean };

const INSTRUCTIONS = `StemBlocks turns a JSON document into an interactive physics model. stem_make writes the .json file of a new block. Use it in place of a file tool such as Write: it adds the story, and what it writes passes the check.

To write a block:
1. stem_guide once, with topics ["skill", and every node type that you will use].
2. stem_make once, with everything: the model, the nodes, the plots and a short lesson. It writes the story, sets every beat, repairs slips, saves the file and shows the end of each beat in one picture.
3. Look at the picture. Does each beat show its idea, and is everything there that the task asks for? Send what is missing and what the answer names in one stem_patch, with only what changes. At most two patches.
4. When it says "Finished. Stop here", stop and report. No further checks, pictures or reviews.
A file that has no story yet needs one call more: stem_make with its path and only the lesson.
Never send a whole document twice. Ask the guide only for a field that you still lack, and never guess one.

Keep the document in a .json file and pass its path. Take numbers in an answer from stem_compute, not from memory.`;

const TEXT = 60_000;
const cut = (s: string) => (s.length > TEXT ? `${s.slice(0, TEXT)}\n[Cut here: ${s.length - TEXT} more characters]` : s);
const text = (s: string) => ({ type: "text" as const, text: cut(s) });
const failed = (e: unknown): CallToolResult => ({ content: [text((e as Error).message)], isError: true });
const line = (i: Issue) => {
  const m = /^Unknown node type "([^"]*)"$/.exec(i.message);
  const hint = m?.[1] === "undefined"
    ? 'Include "type" for a new node, or pass save_to before patching an existing one'
    : i.hint && i.hint.startsWith("Types: ")
      ? "Call stem_guide without topics to list node types"
      : i.hint;
  return `${i.level} at ${i.path || "the document"}: ${i.message}${hint ? `. ${hint}` : ""}`;
};
/** The most problems that are told at once. The rest is mostly a result of the first ones. */
const MANY = 50;
/** The most blocks that a search gives. */
const MOST = 5;

// ------------------------------------------------------------------ what goes in and out

const source = {
  path: z.string().max(1000).optional().describe("A .json file with the document, relative to the folder of the server or absolute. Shorter than sending the document"),
  document: z.union([z.record(z.string(), z.unknown()), z.string()]).optional().describe("The whole document inline, as a JSON object. Omit when using path, block or draft"),
  block: z.string().max(100).optional().describe("The id of a bundled block, as stem_blocks lists them. Omit when using path, document or draft"),
};
const ONLY = z.array(z.string().max(200)).min(1).max(24).optional().describe('Only these sections or entries, as in ["params", "vars", "nodes.rod"]');
/** Plans that wait for their skeleton, the newest last. */
const plans = new Map<string, Plan>();
type Draft = { doc: StemDoc; path?: string; text?: string; /** Where stem_make was to save it */ made?: string; lesson?: Lesson };
type Lesson = Made["lesson"];
const isMap = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Two patches as one. A null stays, because it takes something out of the document. */
const joined = (a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> => ({ ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, isMap(v) && isMap(a[k]) ? joined(a[k], v) : v])) });
/** Refused changes that wait for their repair, the newest last. They live as long as the server. */
const drafts = new Map<string, Draft>();
const keep = (d: Draft): string => {
  const id = `draft-${crypto.randomUUID().slice(0, 8)}`;
  drafts.set(id, d);
  if (drafts.size > 8) drafts.delete(drafts.keys().next().value!);
  return id;
};
/** Which files were looked at beat by beat. They live as long as the server, because over HTTP each call has a server of its own. */
const reviews = new Reviews();
type Source = { path?: string; document?: Record<string, unknown> | string; block?: string };
const number = z.number().finite();
const settings = z.record(z.string(), number).optional();
const issue = z.object({ level: z.enum(["error", "warning"]), path: z.string().describe("Where in the document"), message: z.string(), hint: z.string().optional() });
const report = {
  ok: z.boolean().describe("No errors. There may be warnings"),
  issues: z.array(issue), more: z.number().optional().describe("Further issues that are not in the list"),
  optional: z.string().optional().describe("Polish, only when nothing else is left"),
  laws: z.array(z.object({ about: z.string(), settings: z.number(), worst: z.number().nullable() })).describe("The checks of the document: over how many settings each was tested, and the largest error"),
};
const READS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const shotFields = {
  t: number.optional().describe("The moment, in the time unit of the document"),
  beat: z.string().max(100).optional().describe("Show the end of this story beat"),
  beats: z.boolean().optional().describe("The whole story on one sheet, each question before its answer. Each beat has the plots that it shows, so look at the others with t"),
  times: z.array(number).min(1).max(9).optional().describe("Several moments on one sheet, as in [0, 0.5, 2]"),
  review: z.boolean().optional().describe("Start, middle, end and the ends of the controls on one sheet. Call this before finishing to catch framing, scale and overlap faults"),
  set: settings.describe('Parameters and their values, as in {"k": 300}'),
  pin: settings.describe('Another setting beside it, as when a reader pins one: pale in the scene, dashed in the plots. As in {"k": 150}, over the setting that is drawn without `set`'),
  view: z.enum(["2d", "iso", "3d"]).optional(),
  from: z.enum(["front", "top", "side"]).optional().describe("Straight from one side"),
  at: z.string().max(500).optional().describe('A cited moment, as in "stem:collision?t=2.4&k=300"'),
  plain: z.boolean().optional().describe("The scene alone, without plots and titles"),
  explode: z.number().min(0).max(1).optional().describe("1 takes the model apart"),
  marks: z.boolean().optional().describe("Numbers on the parts in place of the words, with a list of which node each is"),
  dark: z.boolean().optional(),
  phone: z.boolean().optional().describe("As on a phone: a narrow picture with words as large as there. Look at it once before you finish"),
  width: z.number().int().min(200).max(1600).optional().describe("Pixels of one picture. 900 by default, 600 on a sheet"),
};
type ShotArgs = z.infer<z.ZodObject<typeof shotFields>>;

const parse = (s: string, what: string): StemDoc => {
  let v: unknown;
  try {
    v = JSON.parse(s.replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new Error(`${what} is not JSON: ${(e as Error).message}. Correct the JSON at that place and try again`);
  }
  if (typeof v !== "object" || !v || Array.isArray(v)) throw new Error(`${what} is not a document. A document is a JSON object with "stem": 1, "id", "title", "about" and "nodes". stem_guide lists the sections`);
  const big = tooLarge(v);
  if (big) throw new Error(`${what}: ${big}. Remove what a reader does not need, and use repeat for parts that are alike`);
  return v as StemDoc;
};
const plainReport = (doc: StemDoc, full: { ok: boolean; issues: Issue[]; laws: { about: string; settings: number; worst: number }[] }) => {
  const { now, more, polish } = ranked(full.issues.filter((i) => !early(doc, i)).map(({ level, path, message, hint }) => {
    if (path === "readouts" || (path.startsWith("readouts.") && message.startsWith("Unknown name"))) hint = 'Use ["v", {"expr":"2*v","label":"Double"}]. Define each name in params, vars or states';
    if (/^plots\.[^.]+\.points$/.test(path)) hint = 'Use {"p":{"x":"angle","y":"M"}}';
    if (/^checks\.\d+\.with\./.test(path) && !path.endsWith(".t")) hint = "Use plain numbers in with. Put formulas in expr or equals";
    if (path.endsWith(".side") && message.startsWith("Unknown field")) hint = "Remove side. Names move automatically";
    return { level, path, message, ...(hint ? { hint } : {}) };
  }));
  return {
    ok: full.ok,
    issues: now.flatMap(({ paths, level, message, hint }) => paths.map((path) => ({ level, path, message, ...(hint ? { hint } : {}) }))).slice(0, MANY),
    ...(more ? { more } : {}),
    ...(polish.length ? { optional: `Optional polish, one attempt is enough: ${polish.map((i) => `${i.path}: ${i.message}${i.hint ? `. ${i.hint}` : ""}`).join(" | ")}` } : {}),
    laws: full.laws.map((l) => ({ about: l.about, settings: l.settings, worst: Number.isFinite(l.worst) ? l.worst : null })),
  };
};
/** What is still wrong for a reader, first of all that is said. "It passes" alone is read as "it is finished". */
const unfinished = (r: ReturnType<typeof plainReport>): string | undefined => {
  if (!r.ok || !r.issues.length) return undefined;
  const { now } = ranked(r.issues);
  const n = now.filter((i) => i.weight === 1).length;
  const rest = now.length - n + (r.more ?? 0);
  const send = "Each hint says what to write. Send the repairs with stem_patch and save_to";
  if (!n) return `The model is right. ${now.length + (r.more ?? 0) === 1 ? "One thing is" : `${now.length + (r.more ?? 0)} things are`} hard to read. ${send}. If a repair does not help at the second attempt, leave it`;
  return `NOT FINISHED: a reader sees ${n === 1 ? "the fault" : `the ${n} faults`} below${rest ? `, first in the list, and ${rest === 1 ? "one thing is" : `${rest} things are`} hard to read` : ""}. ${send}, before you build or report. Leave one only when its hint cannot apply here`;
};
const todo = (r: ReturnType<typeof plainReport>) => { const next = unfinished(r); return next ? { next } : {}; };
/** What the document still lacks for a reader who is alone with it. Said last, when the model holds, because the lesson comes after it. */
const unled = (doc: StemDoc, ok: boolean, path?: string): string | undefined => {
  if (ok && !stage(doc) && !doc.story?.length && Object.keys(doc.nodes ?? {}).length) return `NOT A LESSON YET, because it has no story. Your one next call adds it and saves the file: stem_make with {${path === undefined ? '"save_to": "...", the same document' : `"path": ${JSON.stringify(path)}`}, "lesson": {"look": {"say"}, "ideas": [{"idea", "say", "because", "parts", "show"}], "predict": {"question", "right": {"text", "reply"}, "wrong": [{"text", "reply"}]}, "compare": {"say", "set", "against"}, "rule": {"tex", "symbols", "try"}}}. Leave it out only when the user asked for a bare figure`;
  const gaps = ok && !stage(doc) ? lessonGaps(doc) : [];
  return gaps.length ? `NOT A LESSON YET: ${gaps.join(". ")}. Send it with stem_patch and look at it with stem_render (beats: true). Leave it out only when the user asked for a bare figure` : undefined;
};
const inWords = (r: ReturnType<typeof plainReport>) => {
  const left = unfinished(r);
  const out = [...(left ? [`${left}:`] : []), ...ranked(r.issues).now.map(({ paths, ...i }) => line({ ...i, path: paths.length > 5 ? `${paths.slice(0, 5).join(", ")} and ${paths.length - 5} more places` : paths.join(", ") })), ...(r.more ? [`and ${r.more} more, told when these are repaired`] : []), ...(r.optional ? [r.optional] : [])];
  if (r.ok && r.laws.length === 1) {
    const l = r.laws[0];
    out.push(`tested: ${l.about} (${l.settings} settings, largest error ${l.worst === null ? "not a number" : +l.worst.toPrecision(2)})`);
  } else if (r.ok && r.laws.length > 1) {
    const bad = r.laws.some((l) => l.worst === null);
    const worst = bad ? "not a number" : +Math.max(...r.laws.map((l) => l.worst!)).toPrecision(2);
    out.push(`tested: ${r.laws.length} checks passed (largest error ${worst})`);
  }
  return out;
};

// ------------------------------------------------------------------ the server

/** Codex sends this with a call when a server asks for it: the sandbox of the task, and its folder. */
const SANDBOX = "codex/sandbox-state-meta";
function workspaceOf(meta: unknown): Roots | undefined {
  const at = (meta as Record<string, { sandboxCwd?: unknown } | undefined> | undefined)?.[SANDBOX]?.sandboxCwd;
  if (typeof at !== "string") return undefined;
  try {
    return rootsOf([], at.startsWith("file:") ? fileURLToPath(at) : at);
  } catch {
    return undefined;
  }
}

export function createServer({ roots, pool, write = false, workspace = false }: Setup): McpServer {
  const server = new McpServer(
    { name: "stemblocks", title: "StemBlocks", version: VERSION, websiteUrl: "https://github.com/sulurdotdev/stemblocks" },
    { instructions: INSTRUCTIONS, maxToolInputElements: 40_000, ...(workspace && { capabilities: { experimental: { [SANDBOX]: {} } } }) },
  );
  // Calls of two tasks may run at the same time, so each one keeps its own folder
  const call = new AsyncLocalStorage<Roots>();
  const folders = () => call.getStore() ?? roots;
  if (workspace) {
    const add = server.registerTool.bind(server) as (name: string, about: object, run: (...a: any[]) => unknown) => never;
    server.registerTool = ((name: string, about: object, run: (...a: any[]) => unknown) => add(name, about, (...a) => call.run(workspaceOf(a.at(-1)?.mcpReq?._meta) ?? roots, () => run(...a)))) as typeof server.registerTool;
  }
  const sample = (id: string) => {
    const s = samples().find((x) => x.id === id);
    if (!s) {
      const close = [nearest(id, samples().map((x) => x.id)), ...search(id.replace(/[-_.]/g, " "), true).map((x) => x.id)].filter((x) => x !== undefined);
      throw new Error(`There is no bundled block "${id}". ${close.length ? `Close to it: ${[...new Set(close)].slice(0, 6).join(", ")}. ` : ""}stem_blocks without query lists all. For a file give "path" to stem_read`);
    }
    return s;
  };
  /** The file and the refused change of stem_make that a call without "path" and "draft" means. Over HTTP each call has a server of its own, and has to name them. */
  let last: string | undefined, refused: string | undefined;
  /** Files that stem_make wrote, with how often they were changed since, and the lesson they came from. Their answers stay short. */
  const made = new Map<string, { times: number; lesson?: Lesson; /** How each point began that was named already */ told: string[] }>();
  /** Saves what runs, keeps what does not, and says in one short answer what is left. */
  const deliver = async (m: Made, to: string | undefined, from?: { path: string; text: string }): Promise<CallToolResult> => {
    const notes = m.notes.length ? [`Repaired for you: ${m.notes.slice(0, 12).join("; ")}.`] : [];
    if (!m.runs) {
      const name = keep({ doc: m.doc, path: from?.path, text: from?.text, ...(to === undefined ? {} : { made: to }), lesson: m.lesson });
      refused = name;
      return { content: [text([`${from ? `${from.path} is as it was, and your change is kept.` : "Nothing is saved yet, but your document is kept."} These are all the errors. Repair them in one call, stem_patch with {"patch": {...}}, and send only what changes (beats go by id):`, ...m.errors.map((e) => `- ${e}`), ...notes].join("\n"))], isError: true };
    }
    refused = undefined;
    const out: CallToolResult["content"] = [];
    let times = 0;
    let before: string[] = [];
    const start = (p: string) => p.slice(0, 60);
    if (to !== undefined) {
      await writeText(folders(), to, print(m.doc), from);
      const file = await fileOf(folders(), to);
      times = from ? (made.get(file)?.times ?? 0) + 1 : 0;
      before = from ? (made.get(file)?.told ?? []) : [];
      made.set(file, { times, lesson: m.lesson, told: [...before, ...m.points.slice(0, 3).map(start)] });
      last = to;
    }
    // What was named once and is still there was left on purpose
    const all = [...m.errors, ...m.points.filter((p) => !before.includes(start(p)))];
    // After two changes the rest costs more than it brings, unless something is wrong
    const left = times >= 2 ? m.errors.slice(0, 3) : all.slice(0, 3);
    const head = to === undefined ? "No file was written. The document follows." : `Saved to ${to}.`;
    const beats = (m.doc.story ?? []).map((b) => b.id).join(", ");
    if (m.sheet) out.push({ type: "image", data: Buffer.from(m.sheet).toString("base64"), mimeType: "image/png" });
    out.push(text([
      `${head}${beats ? ` The picture shows the end of each beat: ${beats}.` : ""}`, ...notes,
      ...(left.length
        ? [`Left to do, in one stem_patch with {"patch": {...}} and only what changes${all.length > left.length ? ` (the ${left.length} that matter most)` : ""}:`, ...left.map((p, i) => `${i + 1}. ${p}`), ...(m.errors.length ? [] : ["Add to the same patch what the picture lacks. Leave out a point that the task rules out. This was the whole check, and no other tool is needed."])]
        : [times ? "Finished. Stop here." : "Finished. Stop here, unless the picture lacks something that the task asks for: then send that in one stem_patch."]),
    ].join("\n")));
    if (to === undefined) out.push({ type: "text", text: print(m.doc) });
    return { content: out };
  };
  const load = async (a: Source): Promise<{ doc: StemDoc; text?: string }> => {
    if ([a.path, a.document, a.block].filter((x) => x !== undefined).length !== 1) throw new Error('Give exactly one of "path", "document" and "block"');
    if (a.block !== undefined) return { doc: sample(a.block).doc };
    if (a.path !== undefined) {
      const s = await readText(folders(), a.path);
      return { doc: parse(s, `"${a.path}"`), text: s };
    }
    return { doc: parse(typeof a.document === "string" ? a.document : JSON.stringify(a.document), "The document") };
  };

  server.registerTool("stem_data", {
    title: "Look up properties and constants, convert units",
    description: "Physical properties with units, conditions and sources: metals, alloys, woods, rocks, soils, gases, liquids, elements and more. Constants come by symbol: \"g, R, k_B, c, epsilon_0\" gives hidden parameters to merge into a document. \"100 psi in kPa\" converts a unit. Search by words, such as \"copper conductivity\". Then give an exact id, and kelvin for a fluid, to read the values. With property and as you get a hidden parameter to merge into a document, and with curve (the name of the argument, such as \"T\") a function of temperature in K for fns. Look a value up here, and do not type it from memory.",
    inputSchema: z.strictObject({ query: z.string().max(120), kelvin: number.optional(), property: z.string().max(60).optional(), as: z.string().max(60).optional(), curve: z.string().max(60).optional() }),
    outputSchema: z.object({ result: z.unknown() }),
    annotations: READS,
  }, async ({ query, ...ask }) => {
    try {
      const { data } = await import("../../data/src/index.ts");
      const result = conversion(query) ?? await data(query, ask);
      return { content: [text(JSON.stringify(result))], structuredContent: { result } };
    } catch (e) {
      return failed(e);
    }
  });

  // Topics already sent by stem_guide in this session, so none is repeated at once
  const told = new Set<string>();
  const explain = (t: string, s: string) => {
    let out = s.replace(/See: format ([\w.<>-]+)/g, 'See the topic "$1"');
    // Do not repeat the common-fields footer once `nodes` or a prior node type already mentioned it
    if (NODE_TYPES.includes(t)) {
      if (told.has("nodes") || told.has("__node_common__")) out = out.replace(/\nLike every node it also takes [^\n]+$/, "");
      else told.add("__node_common__");
      if (told.has("paint")) out = out.replace(/: See the topic "paint"$/m, " (paint)");
    }
    return out;
  };
  server.registerTool("stem_guide", {
    title: "Guide to the document format",
    description: "Explains the StemBlocks document format. Without topics it lists all sections and node types. Topics: \"skill\" (how to write a good block: read it first, unless the skill is loaded already), \"formulas\", \"fluids\", \"nodes\", \"paint\", \"pieces\" (short ready parts for common scenes), a guide named by the skill, any section (\"params\", \"plots\", \"story\", ...), any node type (\"box\", \"arrow\", ...), or \"<topic>.<field>\" / \"<topic>.all\" for full details. Ask for several at once; topics already shown are not repeated.",
    inputSchema: z.strictObject({ topics: z.array(z.string().max(60)).max(40).optional().describe('As in ["states", "checks", "spring"]'), ...source }),
    annotations: READS,
  }, async ({ topics, ...from }) => {
    const parts: string[] = [];
    // With a document it also explains what that defines for itself
    let doc: StemDoc | undefined;
    if (Object.values(from).some((x) => x !== undefined)) try {
      doc = (await load(from)).doc;
    } catch (e) {
      return failed(e);
    }
    if (!topics?.length) parts.push(`${formatList(doc)}\n\nAsk again with topics for the fields: a section, a node type, "pieces" for short ready parts, "nodes" for what every node takes, "paint" for colour and labels, "formulas" for the functions, "skill" for how to write a good block.`);
    const missing: string[] = [];
    for (const t of new Set(topics)) {
      // The skill names its guides as files. "formulas" is a guide and a topic of the format as well
      const file = /^guides\/(.+?)(?:\.md)?$/.exec(t)?.[1];
      const key = file ? `guide:${file}` : t;
      const own = doc ? [doc.parts, doc.styles, doc.tones, doc.maps].some((x) => x && Object.hasOwn(x, t)) : false;
      if (!own && told.has(key)) {
        // A long session may have lost it, so asking once more gives it again
        told.delete(key);
        parts.push(`${t}: already shown above (ask again if you no longer have it)`);
        continue;
      }
      const piece = t.replace(/^pieces\./, "");
      const s = t === "skill" ? skill() : t === "pieces" ? pieceList() : Object.hasOwn(PIECES, piece) ? pieceText(piece) : file ? guideOf(file) : formatOf(t, doc, true) ?? guideOf(t);
      if (s === undefined) missing.push(t);
      else {
        if (!own) told.add(key);
        parts.push(explain(t, s));
      }
    }
    // One wrong name does not cost the others
    if (missing.length) {
      const GUIDE_ALIAS: Record<string, string> = Object.assign(Object.create(null), {
        dot: "point (on axes) or sphere",
        marker: "point (on axes) or mark",
        polygon: "surface (3D sheet), extrude (2D/3D shape), or line with closed: true",
        quad: "surface (3D sheet) or line with closed: true",
        panel: "surface or box",
        plane: "surface, box (thin slab), or view.ground",
        fill: "surface, extrude, or plots.y.fill / plots.y.inside",
        text: "label",
        chart: "plots or guides/charts.md",
        vector: "arrow",
      });
      const all = ["skill", "nodes", "paint", "formulas", "fluids", ...SECTIONS, ...NODE_TYPES, ...guides()];
      const hints = missing.map((t) => {
        const alias = GUIDE_ALIAS[t.toLowerCase()];
        if (alias) return `${t} -> ${alias}`;
        const c = nearest(t, all);
        return c ? `${t} -> ${c}` : undefined;
      }).filter((x): x is string => x !== undefined);
      const none = `There is no ${missing.map((t) => JSON.stringify(t)).join(", ")}`;
      const close = missing.map((t) => nearest(t, all)).filter((t) => t !== undefined);
      // The whole list costs more than most guides, so it comes only when nothing is close or aliased
      const note = hints.length === missing.length
        ? `${none}. Close to it: ${hints.map((h) => h.split(" -> ")[1]).join("; ")}. Without topics you get the list of all`
        : close.length === missing.length
          ? `${none}. Close to it: ${close.join(", ")}. Without topics you get the list of all`
          : `${noFormat(missing[0], doc).replace(/^There is no "[^"]*"/, none)}. Also: skill, or a guide name`;
      if (!parts.length) return failed(new Error(note));
      parts.unshift(note);
    }
    // Text only. The same again as structured content would cost twice in clients that show both
    return { content: [text(parts.join("\n\n"))] };
  });

  const settingsOf = (about: string) => z.record(z.string(), z.unknown()).nullish().describe(about);
  const some = (about: string) => z.array(z.string().max(100)).max(100).nullish().describe(about);
  const anything = (about: string) => z.unknown().optional().describe(about);
  // Loose on purpose: a slip in a field is repaired or told with all the others, and the work is not lost
  const beat = { title: z.string().nullish(), at: number.nullish(), until: number.nullish().describe("The moment at which the idea is seen best, such as just before the landing. The run stops there. Without it the run goes to its end"), show: some("Plots, readouts, equations or controls beside the scene in this beat") };
  const stripNulls = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(stripNulls);
    if (isMap(v)) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined).map(([k, x]) => [k, stripNulls(x)]));
    return v;
  };
  const LESSON_NULL_HINT = "Each lesson field must be an object (e.g. look: { at, say }, ideas: [{ idea, because }]), not null — do not skip stem_make";
  server.registerTool("stem_make", {
    title: "Write a new block in one call",
    description: `Writes the .json file of a block, in place of a file tool: from its model, its scene and a short lesson. For a file that exists already give its path and only the lesson. Write only what is special here. It writes the story with all its settings, keeps parts out of sight until their idea, sets up the question and the comparison, repairs slips, checks, ${write ? "saves, " : ""}and shows the end of each beat in one picture. Then change it with stem_patch. The sections are those of the format (stem_guide); only lesson is special.`,
    inputSchema: z.looseObject({
      title: z.string().nullish().describe('The mechanism, as in "How a capacitor charges". Not a question'),
      about: z.string().nullish().describe("Two sentences: what this is, and what to try first. Not the answer"),
      params: anything("The controls: names, ranges, start values and units exactly as in the task. Constants with hidden: true"),
      vars: anything("Formulas, each with unit and label"), fns: anything("Functions"), states: anything("init and rate"), time: anything("duration. Leave it out when nothing runs"),
      nodes: anything("The scene"), plots: anything("Charts"), readouts: anything("Names of the values that the task asks for"), equations: anything("Equations"), cases: anything('Buttons, when there are several shapes or parts, each alone first and then together: [{"id", "label", "watch", "set"}]'), view: anything('Mostly left out. {"up": "z"} for a task with z up'),
      checks: anything("Two or more that would fail if the science were wrong. One must not reuse your own formulas"),
      lesson: z.looseObject({
        look: z.looseObject({ ...beat, say: z.string(), set: settingsOf("Controls that differ from their start") }).nullish().describe("The start: names the main part and what to watch. No result yet"),
        ideas: z.array(z.looseObject({
          ...beat, idea: z.string().describe("One sentence that the reader can say afterwards"),
          say: z.string().nullish().describe("What to see in the picture now, with live values such as {v}. One or two short sentences"),
          because: z.string().describe("The cause in steps: what acts, on what, and so what. \"The weight of the water above presses on the hole. Less water presses less, so the jet slows down\", and not \"pressure and flow balance\". It is shown after say"),
          holds: anything("A comparison that is true at the end of this beat if the picture shows the idea"),
          set: settingsOf("Controls that differ from their start, for an idea about one case. All others go back to it"),
          parts: some("Nodes that this idea is about. The others fade"),
          reveal: some("Nodes that give this idea away. They stay out of sight until this beat"),
        }).nullable()).nullish().describe("Two to four, in the order of the story"),
        predict: z.looseObject({
          question: z.string(), right: anything('{"text", "reply"}'), wrong: anything('[{"text", "reply"}]: what people believe, and what the picture shows instead'),
          idea: z.number().nullish().describe("Before which idea it is asked. By default the one that the question is about"), set: settingsOf("The case that the question asks about. The answer shows it by itself"),
        }).nullish().describe("Always send it: one question about what people get wrong. What is asked must not stand on the screen before: not in look, not as a value, and the part that answers it goes in reveal"),
        why: z.looseObject({
          ...beat, question: z.string().describe('The hardest "why" of the topic, as in "Why does the speed rise again?"'),
          say: z.string().describe("What the picture proves, step by step, with live values"),
          reveal: some("Nodes that DRAW the reason and are there in this beat alone: a force split into its two parts, the one slice and its bar in the same colour, the part near the limit enlarged, what is lost and what is gained as two equal areas"),
          parts: some("Other nodes that it is about"), set: settingsOf("Controls that differ from their start"), idea: z.string().nullish().describe("The reason in one sentence"), holds: anything("A comparison that is true then"),
        }).nullish().describe("Only when the reason can be drawn and the ideas do not show it yet. It is one more step, so leave it out when an idea says it already"),
        compare: z.looseObject({ ...beat, say: z.string(), set: settingsOf("The strong case"), against: settingsOf("The pale case"), }).nullish().describe("Always send it: one control at two values, seen at the same time, far enough apart to look different"),
        rule: z.looseObject({ ...beat, tex: z.string().nullish(), symbols: anything('Each symbol in words: {"m": "the mass"}'), say: z.string().nullish().describe("The rule in words, for children instead of tex"), try: z.string().nullish().describe("One thing to find out with a control") }).nullish(),
      }).nullish(),
      path: z.string().max(1000).nullish().describe("A block file that exists. Send the lesson with it, and sections only when they change"),
      save_to: z.string().max(1000).nullish().describe(write ? "The new .json file" : "Not available: the server was started without --write"),
    }),
    annotations: write ? { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } : READS,
  }, async ({ path: rawFrom, save_to: rawTarget, ...rawGiven }, ctx) => {
    try {
      const from = rawFrom ?? undefined;
      const target = rawTarget ?? undefined;
      const given: Record<string, unknown> = Object.fromEntries(Object.entries(rawGiven).filter(([k, v]) => k === "lesson" || (v !== null && v !== undefined)));
      if (given.lesson === null) throw new Error(LESSON_NULL_HINT);
      if (isMap(given.lesson)) {
        if (given.lesson.look === null || given.lesson.ideas === null || (Array.isArray(given.lesson.ideas) && given.lesson.ideas.some((x) => x === null))) {
          throw new Error(LESSON_NULL_HINT);
        }
        given.lesson = stripNulls(given.lesson);
      }
      let [input, save_to, old]: [Record<string, unknown>, string | undefined, string | undefined] = [given, target ?? (write ? from : undefined), undefined];
      // Only a lesson means the file that stands there, under whichever name it comes
      const file = given.nodes === undefined && given.document === undefined ? from ?? target ?? last : undefined;
      if (file !== undefined && given.lesson !== undefined) {
        const { doc, text: was } = await load({ path: file });
        const { story: _, learn: __, ...rest } = doc as unknown as Record<string, unknown>;
        // The parts change one by one, and the story is the one of the lesson
        input = { ...applyPatch(rest as unknown as StemDoc, Object.fromEntries(Object.entries(given).filter(([k]) => k !== "lesson")) as Patch), lesson: given.lesson };
        old = was;
        save_to = write ? target ?? file : undefined;
      }
      if (save_to !== undefined && !write) throw new Error('This server may not write files. Leave out "save_to" and store the returned document with your own file tools, or ask the user to start the server with --write');
      const big = tooLarge(input);
      if (big) throw new Error(`The block: ${big}`);
      const to = save_to ?? (write && folders().length ? last ?? "block.json" : undefined);
      // Only a file that this tool wrote is written anew
      const again = to !== undefined && (made.has(await fileOf(folders(), to)) || (old !== undefined && to === file));
      if (to !== undefined) await mayWrite(folders(), to, again ? to : undefined);
      const m = await pool.run("make", { input, seconds: pool.seconds }, ctx.mcpReq.signal);
      return await deliver(m, to, again ? { path: to!, text: await readText(folders(), to!) } : undefined);
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_plan", {
    title: "Plan a block before writing it",
    description: "Only when you want to write in small stages: stem_make writes a block in one call. Send the plan in short lines: the reader, the ideas with their reasons, and for each idea which part shows it, doing what, from what to what; and every request of the task with the part, control or idea that answers it. The answer names what is missing and gives what this plan needs: the fields of its node types, small ready pieces of JSON that fit, and the nearest finished block. To repair a plan, send its name as plan with only the fields that change. Then call stem_scaffold with the name of the plan.",
    inputSchema: z.strictObject({ plan: z.string().max(40).optional().describe("The name of an earlier plan that this changes"), ...z.object(planFields).partial().shape }),
    annotations: READS,
  }, async ({ plan, ...given }) => {
    try {
      const old = plan === undefined ? undefined : plans.get(plan);
      if (plan !== undefined && !old) throw new Error(`There is no plan "${plan}" any more. Send the whole plan again, without "plan"`);
      const next: Partial<Plan> = { ...old, ...(Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)) as Partial<Plan>) };
      const lacks = FIELDS.filter((f) => next[f] === undefined);
      if (lacks.length) throw new Error(`The plan lacks ${lacks.map((f) => `"${f}" (${planFields[f].description})`).join("; ")}`);
      const whole = next as Plan;
      const name = plan ?? `plan-${crypto.randomUUID().slice(0, 8)}`;
      plans.set(name, whole);
      if (plans.size > 8) plans.delete(plans.keys().next().value!);
      const gaps = planGaps(whole);
      const out = gaps.length
        ? [`"${name}" is NOT WHOLE yet. Send stem_plan with plan: "${name}" and the fields that change:\n${gaps.map((g) => `- ${g}`).join("\n")}`]
        : [`"${name}" is whole. Now call stem_scaffold with plan: "${name}"${write ? " and save_to" : ""}. It writes the title, the controls, the ideas and the beats, so that you send only the model, the nodes and the words.`];
      const close = closest(whole.title);
      if (close && !told.has(`block:${close.id}`)) {
        told.add(`block:${close.id}`);
        out.push(`Nearest finished block: ${close.id} (${close.title}). When you do not know how to draw a part, read it with stem_blocks, id: "${close.id}", only: ["nodes"].`);
      }
      if (!old || given.parts || given.ideas) for (const id of piecesFor(whole)) if (!told.has(`pieces.${id}`)) {
        told.add(`pieces.${id}`);
        out.push(pieceText(id));
      }
      // Only what was not sent before, so that a repaired plan costs little
      const fields: string[] = [];
      for (const t of new Set(["nodes", "paint", "formulas", "vars", "states", "time", "checks", "plots", "readouts", ...whole.parts.map((x) => x.type)])) {
        const s = told.has(t) ? undefined : formatOf(t, undefined, true);
        if (s === undefined) continue;
        told.add(t);
        fields.push(explain(t, s));
      }
      if (fields.length) out.push("FIELDS (enough for this plan, no stem_guide needed):", ...fields);
      return { content: [text(out.join("\n\n"))] };
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_blocks", {
    title: "Bundled blocks",
    description: "Finds and reads finished blocks that come with StemBlocks. With query it searches by topic and shows each block's view mode and node types. With id and only (e.g. only: [\"nodes\", \"view\", \"plots\"]) it returns just those sections (much shorter than reading the whole block). With neither it lists all ids and titles.",
    inputSchema: z.strictObject({ query: z.string().max(200).optional().describe("Words of a topic, in English"), id: z.string().max(100).optional().describe("Read this block"), only: ONLY }),
    outputSchema: z.object({
      blocks: z.array(z.object({ id: z.string(), title: z.string(), about: z.string().optional(), topics: z.array(z.string()).optional(), mode: z.string().optional(), nodeTypes: z.array(z.string()).optional() })),
      note: z.string().optional(), document: z.record(z.string(), z.unknown()).optional(),
    }),
    annotations: READS,
  }, async ({ query, id, only }) => {
    try {
      const short = ({ id, title, about, topics, doc }: ReturnType<typeof sample>) => ({
        id,
        title,
        about,
        topics: [...topics],
        mode: defaultMode(doc),
        nodeTypes: [...new Set(Object.values(doc.nodes ?? {}).map((n) => n.type))],
      });
      if (id !== undefined) {
        const s = sample(id);
        if (only) {
          const part = partOf(s.doc, only);
          return { content: [text(print(part))], structuredContent: { blocks: [short(s)], document: part } };
        }
        return { content: [text(s.text)], structuredContent: { blocks: [short(s)], document: s.doc as unknown as Record<string, unknown> } };
      }
      if (only) throw new Error('"only" needs the "id" of a block');
      const hits = query ? search(query) : [];
      const best = hits.slice(0, MOST).map(short);
      if (best.length) {
        const note = `${hits.length > MOST ? `${hits.length - MOST} more fit less well. ` : ""}Read one with id and only: ["nodes", "view", "plots"] to keep context small`;
        return {
          content: [text([...best.map((b) => `${b.id}: ${b.title} [${b.mode}; nodes: ${b.nodeTypes.slice(0, 8).join(", ")}]. ${b.about}`), note].join("\n"))],
          structuredContent: { blocks: best, note },
        };
      }
      const note = query ? `No bundled block is about "${query}". These are all of them. One with a similar motion or drawing still helps` : undefined;
      const blocks = samples().map(({ id, title }) => ({ id, title }));
      return { content: [text([...(note ? [note] : []), ...blocks.map((b) => `${b.id}: ${b.title}`)].join("\n"))], structuredContent: { blocks, ...(note ? { note } : {}) } };
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_read", {
    title: "Read a document, or parts of it",
    description: "Reads the JSON of a document from a file, whole or only the sections and entries you name. Read what you want to change, then send the change with stem_patch. Give one of path, document and block.",
    inputSchema: z.strictObject({ ...source, only: ONLY }),
    annotations: READS,
  }, async ({ only, ...from }) => {
    try {
      const { doc } = await load(from);
      return { content: [text(print(only ? partOf(doc, only) : doc))] };
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_check", {
    title: "Check a document",
    description: "Checks a document: names, units, numbers, its physical laws over many settings, and whether its words can be read. Each issue has the place in the document and mostly a hint. Run it after every change, first without nodes that are not written yet (\"nodes\": {}). When it passes, it also makes each formula 10 % wrong, one at a time, and names those that no check notices: a block is finished when none is left. Give one of path, document and block.",
    inputSchema: z.strictObject({ ...source, prove: z.boolean().optional().describe("Which formulas behind a number on the screen could be wrong without a check that fails? By default a few seconds are spent on this. true takes the time to try them all, false leaves it out") }),
    outputSchema: z.object({ ...report, proof: z.object({ tried: z.number(), caught: z.number(), left: z.number(), open: z.array(z.object({ path: z.string(), name: z.string(), formula: z.string() })) }).optional(), next: z.string() }),
    annotations: READS,
  }, async ({ prove, ...a }, ctx) => {
    try {
      const { doc } = await load(a);
      const r = plainReport(doc, await pool.run("check", { doc }, ctx.mcpReq.signal));
      const bare = !Object.keys(doc.nodes ?? {}).length;
      let proof: Proof | undefined;
      if (r.ok && r.laws.length && (prove ?? !bare)) try {
        proof = await pool.run("prove", { doc, seconds: prove ? pool.seconds * 0.6 : Math.min(3, pool.seconds * 0.3) }, ctx.mcpReq.signal);
      } catch (e) {
        // Nobody asked for it, so the report still counts
        if (prove || ctx.mcpReq.signal.aborted) throw e;
      }
      const left = unfinished(r);
      const lesson = bare || (!r.laws.length && doc.story?.length) ? undefined : unled(doc, r.ok, a.path);
      const step = r.ok ? stage(doc) : undefined;
      const clean = r.ok && !step && !r.issues.length && !proof?.open.length && !proof?.left;
      const next = lesson && !doc.story?.length ? `${proof?.open.length ? "Add checks for the formulas that none covers. " : ""}${left ?? "The model holds."}`
        : !r.ok ? "Fix the errors, then check again. stem_guide gives the fields of a section or node type"
        : step ? `${step}${left ? `. ${left}` : ""}`
        : !r.laws.length ? "No law was tested. Add checks that would fail if the physics were wrong"
        : bare ? "The model holds. Now add nodes, and look at them with stem_render (review: true)"
        : !r.issues.length && !proof?.open.length && !proof?.left ? "Checks pass. Before finishing: (1) call stem_render with review: true (and beats: true if there is a story) to inspect start, middle, end and the ends of the controls; (2) check the task's list: every requested item and every member of a set is drawn, every control matches the task's name/range/start, and every visible mark/dot/line is explained in a label or legend."
        : `${proof?.open.length ? "Add checks for the formulas that none covers. " : proof?.left ? "Check once with prove: true to try all formulas. " : ""}Inspect with stem_render (review: true, and beats: true if there is a story), and check every item the task asked for${left ? `. ${left}` : ""}`;
      return { content: [text([r.ok ? "It passes." : "It does not pass.", ...inWords(r), ...(proof ? [proofInWords(proof)] : []), next, ...(lesson ? [lesson] : [])].join("\n"))], structuredContent: { ...r, ...(proof ? { proof } : {}), next: lesson ? `${next}${/[.]$/.test(next) ? "" : "."} ${lesson}` : next } };
    } catch (e) {
      return failed(e);
    }
  });

  const renderDoc = async (doc: StemDoc, shot: ShotArgs, signal?: AbortSignal) => {
    if (shot.at !== undefined && [shot.t, shot.beat, shot.beats || undefined, shot.times, shot.review || undefined].some((x) => x !== undefined)) throw new Error('"at" is a whole moment. Give it without "t", "beat", "beats", "times" and "review"');
    if ([shot.beat, shot.beats || undefined, shot.times, shot.review || undefined].filter((x) => x !== undefined).length > 1) throw new Error('Give only one of "beat", "beats", "times" and "review"');
    if (shot.t !== undefined && (shot.beats || shot.times || shot.review)) throw new Error('"t" is one moment. For a sheet give "times", "beats" or "review" without it');
    if (shot.marks && (shot.beats || shot.times || shot.review)) throw new Error('"marks" works on one picture. Give "t" or "beat" with it');
    const pictures = shot.beats && Array.isArray(doc.story) ? doc.story.reduce((n, b) => n + (b?.ask ? 2 : 1), 0) : 0;
    if (pictures > 16) throw new Error(`The story needs ${pictures} pictures, and a sheet has at most 16. Look at one beat at a time with "beat". A good story has four to six beats`);
    const r = await pool.run("render", { doc, shot: { ...shot, limit: 4e6 } }, signal);
    // What the APIs of the large models take
    if (Math.max(r.width, r.height) > 8000 || r.png.length > 3_700_000) throw new Error(`The image of ${r.width} by ${r.height} pixels is too large to be shown. Ask for fewer moments or a smaller width`);
    const notes = [
      shot.beats || shot.times || shot.review ? `${r.count} pictures of ${doc.id}.` : `${r.address}, ${r.width} by ${r.height} pixels.`,
      ...r.marks.map((m) => `${m.n}  ${m.node} (${m.type}) ${m.about}`.trimEnd()),
      ...(r.trouble.length ? ["Words that cannot be read well:", ...r.trouble.slice(0, MANY).map((q) => `- ${q}`), "Move a label with its at or side, or shorten it."] : shot.marks ? [] : ["All words are inside the picture and none cover each other."]),
      ...(shot.beats && r.beats?.length ? [
        "",
        ...r.beats,
        "",
        "Read as a student and a teacher:",
        "1. What is stated but not shown in the picture?",
        "2. Which reason (why) is missing?",
        "3. Which word or symbol is unknown to this reader?",
        '4. Is anything physically wrong (e.g. a stiff body that "bends")?',
        "5. Where in the scene would you point?",
        "Repair what you find with one stem_patch.",
      ] : []),
    ];
    return { image: { type: "image" as const, data: Buffer.from(r.png).toString("base64"), mimeType: "image/png" }, notes };
  };

  server.registerTool("stem_review", {
    title: "Review the finished block, beat by beat",
    description: "Only when somebody asks for a review. First call it with path alone: it shows the start and the end of each story beat in pictures, the words with live numbers, the idea of the beat, and what was measured in the picture (what moved and how far, rows of arrows, covered parts). Compare the words with the facts. Then call it again with answers, one for each beat: what you saw, what is missing, how you repaired it. Answers that name something missing are accepted only after stem_patch has changed the document.",
    inputSchema: z.strictObject({
      path: z.string().max(1000).describe("The saved .json file"),
      answers: z.array(z.strictObject({
        beat: z.string().max(100).describe("The id of the beat"),
        seen: z.string().max(1000).describe("What you saw in its two pictures: the parts by name, and how they changed"),
        missing: z.string().max(1000).describe('What the words say and the picture does not show, or shows otherwise. "nothing" when all is there'),
        fix: z.string().max(1000).optional().describe("What you changed for it"),
      })).min(1).max(16).optional().describe("Only in the second call"),
    }),
    annotations: READS,
  }, async ({ path, answers }, ctx) => {
    try {
      const { doc } = await load({ path });
      const file = await fileOf(folders(), path);
      if (answers) return { content: [text(reviews.answer(file, doc, answers, path))] };
      const r = await pool.run("review", { doc }, ctx.mcpReq.signal);
      reviews.show(file, doc, r.beats);
      const like = JSON.stringify({ path, answers: r.beats.slice(0, 1).map((beat) => ({ beat, seen: "...", missing: "nothing, or what is missing", fix: "..." })) });
      return { content: [
        ...r.sheets.filter((p) => p.png.length < 3_700_000).map((p) => ({ type: "image" as const, data: Buffer.from(p.png).toString("base64"), mimeType: "image/png" })),
        text(`Each beat at its start and its end. The facts are measured in the picture. Where they contradict the words, the picture or the words are wrong.\n\n${r.text}\nAnswer for every beat (${r.beats.join(", ")}). If something is missing, repair it first with one stem_patch. Then your one next call: stem_review with ${like}`),
      ] };
    } catch (e) {
      return failed(e);
    }
  });

  // Several clients show the model only `structuredContent` when there is one, and then the picture is
  // lost. So this tool has no output schema.
  server.registerTool("stem_render", {
    title: "Look at a block",
    description: "Draws what a reader sees, as an image: the scene with its words, and the plots. Lists words that cover each other or leave the picture. Use review: true to see start, middle, end and the ends of the controls on one sheet, beats: true for the story, or t/times/set for specific moments. Give one of path, document and block.",
    inputSchema: z.strictObject({ ...source, ...shotFields }),
    annotations: READS,
  }, async ({ path, document, block, ...shot }, ctx) => {
    try {
      const { doc } = await load({ path, document, block });
      const { image, notes } = await renderDoc(doc, shot, ctx.mcpReq.signal);
      return { content: [image, text(notes.join("\n"))] };
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_describe", {
    title: "Describe a block in words",
    description: "Tells what a document holds, in words: parameters with their ranges, equations, formulas, parts, plots and story. Shorter than the document. Read it before you explain a block or answer a question about it. Give one of path, document and block.",
    inputSchema: z.strictObject(source),
    annotations: READS,
  }, async (a, ctx) => {
    try {
      const description = await pool.run("describe", { doc: (await load(a)).doc }, ctx.mcpReq.signal);
      return { content: [text(description)] };
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_compute", {
    title: "Compute values of the model",
    description: "Works out formulas from the model of a block, at any time and for any parameters. Use it for every number in an answer, and to find good ranges while writing. over gives a table over t or over a parameter. A null is a value that does not exist. Give one of path, document and block.",
    inputSchema: z.strictObject({
      ...source,
      exprs: z.array(z.string().min(1).max(2000)).min(1).max(64).describe('Names or formulas of the model, as in ["x", "m*v^2/2"]'),
      t: number.optional().describe("The moment, 0 by default"),
      set: settings.describe('Parameters for this question, as in {"k": 300}'),
      over: z.strictObject({ name: z.string().max(100).describe('"t" or a parameter'), from: number, to: number, steps: z.number().int().min(1).max(200).optional().describe("10 by default, which gives 11 rows") }).optional(),
    }),
    outputSchema: z.object({ columns: z.array(z.object({ expr: z.string(), unit: z.string().optional() })), rows: z.array(z.array(z.number().nullable())) }),
    annotations: READS,
  }, async ({ path, document, block, ...ask }, ctx) => {
    try {
      const cells = ask.over ? ((ask.over.steps ?? 10) + 1) * (ask.exprs.length + 1) : 0;
      if (cells > 2000) throw new Error(`That is a table of ${cells} numbers, and the most is 2000. Ask for fewer steps or fewer formulas`);
      const { doc } = await load({ path, document, block });
      const r = await pool.run("compute", { doc, ask }, ctx.mcpReq.signal);
      const columns = r.columns.map((expr, i) => ({ expr, ...(r.units[i] ? { unit: r.units[i] } : {}) }));
      const rows = r.rows.map((x) => x.map((v) => (Number.isFinite(v) ? +v.toPrecision(7) : null)));
      return { content: [text([columns.map((c) => (c.unit ? `${c.expr} [${c.unit}]` : c.expr)).join(" | "), ...rows.map((x) => x.map(String).join(" | "))].join("\n"))], structuredContent: { columns, rows } };
    } catch (e) {
      return failed(e);
    }
  });

  // Like `stem_render`, `stem_patch` can return a PNG image when `render` is given, so it has no
  // `outputSchema` (some clients drop images when `outputSchema` is set). When `render` is omitted,
  // it still returns `structuredContent` for backward compatibility.
  server.registerTool("stem_patch", {
    title: "Edit a document",
    description: `Changes a document with a JSON Merge Patch: send only what changes, null deletes. Story beats go by id ({"story": {"beat-id": {...}}}), other lists by position ({"checks": {"0": {...}}}), and a list sent as a list replaces the old one. The result is checked. When render is given and the patch passes, it renders and returns the PNG image and layout report in the same call. Otherwise it returns the new document. With errors nothing has changed, and the answer has the name of a draft: send that as draft with only the repairs. ${write ? "save_to writes the result to a file: the same path, or a new file. An empty patch with save_to keeps an inline document." : "This server does not write files, so keep the returned document yourself."} Give one of path, document, block and draft. After stem_make give only patch: it means that file, saves it, and answers with what is left and a picture of each beat. There it may also change the lesson.`,
    inputSchema: z.strictObject({
      ...source,
      draft: z.string().max(40).optional().describe("The refused change that this patch repairs, as the answer named it"),
      patch: z.record(z.string(), z.unknown()).describe('As in {"params": {"k": {"value": 300}}, "nodes": {"damper": null}}'),
      save_to: z.string().max(1000).optional().describe(write ? "The .json file to write if the result passes. Without it nothing is written" : "Not available: the server was started without --write"),
      render: z.strictObject(shotFields).optional().describe("When the patch passes, render it in the same call and return the PNG image and layout report"),
    }),
    annotations: write ? { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } : READS,
  }, async ({ path: file, document, block, draft: name, patch, save_to: target, render }, ctx) => {
    try {
      // After stem_make nobody has to name the file again
      const free = [file, document, block, name].every((x) => x === undefined);
      // After a refused stem_make some send a part of the document along. It belongs to the kept one
      const part = name === undefined && refused !== undefined && typeof document === "object" && !("stem" in document) ? document : undefined;
      if (part) {
        document = undefined;
        patch = joined(part, patch);
      }
      // Naming the file of the refused change means that change, which was said to be kept
      const same = name === undefined && refused !== undefined && file !== undefined && drafts.get(refused)?.made === file;
      const draft = name ?? (free || part || same ? refused : undefined);
      const kept = draft === undefined ? undefined : drafts.get(draft);
      if (draft !== undefined && !kept?.made && [file, document, block].some((x) => x !== undefined)) throw new Error('Give "draft" without "path", "document" and "block": it holds the whole document');
      if (draft !== undefined && !kept) throw new Error(`There is no draft "${draft}" any more. Send the whole patch again, on the document itself`);
      const path = kept ? kept.path : free ? last : file;
      const real = path === undefined || !write ? undefined : await fileOf(folders(), path).catch(() => undefined);
      const save_to = target ?? kept?.made ?? (real !== undefined && made.has(real) ? path : undefined);
      if (save_to !== undefined) {
        if (!write) throw new Error('This server may not write files. Leave out "save_to" and store the returned document with your own file tools, or ask the user to start the server with --write');
        await mayWrite(folders(), save_to, path);
      }
      const big = tooLarge(patch);
      if (big) throw new Error(`The patch: ${big}`);
      const old = kept ?? (await load({ path, document, block }));
      // The short answer has a picture of each beat already, so "render" adds nothing to it
      const before = save_to === undefined ? undefined : made.get(await fileOf(folders(), save_to));
      if (kept?.made !== undefined || before) {
        const m = await pool.run("make", { doc: old.doc, patch: patch as Patch, lesson: kept?.lesson ?? before?.lesson, seconds: pool.seconds }, ctx.mcpReq.signal);
        if (draft !== undefined) drafts.delete(draft);
        return await deliver(m, save_to, path === undefined ? undefined : { path, text: old.text! });
      }
      const { doc, report: full } = await pool.run("patch", { doc: old.doc, patch: patch as Patch }, ctx.mcpReq.signal);
      const r = plainReport(doc, full);
      if (!r.ok) {
        const name = keep({ doc, path, text: old.text });
        if (draft !== undefined) drafts.delete(draft);
        return { content: [text([`Nothing changed. Your change is kept as "${name}". Fix these, and send only the repairs, with draft: "${name}" in place of the document:`, ...inWords(r)].join("\n"))], structuredContent: { ...r, draft: name }, isError: true };
      }
      // Drawn before anything is written, so that an error always means that nothing has changed
      const drawn = render === undefined ? undefined : await renderDoc(doc, render, ctx.mcpReq.signal).catch((e: Error) => {
        throw new Error(`The change passes the check, but it was not saved, because it could not be drawn: ${e.message}. Send it again with another render, or without`);
      });
      if (save_to !== undefined) {
        await writeText(folders(), save_to, print(doc), path === undefined ? undefined : { path, text: old.text! });
      }
      if (draft !== undefined) drafts.delete(draft);
      const echo = save_to === undefined && !(write && path !== undefined);
      if (drawn) {
        const { image, notes } = drawn;
        const head = save_to !== undefined ? `Saved to ${save_to}.` : write && path !== undefined ? "It passes, but nothing was saved because save_to was omitted. Pass save_to to write the file." : "It passes. No file was written.";
        const step = stage(doc);
        const lesson = unled(doc, r.ok, save_to ?? path);
        const content: CallToolResult["content"] = [image, text([head, ...inWords(r), ...notes, ...(lesson ? [lesson] : []), ...(step ? [step] : [])].join("\n"))];
        if (echo) content.push({ type: "text", text: print(doc) });
        return { content };
      }
      if (save_to !== undefined) {
        const blind = patch.nodes ? "You have not seen this change yet. Look at it with stem_render before you go on, and pass render with the next patch" : undefined;
        const stageNow = stage(doc);
        const step = [blind, stageNow].filter((x) => x !== undefined).join(". ");
        const lesson = r.laws.length || !doc.story?.length ? unled(doc, r.ok, save_to) : undefined;
        return { content: [text([`Saved to ${save_to}.`, ...inWords(r), ...(lesson ? [lesson] : []), ...(step ? [step] : [])].join("\n"))], structuredContent: { ...todo(r), ...(step ? { stage: step } : {}), ...r, saved: save_to } };
      }
      if (!echo) {
        const lesson = doc.story?.length ? undefined : unled(doc, r.ok, path);
        return { content: [text(["It passes, but nothing was saved because save_to was omitted. Pass save_to to write the file.", ...inWords(r), ...(lesson ? [`After it is saved: ${lesson}`] : [])].join("\n"))], structuredContent: { ...todo(r), ...r } };
      }
      // The document last and alone, so that it can be copied
      return { content: [text(["It passes. The new document follows. No file was written.", ...inWords(r)].join("\n")), { type: "text", text: print(doc) }], structuredContent: { ...r, document: doc as unknown as Record<string, unknown> } };
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_scaffold", {
    title: "Start the file of a block",
    description: `Turns a plan of stem_plan into a skeleton: its title, controls, ideas and beats, with "TODO:" where something is still to be written, and nothing from another topic. Then fill it stage by stage with stem_patch. Without a plan, archetype (${ARCHETYPES.join(", ")}) gives a finished example about another topic instead. ${write ? "save_to writes the skeleton to a new .json file." : "This server does not write files, so keep the returned document yourself."}`,
    inputSchema: z.strictObject({
      plan: z.string().max(40).optional().describe("The name of the plan, as stem_plan gave it"),
      archetype: z.enum(ARCHETYPES).optional().describe("Only without a plan: the kind of finished example"),
      id: z.string().max(100).optional().describe("Optional document id"),
      title: z.string().max(200).optional().describe("Optional document title"),
      save_to: z.string().max(1000).optional().describe(write ? "New .json file to write the skeleton to (its folder must already exist)" : "Not available: the server was started without --write"),
    }),
    outputSchema: z.object({
      plan: z.string().optional(),
      archetype: z.enum(ARCHETYPES).optional(),
      next: z.string().optional().describe("The next stage"),
      saved: z.string().optional().describe("The file that was written"),
      document: z.record(z.string(), z.unknown()).optional().describe("The starter document, when it was not saved"),
    }),
    annotations: write ? { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } : READS,
  }, async ({ plan, archetype, id, title, save_to }) => {
    try {
      if ((plan === undefined) === (archetype === undefined)) throw new Error('Give "plan", the name that stem_plan gave, or else "archetype" for an example about another topic');
      const kept = plan === undefined ? undefined : plans.get(plan);
      if (plan !== undefined && !kept) throw new Error(`There is no plan "${plan}". Call stem_plan first, and pass the name that it gives`);
      const gaps = kept ? planGaps(kept) : [];
      if (gaps.length) throw new Error(`The plan is not whole yet. Repair it with stem_plan, plan: "${plan}":\n${gaps.map((g) => `- ${g}`).join("\n")}`);
      if (save_to !== undefined) {
        if (!write) throw new Error('This server may not write files. Leave out "save_to" and store the returned document with your own file tools, or ask the user to start the server with --write');
        await mayWrite(folders(), save_to);
      }
      const doc = kept ? skeleton(title === undefined ? kept : { ...kept, title }, id) : scaffold(archetype!, { id, title });
      const from = plan === undefined ? { archetype } : { plan, next: stage(doc) };
      const what = plan === undefined ? `The example "${archetype}"` : "The skeleton of your plan";
      const then = plan === undefined ? "Edit it with stem_patch." : `${stage(doc)}.`;
      if (save_to !== undefined) {
        await writeText(folders(), save_to, print(doc));
        return { content: [text(`${what} is in ${save_to}. ${then}`)], structuredContent: { ...from, saved: save_to } };
      }
      return {
        content: [text(`${what} follows. No file was written. ${then}`), { type: "text", text: print(doc) }],
        structuredContent: { ...from, document: doc as unknown as Record<string, unknown> },
      };
    } catch (e) {
      return failed(e);
    }
  });

  // ------------------------------------------------------------------ resources and prompts

  server.registerResource("skill", "stemblocks://skill", { title: "How to write a StemBlocks document", description: "The skill: plan, order of work, model, scene, story, edits", mimeType: "text/markdown" }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: skill() }] }));
  server.registerResource("schema", "stemblocks://schema", { title: "JSON Schema of a document", description: "For editors and for structured output. It is large: stem_guide says the same in short", mimeType: "application/schema+json" }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: "application/schema+json", text: JSON.stringify(docSchema()) }] }));
  server.registerResource("block", new ResourceTemplate("stemblocks://blocks/{id}", {
    list: async () => ({ resources: samples().map((s) => ({ uri: `stemblocks://blocks/${s.id}`, name: s.id, title: s.title, description: s.about, mimeType: "application/json" })) }),
    complete: { id: (v) => samples().map((s) => s.id).filter((id) => id.startsWith(v)) },
  }), { title: "Bundled block", description: "A finished document", mimeType: "application/json" }, async (uri, { id }) => {
    const s = samples().find((x) => x.id === id);
    if (!s) throw new ResourceNotFoundError(uri.href);
    return { contents: [{ uri: uri.href, mimeType: "application/json", text: s.text }] };
  });

  const ask = (s: string) => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text: s } }] });
  server.registerPrompt("explain_phenomenon", {
    title: "Explain a phenomenon", description: "Write a new block that explains a physical phenomenon with a model the reader can play",
    argsSchema: z.object({ phenomenon: z.string().max(2000).describe("What to explain, as in: why a spinning top does not fall"), readers: z.string().max(500).optional().describe("Who reads it, as in: first-year engineering students"), file: z.string().max(1000).optional().describe("The .json file to write") }),
  }, ({ phenomenon, readers, file }) => ask(`Write a StemBlocks document that explains this phenomenon: ${phenomenon}
Readers: ${readers || "first-year students of science or engineering"}.

1. Read stem_guide with topics ["skill"].
2. Ask stem_guide once for the fields of every node type that you will use.
3. Call stem_make once, with the model, its checks, the scene and the lesson${file ? `, and save_to: ${JSON.stringify(file)}` : ""}.
4. Look at the picture that it returns: is each idea seen without the words? Send what is missing, and what the answer names, in one stem_patch. At most two.
Then tell me in a few sentences what the block shows and which changes are worth trying, with numbers from stem_compute.`));
  server.registerPrompt("review_block", {
    title: "Review a block", description: "Check a block for its physics, its picture and its text, and propose changes",
    argsSchema: z.object({ block: completable(z.string().max(1000).describe("A .json file, or the id of a bundled block"), (v) => samples().map((s) => s.id).filter((id) => id.startsWith(v ?? ""))) }),
  }, ({ block }) => {
    const one = samples().some((s) => s.id === block) ? `block: ${JSON.stringify(block)}` : `path: ${JSON.stringify(block)}`;
    return ask(`Review the StemBlocks document with ${one}. Change nothing yet.

1. Read it with stem_describe, and stem_guide with topics ["skill"] for what a good block is.
2. Physics: run stem_check with prove: true. Do the checks test a law that would fail if the model were wrong? Compare one or two values from stem_compute with a calculation of your own, also at the ends of the ranges.
3. Picture: use stem_render in each view, at the first, a middle and the last moment, and dark once. What is hidden, crowded or misleading?
4. Story: render it with beats: true. Does each beat have one idea, and does the scene show what the text says? Does anything give an answer away before the question?
5. List what you found, the most serious first: where it is, why it matters to a reader, and a patch for stem_patch that repairs it. Say so if a part is good as it is.`);
  });
  return server;
}
