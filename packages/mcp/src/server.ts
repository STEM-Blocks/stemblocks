/** The tools, resources and prompts. The core does the work, and `Pool` keeps it in bounds. */
import { conversion, print, type Issue, type Patch, type StemDoc } from "@sulur/stemblocks";
import { defaultMode, nearest } from "@sulur/stemblocks/internal";
import { docSchema, formatList, formatOf, lessonGaps, noFormat, NODE_TYPES, partOf, proofInWords, SECTIONS, tooLarge, type Proof } from "@sulur/stemblocks/node";
import { completable, McpServer, ResourceNotFoundError, ResourceTemplate, type CallToolResult } from "@modelcontextprotocol/server";
import { AsyncLocalStorage } from "node:async_hooks";
import { fileURLToPath } from "node:url";
import * as z from "zod/v4";
import pkg from "../package.json" with { type: "json" };
import { guide as guideOf, guides, samples, search, skill } from "./assets.ts";
import { mayWrite, readText, rootsOf, writeText, type Roots } from "./files.ts";
import type { Pool } from "./pool.ts";
import { ARCHETYPES, scaffold } from "./scaffold.ts";

export const VERSION: string = pkg.version;
export type Setup = { roots: Roots; pool: Pool; /** Files may be written */ write?: boolean; /** The app says with each call in which folder it works, and that one counts */ workspace?: boolean };

const INSTRUCTIONS = `StemBlocks turns a JSON document into an interactive physics model. These tools write, check, look at and edit such documents.

To write a block:
1. If you have not read the skill yet, call stem_guide with topics ["skill"]. (Do not ask for "skill" again once it is in context.) Use stem_blocks to find a close bundled block and read only the sections you need with only: ["nodes", "view", "plots"].
2. Ask stem_guide once for all sections and node types you need, with "nodes" and "paint", and never guess a field.
3. Start from stem_scaffold (ode-2d, ode-3d, graph, vectors-3d, circuit, pde-1d, statics, optics, granular) or write params, states/vars and checks first and run stem_check.
4. Iterate with stem_patch (always pass save_to for files; pass render to check, save and look in one call). Fix every error and visible warning.
5. Write the lesson: a story of four to six beats that leads the reader (look, predict, why, compare, rule). Write learn first: what the reader can say afterwards and why, with a beat for each. A model with sliders alone teaches nobody.
6. Before finishing, call stem_render with review: true and once more with beats: true to inspect start, middle, end and the ends of the controls, and check every item the task asked for.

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
const MOST = 8;

// ------------------------------------------------------------------ what goes in and out

const source = {
  path: z.string().max(1000).optional().describe("A .json file with the document, relative to the folder of the server or absolute. Shorter than sending the document"),
  document: z.union([z.record(z.string(), z.unknown()), z.string()]).optional().describe("The whole document inline, as a JSON object. Omit when using path, block or draft"),
  block: z.string().max(100).optional().describe("The id of a bundled block, as stem_blocks lists them. Omit when using path, document or draft"),
};
const ONLY = z.array(z.string().max(200)).min(1).max(24).optional().describe('Only these sections or entries, as in ["params", "vars", "nodes.rod"]');
/** Refused changes that wait for their repair, the newest last. They live as long as the server. */
const drafts = new Map<string, { doc: StemDoc; path?: string; text?: string }>();
const keep = (d: { doc: StemDoc; path?: string; text?: string }): string => {
  const id = `draft-${crypto.randomUUID().slice(0, 8)}`;
  drafts.set(id, d);
  if (drafts.size > 8) drafts.delete(drafts.keys().next().value!);
  return id;
};
type Source = { path?: string; document?: Record<string, unknown> | string; block?: string };
const number = z.number().finite();
const settings = z.record(z.string(), number).optional();
const issue = z.object({ level: z.enum(["error", "warning"]), path: z.string().describe("Where in the document"), message: z.string(), hint: z.string().optional() });
const report = {
  ok: z.boolean().describe("No errors. There may be warnings"),
  issues: z.array(issue), more: z.number().optional().describe("Further issues that are not in the list"),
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
const priority = (i: Issue) => i.level === "error" ? 0
  : /already prints|vertical arrow|leave[s]? the picture|never drawn|always hidden|overlap|arrow scale|too short|mostly hidden|line up with the axes|point the wrong way|grows to|no label and no legend|returns 0 in its excluded/.test(i.message) ? 1
  : /is not used|^Draws |points typed by hand|labelled objects stand|^Says little|font of a PNG/.test(i.message) ? 3 : 2;
const plainReport = (full: { ok: boolean; issues: Issue[]; laws: { about: string; settings: number; worst: number }[] }) => {
  const issues = full.issues.filter((i) => priority(i) < 3).sort((a, b) => priority(a) - priority(b));
  const r = { ...full, issues };
  return {
  ok: r.ok,
  // Errors first, so that none is cut
  issues: r.issues.slice(0, MANY).map(({ level, path, message, hint }) => {
    if (path === "readouts" || (path.startsWith("readouts.") && message.startsWith("Unknown name"))) hint = 'Use ["v", {"expr":"2*v","label":"Double"}]. Define each name in params, vars or states';
    if (/^plots\.[^.]+\.points$/.test(path)) hint = 'Use {"p":{"x":"angle","y":"M"}}';
    if (/^checks\.\d+\.with\./.test(path)) hint = "Use plain numbers in with. Put formulas in expr or equals";
    if (path.endsWith(".side") && message.startsWith("Unknown field")) hint = "Remove side. Names move automatically";
    return { level, path, message, ...(hint ? { hint } : {}) };
  }),
  ...(r.issues.length > MANY ? { more: r.issues.length - MANY } : {}),
  laws: r.laws.map((l) => ({ about: l.about, settings: l.settings, worst: Number.isFinite(l.worst) ? l.worst : null })),
  };
};
/** What is still wrong for a reader, first of all that is said. "It passes" alone is read as "it is finished". */
const unfinished = (r: ReturnType<typeof plainReport>): string | undefined => {
  const n = r.issues.filter((i) => i.level === "warning").length + (r.more ?? 0);
  return r.ok && n ? `NOT FINISHED: a reader sees ${n === 1 ? "the fault" : `the ${n} faults`} below. Each hint says what to write. Send ${n === 1 ? "it" : "them all"} with stem_patch before you build or report. Leave one only when its hint cannot apply here` : undefined;
};
const todo = (r: ReturnType<typeof plainReport>) => { const next = unfinished(r); return next ? { next } : {}; };
/** What the document still lacks for a reader who is alone with it. Said last, when the model holds, because the lesson comes after it. */
const unled = (doc: StemDoc, ok: boolean): string | undefined => {
  const gaps = ok ? lessonGaps(doc) : [];
  return gaps.length ? `NOT A LESSON YET: ${gaps.join(". ")}. Send it with stem_patch and look at it with stem_render (beats: true). Leave it out only when the user asked for a bare figure` : undefined;
};
const inWords = (r: ReturnType<typeof plainReport>) => {
  const left = unfinished(r);
  const out = [...(left ? [`${left}:`] : []), ...r.issues.map((i) => line(i)), ...(r.more ? [`and ${r.more} more`] : [])];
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
  server.registerTool("stem_guide", {
    title: "Guide to the document format",
    description: "Explains the StemBlocks document format. Without topics it lists all sections and node types. Topics: \"skill\" (how to plan, write and check a good block: read it first), \"formulas\", \"fluids\", \"nodes\", \"paint\", a guide named by the skill, any section (\"params\", \"plots\", \"story\", ...), any node type (\"box\", \"arrow\", ...), or \"<topic>.<field>\" / \"<topic>.all\" for full details. Ask for several at once; topics already shown are not repeated.",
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
    if (!topics?.length) parts.push(`${formatList(doc)}\n\nAsk again with topics for the fields: a section, a node type, "nodes" for what every node takes, "paint" for colour and labels, "formulas" for the functions, "skill" for how to write a good block.`);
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
      const s = t === "skill" ? skill() : file ? guideOf(file) : formatOf(t, doc, true) ?? guideOf(t);
      if (s === undefined) missing.push(t);
      else {
        if (!own) told.add(key);
        let out = s.replace(/See: format ([\w.<>-]+)/g, 'See the topic "$1"');
        // Do not repeat the common-fields footer once `nodes` or a prior node type already mentioned it
        if (NODE_TYPES.includes(t)) {
          if (told.has("nodes") || told.has("__node_common__")) out = out.replace(/\nLike every node it also takes [^\n]+$/, "");
          else told.add("__node_common__");
          if (told.has("paint")) out = out.replace(/: See the topic "paint"$/m, " (paint)");
        }
        parts.push(out);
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
      const r = plainReport(await pool.run("check", { doc }, ctx.mcpReq.signal));
      const bare = !Object.keys(doc.nodes ?? {}).length;
      let proof: Proof | undefined;
      if (r.ok && r.laws.length && (prove ?? !bare)) try {
        proof = await pool.run("prove", { doc, seconds: prove ? pool.seconds * 0.6 : Math.min(3, pool.seconds * 0.3) }, ctx.mcpReq.signal);
      } catch (e) {
        // Nobody asked for it, so the report still counts
        if (prove || ctx.mcpReq.signal.aborted) throw e;
      }
      const left = unfinished(r);
      const lesson = bare || !r.laws.length ? undefined : unled(doc, r.ok);
      const next = !r.ok ? "Fix the errors, then check again. stem_guide gives the fields of a section or node type"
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
    description: `Changes a document with a JSON Merge Patch: send only what changes, null deletes. Story beats go by id ({"story": {"beat-id": {...}}}), other lists by position ({"checks": {"0": {...}}}), and a list sent as a list replaces the old one. The result is checked. When render is given and the patch passes, it renders and returns the PNG image and layout report in the same call. Otherwise it returns the new document. With errors nothing has changed, and the answer has the name of a draft: send that as draft with only the repairs. ${write ? "save_to writes the result to a file: the same path, or a new file. An empty patch with save_to keeps an inline document." : "This server does not write files, so keep the returned document yourself."} Give one of path, document, block and draft.`,
    inputSchema: z.strictObject({
      ...source,
      draft: z.string().max(40).optional().describe("The refused change that this patch repairs, as the answer named it"),
      patch: z.record(z.string(), z.unknown()).describe('As in {"params": {"k": {"value": 300}}, "nodes": {"damper": null}}'),
      save_to: z.string().max(1000).optional().describe(write ? "The .json file to write if the result passes. Without it nothing is written" : "Not available: the server was started without --write"),
      render: z.strictObject(shotFields).optional().describe("When the patch passes, render it in the same call and return the PNG image and layout report"),
    }),
    annotations: write ? { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } : READS,
  }, async ({ path: file, document, block, draft, patch, save_to, render }, ctx) => {
    try {
      const kept = draft === undefined ? undefined : drafts.get(draft);
      if (draft !== undefined && [file, document, block].some((x) => x !== undefined)) throw new Error('Give "draft" without "path", "document" and "block": it holds the whole document');
      if (draft !== undefined && !kept) throw new Error(`There is no draft "${draft}" any more. Send the whole patch again, on the document itself`);
      const path = kept ? kept.path : file;
      if (save_to !== undefined) {
        if (!write) throw new Error('This server may not write files. Leave out "save_to" and store the returned document with your own file tools, or ask the user to start the server with --write');
        await mayWrite(folders(), save_to, path);
      }
      const big = tooLarge(patch);
      if (big) throw new Error(`The patch: ${big}`);
      const old = kept ?? (await load({ path, document, block }));
      const { doc, report: full } = await pool.run("patch", { doc: old.doc, patch: patch as Patch }, ctx.mcpReq.signal);
      const r = plainReport(full);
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
        const lesson = unled(doc, r.ok);
        const content: CallToolResult["content"] = [image, text([head, ...inWords(r), ...notes, ...(lesson ? [lesson] : [])].join("\n"))];
        if (echo) content.push({ type: "text", text: print(doc) });
        return { content };
      }
      if (save_to !== undefined) {
        return { content: [text([`Saved to ${save_to}.`, ...inWords(r), ...(!r.issues.length && r.laws.length ? ["Inspect with stem_render (review: true) and verify the task's list before finishing."] : []), ...(r.laws.length && unled(doc, r.ok) ? [unled(doc, r.ok)!] : [])].join("\n"))], structuredContent: { ...todo(r), ...r, saved: save_to } };
      }
      if (!echo) {
        return { content: [text(["It passes, but nothing was saved because save_to was omitted. Pass save_to to write the file.", ...inWords(r)].join("\n"))], structuredContent: { ...todo(r), ...r } };
      }
      // The document last and alone, so that it can be copied
      return { content: [text(["It passes. The new document follows. No file was written.", ...inWords(r)].join("\n")), { type: "text", text: print(doc) }], structuredContent: { ...r, document: doc as unknown as Record<string, unknown> } };
    } catch (e) {
      return failed(e);
    }
  });

  server.registerTool("stem_scaffold", {
    title: "Create a starter block skeleton",
    description: `Returns a minimal, valid StemBlocks document skeleton for an archetype (${ARCHETYPES.join(", ")}) that already passes stem_check (params, vars/states/fields, nodes, plots, equations with terms, checks, story). Start from it and iterate with stem_patch. ${write ? "save_to writes the skeleton to a new .json file." : "This server does not write files, so keep the returned document yourself."}`,
    inputSchema: z.strictObject({
      archetype: z.enum(ARCHETYPES).describe("The kind of model to start from"),
      id: z.string().max(100).optional().describe("Optional document id"),
      title: z.string().max(200).optional().describe("Optional document title"),
      save_to: z.string().max(1000).optional().describe(write ? "New .json file to write the skeleton to (its folder must already exist)" : "Not available: the server was started without --write"),
    }),
    outputSchema: z.object({
      archetype: z.enum(ARCHETYPES),
      saved: z.string().optional().describe("The file that was written"),
      document: z.record(z.string(), z.unknown()).optional().describe("The starter document, when it was not saved"),
    }),
    annotations: write ? { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } : READS,
  }, async ({ archetype, id, title, save_to }) => {
    try {
      if (save_to !== undefined) {
        if (!write) throw new Error('This server may not write files. Leave out "save_to" and store the returned document with your own file tools, or ask the user to start the server with --write');
        await mayWrite(folders(), save_to);
      }
      const doc = scaffold(archetype, { id, title });
      if (save_to !== undefined) {
        await writeText(folders(), save_to, print(doc));
        return { content: [text(`Scaffolded ${archetype} to ${save_to}. Edit it with stem_patch.`)], structuredContent: { archetype, saved: save_to } };
      }
      return {
        content: [text(`Scaffolded ${archetype}. Edit it with stem_patch.`), { type: "text", text: print(doc) }],
        structuredContent: { archetype, document: doc as unknown as Record<string, unknown> },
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

1. Read stem_guide with topics ["skill"], then look for a similar bundled block with stem_blocks and read one.
2. Say in one line each: what these readers get wrong today, the real object that shows it, the quantity that must be visible, and the law that would fail if the model were wrong.
3. Write the model with its checks and run stem_check until the physics holds.
4. Add the parts. Look at them with stem_render in each view, and at the first, a middle and the last moment.
5. Add the story as the skill says under "The lesson": look, predict, why, compare, rule. Render it with beats: true and read it as a student would.
6. Run stem_check with prove: true, which tries every formula. Add checks for the formulas that none covers, and fix what is left. ${file ? `Keep the document in ${file}.` : "Give me the finished document."}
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
