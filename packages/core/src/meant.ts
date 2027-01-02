/**
 * What an author clearly means, although the format has no such word: a tone called "energy", replies in a list of
 * their own, maths without its dollars. It is written as the format has it, before anything is checked, so that nobody is
 * asked about it. What can be read in two ways stays as it is, and the checker tells it.
 */
import { MATERIALS, TONES } from "./form.ts";
import { BUILTINS, CONSTANTS, nearest } from "./expr.ts";
import { isCommand } from "./text.ts";
import type { StemDoc } from "./types.ts";
import { cleanWords } from "./wording.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
type Tone = (typeof TONES)[number];

// ------------------------------------------------------------------ tones

/** The same quantity or colour as a tone of the format. */
const SAME: Record<string, Tone> = {
  speed: "velocity", torque: "moment", heat: "hot", temperature: "hot", warm: "hot", cool: "cold", grey: "muted", gray: "muted", black: "ink", white: "ink", neutral: "muted", highlight: "accent", primary: "accent", good: "ok", success: "ok", warning: "warn",
};
/** What other names come closest to. The first one that is free is taken. */
const NEAR: readonly (readonly [string, readonly Tone[]])[] = [
  ["position distance displacement radius length height width place point", ["ink", "field", "muted"]],
  ["energy work power kinetic potential efficiency gain", ["ok", "warn", "reaction"]],
  ["momentum impulse angular spin rotation", ["moment", "current", "acceleration"]],
  ["fire flame burn", ["hot", "force"]],
  ["ice water liquid fluid flow wave", ["cold", "field", "velocity"]],
  ["air gas time axis axes guide helper grid faint light secondary background", ["muted", "ink"]],
  ["charge electric electricity voltage", ["current", "warn"]], ["magnetic magnet", ["field", "acceleration"]],
  ["mass weight gravity load", ["force", "ink"]], ["friction drag resistance loss", ["warn", "reaction", "hot"]], ["normal support spring tension pressure stress", ["reaction", "force", "acceleration"]],
  ["angle phase", ["warn", "acceleration", "moment"]], ["area volume sum total result", ["accent", "ok", "reaction"]], ["error bad wrong danger negative", ["force", "warn", "hot"]], ["right positive correct", ["ok", "reaction"]],
  ["red crimson scarlet", ["force", "accent"]], ["green lime", ["ok", "reaction"]], ["teal cyan turquoise", ["reaction", "field"]], ["blue navy", ["velocity", "field", "cold"]],
  ["purple violet magenta pink", ["acceleration"]], ["orange", ["hot", "current", "accent"]], ["yellow gold amber", ["warn", "current", "moment"]], ["brown", ["moment", "warn"]], ["silver dark", ["muted", "ink"]],
];
const COLOURS = new Set("red crimson scarlet green lime teal cyan turquoise blue navy purple violet magenta pink orange yellow gold amber brown grey gray silver black white".split(" "));
/** Tones that are hard to tell from each other stand in one group. */
const HUES: readonly (readonly Tone[])[] = [["reaction", "ok"], ["warn", "moment", "current", "hot"], ["field", "velocity", "cold"], ["force", "accent"], ["acceleration"], ["muted"], ["ink"]];
const hue = (t: Tone) => HUES.findIndex((h) => h.includes(t));
const wordsOf = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/).filter(Boolean);
const wishes = (name: string): { same?: Tone; near?: readonly Tone[] } => {
  const words = wordsOf(name);
  const own = words.find((w) => (TONES as readonly string[]).includes(w)) as Tone | undefined;
  const same = own ?? words.map((w) => (Object.hasOwn(SAME, w) ? SAME[w] : undefined)).find((t) => t !== undefined);
  return same ? { same } : { near: words.map((w) => NEAR.find(([all]) => all.split(" ").includes(w))?.[1]).find((t) => t !== undefined) };
};
/** Where a formula gives a tone: after ? and :, and among the choices of pick. What it asks about is no colour */
const given = (src: string) => (/^\s*["']?[A-Za-z][\w-]*["']?\s*$/.test(src) ? /[A-Za-z][\w-]*/g : /\bpick\s*\(/.test(src) ? /(?<=[?:,]\s*["']?)[A-Za-z][\w-]*(?=["']?\s*(?:[:,)]|$))/g : /(?<=[?:]\s*["']?)[A-Za-z][\w-]*(?=["']?\s*(?:[:)]|$))/g);
const isToneKey = (k: string) => k === "tone" || /[a-z]Tone$/.test(k);

/** Every name that the document gives to something, also those that a part or a node counts with. */
function declared(doc: Obj): Set<string> {
  const out = new Set<string>();
  const keys = (v: unknown) => isObj(v) && Object.keys(v).forEach((k) => out.add(k));
  for (const k of ["params", "vars", "states", "lists", "fields", "fns", "tones"]) keys(doc[k]);
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!isObj(v)) return;
    for (const k of ["repeat", "let", "over", "inputs", "vars"]) keys(v[k]);
    Object.values(v).forEach(walk);
  };
  [doc.nodes, doc.parts, doc.plots, doc.styles].forEach(walk);
  return out;
}

/** Tones with other names get one of the format. Two names never share one while another is free. */
function tones(doc: Obj, notes: string[]): void {
  const names = declared(doc);
  const spots: { value: string; put: (v: string) => void }[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!isObj(v)) return;
    for (const [k, x] of Object.entries(v)) {
      if (isToneKey(k) && typeof x === "string") {
        // Glass and steel are what a thing is made of
        if (k === "tone" && (MATERIALS as readonly string[]).includes(x) && !names.has(x) && x !== "white" && v.type !== undefined) {
          v.material ??= x;
          delete v.tone;
          notes.push(`tone "${x}" is now the material`);
        } else spots.push({ value: x, put: (to) => void (v[k] = to) });
      } else if (k === "color" && typeof x === "string" && v.type !== undefined && v.tone === undefined && COLOURS.has(x.toLowerCase()) && !names.has(x)) {
        delete v.color;
        v.tone = x;
        spots.push({ value: x, put: (to) => void (v.tone = to) });
      } else if (k === "tones" && Array.isArray(x)) x.forEach((t, i) => typeof t === "string" && spots.push({ value: t, put: (to) => void (x[i] = to) }));
      else if (k === "mixTones" && isObj(x)) for (const [n, t] of Object.entries(x)) typeof t === "string" && spots.push({ value: t, put: (to) => void (x[n] = to) });
      else walk(x);
    }
  };
  [doc.nodes, doc.plots, doc.parts, doc.styles, doc.legend].forEach(walk);
  const known = (w: string) => (TONES as readonly string[]).includes(w) || names.has(w);
  const found = spots.map((s) => {
    const all = s.value.match(given(s.value)) ?? [];
    // A whole value is one name. In a formula only names that say a colour or a quantity are taken for one
    const alone = /^\s*["']?[A-Za-z][\w-]*["']?\s*$/.test(s.value);
    return { ...s, alone, all, odd: all.filter((w) => !known(w) && !(w in CONSTANTS) && !(w in BUILTINS) && (wishes(w).same || wishes(w).near || (alone && w.length > 2 && !nearest(w, [...TONES, ...names])))) };
  });
  const odd = [...new Set(found.flatMap((s) => s.odd))];
  if (!odd.length) return;
  const used = new Set(found.flatMap((s) => s.all).filter((w): w is Tone => (TONES as readonly string[]).includes(w)));
  const got = new Map<string, Tone>();
  const id = (w: string) => wordsOf(w).join(" ");
  const free = (t: Tone) => !used.has(t) && ![...got.values()].includes(t);
  const pale = (t: Tone) => ![...used, ...got.values()].some((o) => hue(o) === hue(t));
  // The sure ones first, so that no guess takes their colour
  for (const w of [...odd].sort((a, b) => +!wishes(a).same - +!wishes(b).same)) {
    if (got.has(id(w))) continue;
    const { same, near } = wishes(w);
    const taken = new Set(got.values());
    const any = (all: readonly Tone[]) => all.find((t) => free(t) && pale(t)) ?? all.find(free);
    const colour = wordsOf(w).some((x) => COLOURS.has(x));
    got.set(id(w), (same && !taken.has(same) ? same : undefined) ?? (near && (near.find(free) ?? (colour ? near.find((t) => !taken.has(t)) : undefined))) ?? any(["accent", "velocity", "reaction", "warn", "acceleration", "ok", "force", "muted", "ink", ...TONES]) ?? TONES.find((t) => !taken.has(t)) ?? same ?? near?.[0] ?? "accent");
  }
  for (const s of found) if (s.odd.length) s.put(s.alone ? got.get(id(s.odd[0]))! : s.value.replace(given(s.value), (w) => (s.odd.includes(w) ? got.get(id(w))! : w)));
  notes.push(`tones: ${odd.map((w) => `${w} is ${got.get(id(w))}`).join(", ")}`);
}

// ------------------------------------------------------------------ questions

/** Replies in a list of their own belong to the options, one each. */
function replies(doc: Obj, notes: string[]): void {
  for (const b of Array.isArray(doc.story) ? doc.story : []) {
    const ask = isObj(b) ? b.ask : undefined;
    if (!isObj(ask) || !Array.isArray(ask.options) || ask.sketch !== undefined || ask.place !== undefined) continue;
    let did = false;
    let options = ask.options.map((o) => (typeof o === "string" ? ((did = true), { text: o }) : o)) as Obj[];
    if (!options.every(isObj)) continue;
    const list = Array.isArray(ask.replies) ? ask.replies.map((r) => (isObj(r) && Object.keys(r).every((k) => k === "text") ? r.text : r)) : [];
    if (list.length === options.length && list.every((r) => typeof r === "string")) {
      // The format never holds texts there, so they are the last word
      options = options.map((o, i) => ({ ...o, reply: list[i] }));
      delete ask.replies;
      did = true;
    }
    if (!did) continue;
    ask.options = options;
    notes.push(`story.${String((b as Obj).id)}.ask: each reply stands with its option`);
  }
}

// ------------------------------------------------------------------ maths without dollars

const PROSE = new Set(["about", "say", "question", "text", "reply", "idea", "because", "label", "watch", "title"]);
const KEPT = /(?<!\\)\$(?:[^$\\]|\\[^])*\$|\[[^\]]*\]\([^)]*\)|`[^`]*`/g;
/** A command that needs no braces, such as \\theta and \\det */
const COMMAND = /\\([A-Za-z]+)/g;
const commanded = (s: string) => [...s.matchAll(COMMAND)].some((m) => isCommand(m[1]));
const NAME = "alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|omega|sin|cos|tan|exp|ln|log|sqrt";
const GROUP = String.raw`\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}`;
/** A piece of a formula: a command, a group, a number, one letter, a sign */
const PIECE = String.raw`(?:\\[A-Za-z]+|\\[,;! ]|${GROUP}|\d+(?:\.\d+)?|(?:${NAME})(?![A-Za-z])|(?<![A-Za-z'’])[A-Za-z](?![A-Za-z'’])|[-+*/=^_()|<>≤≥≈·×−])`;
const RUN = new RegExp(String.raw`${PIECE}(?:\s*${PIECE})*`, "g");
/** Braces that only TeX has: an exponent, or what a command takes */
const TEX = new RegExp(String.raw`\^(${GROUP})|\\[A-Za-z]+\s*(?:\[[^\]]*\])?\{`);
/** "2(-1)^{n+1}/(pi n)" and "\frac{1}{2} m v^2" as maths. An exponent that is a value of the model stays a live value. */
export function dollared(s: string, known: (name: string) => boolean): string {
  if (!/\^\{|\\[A-Za-z]+\s*[[{]/.test(s) && !commanded(s)) return s;
  const wrap = (part: string) => part.replace(RUN, (run: string) => {
    const t = TEX.exec(run);
    if (!t && !commanded(run)) return run;
    const names = t?.[1]?.match(/[A-Za-z_]\w*/g) ?? [];
    if (t?.[1] && names.length && names.every(known)) return run;
    // An article before the formula and the signs around it are words
    let from = /^(?:[aAI]\s+(?![-+*/=^_<>≤≥≈])|[-−=)|]\s+)*/.exec(run)![0].length;
    let to = /(?:\s+[aAI])?\s*[-−(|=]?$/.exec(run)!.index;
    const count = (c: string) => run.slice(from, to).split(c).length;
    // A bracket around words and maths is no part of the maths
    if (run[from] === "(" && count("(") > count(")")) from++;
    if (run[to - 1] === ")" && count(")") > count("(")) to--;
    const body = run.slice(from, to);
    const open = (c: string) => body.split(c).length;
    if (!body || open("(") !== open(")") || open("{") !== open("}")) return run;
    return `${run.slice(0, from)}$${body.replace(new RegExp(String.raw`(?<![\\A-Za-z{])(${NAME})(?![A-Za-z])`, "g"), "\\$1").replace(/\s*\*\s*/g, " ")}$${run.slice(to)}`;
  });
  let out = "", last = 0;
  for (const m of s.matchAll(KEPT)) {
    out += wrap(s.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  return out + wrap(s.slice(last));
}
function maths(doc: Obj, notes: string[]): void {
  const names = declared(doc).add("t");
  let mag = false;
  if (cleanWords(doc, (s, key) => (PROSE.has(key) ? dollared(s, (n) => names.has(n)) : s), () => void (mag = true))) {
    notes.push(mag ? "magnitude labels use abs(...) and formulas in the words are written as maths" : "formulas in the words are written as maths");
  }
}

/** The document as its author means it. The one that is given stays as it is. */
export function meant(given: StemDoc): { doc: StemDoc; notes: string[] } {
  const doc = structuredClone(given) as unknown as Obj;
  const notes: string[] = [];
  for (const step of [tones, replies, maths]) step(doc, notes);
  return notes.length ? { doc: doc as unknown as StemDoc, notes } : { doc: given, notes };
}
