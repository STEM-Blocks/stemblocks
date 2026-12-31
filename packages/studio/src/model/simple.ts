import { say, word } from "../say.ts";
/**
 * A document as a teacher sees it: a title, what students can change, the steps of the explanation,
 * what is on the screen, and one part. Reading never throws, whatever stands in the document.
 * Writing changes one thing and leaves everything else as it is.
 */
import type { Text, UiPart } from "@sulur/stemblocks";
import { fmt, plainMaths, rawPick, uiOf, unitText } from "@sulur/stemblocks/internal";
import { MATERIALS, TONES, typeIn, type Issue, type StemDoc } from "./core.ts";
import { rename } from "./names.ts";
import { addEntry, freeName, moves, ordered, removeEntry, removeNode } from "./ops.ts";
import { get, isObj, put, split, type Obj } from "./paths.ts";

const own = (doc: unknown, section: string): Obj => {
  const v = isObj(doc) ? doc[section] : undefined;
  return isObj(v) ? v : {};
};
const isText = (v: unknown): v is Text => typeof v === "string" || (isObj(v) && Object.values(v).every((x) => typeof x === "string"));
/** The words of a text as they were written, in the language that the Studio shows. */
export const wordsOf = (v: unknown): string => (isText(v) ? rawPick(v) : "");
/** Other words for a text. The other languages of it stay. */
export function reword(old: unknown, s: string): Text {
  if (!isObj(old) || !isText(old)) return s;
  return { ...old, [Object.hasOwn(old, "en") ? "en" : (Object.keys(old)[0] ?? "en")]: s } as Text;
}
/** Words on one line: no maths signs, and no more than fit. */
const line = (v: unknown, most = 60): string => {
  const s = plainMaths(wordsOf(v)).replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1").trim();
  return s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s;
};
/** A name of the document as words: "left_wall" and "leftWall" are "Left wall". */
export const spoken = (id: string): string => {
  const s = id.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const number = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** A number for people to read, never rounded so far that it is another one. */
export { formatNumber as say };
const formatNumber = (n: number): string => (Math.abs(n) >= 1e6 || (n !== 0 && Math.abs(n) < 1e-3) ? fmt(n, 4) : String(+n.toPrecision(10)));

// ------------------------------------------------------------------ the title

export const titleWords = (doc: StemDoc): string => wordsOf(isObj(doc) ? doc.title : "");
export const setTitle = (doc: StemDoc, s: string): StemDoc => put(doc, "title", reword(doc.title, s));

// ------------------------------------------------------------------ what students can change

export type ParamRow = {
  id: string;
  /** What to call it. A name from the document only when nobody has given it words */
  label: string;
  /** The label as it was written */
  words: string;
  about: string;
  unit: string;
  /** Null where it is not a plain number. Then `formula` has what stands there */
  value: number | null;
  formula: string | null;
  min: number | null;
  max: number | null;
  step: number | null;
  options: { value: number; label: string }[] | null;
  shown: boolean;
};
export function paramRows(doc: StemDoc): ParamRow[] {
  return Object.entries(own(doc, "params")).map(([id, x]) => {
    const p = isObj(x) ? x : { value: x };
    const value = number(p.value);
    const options = Array.isArray(p.options) ? p.options.filter(isObj).flatMap((o) => (number(o.value) === null ? [] : [{ value: o.value as number, label: line(o.label) || formatNumber(o.value as number) }])) : null;
    return {
      id, label: line(p.label) || line(p.about) || spoken(id), words: wordsOf(p.label), about: line(p.about, 200), unit: typeof p.unit === "string" && p.unit !== "1" ? unitText(p.unit) : "",
      value, formula: value === null ? (typeof p.value === "string" ? p.value : "") : null, min: number(p.min), max: number(p.max), step: number(p.step), options: options?.length ? options : null, shown: p.hidden !== true,
    };
  });
}
export type ParamEdit = { label?: string; value?: number; min?: number; max?: number };
/** The values that the steps of the explanation give to a parameter. */
const usesOf = (doc: StemDoc, id: string): { n: number; i: number }[] =>
  beatsOf(doc).flatMap((b, i) => [b.set, isObj(b.ask) ? b.ask.set : undefined].flatMap((s) => {
    const n = isObj(s) ? number(s[id]) : null;
    return n === null ? [] : [{ n, i }];
  }));
/** Why a parameter cannot take this, in plain words. Null when it can. */
export function badParam(doc: StemDoc, id: string, e: ParamEdit): string | null {
  const p = get(doc, `params.${id}`);
  if (!isObj(p)) return say("This setting is not there any more");
  for (const k of ["value", "min", "max"] as const) if (e[k] !== undefined && !Number.isFinite(e[k])) return say("Write a number");
  if (e.value !== undefined && Array.isArray(p.options)) return p.options.some((o) => isObj(o) && o.value === e.value) ? null : say("Choose one of the options");
  const min = e.min ?? number(p.min);
  const max = e.max ?? number(p.max);
  const value = e.value ?? number(p.value);
  if (min !== null && max !== null && min >= max) return e.min !== undefined ? say("Choose less than {a}, the largest value", { a: formatNumber(max) }) : say("Choose more than {a}, the smallest value", { a: formatNumber(min) });
  if (value !== null && ((min !== null && value < min) || (max !== null && value > max))) {
    if (e.value !== undefined) return min !== null && max !== null ? say("Choose a value from {a} to {b}", { a: formatNumber(min), b: formatNumber(max) }) : min !== null ? say("Choose {a} or more", { a: formatNumber(min) }) : say("Choose {a} or less", { a: formatNumber(max!) });
    return e.min !== undefined ? say("The start value is {a}. Choose that or less", { a: formatNumber(value) }) : say("The start value is {a}. Choose that or more", { a: formatNumber(value) });
  }
  // The steps of the explanation move the setting too
  if (e.min !== undefined || e.max !== undefined) {
    const used = usesOf(doc, id);
    const out = used.find(({ n }) => (e.min !== undefined && n < e.min) || (e.max !== undefined && n > e.max));
    if (out) return say("Step {a} of the explanation sets it to {b}. Choose {c} or {d}", { a: out.i + 1, b: formatNumber(out.n), c: formatNumber(out.n), d: e.min !== undefined ? say("less") : say("more") });
  }
  return null;
}
/** Writes one thing of a parameter. A value that does not fit leaves the document as it is. */
export function setParam(doc: StemDoc, id: string, e: ParamEdit): StemDoc {
  if (badParam(doc, id, e)) return doc;
  let out = doc;
  if (e.label !== undefined) out = put(out, `params.${id}.label`, e.label.trim() || isObj(get(doc, `params.${id}.label`)) ? reword(get(doc, `params.${id}.label`), e.label) : undefined);
  for (const k of ["value", "min", "max"] as const) if (e[k] !== undefined) out = put(out, `params.${id}.${k}`, e[k]);
  return out;
}
/** Gives a parameter to the students, or takes it away. One without limits gets half and double its value. */
export function showParam(doc: StemDoc, id: string, on: boolean): StemDoc {
  const p = get(doc, `params.${id}`);
  if (!isObj(p)) return doc;
  if (!on) return put(doc, `params.${id}.hidden`, true);
  const { hidden: _, ...rest } = p;
  const next: Obj = { ...rest };
  if (!Array.isArray(p.options)) {
    const v = number(p.value) ?? 0;
    const round = (n: number) => +n.toPrecision(2);
    const used = usesOf(doc, id).map((u) => u.n);
    const [from, to] = v === 0 ? [-1, 1] : v > 0 ? [Math.min(v, round(v / 2)), Math.max(v, round(v * 2))] : [Math.min(v, round(v * 2)), Math.max(v, round(v / 2))];
    const [low, high] = [Math.min(from, ...used), Math.max(to, ...used)];
    // One limit that is there already stays, when the other one still fits to it
    next.min ??= number(p.max) !== null && low >= (p.max as number) ? (p.max as number) - 1 : low;
    next.max ??= high <= (next.min as number) ? (next.min as number) + 1 : high;
  }
  if (!wordsOf(p.label)) next.label = line(p.about, 40) || spoken(id);
  return put(doc, `params.${id}`, next);
}

// ------------------------------------------------------------------ the steps of the explanation

const beatsOf = (doc: StemDoc): Obj[] => (isObj(doc) && Array.isArray(doc.story) ? (doc.story as unknown[]).map((b) => (isObj(b) ? b : {})) : []);
export type BeatRow = { index: number; id: string; title: string; say: string; /** It asks the students something first */ asks: boolean };
export const beatRows = (doc: StemDoc): BeatRow[] => beatsOf(doc).map((b, index) => ({ index, id: String(b.id ?? index), title: wordsOf(b.title), say: wordsOf(b.say), asks: isObj(b.ask) }));
export function setBeat(doc: StemDoc, index: number, e: { title?: string; say?: string }): StemDoc {
  let out = doc;
  if (!isObj(get(doc, `story.${index}`))) return doc;
  for (const k of ["title", "say"] as const) if (e[k] !== undefined) out = put(out, `story.${index}.${k}`, reword(get(doc, `story.${index}.${k}`), e[k]));
  return out;
}
export function addBeat(doc: StemDoc): { doc: StemDoc; at: string } {
  const made = addEntry(doc, "story");
  return { ...made, doc: put(put(made.doc, `${made.at}.title`, say("New step")), `${made.at}.say`, say("Say what happens here, and why.")) };
}
/** Steps for a block that has none, made of what it can do: what there is, one step for each of the first controls, and a try. A person puts them into better words. */
export function draftSteps(doc: StemDoc): StemDoc {
  const shown = paramRows(doc).filter((p) => p.shown && p.value !== null);
  const beats: Obj[] = [{ id: "look", title: say("What you see"), say: wordsOf(doc.about).trim() || say("Look at the parts first. What does each of them do?") }];
  for (const p of shown) {
    const to = p.options ? p.options.find((o) => o.value !== p.value)?.value : far(p);
    if (to === undefined || to === null || beats.length > 3) continue;
    const name = plainMaths(p.label);
    const up = to > p.value!;
    beats.push({
      id: freeBeat(beats, p.id), title: p.options ? `Another choice: ${name}` : `${name}: ${up ? "more" : "less"} of it`,
      say: p.options ? `Now "${p.options.find((o) => o.value === to)!.label}" is chosen. What is different, and why?` : `${name} is now {${p.id}}. The pale picture shows how it was before. What is different, and why?`,
      set: { [p.id]: to }, pin: { set: { [p.id]: p.value }, label: "Before" },
    });
  }
  if (shown.length) beats.push({ id: freeBeat(beats, "try"), title: say("Now you"), say: say("Change one value at a time. Which of them matters most?"), show: shown.slice(0, 3).map((p) => p.id) });
  return ordered(put(doc, "story", beats));
}
const freeBeat = (all: readonly Obj[], id: string) => (all.some((b) => b.id === id) ? `${id}_${all.length}` : id);
/** Halfway to the limit that is further away, on a step of the slider. */
function far({ value, min, max, step }: ParamRow): number | null {
  if (value === null || min === null || max === null) return null;
  const to = max - value >= value - min ? (value + max) / 2 : (value + min) / 2;
  const on = step ? min + Math.round((to - min) / step) * step : +to.toPrecision(2);
  const n = Math.min(max, Math.max(min, +on.toPrecision(10)));
  return n === value ? null : n;
}
export const removeBeat = (doc: StemDoc, index: number): StemDoc => removeEntry(doc, `story.${index}`);

export type ValueRow = { name: string; label: string; unit: string };
/** Values that can stand in a text. Those with words of their own, or all when none has any. */
export function valueRows(doc: StemDoc): ValueRow[] {
  const params = paramRows(doc).sort((a, b) => +b.shown - +a.shown).map(({ id, unit }) => ({ id, unit, of: get(doc, `params.${id}`) }));
  const rest = [...Object.entries(own(doc, "states")).filter(([, s]) => !isObj(s) || s.count === undefined), ...Object.entries(own(doc, "vars"))]
    .map(([id, of]) => ({ id, of, unit: isObj(of) && typeof of.unit === "string" && of.unit !== "1" ? unitText(of.unit) : "" }));
  const all = [...params, ...rest].map(({ id, of, unit }) => ({ name: id, words: isObj(of) ? line(of.label) : "", unit }));
  const named = all.filter((v) => v.words);
  return (named.length ? named : all).map(({ name, words, unit }) => ({ name, label: words || spoken(name), unit }));
}
/** Puts a value into a text where the cursor stands, with a space where one is missing. */
export function insertValue(text: string, name: string, from: number, to = from): { text: string; at: number } {
  const [a, b] = [text.slice(0, from), text.slice(to)];
  const bit = `${a && !/[\s(]$/.test(a) ? " " : ""}{${name}}${b && !/^[\s.,;:!?)]/.test(b) ? " " : ""}`;
  return { text: a + bit + b, at: a.length + bit.length };
}

// ------------------------------------------------------------------ what is on the screen

const SCREEN: { id: string; label: string; parts: UiPart[] }[] = [
  { id: "plots", label: "Charts", parts: ["plots"] },
  { id: "readouts", label: word("Values"), parts: ["readouts"] },
  { id: "legend", label: word("What the colours mean"), parts: ["legend", "keys"] },
  { id: "equations", label: "Equations", parts: ["equations"] },
];
export type ScreenRow = { id: string; label: string; on: boolean };
const isOff = (doc: StemDoc, part: UiPart): boolean => {
  try {
    return uiOf(doc, part).place === "none";
  } catch {
    return false;
  }
};
/** Parts of the interface that the author has left out. */
export const hiddenUi = (doc: StemDoc): ReadonlySet<string> => new Set(isObj(doc) ? SCREEN.flatMap((s) => s.parts).filter((p) => isOff(doc, p)) : []);
/** `key`: the scene has a key. Only a running block knows this. */
export function screenRows(doc: StemDoc, key = false): ScreenRow[] {
  const full = (k: string) => { const v = isObj(doc) ? (doc as unknown as Obj)[k] : undefined; return !!v && typeof v === "object" && Object.keys(v).length > 0; };
  return SCREEN.filter((s) => (s.id === "legend" ? key : full(s.id))).map((s) => ({ id: s.id, label: say(s.label), on: !s.parts.every((p) => isOff(doc, p)) }));
}
export function setScreen(doc: StemDoc, id: string, on: boolean): StemDoc {
  const ui: Obj = { ...own(doc, "ui") };
  for (const p of SCREEN.find((s) => s.id === id)?.parts ?? []) {
    const box = ui[p];
    if (!on) ui[p] = isObj(box) ? { ...box, place: "none" } : "none";
    else if (box === "none") delete ui[p];
    else if (isObj(box) && box.place === "none") {
      const { place: _, ...rest } = box;
      if (Object.keys(rest).length) ui[p] = rest;
      else delete ui[p];
    }
  }
  if (!Object.keys(ui).length) return put(doc, "ui", undefined);
  const next = put(doc, "ui", ui);
  return Object.hasOwn(doc, "ui") ? next : ordered(next);
}

// ------------------------------------------------------------------ one part

const COLOURS: Record<string, string> = {
  ink: word("Ink"), muted: word("Grey"), accent: word("Copper red"), force: word("Red, for forces"), reaction: word("Green blue, for reactions"), velocity: word("Blue, for velocity"), acceleration: word("Pink, for acceleration"), moment: word("Ochre, for moments"),
  field: word("Light blue, for fields"), current: word("Amber, for current"), hot: word("Orange, for hot"), cold: word("Blue, for cold"), ok: word("Green"), warn: word("Yellow"),
};
export type Look = { value: string; options: { value: string; label: string }[] };
export type PartSize = { path: string; label: string; value: number };
export type PartRow = {
  id: string; name: string; about: string;
  look: Look | null;
  sizes: PartSize[];
  /** The words beside it in the scene. Null when its kind has none */
  label: string | null;
  /** Whether pale copies show where it was. Null when it stands still or cannot have them */
  copies: boolean | null;
  /** Its colour or its size follows a formula, so it has no field here */
  formula: boolean;
};
export function partRow(doc: StemDoc, id: string): PartRow | null {
  const n = own(doc, "nodes")[id];
  if (!isObj(n)) return null;
  let fields: Record<string, { t: string }> = {};
  try {
    fields = (typeIn(doc, n.type as string)?.fields ?? {}) as typeof fields;
  } catch {
    // A type that nobody knows has no fields
  }
  const has = (k: string) => Object.hasOwn(fields, k);
  let formula = false;
  let look: Look | null = null;
  const tones = [...TONES, ...Object.keys(own(doc, "tones"))];
  const tone = typeof n.tone === "string" ? n.tone : undefined;
  const plain = tone === undefined || tones.includes(tone) || /^#[0-9a-f]{3,8}$/i.test(tone);
  if (n.color !== undefined || !plain) formula = true;
  else if (has("material") || has("tone")) {
    const options = [
      ...(has("material") ? MATERIALS.map((m) => ({ value: `material:${m}`, label: spoken(m) })) : []),
      ...(has("tone") ? tones.map((t) => ({ value: `tone:${t}`, label: COLOURS[t] ? say(COLOURS[t]) : spoken(t) })) : []),
    ];
    // The material is what the scene shows when both are there
    const value = typeof n.material === "string" ? `material:${n.material}` : tone !== undefined ? `tone:${tone}` : "";
    if (value && !options.some((o) => o.value === value)) options.unshift({ value, label: say("Its own colour") });
    look = { value, options };
  }
  const sizes: PartSize[] = [];
  const size = (path: string, label: string, v: unknown) => {
    const x = number(v);
    if (x !== null) sizes.push({ path, label, value: x });
    else if (v !== undefined) formula = true;
  };
  if (has("size")) {
    if (Array.isArray(n.size)) n.size.slice(0, 3).forEach((v, i) => size(`size.${i}`, [say("Width"), say("Height"), say("Depth")][i], v));
    else size("size", say("Size"), n.size);
  }
  if (has("r")) size("r", say("Radius"), n.r);
  if (has("h")) size("h", say("Length"), n.h);
  return { id, name: spoken(id), about: line(n.about, 200), look, sizes, formula, label: has("label") ? wordsOf(n.label) : null, copies: !ALONE.has(String(n.type)) && moves(doc, id) ? !!ghostOf(doc, id) : null };
}
/** Kinds that the scene makes no copies of */
const ALONE = new Set(["ghosts", "trail", "fbd", "projection", "label"]);
const ghostOf = (doc: StemDoc, id: string) => Object.entries(own(doc, "nodes")).find(([, n]) => isObj(n) && n.type === "ghosts" && n.of === id)?.[0];
/** Words beside a part in the scene. No words take the label away. */
export function setLabel(doc: StemDoc, id: string, words: string): StemDoc {
  const at = `nodes.${id}.label`;
  if (!isObj(get(doc, `nodes.${id}`))) return doc;
  const now = get(doc, at);
  return put(doc, at, words.trim() || isObj(now) ? reword(now, words) : undefined);
}
/** Pale copies of a part along the way it went. */
export function setCopies(doc: StemDoc, id: string, on: boolean): StemDoc {
  const has = ghostOf(doc, id);
  if (!on) return has === undefined ? doc : removeNode(doc, has);
  if (has !== undefined || !Object.hasOwn(own(doc, "nodes"), id)) return doc;
  const name = freeName((n) => Object.hasOwn(own(doc, "nodes"), n), `${id}_copies`);
  // The last few places, close together. Copies over the whole run fall on each other when a thing swings
  const long = `(${doc.time?.duration ?? 6})`;
  return put(doc, `nodes.${name}`, { type: "ghosts", of: id, step: `${long}/40`, from: `max(0, floor(40*t/${long}) - 5)*${long}/40` });
}
/** A material takes the colour away, and the other way round. */
export function setLook(doc: StemDoc, id: string, value: string): StemDoc {
  const at = value.indexOf(":");
  const [kind, to] = [value.slice(0, at), value.slice(at + 1)];
  if ((kind !== "material" && kind !== "tone") || !isObj(get(doc, `nodes.${id}`))) return doc;
  return put(put(doc, `nodes.${id}.${kind === "material" ? "tone" : "material"}`, undefined), `nodes.${id}.${kind}`, to);
}
export const setSize = (doc: StemDoc, id: string, path: string, value: number): StemDoc => (typeof get(doc, `nodes.${id}.${path}`) === "number" && value > 0 && Number.isFinite(value) ? put(doc, `nodes.${id}.${path}`, value) : doc);
const nameFrom = (words: string) => words.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
/** Another name for a part, from words. All that uses the name follows. Throws with plain words. */
export function namePart(doc: StemDoc, id: string, words: string): { doc: StemDoc; id: string } {
  const to = nameFrom(words);
  if (to === nameFrom(spoken(id))) return { doc, id };
  if (!to) throw new Error(say("Give it a name with letters"));
  if (!/^[a-z]/.test(to)) throw new Error(say("Start the name with a letter"));
  if (Object.hasOwn(own(doc, "nodes"), to)) throw new Error(say("There is a part called \"{a}\" already", { a: spoken(to) }));
  return { doc: rename(doc, "nodes", id, to), id: to };
}

// ------------------------------------------------------------------ mistakes

const KINDS: Record<string, string> = { params: word("The setting"), nodes: word("The part"), states: word("The quantity"), vars: word("The value"), plots: word("The chart"), equations: word("The equation") };
/** What is wrong, for somebody who has not seen the text of a document. */
export function plainIssue(doc: StemDoc, i: Pick<Issue, "path" | "message">): string {
  const [section, key] = split(i.path);
  const message = `${i.message.replace(/[.\s]+$/, "")}.`;
  const name = /^Unknown name "([^"]+)"/.exec(i.message)?.[1];
  if (section === "story" && key !== undefined && name) return say("Step {a} of the explanation: there is no value called \"{b}\". Choose one from \"Put in a value\".", { a: +key + 1, b: name });
  if (section === "story" && key !== undefined) return say("Step {a} of the explanation: {b}", { a: +key + 1, b: message });
  if (!KINDS[section] || key === undefined) return message;
  const x = get(doc, `${section}.${key}`);
  const words = isObj(x) ? line(x.label) || line(x.title) : "";
  return `${say(KINDS[section])} "${words || spoken(key)}": ${message}`;
}
