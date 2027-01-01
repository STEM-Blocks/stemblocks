/**
 * The check of numbers in the story: "it settles at {h}" while h still moves shows a wrong number until the run is over.
 * It reads English only, and only where the words before the number say that something ends there.
 */
import { beatSpan, isStill, type Block } from "./block.ts";
import { parse } from "./expr.ts";
import { endsIn } from "./early.ts";
import { settingsAt } from "./guess.ts";
import { Sim, tryCompile } from "./model.ts";
import { comparisons, emptyHolds } from "./proof.ts";
import { partText, pick, type Part } from "./text.ts";
import type { Issue, Text } from "./types.ts";

/** Each `holds` is true at the end of its beat, with the settings of that beat. */
function* holdsIssues(b: Block, out: Issue[]): Generator<void, void> {
  for (const [i, l] of (b.doc.learn ?? []).entries()) {
    const at = b.say.findIndex((s) => s.beat.id === l.beat);
    const f = b.learn[i]?.holds;
    if (l.holds === undefined || !f || at < 0) continue;
    const path = `learn.${i}.holds`;
    const ast = parse(l.holds);
    const empty = emptyHolds(b.doc, ast);
    if (empty) {
      out.push({ level: "error", path, message: empty, hint: 'Compare a value of the model with what the task or common knowledge says, such as "speed(0) < 0.01*vmax" for "it stands still at the wall"' });
      continue;
    }
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, at))) sim.set(n, v);
    yield* sim.prepare();
    const end = beatSpan(b.say[at].beat, b.doc.time ? sim.duration : 0)[1];
    sim.at(end);
    if (f(sim.e) > 0) continue;
    const say = (v: number) => (Number.isNaN(v) ? "no number" : String(+v.toPrecision(4)));
    const value = (a: Parameters<typeof tryCompile>[0]) => tryCompile(a, b.program.scope, path, [])?.f(sim.e) ?? NaN;
    const wrong = comparisons(ast)?.find((c) => !(value(c.all) > 0));
    const all = wrong?.all;
    const exact = all !== undefined && all.k === "bin" && all.op === "==";
    out.push({ level: "error", path, message: `"${l.holds}" is false at the end of beat "${l.beat}"${b.doc.time ? ` (t = ${+end.toPrecision(4)})` : ""}${wrong ? `: the left side is ${say(value(wrong.a))}, the right side is ${say(value(wrong.b))}` : ""}. So the picture of this beat does not show the idea`, hint: exact ? 'Two worked out numbers are hardly ever equal to the last digit. Write "abs(a - b) < 0.01*abs(b)"' : "Repair the model or the settings of the beat. Change `holds` only if it says something else than the idea" });
  }
}

const LEAST = "least|lowest|smallest|slowest|minimum";
const MOST = "greatest|highest|largest|fastest|most|maximum";
/** "The speed is least", "the ball is slowest" */
const EXTREME = new RegExp(`\\b([a-z]+) (?:is|are|gets|becomes) (?:at (?:its|a) )?(?:(${LEAST})|(${MOST}))\\b`, "i");
/** So many moments of a run are looked at for its least and its greatest value */
const LOOKS = 400;

/** A step that says where a value is least or greatest, and names the value, ends at that moment and not at another. */
function* extremeIssues(b: Block, out: Issue[]): Generator<void, void> {
  for (const [i, { beat, words }] of b.say.entries()) {
    const title = pick(beat.title ?? "");
    const m = EXTREME.exec(title);
    if (!m || beat.until === undefined || beat.play === false) continue;
    const word = /^(?:slow|fast)est$/i.test(m[2] ?? m[3]) ? /speed|velocity/i : new RegExp(`\\b${m[1]}\\b`, "i");
    // The value is named by itself, as {speed}, and its label has the word of the title
    const src = (words[""] ?? words.en ?? []).flatMap((p) => (p.t === "value" && word.test(`${p.src} ${pick((b.doc.vars?.[p.src] as { label?: Text } | undefined)?.label ?? b.doc.states?.[p.src]?.label ?? "")}`) ? [p] : []))[0];
    if (!src) continue;
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, i))) sim.set(n, v);
    yield* sim.prepare();
    const sign = m[2] ? 1 : -1;
    const value = (t: number) => (sim.at(t), src.f(sim.e));
    const all = Array.from({ length: LOOKS + 1 }, (_, k) => value((sim.duration * k) / LOOKS));
    if (!all.every(Number.isFinite)) continue;
    const best = all.reduce((a, v, k) => (sign * v < sign * all[a] ? k : a), 0);
    const reach = Math.max(...all) - Math.min(...all);
    // At an end of the run nothing turns there
    if (best === 0 || best === LOOKS || Math.abs(value(beat.until) - all[best]) <= 0.02 * reach) continue;
    const until = +((sim.duration * best) / LOOKS).toPrecision(3);
    const from = beat.at ?? 0;
    const at = from < until ? from : +Math.max(0, until - Math.max(beat.until - from, sim.duration / 4)).toPrecision(3);
    out.push({ level: "warning", path: `story.${i}`, message: `"${title}" is about t = ${until}, where {${src.src}} is ${partText(src, (sim.at(until), sim.e), "en")}, but the step ends at ${beat.until} with ${partText(src, (sim.at(beat.until), sim.e), "en")}`, hint: `Write "at": ${at}, "until": ${until}` });
  }
}

export function* sayIssues(b: Block, out: Issue[]): Generator<void, void> {
  yield* holdsIssues(b, out);
  if (!b.doc.time) return;
  yield* extremeIssues(b, out);
  for (const [i, { beat, words, ask }] of b.say.entries()) {
    if (isStill(beat) || (beat.play === false && !ask)) continue;
    const said: [string, typeof words][] = [[`story.${i}.say`, words], ...(ask?.options ?? []).map((o, k): [string, typeof words] => [`story.${i}.ask.options.${k}.reply`, o.reply]),
      // The conclusions stand below the last beat while it runs
      ...(i === b.say.length - 1 ? b.learn.flatMap((l, k): [string, typeof words][] => [[`learn.${k}.idea`, l.idea], [`learn.${k}.because`, l.because]]) : [])];
    const found = said.flatMap(([at, w]) => endsIn(w[""] ?? w.en ?? []).map((p) => ({ at, p })));
    if (!found.length) continue;
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, i))) sim.set(n, v);
    yield* sim.prepare();
    const from = beat.at ?? 0;
    const to = beat.until ?? sim.duration;
    if (!(to > from)) continue;
    const at = (t: number) => (sim.at(t), found.map(({ p }) => ({ v: p.f(sim.e), s: partText(p, sim.e, "en") })));
    const end = at(to);
    const early = [0, 0.3].map((q) => at(from + (to - from) * q));
    for (const [k, { at: where, p }] of found.entries()) {
      // A last digit that turns over does no harm
      const off = early.find((e) => e[k].s !== end[k].s && Math.abs(e[k].v - end[k].v) > 0.05 * Math.abs(end[k].v));
      if (off) out.push({ level: "warning", path: where, message: `Names {${p.src}} as an end, but it is ${off[k].s} on the way and ${end[k].s} only at the end of the beat`, hint: "Write a formula for the end value, or say that it is the value now" });
    }
  }
}
