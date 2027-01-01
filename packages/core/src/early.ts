/**
 * Sentences that come too soon. "The ball lands 50.1 m away" is wrong while the ball still flies, and so is "the top is
 * at 0 m" before there is a top. Such a sentence waits until it is true: until the event that writes its value has
 * happened, or until the end of the step when the words themselves name an end.
 */
import { beatSpan, type Block } from "./block.ts";
import type { Env } from "./expr.ts";
import type { Program } from "./model.ts";
import type { Part } from "./text.ts";
import type { Beat } from "./types.ts";

/** Words that name an end, right before the number */
const ENDS = new RegExp(`\\b(?:${[
  "(?:comes? to )?rests? (?:only )?at", "(?:settle|stop|land|end|finish|crack|let go)(?:e?s)? (?:up )?(?:only )?(?:at|with|near|after)",
  "(?:climb|rise|drop|fall|cool|warm|shrink|sink)s? (?:only )?(?:down |up )?to", "heats? up to", "only (?:reaches|gets to)", "drops? from [^.]*? to", "falls? from [^.]*? to", "went (?:down|up) to",
].join("|")}) (?:only |about |just )?$`, "i");
/** Something has happened: "the layers met at 40 mm". Before that it is wrong */
const DONE = /\b(?:has|have|had) (?:now )?(?:all )?(?:met|landed|stopped|settled|come to rest|swept|gone (?:all the way|once) (?:round|around))\b|\b(?:met|landed|stopped|came down|came to rest) (?:at|after)\b/i;
/** The same of a value that still grows: "it comes down after {range}". A fixed one is a forecast, and may stand there */
const DOWN = /\bcomes? down (?:only )?(?:at|after)\b/i;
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

type Tally = { slot: number; init: (e: Env) => number; rate: (e: Env) => number };
/** A rate that is 0 outside of one part of the run: "vy > 0 ? vx : 0" counts the way forward until the top */
const PART = /\?[^?:]*:\s*0\s*$|\?\s*0\s*:/;
const tallied = new WeakMap<Program, Map<number, Tally[]>>();
/** States that count something during a part of the run, for each value that is made of them. */
function tallyOf(p: Program): Map<number, Tally[]> {
  let out = tallied.get(p);
  if (out) return out;
  tallied.set(p, (out = new Map()));
  for (const s of p.states) if (PART.test(String((p.doc.states?.[s.name] as { rate?: unknown } | undefined)?.rate ?? ""))) out.set(s.slot, [s]);
  for (const v of p.vars) {
    const all = [...v.deps].flatMap((d) => out.get(d) ?? []);
    if (all.length) out.set(v.slot, all);
  }
  return out;
}

type Kept = { slot: number; init: (e: Env) => number };
const known = new WeakMap<Program, Map<number, Kept[]>>();

/** States that only an event writes, for each value that is made of them. */
function keptOf(p: Program): Map<number, Kept[]> {
  let out = known.get(p);
  if (out) return out;
  known.set(p, (out = new Map()));
  const written = new Set(p.events.flatMap((v) => v.set.map((x) => x.slot)));
  for (const s of p.states) if (written.has(s.slot) && String((p.doc.states?.[s.name] as { rate?: unknown } | undefined)?.rate ?? "0").trim() === "0") out.set(s.slot, [s]);
  // Each variable comes after those that it needs
  for (const v of p.vars) {
    const all = [...v.deps].flatMap((d) => out.get(d) ?? []);
    if (all.length) out.set(v.slot, all);
  }
  return out;
}

const valuesIn = (ps: readonly Part[]) => ps.flatMap((p) => (p.t === "value" ? [p] : p.t === "tex" ? (p.live ?? []) : []));

/** Whether a sentence of this beat speaks of something that has not happened at the moment of `e`. */
export function tooSoon(b: Block, beat: Beat | undefined, sentence: readonly Part[], e: Env, duration: number, later?: (t: number) => Env): boolean {
  if (!beat || !b.doc.time) return false;
  const [from, to] = beatSpan(beat, duration);
  const t = e[b.program.t];
  // At the end of a step all of it is said
  if (!(to > from) || t >= to - (to - from) * 0.005) return false;
  const kept = keptOf(b.program);
  const tallies = tallyOf(b.program);
  // The author says that it is the value of now
  const now = NOW.test(sentence.map((p) => ("s" in p ? p.s : "")).join(""));
  let end: Env | undefined;
  const slots = [...b.program.states, ...b.program.vars];
  const names = (src: string) => src.match(/[A-Za-z_]\w*/g) ?? [];
  for (const v of valuesIn(sentence)) for (const n of names(v.src)) {
    const slot = slots.find((s) => s.name === n)?.slot;
    if (slot !== undefined && kept.get(slot)?.some((s) => e[s.slot] === s.init(e))) return true;
    // It is counted to its end within this step, but not yet
    if (slot !== undefined && !now && later && tallies.get(slot)?.some((s) => s.rate((end ??= later(to))) === 0 && Math.abs(end[s.slot] - e[s.slot]) > 1e-3 * Math.abs(end[s.slot]))) return true;
  }
  const said = sentence.map((p) => ("s" in p ? p.s : "0")).join("");
  if (!now && later && (DONE.test(said) || (DOWN.test(said) && valuesIn(sentence).some((v) => moving(b).has(v.src)))) && !happened(b, valuesIn(sentence), e, (end ??= later(to)))) return true;
  return endsIn(sentence).some((v) => names(v.src).some((n) => moving(b).has(n)));
}

const moved = new WeakMap<Program, ReadonlySet<string>>();
/** Names whose value goes on with time. */
function moving(b: Block): ReadonlySet<string> {
  let out = moved.get(b.program);
  if (!out) moved.set(b.program, (out = new Set([...b.program.states, ...b.program.vars.filter((v) => v.moves)].map((s) => s.name))));
  return out;
}
/**
 * Whether what a sentence tells has happened before the end of its step. Its values tell it: one that grows has become
 * what it is at the end, and a fixed one, such as a length, has been reached by something that moves. Without either
 * nobody knows before the end.
 */
function happened(b: Block, values: readonly Extract<Part, { t: "value" }>[], e: Env, end: Env): boolean {
  const all = [...b.program.params, ...b.program.states, ...b.program.vars];
  const near = (x: number, y: number) => Math.abs(x - y) <= 1e-3 * Math.max(Math.abs(y), 1e-12);
  const unitOf = (n: string) => (b.doc.vars?.[n] as { unit?: string } | undefined)?.unit ?? b.doc.states?.[n]?.unit ?? b.doc.params?.[n]?.unit;
  const told = values.flatMap(({ src }) => all.filter((s) => s.name === src).flatMap(({ name, slot }) => {
    if (moving(b).has(name)) return [near(e[slot], end[slot])];
    const unit = unitOf(name);
    const goal = end[slot];
    const on = unit === undefined ? [] : all.filter((s) => moving(b).has(s.name) && unitOf(s.name) === unit && end[s.slot] >= goal * (1 - 1e-3));
    return on.length ? [on.some((s) => e[s.slot] >= goal * (1 - 1e-3))] : [];
  }));
  return told.length > 0 && told.every(Boolean);
}
