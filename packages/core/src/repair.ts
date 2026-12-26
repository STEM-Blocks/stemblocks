/**
 * All that is wrong with a document, at once. The checker stops at the first kind of mistake: a wrong field hides
 * a wrong formula, and that one hides a wrong unit. Here the broken entries are left out, and the rest is checked
 * again. So who writes a document repairs it in one step, not in one step for each kind of mistake.
 */
import type { Report } from "./check.ts";
import { DOC } from "./spec.ts";
import type { Issue, StemDoc } from "./types.ts";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const errors = (all: readonly Issue[]) => all.filter((i) => i.level === "error");
/** What a document cannot be without */
const NEEDED: Record<string, unknown> = { stem: 1, id: "block", title: "Block", about: "Block", nodes: {} };
const ROUNDS = 5;

type Rest = { doc: Record<string, unknown>; /** Names that are left out: what misses them is no mistake of its own */ gone: Set<string>; /** Where the entries of each list stood at first */ from: Map<string, number[]> };

/** Leaves out the entries with errors. False when an error is about the whole, or nothing is left to take. */
function leave(r: Rest, issues: readonly Issue[]): boolean {
  const lists = new Map<string, Set<number>>();
  let took = false;
  for (const { path } of issues) {
    const [section, key] = path.split(".");
    if (!section) return false;
    const all = r.doc[section];
    const t = DOC[section]?.t;
    if (Object.hasOwn(NEEDED, section) && (section !== "nodes" || !isObj(all) || key === undefined)) {
      if (r.doc[section] === NEEDED[section]) return false;
      r.doc[section] = NEEDED[section];
      took = true;
    } else if (t === "list" && Array.isArray(all) && key !== undefined && +key < all.length) lists.set(section, (lists.get(section) ?? new Set()).add(+key));
    else if (t === "map" && isObj(all) && key !== undefined && Object.hasOwn(all, key)) {
      const { [key]: _, ...rest } = all;
      r.doc[section] = rest;
      r.gone.add(key);
      took = true;
    } else if (all !== undefined && (key === undefined || t !== "map")) {
      delete r.doc[section];
      took = true;
    }
  }
  for (const [section, out] of lists) {
    const all = r.doc[section] as unknown[];
    const from = r.from.get(section) ?? all.map((_, i) => i);
    for (const i of out) {
      const x = all[i];
      if (isObj(x) && typeof x.id === "string") r.gone.add(x.id);
    }
    r.doc[section] = all.filter((_, i) => !out.has(i));
    r.from.set(section, from.filter((_, i) => !out.has(i)));
    took = true;
  }
  return took;
}
const speaksOf = (i: Issue, gone: ReadonlySet<string>) => [...i.message.matchAll(/["`]([^"`]+)["`]/g)].some(([, s]) => gone.has(s) || (s.match(/[A-Za-z_][\w-]*/g) ?? []).some((w) => gone.has(w)));

/** The errors that stand behind those of the first check. `check` may be the checker itself, or one in a worker. */
export async function moreErrors(doc: StemDoc, first: readonly Issue[], check: (doc: StemDoc) => Report | Promise<Report>): Promise<Issue[]> {
  const r: Rest = { doc: { ...doc }, gone: new Set(), from: new Map() };
  const known = new Set(first.map((i) => `${i.path}\n${i.message}`));
  const out: Issue[] = [];
  let now = errors(first);
  for (let round = 0; round < ROUNDS && now.length && leave(r, now); round++) {
    now = errors((await check(r.doc as unknown as StemDoc)).issues);
    for (const i of now) {
      const [section, key, ...rest] = i.path.split(".");
      const at = r.from.get(section)?.[Number(key)];
      const own = at === undefined ? i : { ...i, path: [section, at, ...rest].join(".") };
      const id = `${own.path}\n${own.message}`;
      if (known.has(id) || speaksOf(own, r.gone)) continue;
      known.add(id);
      out.push(own);
    }
  }
  return out;
}
