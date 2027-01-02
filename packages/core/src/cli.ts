#!/usr/bin/env node
/**
 * The command line: check a block, look at it, ask it, edit it. Made for an agent that writes
 * blocks without a browser, and as useful to a person.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { parseArgs } from "node:util";
import { parentPort, Worker, workerData } from "node:worker_threads";
import { compute, describe } from "./agent.ts";
import { check } from "./check.ts";
import { proofInWords, prove } from "./proof.ts";
import { formatList, formatOf, noFormat } from "./format.ts";
import { applyPatch, partOf, print, type Patch } from "./patch.ts";
import { moreErrors } from "./repair.ts";
import { lessonGaps } from "./lesson.ts";
import { mend, pathIn, written } from "./make.ts";
import { aim, draw, ends, fadeOf, png, review, reviewInWords, widthOf, type Shot } from "./render.ts";
import { docSchema } from "./spec.ts";
import { Stem } from "./stem.ts";
import { toSvg } from "./svg.ts";
import { pick } from "./text.ts";
import { conversion } from "./units.ts";
import type { Face, Issue, Mode, StemDoc } from "./types.ts";

const HELP = `stemblocks <command>

  data <words>                     Physical properties: search, or read an id. A fluid needs --kelvin 300.
                                   Constants by symbol: data g, R, k_B. Conversions: data 100 psi in kPa
                                   --property mu --as air_mu gives a hidden parameter with its source,
                                   and with --curve T a function air_mu(T). --into file.json adds it, and --write saves
  check <files...>                 Names, units, numbers, physics and layout. Exits with 1 on an error
  prove <file>                     Makes each formula 10 % wrong and names those that no check notices
  render <file> [-o out.png]       What a reader sees: the scene with its words, and the plots. PNG, or the scene as SVG.
                                   Lists words that cover each other or leave the picture
      --t 2.4  --set k=300,m=2     A moment and settings. --set may come several times
      --pin k=150                  Another setting beside it: pale in the scene, dashed in the plots
      --beat <id>                  What a story beat shows at its end
      --beats                      Every beat on one sheet, with its question first if it has one
      --times 0,0.5,2              Several moments on one sheet
      --review                     Start, middle, end and the ends of the controls on one sheet
      --marks                      Numbers on the parts instead, and a list of what they are
      --view 2d|iso|3d  --from front|top|side  --explode 1  --dark  --phone  --width 900  --plain (only the scene, no words)
      --at "stem:id?t=2.4&k=300"   A cited moment
  make <file> [-o out.json]        A whole block from its model, its scene and a short lesson, as the skill shows it. Repairs slips
                                   and draws the end of each beat
  review <file> [-o out.png]       Start and end of each story beat in pictures (out-1.png, out-2.png, ...), its words
                                   with live numbers, and what was measured in each picture. Then name what is missing in each beat
  describe <file>                  The model, the parts and the story in words
  compute <file> <expr...>         Values of formulas. --t, --set, --over k:0:10:5
  read <file> [section or entry...] Parts of a document, as in: read block.json params nodes.spring story.start
  patch <file> <patch.json | ->    Applies a JSON Merge Patch if the result passes. --write keeps it.
                                   With -o out.png it also draws the result, with the options of render
  format [topic...] [file]         The document format in short: sections, node types, nodes, paint, formulas, fluids. Ask for
                                   all you need at once. With a file also its own parts, styles, tones and maps
  schema                           The JSON Schema of a document`;

// `| head` closes the pipe early. That is no error
process.stdout.on("error", (e: NodeJS.ErrnoException) => process.exit(e.code === "EPIPE" ? 0 : 1));
const say = (s: string) => process.stdout.write(s + "\n");
const fail = (s: string): never => {
  process.stderr.write(s + "\n");
  process.exit(1);
};
const parse = (path: string): StemDoc => {
  try {
    return JSON.parse(readFileSync(path === "-" ? 0 : path, "utf8")) as StemDoc;
  } catch (e) {
    throw new Error(`${path}: ${(e as Error).message}`);
  }
};
const read = (path: string): StemDoc => {
  try {
    return parse(path);
  } catch (e) {
    return fail((e as Error).message);
  }
};
/** What the first errors hide is said as well, so that all can be repaired in one step */
const hidden = (doc: StemDoc, first: readonly Issue[]): string[] => {
  const more = moreErrors(doc, first);
  return more.length ? ["Behind these there is more to repair:", ...more.map(show)] : [];
};
const show = (i: Issue) => `  ${i.level} ${i.path || "document"}: ${i.message}${i.hint ? `\n      ${i.hint}` : ""}`;
/** `--set a=1,b=2 --set c=3`: all of them count, and the last one wins for a name */
const numbers = (s: readonly string[] | undefined) => Object.fromEntries((s ?? []).join(",").split(",").filter(Boolean).map((p) => {
  const [k, v] = p.split("=");
  return Number.isFinite(+v) && v !== "" ? [k.trim(), +v] : fail(`--set wants name=number, not "${p}"`);
})) as Record<string, number>;

type Verdict = { ok: boolean; text: string };
function verdict(path: string, doc: StemDoc): Verdict {
  const r = check(doc);
  const head = `${r.ok ? "ok  " : "FAIL"} ${path}${r.laws.length ? `, ${r.laws.length} ${r.laws.length === 1 ? "law holds" : "laws tested"} over ${Math.max(...r.laws.map((l) => l.settings))} settings` : ""}`;
  return { ok: r.ok, text: [head, ...r.issues.map(show), ...(r.ok ? [] : hidden(doc, r.issues))].join("\n") };
}
/** More threads than this do not help: one long block is then what the others wait for */
const THREADS = 8;
const CHECKER = "stemblocks check";
/** An ordinary file. Why another one cannot be read is said when its turn comes */
const plain = (path: string): boolean => {
  try {
    return path !== "-" && statSync(path).isFile();
  } catch {
    return false;
  }
};
/** Checks files on all cores, and says the results in the order of the files. False if one has an error. */
async function checkAll(paths: readonly string[]): Promise<boolean> {
  // Whoever writes to the standard input or a pipe may wait for the answers before it
  const threads = !paths.every(plain) ? 1 : Math.min(paths.length, availableParallelism(), THREADS);
  let good = true;
  const tell = (v: Verdict) => {
    good &&= v.ok;
    say(v.text);
  };
  if (threads < 2) {
    for (const path of paths) tell(verdict(path, read(path)));
    return good;
  }
  const done: Answer[] = [];
  let [next, told] = [0, 0];
  const settle = (i: number, a: Answer) => {
    done[i] = a;
    // Nothing after a file that cannot be read counts
    if ("unread" in a) next = paths.length;
    for (; done[told]; told++) {
      const d = done[told];
      if ("unread" in d) fail(d.unread);
      else tell(d);
    }
  };
  // The same file again, as a thread that answers one path after the other
  await Promise.all(Array.from({ length: threads }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: CHECKER });
    let at = -1;
    const give = () => {
      at = next++;
      if (at < paths.length) w.postMessage(paths[at]);
      else w.terminate().then(() => resolve(), reject);
    };
    w.on("error", reject);
    w.on("message", (a: Answer) => {
      settle(at, a);
      give();
    });
    give();
  })));
  return good;
}
/** What a thread sends back */
type Answer = Verdict | { unread: string };
if (workerData === CHECKER) parentPort!.on("message", (path: string) => {
  let doc: StemDoc;
  try {
    doc = parse(path);
  } catch (e) {
    return parentPort!.postMessage({ unread: (e as Error).message } satisfies Answer);
  }
  parentPort!.postMessage(verdict(path, doc) satisfies Answer);
});

const { positionals, values: o } = parseArgs({
  allowPositionals: true,
  options: {
    into: { type: "string" }, kelvin: { type: "string" }, property: { type: "string" }, as: { type: "string" }, curve: { type: "string" },
    out: { type: "string", short: "o" }, t: { type: "string" }, set: { type: "string", multiple: true }, pin: { type: "string", multiple: true }, beat: { type: "string" }, at: { type: "string" }, view: { type: "string" }, from: { type: "string" }, explode: { type: "string" },
    dark: { type: "boolean" }, phone: { type: "boolean" }, width: { type: "string" }, plain: { type: "boolean" }, marks: { type: "boolean" }, beats: { type: "boolean" }, review: { type: "boolean" }, times: { type: "string" }, over: { type: "string" }, write: { type: "boolean" }, help: { type: "boolean", short: "h" },
  },
});
const [cmd, file, ...rest] = positionals;

const open = (): Stem => {
  if (!file) fail(`${cmd} needs a file`);
  try {
    return new Stem(read(file), { calm: true });
  } catch (e) {
    return fail(`${file}: ${(e as Error).message}`);
  }
};

/** Draws a block with the options of the command line, and says what is hard to read. */
function picture(s: Stem): void {
  const { doc } = s.block;
  const sheet = !!(o.beats || o.times || o.review);
  const shot: Shot = {
    at: o.at, beat: o.beat, set: numbers(o.set), pin: o.pin && numbers(o.pin), t: o.t ? +o.t : undefined, view: o.view as Mode | undefined, from: o.from as Face | undefined, explode: o.explode ? +o.explode : undefined, dark: o.dark,
    width: +(o.width ?? 0), plain: o.plain, marks: o.marks, beats: o.beats, review: o.review, phone: o.phone,
  };
  try {
    aim(s, shot);
    const out = o.out ?? `${s.id}.png`;
    if (out.endsWith(".svg")) {
      if (sheet || o.marks) fail("A sheet and numbers on the parts need a PNG");
      s.sim.at(s.t);
      const [items, cam] = [s.items(true), s.camera()];
      const pale = s.comparison(items, cam, true);
      writeFileSync(out, toSvg([...pale, ...items], cam, { env: s.env, width: widthOf(shot), theme: s.theme, fade: fadeOf(s), title: pick(doc.title, "en"), labels: !o.plain, places: s.places({ w: widthOf(shot), h: widthOf(shot) / cam.aspect, letter: 8.4 }, true, cam.aspect) }));
      say(`${out}, ${s.cite()}`);
      return;
    }
    if (o.times) shot.times = o.times.split(",").filter(Boolean).map((t) => (Number.isFinite(+t) ? +t : fail(`--times wants numbers, not "${t}"`)));
    const r = draw(s, shot);
    writeFileSync(out, png(r.picture));
    for (const m of r.marks) say(`${String(m.n).padStart(3)}  ${m.node} (${m.type}) ${m.about}`.trimEnd());
    r.trouble.forEach((q) => say(`  ${q}`));
    say(sheet ? `${out}, ${r.count} ${o.beats ? "beats" : o.review ? "views" : "moments"} of ${s.id}` : `${out}, ${s.cite()}`);
  } catch (e) {
    fail((e as Error).message);
  }
}

switch (workerData === CHECKER ? CHECKER : o.help ? "help" : cmd) {
  // A thread of `check`: it waits for documents
  case CHECKER:
    break;
  case "data": {
    try {
      // Loaded for this command only. The build puts the tables beside it, so nothing more has to be installed
      const { data } = await import("../../data/src/index.ts");
      const words = positionals.slice(1).join(" ");
      const turned = conversion(words);
      if (turned) {
        if (o.into || o.as) fail("A conversion prints a number. Type it into the document with its unit");
        say(`${turned.from} = ${turned.value} ${turned.unit}`);
        break;
      }
      const result = await data(words, { kelvin: o.kelvin === undefined ? undefined : Number(o.kelvin), property: o.property, as: o.as, curve: o.curve });
      if (o.into) {
        const piece = result as unknown as Pick<StemDoc, "params" | "fns">;
        if (!piece.params && !piece.fns) fail("--into needs --property and --as, or symbols of constants such as g, R");
        const doc = read(o.into);
        for (const name of Object.keys({ ...piece.params, ...piece.fns }))
          if ([doc.params, doc.vars, doc.fns, doc.states, doc.lists, doc.fields].some((g) => Object.hasOwn(g ?? {}, name))) fail(`The document already has "${name}". Choose another name with --as`);
        if (piece.params) doc.params = { ...doc.params, ...piece.params };
        if (piece.fns) doc.fns = { ...doc.fns, ...piece.fns };
        const report = check(doc);
        if (!report.ok) fail(report.issues.map(show).join("\n"));
        if (o.write) writeFileSync(o.into, print(doc));
        else process.stdout.write(print(doc));
      } else {
        if (o.write) fail("--write needs --into <file>");
        if (Array.isArray(result)) say(result.map((r) => `${r.id}  ${r.name}${r.symbol ? ` (${r.symbol})` : ""}: ${r.properties.join(", ")}${r.kelvin ? `, ${r.kelvin[0]} to ${r.kelvin[1]} K` : ""}`).join("\n"));
        else say(JSON.stringify(result, null, 2));
      }
    } catch (e) {
      fail((e as Error).message);
    }
    break;
  }
  case "check": {
    if (!file) fail("check needs at least one file");
    if (!(await checkAll([file, ...rest]))) process.exitCode = 1;
    break;
  }
  case "prove":
    if (!file) fail("prove needs a file");
    try {
      say(proofInWords(prove(read(file), 60)));
    } catch (e) {
      fail((e as Error).message);
    }
    break;
  case "render":
    picture(open());
    break;
  case "review": {
    const s = open();
    try {
      const r = review(s, { width: o.width ? +o.width : undefined });
      const out = (o.out ?? `${s.id}-review.png`).replace(/\.png$/, "");
      r.sheets.forEach((p, i) => writeFileSync(`${out}-${i + 1}.png`, png(p)));
      say(reviewInWords(r));
      say(`Pictures, two beats on each: ${r.sheets.map((_, i) => `${out}-${i + 1}.png`).join(", ")}`);
      say("Look at them, and write down for each beat what you see, what is missing, and how you repair it. The block is finished when nothing is missing.");
    } catch (e) {
      fail((e as Error).message);
    }
    break;
  }
  case "read":
    if (!file) fail("read needs a file");
    try {
      process.stdout.write(print(rest.length ? partOf(read(file), rest) : read(file)));
    } catch (e) {
      fail((e as Error).message);
    }
    break;
  case "describe":
    say(describe(open().block));
    break;
  case "compute": {
    const s = open();
    if (!rest.length) fail('compute needs a formula, as in: compute block.json "m*v^2/2"');
    const [name, from, to, steps] = (o.over ?? "").split(":");
    try {
      const r = compute(s, { exprs: rest, set: numbers(o.set), t: +(o.t ?? 0), over: name ? { name, from: +from, to: +to, steps: steps ? +steps : undefined } : undefined });
      say(r.columns.map((c, i) => (r.units[i] ? `${c} [${r.units[i]}]` : c)).join("\t"));
      r.rows.forEach((x) => say(x.map((v) => +v.toPrecision(6)).join("\t")));
    } catch (e) {
      fail((e as Error).message);
    }
    break;
  }
  case "make": {
    if (!file) fail("make needs a file with the model, the nodes and a lesson, as the skill shows it");
    try {
      const made = written(read(file) as unknown as Record<string, unknown>);
      const { doc, notes, hints, report } = mend(made.doc);
      [...made.notes, ...notes].forEach((n) => say(`repaired  ${n}`));
      report.issues.forEach((i) => say(show({ ...i, path: pathIn(doc, i.path) })));
      if (!report.ok) fail("Nothing written");
      for (const g of [...hints, ...lessonGaps(doc)]) say(`  lesson: ${g}`);
      const out = (o.out ?? `${doc.id}.json`).replace(/\.(?:json|png)$/, "");
      if (existsSync(`${out}.json`) && !o.write) fail(`${out}.json exists already. Add --write to replace it`);
      writeFileSync(`${out}.json`, print(doc));
      writeFileSync(`${out}.png`, png(ends(new Stem(doc, { calm: true })).picture));
      say(`Wrote ${out}.json, and the end of each beat to ${out}.png`);
    } catch (e) {
      fail((e as Error).message);
    }
    break;
  }
  case "patch": {
    if (!file || !rest[0]) fail("patch needs a file and a patch");
    const next = applyPatch(read(file), read(rest[0]) as unknown as Patch);
    const r = check(next);
    r.issues.forEach((i) => say(show(i)));
    if (!r.ok) {
      hidden(next, r.issues).forEach(say);
      fail("Nothing written");
    }
    if (o.write) writeFileSync(file, print(next));
    say(o.write ? `Wrote ${file}` : "It passes. Add --write to keep it");
    if (o.out) picture(new Stem(next, { calm: true }));
    break;
  }
  case "format": {
    // A name of the document itself needs the document: format cell block.json
    const last = positionals.at(-1)!;
    const doc = positionals.length > 1 && last.endsWith(".json") ? read(last) : undefined;
    const topics = [...new Set(positionals.slice(1, doc ? -1 : undefined))];
    if (!topics.length) say(`${formatList(doc)}${doc ? "" : "\n\nMore: stemblocks format <topic...> with sections and node types, all you need at once. Also: nodes for what every node takes, paint for colour and labels, formulas for the functions"}`);
    const missing = topics.filter((t) => formatOf(t, doc) === undefined);
    const found = topics.flatMap((t) => formatOf(t, doc) ?? []);
    if (found.length) say(found.join("\n\n"));
    // One wrong name does not cost the others
    if (missing.length) fail(missing.map((t, i) => (i ? `There is no "${t}"` : noFormat(t, doc))).join("\n"));
    break;
  }
  case "schema":
    say(JSON.stringify(docSchema()));
    break;
  case "help": case undefined:
    say(HELP);
    break;
  default:
    fail(`There is no command "${cmd}"\n\n${HELP}`);
}
