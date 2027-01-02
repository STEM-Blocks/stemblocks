/**
 * All that is wrong with a document, at once. The checker stops at the first kind of mistake: a wrong field hides
 * a wrong formula, and that one hides a wrong unit. Here the broken entries are left out, and the rest is looked at
 * again. So who writes a document repairs it in one step, not in one step for each kind of mistake.
 *
 * It would rather miss an error than invent one, because an agent then changes what is right. So whatever uses a
 * broken entry goes out with it, and only names, formulas and units are looked at. A law can not be tested on a part of a model.
 */
import { checkForm } from "./check.ts";
import { BUILTINS, nearest } from "./expr.ts";
import type { Patch } from "./patch.ts";
import { DOC } from "./spec.ts";
import type { Issue, StemDoc } from "./types.ts";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const errors = (all: readonly Issue[]) => all.filter((i) => i.level === "error");
/** What a document cannot be without, and what nothing else in it reads */
const WORDS: Record<string, unknown> = { stem: 1, id: "block", title: "Block", about: "Block" };
const ROUNDS = 5;

type Rest = { doc: Record<string, unknown>; /** Where the entries of each list stood at first */ from: Map<string, number[]> };

/** Prose, where a name counts only inside a value, a link or a formula */
const PROSE = new Set(["about", "say", "idea", "because", "title", "label", "text", "ask", "why", "note", "hint"]);
const NAMED = new Set(["hide", "focus", "show", "set"]);
/** True when something in it reads one of the names */
function uses(v: unknown, gone: ReadonlySet<string>, prose = false): boolean {
  // A node or a field "pile" also gives names of its own, such as pile_mean
  const has = (w: string) => gone.has(w) || [...w.matchAll(/_/g)].some((m) => gone.has(`${w.slice(0, m.index)}_`));
  if (typeof v === "string") return (prose ? (v.match(/\{[^}]*\}|\]\([^)]*\)|\$[^$]*\$/g) ?? []) : [v]).some((s) => has(s) || (s.match(/[A-Za-z_]\w*|[A-Za-z_][\w-]*/g) ?? []).some(has) || (s.match(/[A-Za-z_][\w-]*/g) ?? []).some(has));
  if (Array.isArray(v)) return v.some((x) => uses(x, gone, prose));
  // What a question hides and what a beat lights up are names, also beside prose
  return isObj(v) && Object.entries(v).some(([k, x]) => gone.has(k) || uses(x, gone, !NAMED.has(k) && (prose || PROSE.has(k))));
}
const names = (v: unknown, all: ReadonlySet<string>): boolean => typeof v === "string" ? all.has(v) : typeof v === "object" && v !== null && Object.values(v).some((x) => names(x, all));
const idOf = (x: unknown) => (isObj(x) && typeof x.id === "string" ? x.id : undefined);

/** Leaves out the entries with errors, and all that reads them. False when the rest would say nothing for certain. */
function leave(r: Rest, issues: readonly Issue[]): boolean {
  const out = new Map<string, Set<string>>();
  const gone = new Set<string>();
  /** What a chart or a readout is called in the story: by its id, or by what it shows */
  const shown = new Set<string>();
  const take = (section: string, key: string) => {
    const all = r.doc[section];
    const mine = out.get(section) ?? new Set<string>();
    if (mine.has(key)) return false;
    out.set(section, mine.add(key));
    const name = Array.isArray(all) ? idOf(all[+key]) : key;
    if (name !== undefined) gone.add(name);
    if (section === "nodes" || section === "fields") gone.add(`${key}_`);
    if (section === "plots" || section === "readouts") for (const x of [key, ...(isObj(all) && isObj(all[key]) ? Object.values(all[key]) : Array.isArray(all) && isObj(all[+key]) ? Object.values(all[+key] as object) : Array.isArray(all) ? [all[+key]] : [])]) if (typeof x === "string") shown.add(x);
    return true;
  };
  for (const { path } of issues) {
    const [section, key] = path.split(".");
    if (Object.hasOwn(WORDS, section) && r.doc[section] !== WORDS[section]) r.doc[section] = WORDS[section];
    else {
      const all = r.doc[section];
      const t = DOC[section]?.t;
      // A whole section, or the time, stands behind too much of the rest
      if (key === undefined || !((t === "list" && Array.isArray(all) && +key < all.length) || (t === "map" && isObj(all) && Object.hasOwn(all, key)))) return false;
      take(section, key);
    }
  }
  for (let more = gone.size + shown.size > 0; more;) {
    more = false;
    for (const [section, all] of Object.entries(r.doc)) {
      const t = DOC[section]?.t;
      if (Array.isArray(all) ? t === "list" : t === "map" && isObj(all)) {
        for (const [key, x] of Object.entries(all as object)) if ((uses(x, gone) || (section === "story" && names(x, shown))) && take(section, key)) more = true;
      } else if (Object.hasOwn(WORDS, section)) {
        if (uses(all, gone, true)) r.doc[section] = WORDS[section];
      } else if (uses(all, gone)) return false;
    }
  }
  for (const [section, keys] of out) {
    const all = r.doc[section];
    if (Array.isArray(all)) {
      const from = r.from.get(section) ?? all.map((_, i) => i);
      r.doc[section] = all.filter((_, i) => !keys.has(String(i)));
      r.from.set(section, from.filter((_, i) => !keys.has(String(i))));
    } else r.doc[section] = Object.fromEntries(Object.entries(all as object).filter(([k]) => !keys.has(k)));
  }
  return true;
}

/** The errors that stand behind those of the first check. */
export function moreErrors(doc: StemDoc, first: readonly Issue[]): Issue[] {
  const r: Rest = { doc: { ...doc }, from: new Map() };
  const known = new Set(first.map((i) => `${i.path}\n${i.message}`));
  const out: Issue[] = [];
  let now = errors(first);
  for (let round = 0; round < ROUNDS && now.length && leave(r, now); round++) {
    now = errors(checkForm(r.doc as unknown as StemDoc));
    for (const i of now) {
      const [section, key, ...rest] = i.path.split(".");
      // Too few entries, because some were left out here
      if (key === undefined && r.from.has(section) && i.message.startsWith("Needs ")) continue;
      const at = r.from.get(section)?.[Number(key)];
      const own = at === undefined ? i : { ...i, path: [section, at, ...rest].join(".") };
      const id = `${own.path}\n${own.message}`;
      if (known.has(id)) continue;
      known.add(id);
      out.push(own);
    }
  }
  return out;
}

export type FixSuggestion = {
  /** Path of the issue this fixes */
  path: string;
  /** Short explanation of the suggested change */
  reason: string;
  /** JSON Merge Patch that applies this fix */
  patch: Patch;
};

const FORMULA_ALIASES: Record<string, string> = {
  log: "ln",
  E1: "expint",
  W: "expint",
  gamma: "gamma_fn",
  Gamma: "gamma_fn",
  J0: "bessel_J0",
  J1: "bessel_J1",
};
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const didYouMean = (hint?: string): string | undefined => hint?.match(/Did you mean "([^"]+)"\?/)?.[1];

/** Reads the value at a dotted path in a document. */
function readAt(doc: unknown, parts: readonly string[]): unknown {
  let cur: unknown = doc;
  for (const p of parts) {
    if (Array.isArray(cur)) {
      const i = Number(p);
      if (!Number.isInteger(i) || i < 0 || i >= cur.length) return undefined;
      cur = cur[i];
    } else if (isObj(cur) && Object.hasOwn(cur, p)) cur = cur[p];
    else return undefined;
  }
  return cur;
}

/** Builds a JSON Merge Patch targeting `parts` with `value`, using beat ids for named lists like `story`. */
function patchAt(doc: unknown, parts: readonly string[], value: unknown): Patch {
  if (!parts.length) return isObj(value) ? value : {};
  const keys: string[] = [];
  let cur: unknown = doc;
  for (const p of parts) {
    if (Array.isArray(cur)) {
      const i = Number(p);
      const item = Number.isInteger(i) && i >= 0 && i < cur.length ? cur[i] : undefined;
      const id = idOf(item);
      keys.push(id !== undefined ? id : p);
      cur = item;
    } else {
      keys.push(p);
      cur = isObj(cur) ? cur[p] : undefined;
    }
  }
  let out: unknown = value;
  for (let i = keys.length - 1; i >= 0; i--) out = { [keys[i]]: out };
  return out as Patch;
}

/** Collects declared symbol names in a document for fallback `nearest` lookups. */
function declaredNames(doc: StemDoc): string[] {
  const names: string[] = [];
  for (const s of ["params", "vars", "states", "lists", "fields", "fns"] as const) {
    const m = doc[s];
    if (isObj(m)) names.push(...Object.keys(m));
  }
  return names;
}

/** Rewrites a formula string for safe, deterministic aliases or a single typo replacement. */
function fixFormula(src: string, issue: Issue, doc: StemDoc): { next: string; reason: string } | undefined {
  // 1. Power operator `**` -> `^`
  if (src.includes("**")) {
    const next = src.replace(/\*\*/g, "^");
    if (next !== src) return { next, reason: 'Replace "**" with "^" for exponentiation' };
  }
  // 2. JavaScript Math.* prefix (e.g. Math.sin, Math.PI)
  if (/\bMath\./.test(src)) {
    const next = src.replace(/\bMath\.PI\b/g, "pi").replace(/\bMath\.([A-Za-z_]\w*)/g, "$1");
    if (next !== src) return { next, reason: 'Remove "Math." prefix in formula' };
  }
  // 3. Known function aliases (log -> ln, gamma -> gamma_fn, etc.)
  const badFn = issue.message.match(/^Unknown function "([^"]+)"/)?.[1];
  if (badFn && Object.hasOwn(FORMULA_ALIASES, badFn)) {
    const good = FORMULA_ALIASES[badFn];
    const next = src.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(badFn)}(?=\\s*\\()`, "g"), good);
    if (next !== src) return { next, reason: `Replace "${badFn}(" with "${good}("` };
  }
  // 4. Close typo in function name
  if (badFn) {
    const good = didYouMean(issue.hint) ?? nearest(badFn, [...Object.keys(BUILTINS), ...Object.keys(doc.fns ?? {})]);
    if (good) {
      const next = src.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(badFn)}(?=\\s*\\()`, "g"), good);
      if (next !== src) return { next, reason: `Replace unknown function "${badFn}" with "${good}"` };
    }
  }
  // 5. Close typo in variable / parameter / state / row name
  const badName = issue.message.match(/^Unknown (?:name|row) "([^"]+)"/)?.[1];
  if (badName) {
    const good = didYouMean(issue.hint) ?? nearest(badName, declaredNames(doc));
    if (good) {
      const next = src.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(badName)}(?![A-Za-z0-9_])`, "g"), good);
      if (next !== src) return { next, reason: `Replace unknown name "${badName}" with "${good}"` };
    }
  }
  return undefined;
}

/**
 * Deterministic, safe JSON Merge Patch suggestions for common authoring mistakes:
 * close typos in field/node/param/symbol names, common formula aliases (`log` -> `ln`, `**` -> `^`),
 * and missing `time.duration` when `states` or `fields` exist.
 */
export function suggestFixes(doc: StemDoc, issues: readonly Issue[]): FixSuggestion[] {
  const out: FixSuggestion[] = [];
  const seen = new Set<string>();
  const add = (fix: FixSuggestion) => {
    const key = `${fix.path}\n${JSON.stringify(fix.patch)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(fix);
  };

  const hasDynamic = Boolean(
    (isObj(doc.states) && Object.keys(doc.states).length > 0) ||
    (isObj(doc.fields) && Object.keys(doc.fields).length > 0),
  );
  if (hasDynamic && (!isObj(doc.time) || doc.time.duration === undefined)) {
    add({ path: "time", reason: "Add default time.duration for states or fields", patch: { time: { duration: 10 } } });
  }

  for (const issue of issues) {
    if (issue.level !== "error") continue;
    const parts = issue.path ? issue.path.split(".") : [];

    // Missing time when states or fields exist
    if (issue.path === "time" && /(?:States|Fields) need a time/.test(issue.message)) {
      add({ path: "time", reason: "Add default time.duration", patch: { time: { duration: 10 } } });
      continue;
    }
    if (issue.path === "time.duration" && issue.message === 'Missing "duration"') {
      add({ path: "time.duration", reason: "Add default time.duration", patch: { time: { duration: 10 } } });
      continue;
    }

    // Unknown field typo: rename key on parent object
    const unknownField = issue.message.match(/^Unknown field "([^"]+)"/)?.[1];
    if (unknownField && parts.length >= 1 && parts[parts.length - 1] === unknownField) {
      const parentParts = parts.slice(0, -1);
      const parent = readAt(doc, parentParts);
      const good = didYouMean(issue.hint) ?? (parentParts.length === 0 ? nearest(unknownField, Object.keys(DOC)) : undefined);
      if (isObj(parent) && good && !Object.hasOwn(parent, good)) {
        const val = parent[unknownField];
        add({
          path: issue.path,
          reason: `Rename unknown field "${unknownField}" to "${good}"`,
          patch: patchAt(doc, parentParts, { [unknownField]: null, [good]: val }),
        });
      }
      continue;
    }

    // Unknown node type or enum value typo
    const cur = parts.length ? readAt(doc, parts) : undefined;
    const mean = didYouMean(issue.hint);
    if (typeof cur === "string") {
      if (issue.message.startsWith("Unknown node type ") && mean) {
        add({ path: issue.path, reason: `Change node type "${cur}" to "${mean}"`, patch: patchAt(doc, parts, mean) });
        continue;
      }
      if (issue.message.includes(" is not one of ") && mean) {
        add({ path: issue.path, reason: `Change "${cur}" to "${mean}"`, patch: patchAt(doc, parts, mean) });
        continue;
      }
      // Formula fixes (aliases, **, Math.*, unknown symbol/function typo)
      const f = fixFormula(cur, issue, doc);
      if (f) {
        add({ path: issue.path, reason: f.reason, patch: patchAt(doc, parts, f.next) });
        continue;
      }
      // Direct reference typo (node name, param name, etc.) when hint gives exact replacement
      if (mean && cur !== mean) {
        const dot = cur.indexOf(".");
        const next = dot > 0 && !mean.includes(".") ? `${mean}${cur.slice(dot)}` : mean;
        add({ path: issue.path, reason: `Replace "${cur}" with "${next}"`, patch: patchAt(doc, parts, next) });
        continue;
      }
      // Fallback: unknown node reference without hint
      if (parts[0] === "nodes" && (parts[parts.length - 1] === "in" || parts[parts.length - 1] === "at") && isObj(doc.nodes)) {
        const base = cur.split(".")[0];
        const nearNode = nearest(base, Object.keys(doc.nodes));
        if (nearNode && nearNode !== base) {
          const next = cur.includes(".") ? `${nearNode}${cur.slice(base.length)}` : nearNode;
          add({ path: issue.path, reason: `Replace node reference "${cur}" with "${next}"`, patch: patchAt(doc, parts, next) });
          continue;
        }
      }
      // Fallback: unknown parameter reference without hint (e.g. drag.param)
      if (parts[parts.length - 1] === "param" && isObj(doc.params)) {
        const nearParam = nearest(cur, Object.keys(doc.params));
        if (nearParam && nearParam !== cur) {
          add({ path: issue.path, reason: `Replace parameter "${cur}" with "${nearParam}"`, patch: patchAt(doc, parts, nearParam) });
          continue;
        }
      }
    }
  }
  return out;
}
