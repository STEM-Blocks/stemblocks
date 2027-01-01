/**
 * The check of numbers in the story: "it settles at {h}" while h still moves shows a wrong number until the run is over.
 * It reads English only, and only where the words before the number say that something ends there.
 */
import { beatSpan, isStill, type Block } from "./block.ts";
import { parse } from "./expr.ts";
import { settingsAt } from "./guess.ts";
import { Sim, tryCompile } from "./model.ts";
import { comparisons, emptyHolds } from "./proof.ts";
import { partText, type Part } from "./text.ts";
import type { Issue } from "./types.ts";

/** Words that name an end, right before the number */
const ENDS = new RegExp(`\\b(?:${[
  "(?:comes? to )?rests? (?:only )?at", "(?:settle|stop|land|end|finish|crack|let go)(?:e?s)? (?:up )?(?:only )?(?:at|with|near)",
  "(?:climb|rise|drop|fall|cool|warm|shrink|sink)s? (?:only )?(?:down |up )?to", "heats? up to", "only (?:reaches|gets to)", "drops? from [^.]*? to", "falls? from [^.]*? to", "went (?:down|up) to",
].join("|")}) (?:only |about |just )?$`, "i");
/** The author says that it is the value of now */
const NOW = /\b(?:now|so far|by then|at this moment|already)\b/i;

/** The end of a sentence. A point inside a number is none. */
const parts = (s: string) => s.split(/(?<=[.!?])\s+/);

/** Live numbers that stand as an end, with the sentence they are in. */
export function endsIn(words: readonly Part[]): Extract<Part, { t: "value" }>[] {
  // One string with a mark for each value, so that a sentence can be cut out of it
  const text = words.map((p, i) => (p.t === "value" ? `\ue000${i}\ue001` : p.t === "tex" ? "x" : p.s)).join("");
  return parts(text).flatMap((s) => (NOW.test(s) ? [] : [...s.matchAll(/\ue000(\d+)\ue001/g)].flatMap((m) => {
    const p = words[+m[1]];
    // A number before it is part of the sentence: "falls from 3 to"
    const before = s.slice(0, m.index).replace(/\ue000\d+\ue001/g, "0");
    return p.t === "value" && ENDS.test(before) ? [p] : [];
  })));
}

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

export function* sayIssues(b: Block, out: Issue[]): Generator<void, void> {
  yield* holdsIssues(b, out);
  if (!b.doc.time) return;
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
