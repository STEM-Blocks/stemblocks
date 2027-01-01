/**
 * How a document changes: JSON Merge Patch (RFC 7386), where null deletes, with one addition.
 * A list can be patched by key as well: story beats by id, other lists by position.
 * And a node never keeps what its new form cannot have: see `settle`.
 */
import { COMMON, typeIn } from "./spec.ts";
import type { StemDoc } from "./types.ts";

export type Patch = { [key: string]: unknown };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const idOf = (v: unknown) => (isObj(v) && typeof v.id === "string" ? v.id : undefined);
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

export function merge(target: unknown, patch: unknown): unknown {
  if (!isObj(patch)) return patch;
  if (Array.isArray(target)) return mergeList(target, patch);
  const out: Record<string, unknown> = isObj(target) ? { ...target } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (UNSAFE.has(k)) continue;
    if (v === null) delete out[k];
    else out[k] = merge(out[k], v);
  }
  return out;
}
function mergeList(list: readonly unknown[], patch: Record<string, unknown>): unknown[] {
  // An empty list takes its kind from the keys it is given
  const named = list.some((x) => idOf(x) !== undefined) || (!list.length && Object.keys(patch).some((k) => !/^\d+$/.test(k)));
  const out: unknown[] = [...list];
  const gone = new Set<number>();
  for (const [k, v] of Object.entries(patch)) {
    const at = named ? out.findIndex((x) => idOf(x) === k) : /^\d+$/.test(k) ? Math.min(+k, out.length) : -1;
    if (v === null) {
      if (at >= 0) gone.add(at);
    } else if (at < 0 || at >= out.length) out.push(merge(undefined, named && isObj(v) ? { id: k, ...v } : v));
    else out[at] = merge(out[at], v);
  }
  return out.filter((_, i) => !gone.has(i));
}
/** Lists that may be missing from a document and still be patched by key. */
const LISTS = ["story", "learn", "events", "checks", "readouts"];
export const applyPatch = (doc: StemDoc, patch: Patch): StemDoc => {
  const error = tooLarge(patch);
  if (error) throw new Error(error);
  const base: Record<string, unknown> = { ...doc };
  for (const k of LISTS) if (isObj(patch[k]) && base[k] === undefined) base[k] = [];
  return settle(doc, patch, merge(base, patch) as StemDoc);
};
/**
 * A patch says what a node shall be, and not what it was. So the old fields that a new `type` does not know go, and
 * so does the old way to give a shape when the patch gives another one, such as `count` when it brings `step`.
 */
function settle(old: StemDoc, patch: Patch, next: StemDoc): StemDoc {
  if (!isObj(patch.nodes) || !isObj(old.nodes) || !isObj(next.nodes)) return next;
  let nodes: Record<string, unknown> | undefined;
  for (const [id, p] of Object.entries(patch.nodes)) {
    const was = Object.hasOwn(old.nodes, id) ? (old.nodes[id] as unknown) : undefined;
    const now = next.nodes[id] as unknown;
    if (!isObj(p) || !isObj(was) || !isObj(now)) continue;
    const kind = typeIn(next, now.type);
    if (!kind) continue;
    const gone = new Set<string>();
    if (was.type !== now.type) for (const k in was) if (k !== "type" && !(k in p) && !Object.hasOwn(kind.fields, k) && !Object.hasOwn(COMMON, k)) gone.add(k);
    for (const ways of kind.oneOf ?? []) if (ways.some((w) => p[w] !== undefined && p[w] !== null)) for (const w of ways) if (!(w in p) && w in now) gone.add(w);
    if (gone.size) (nodes ??= { ...next.nodes })[id] = Object.fromEntries(Object.entries(now).filter(([k]) => !gone.has(k)));
  }
  return nodes ? { ...next, nodes: nodes as StemDoc["nodes"] } : next;
}

/** Some sections or entries of a document, as in ["params", "nodes.spring", "story.start"]. */
export function partOf(doc: StemDoc, only: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const path of only) {
    const [section, ...rest] = path.split(".");
    const all = Object.hasOwn(doc, section) ? (doc as unknown as Record<string, unknown>)[section] : undefined;
    const name = rest.join(".");
    const within = () => rest.reduce<unknown>((v, k) => (typeof v === "object" && v !== null && Object.hasOwn(v, k) ? (v as Record<string, unknown>)[k] : undefined), all);
    const entry = !name ? all : Array.isArray(all) ? (all.find((x) => idOf(x) === name) ?? within()) : isObj(all) && Object.hasOwn(all, name) ? all[name] : within();
    if (entry === undefined) throw new Error(`There is no "${path}". The document has ${Object.keys(doc).join(", ")}${isObj(all) ? `, and ${section} has ${Object.keys(all).join(", ")}` : ""}`);
    if (!name) out[section] = all;
    else if (out[section] !== all) out[section] = { ...(out[section] as object), [name]: entry };
  }
  return out;
}

/** The patch that turns one document into another. */
export function diff(a: unknown, b: unknown): Patch {
  const out: Patch = {};
  if (!isObj(a) || !isObj(b)) return out;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!(k in b)) out[k] = null;
    else if (!(k in a)) out[k] = b[k];
    else if (isObj(a[k]) && isObj(b[k])) {
      const d = diff(a[k], b[k]);
      if (Object.keys(d).length) out[k] = d;
    } else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out[k] = b[k];
  }
  return out;
}

const ROWS = new Set(["params", "vars", "fns", "states", "lists", "fields", "events", "nodes", "plots", "equations", "learn", "story", "checks", "parts", "styles", "tones", "maps"]);
/** JSON on one line, with room around what is inside braces. */
const flat = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(flat).join(", ")}]`;
  if (typeof v !== "object" || !v) return JSON.stringify(v);
  const rows = Object.entries(v).flatMap(([k, x]) => (x === undefined ? [] : `${JSON.stringify(k)}: ${flat(x)}`));
  return rows.length ? `{ ${rows.join(", ")} }` : "{}";
};
/**
 * A document as text, the way the files are kept: one line for each parameter, node or beat. A small
 * edit then shows up as a small difference.
 */
export function print(doc: object): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(doc)) {
    if (v === undefined) continue;
    const list = typeof v === "object" && v && Object.keys(v).length > 0 && (ROWS.has(k) || (k === "readouts" && Object.values(v).some((x) => typeof x === "object")));
    const rows = !list ? [] : Array.isArray(v) ? v.map((x) => `    ${flat(x)}`) : Object.entries(v).map(([n, x]) => `    ${JSON.stringify(n)}: ${flat(x)}`);
    out.push(`${list && out.length ? "\n" : ""}  ${JSON.stringify(k)}: ${list ? `${"[{"[+!Array.isArray(v)]}\n${rows.join(",\n")}\n  ${"]}"[+!Array.isArray(v)]}` : flat(v)}`);
  }
  return `{\n${out.join(",\n")}\n}\n`;
}

/** Bound the walk before validation or merge descends into untrusted JSON. */
export function tooLarge(value: unknown): string | undefined {
  let left = 512_000;
  let entries = 32_000;
  function fits(v: unknown, depth: number): boolean {
    if (depth > 40 || --entries < 0) return false;
    if (typeof v === "string") left -= v.length;
    if (left < 0) return false;
    if (v && typeof v === "object") {
      if (Array.isArray(v) && v.length > entries) return false;
      for (const k in v) if (Object.hasOwn(v, k)) {
        left -= k.length;
        if (!fits((v as Patch)[k], depth + 1)) return false;
      }
    }
    return true;
  }
  if (!fits(value, 0)) return "Document too large or nested too deeply";
}

export function documentLimit(doc: StemDoc): string | undefined {
  const size = tooLarge(doc);
  if (size) return size;
  const nodes = doc.nodes ?? {};
  if (Object.keys(nodes).length > 512) return "A document can have at most 512 nodes";
  for (const node of Object.values(nodes)) {
    let count = 1, depth = 0;
    for (let n: typeof node | undefined = node; n; n = n.in && Object.hasOwn(nodes, n.in) ? nodes[n.in] : undefined) {
      if (++depth > 32) return "Groups are nested too deeply or form a cycle";
      for (const x of Object.values(n.repeat ?? {})) {
        if (++depth > 32) return "Repeats are nested too deeply";
        if (typeof x === "number") count *= Math.max(1, Math.round(x));
        if (count > 12000) return "Node repeats exceed the work limit of 12000 copies";
      }
    }
  }
  for (const group of [doc.params, doc.fns, doc.vars, doc.checks, doc.events, doc.story]) {
    if (Object.keys(group ?? {}).length > 256) return "Too many entries in a document section (maximum 256)";
  }
  for (const [k, most] of [["parts", 64], ["styles", 64], ["tones", 32], ["maps", 16]] as const) if (Object.keys(doc[k] ?? {}).length > most) return `Too many ${k} (maximum ${most})`;
  let inside = 0;
  for (const p of Object.values(doc.parts ?? {})) {
    inside += Object.keys(p?.nodes ?? {}).length;
    if (Object.keys(p?.inputs ?? {}).length > 32 || Object.keys(p?.vars ?? {}).length > 64 || Object.keys(p?.ports ?? {}).length > 32) return "A part can have at most 32 inputs, 64 formulas and 32 ports";
  }
  if (inside > 512) return "The parts of a document can have at most 512 nodes together";
  if (Object.keys(doc.fields ?? {}).length > 8) return "Too many fields (maximum 8)";
  const lists = Object.values(doc.lists ?? {});
  if (lists.length > 32) return "Too many lists (maximum 32)";
  if (lists.reduce((n, l) => n + (Number(l?.count) || 0), 0) > 4000) return "Too many values in lists (maximum 4000 together)";
  let states = 0;
  for (const s of Object.values(doc.states ?? {})) states += Math.max(1, Number(s?.count) || 1);
  if (states > 1200) return "Too many state values (maximum 1200)";
}
