/**
 * A document in another language, from a list of its sentences: { "Stiffness": "Kekakuan" }. The list is a file of its own, so a
 * reader of one language does not load the others. A sentence that is not in the list, or that has changed since, stays as it is.
 */
import type { AnyDoc, StemDoc } from "./types.ts";

export type Dictionary = Readonly<Record<string, string>>;

/** The fields that hold words for a reader. A test compares them with the table of the format. */
export const TEXTS: ReadonlySet<string> = new Set(["title", "about", "watch", "idea", "because", "say", "question", "text", "reply", "name", "names", "key", "label", "labels", "angles", "feet", "basisNames", "partNames"]);
/** The fields whose keys are names that the author chose. A formula may be called `label` too. A test compares them with the format. */
export const NAMED: ReadonlySet<string> = new Set(["params", "vars", "fns", "states", "fields", "lists", "nodes", "plots", "points", "parts", "inputs", "ports", "styles", "tones", "maps", "equations", "terms", "units", "repeat", "let", "vary", "set", "with", "over", "sample", "mix", "mixTones", "vapour", "permeate"]);
const holds = (k: string) => TEXTS.has(k) || k.endsWith("Label");

/** The inputs of own parts that take words, for each part: `name` with `word`. A node of that type gives a sentence there. */
type Asked = Readonly<Record<string, ReadonlySet<string>>>;
function asked(doc: AnyDoc): Asked {
  const parts = (doc as { parts?: Record<string, { inputs?: Record<string, { kind?: string }> } | null> }).parts ?? {};
  return Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, new Set(Object.entries(p?.inputs ?? {}).filter(([, i]) => i?.kind === "text").map(([n]) => n))]));
}

function walk(v: unknown, words: boolean, f: (s: string) => string, own: Asked, named = false): unknown {
  if (typeof v === "string") return words ? f(v) : v;
  if (Array.isArray(v)) return v.map((x) => walk(x, words, f, own));
  if (typeof v !== "object" || v === null) return v;
  const all = Object.entries(v);
  // One text in several languages has nothing but strings
  words &&= all.every(([, x]) => typeof x === "string");
  const type = (v as { type?: unknown }).type;
  const given = !named && typeof type === "string" && Object.hasOwn(own, type) ? own[type] : undefined;
  // Titles in `ui` are places, and `angles` of a round chart is a choice when it is not a list. `names` may be a table, and a text may have several languages already: their English is what the list knows
  return Object.fromEntries(all.map(([k, x]) => [k, k === "ui" || (k === "angles" && typeof x === "string") ? x : walk(x, (!named && holds(k)) || !!given?.has(k) || words, f, own, !named && NAMED.has(k))]));
}
export const translate = (doc: AnyDoc, words: Dictionary): StemDoc => walk(doc, false, (s) => ((Object.hasOwn(words, s) && words[s]) || s), asked(doc)) as StemDoc;

/** Every sentence of a document that a reader sees, once each. The laws and topics are not among them. */
export function sentences(doc: AnyDoc): string[] {
  const { checks: _, topics: __, ...seen } = doc as Record<string, unknown>;
  const all = new Set<string>();
  walk(seen, false, (s) => (all.add(s), s), asked(doc));
  // Symbols, numbers and values alone have no language
  return [...all].filter((s) => /\p{L}{2,}/u.test(s.replace(/\$[^$]*\$|\{[^}]*\}|\]\([^)]*\)/g, " ")));
}
