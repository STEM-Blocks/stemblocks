/** The work of the tools, all of it by the core. It runs in a worker, so a hard document stops nothing else. */
import { applyPatch, Stem, type Patch, type StemDoc } from "@sulur/stemblocks";
import { compute, describe, type Question } from "@sulur/stemblocks/agent";
import { ranked, aim, check, draw, ends, lessonGaps, mend, moreErrors, pathIn, png, prove, relearned, review, reviewInWords, written, type Drawn, type Proof, type Report, type Shot } from "@sulur/stemblocks/node";

const open = (doc: StemDoc) => new Stem(doc, { calm: true });
/** What is left for the author after all that could be repaired by itself. */
/** A change may also be one of the lesson, although the document holds the story that came out of it. */
function changed(doc: StemDoc, patch: Patch, lesson?: Record<string, unknown>): { doc: StemDoc; lesson?: Record<string, unknown> } {
  const { lesson: to, ...rest } = patch as Record<string, unknown>;
  if (typeof to !== "object" || to === null || !lesson) return { doc: applyPatch(doc, to === null ? (rest as Patch) : patch), lesson };
  const { learn, ...more } = to as Record<string, unknown>;
  const own = { ...rest, ...(learn === undefined || "learn" in rest ? {} : { learn }) } as Patch;
  const now = lessonAfter(lesson, more);
  const { story, learn: ideas, ...model } = own as Record<string, unknown>;
  const told = Object.keys(more).length ? relearned(applyPatch(doc, model as Patch), lesson, now) : applyPatch(doc, model as Patch);
  return { lesson: now, doc: applyPatch(told, { ...(isObj(story) || Array.isArray(story) ? { story } : {}), ...(ideas === undefined ? {} : { learn: ideas }) } as Patch) };
}
/**
 * A place and a width that a change types for the whole picture are kept only when they come closer than the scene does by
 * itself. Otherwise they leave it empty, and what moves runs out of it.
 */
function framed(doc: StemDoc, patch: unknown): { doc: StemDoc; notes: string[] } {
  const view = isObj(patch) && isObj(patch.view) ? patch.view : {};
  if (!("center" in view) && !("width" in view)) return { doc, notes: [] };
  const { center: _, width: __, ...rest } = doc.view ?? {};
  const free = { ...doc, view: rest } as StemDoc;
  const wide = (d: StemDoc) => { const s = open(d); return s.camera().width; };
  try {
    if (wide(doc) < wide(free) * 0.95) return { doc, notes: [] };
  } catch {
    return { doc, notes: [] };
  }
  return { doc: free, notes: ["view: center and width taken out, because the scene by itself is larger in the picture"] };
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** The lesson with its change: ideas go by their place, as all lists without names do. */
function lessonAfter(lesson: Record<string, unknown>, change: unknown): Record<string, unknown> {
  const merge = (a: unknown, b: unknown): unknown => {
    if (!isObj(b)) return b;
    if (Array.isArray(a)) return a.flatMap((x, i) => (String(i) in b ? (b[i] === null ? [] : [merge(x, b[i])]) : [x]));
    const out = { ...(isObj(a) ? a : {}) };
    for (const [k, v] of Object.entries(b)) if (v === null) delete out[k];
    else out[k] = merge(out[k], v);
    return out;
  };
  return merge(lesson, change) as Record<string, unknown>;
}

const reframed = (c: ReturnType<typeof changed>, patch: unknown) => ({ ...c, ...framed(c.doc, patch) });

export type Made = { doc: StemDoc; /** What the story came from, for later changes of it */ lesson?: Record<string, unknown>; /** What was changed without asking */ notes: string[]; /** It can be drawn, so it may be saved */ runs: boolean; errors: string[]; /** What a reader would notice, the most important first */ points: string[]; sheet?: Uint8Array };
const said = (doc: StemDoc, i: { path: string; message: string; hint?: string }, paths = [i.path]) => `${paths.slice(0, 4).map((p) => pathIn(doc, p)).join(", ") || "the document"}${paths.length > 4 ? ` and ${paths.length - 4} more` : ""}: ${i.message}${i.hint ? `. ${i.hint}` : ""}`;
/** With all its errors, also those that a first one hides */
const whole = (doc: StemDoc): Report => {
  const r = check(doc);
  return r.ok ? r : { ...r, issues: [...r.issues, ...moreErrors(doc, r.issues)] };
};
const JOBS = {
  check: ({ doc }: { doc: StemDoc }): Report => whole(doc),
  prove: ({ doc, seconds }: { doc: StemDoc; seconds: number }): Proof => prove(doc, seconds),
  describe: ({ doc }: { doc: StemDoc }): string => describe(open(doc).block),
  compute: ({ doc, ask }: { doc: StemDoc; ask: Question }): ReturnType<typeof compute> => {
    const names = Object.keys(doc.params ?? {});
    const s = open(doc);
    const unknown = Object.keys(ask.set ?? {}).filter((n) => !names.includes(n));
    if (unknown.length) throw new Error(`No parameter ${unknown.join(", ")}. There is ${names.join(", ") || "none"}`);
    return compute(s, { ...ask, t: ask.t ?? 0 });
  },
  render: ({ doc, shot }: { doc: StemDoc; shot: Shot }): Omit<Drawn, "picture"> & { png: Uint8Array; width: number; height: number; address: string } => {
    const s = open(doc);
    aim(s, shot);
    const { picture, ...rest } = draw(s, shot);
    return { ...rest, png: png(picture), width: picture.width, height: picture.height, address: s.cite() };
  },
  review: ({ doc }: { doc: StemDoc }): { text: string; beats: string[]; sheets: { png: Uint8Array; width: number; height: number }[] } => {
    const r = review(open(doc));
    return { text: reviewInWords(r), beats: r.beats.map((b) => b.id), sheets: r.sheets.map((p) => ({ png: png(p), width: p.width, height: p.height })) };
  },
  make: ({ input, doc: old, patch, lesson, seconds }: { /** What stem_make got */ input?: Record<string, unknown>; /** Or a document and its change */ doc?: StemDoc; patch?: Patch; /** The lesson that the document was made from */ lesson?: Record<string, unknown>; seconds: number }): Made => {
    const first = input ? { ...written(input), lesson: isObj(input.lesson) ? input.lesson : undefined } : reframed(changed(old!, patch!, lesson), patch);
    const { doc, notes, hints, report } = mend(first.doc, seconds * 500, patch);
    const errors = ranked(report.issues.filter((i) => i.level === "error"), 50).now.map((i) => said(doc, i, i.paths));
    let s: Stem | undefined;
    try {
      s = open(doc);
    } catch {
      return { doc, lesson: first.lesson, notes: [...first.notes, ...notes], runs: false, errors, points: [] };
    }
    const { picture, trouble } = ends(s);
    const warned = ranked(report.issues.filter((i) => i.level === "warning"), 50).now.filter((i) => i.weight < 3
      // Said once. Whoever leaves it so draws the scene to its own scale on purpose
      && !(patch && i.message.startsWith("Moving this control clearly changes the readouts, but")));
    // In the words of the lesson, which is what the author wrote
    const gaps = lessonGaps(doc).map((g) => !first.lesson ? g
      : g.startsWith("No beat asks for a guess") ? 'The lesson has no "predict". Send {"lesson": {"predict": {"question", "right": {"text", "reply"}, "wrong": [{"text", "reply"}]}}}, about what people get wrong'
      : g.startsWith("No beat puts two cases") ? 'The lesson has no "compare". Send {"lesson": {"compare": {"say", "set": {...}, "against": {...}}}}, with one control at two values that look different'
      : g);
    const points = [
      ...warned.filter((i) => i.weight === 1).map((i) => said(doc, i, i.paths)),
      ...hints,
      // A test for an idea changes nothing that a reader sees, and is not worth a call
      // And the rule stands still on purpose: what there is to watch there comes from a control. The pale case names what is changed
      ...gaps.filter((g) => !g.includes("has `holds`") && !/^Beat "[^"]+" .*watch motion|^Beat "compare" .*without naming it/.test(g)),
      ...warned.filter((i) => i.weight === 2).map((i) => said(doc, i, i.paths)),
      ...(report.issues.some((i) => /^Words |overlap|cover each other/.test(i.message)) ? [] : trouble.slice(0, 2).map((q) => `Words that cannot be read, ${q}`)),
    ];
    // Play that is shorter than what was written looks like a fault to whoever counts the seconds
    const [plays, long] = [s.duration, s.sim.written];
    const early = input && plays < long * 0.999 ? [`play ends at ${+plays.toPrecision(3)} of ${+long.toPrecision(3)}, when the last body is down and lies there. The model goes on: seek, stem_compute and stem_render reach every moment`] : [];
    return { doc, lesson: first.lesson, notes: [...first.notes, ...notes, ...early], runs: true, errors, points, sheet: png(picture) };
  },
  patch: ({ doc, patch }: { doc: StemDoc; patch: Patch }): { doc: StemDoc; report: Report } => {
    const next = applyPatch(doc, patch);
    return { doc: next, report: whole(next) };
  },
};
export type Jobs = { [K in keyof typeof JOBS]: { ask: Parameters<(typeof JOBS)[K]>[0]; answer: ReturnType<(typeof JOBS)[K]> } };
export const work = <K extends keyof Jobs>(name: K, ask: Jobs[K]["ask"]): Jobs[K]["answer"] => (JOBS[name] as (a: Jobs[K]["ask"]) => Jobs[K]["answer"])(ask);
