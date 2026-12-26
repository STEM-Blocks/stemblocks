/**
 * All that is wrong with a document, at once. The checker stops at the first kind of mistake: a wrong field hides
 * a wrong formula, and that one hides a wrong unit. Here the broken entries are left out, and the rest is looked at
 * again. So who writes a document repairs it in one step, not in one step for each kind of mistake.
 *
 * It would rather miss an error than invent one, because an agent then changes what is right. So whatever uses a
 * broken entry goes out with it, and only names, formulas and units are looked at. A law can not be tested on a part of a model.
 */
import { checkForm } from "./check.ts";
import { DOC } from "./spec.ts";
import type { Issue, StemDoc } from "./types.ts";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const errors = (all: readonly Issue[]) => all.filter((i) => i.level === "error");
/** What a document cannot be without, and what nothing else in it reads */
const WORDS: Record<string, unknown> = { stem: 1, id: "block", title: "Block", about: "Block" };
const ROUNDS = 5;

type Rest = { doc: Record<string, unknown>; /** Where the entries of each list stood at first */ from: Map<string, number[]> };

/** Prose, where a name counts only inside a value, a link or a formula */
const PROSE = new Set(["about", "say", "title", "label", "text", "ask", "why", "note", "hint"]);
/** True when something in it reads one of the names */
function uses(v: unknown, gone: ReadonlySet<string>, prose = false): boolean {
  // A node or a field "pile" also gives names of its own, such as pile_mean
  const has = (w: string) => gone.has(w) || [...w.matchAll(/_/g)].some((m) => gone.has(`${w.slice(0, m.index)}_`));
  if (typeof v === "string") return (prose ? (v.match(/\{[^}]*\}|\]\([^)]*\)|\$[^$]*\$/g) ?? []) : [v]).some((s) => has(s) || (s.match(/[A-Za-z_]\w*|[A-Za-z_][\w-]*/g) ?? []).some(has) || (s.match(/[A-Za-z_][\w-]*/g) ?? []).some(has));
  if (Array.isArray(v)) return v.some((x) => uses(x, gone, prose));
  return isObj(v) && Object.entries(v).some(([k, x]) => gone.has(k) || uses(x, gone, prose || PROSE.has(k)));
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
