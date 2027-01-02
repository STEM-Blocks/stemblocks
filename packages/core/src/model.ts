/**
 * The model: parameters, formulas and differential equations, compiled once. A run is solved
 * ahead of time and kept, so a reader can go to any moment, in both directions, at no cost.
 */
import { BINDERS, BUILTINS, compile, CONSTANTS, copyEnv, finish, LIMIT, spend, ExprError, nearest, parse, Scope, symbols, type Ast, type Compiled, type Env, type Fn } from "./expr.ts";
import { tidy } from "./tidy.ts";
import { parseUnit } from "./units.ts";
import { READS, fieldSteps, type End, type FieldProgram, type Solved } from "./field.ts";
import { compileMoments, type CMoment, type EventHit } from "./moments.ts";
import type { Work } from "./vocab.ts";
import { VOCABS } from "./vocabularies.ts";
import type { FieldEnd, Issue, Param, StemDoc, Var } from "./types.ts";

type Slot = { name: string; slot: number };
export type Program = {
  doc: StemDoc;
  /** What nodes work out for formulas, by the name of the node */
  runs: Map<string, Work>;
  scope: Scope;
  issues: Issue[];
  t: number;
  params: Slot[];
  /** In an order in which each one only needs those before it */
  vars: (Slot & { f: Fn; deps: Set<number>; ast: Ast; moves: boolean })[];
  states: (Slot & { init: Fn; rate: Fn; live: boolean; of: string; deps: Set<number> })[];
  events: { index: number; when: Fn; dir: "up" | "down" | "any"; set: { slot: number; stateIndex: number; f: Fn }[] }[];
  /** Named moments from time.moments, and the slots they read */
  moments: CMoment[];
  momentDeps: number[];
  /** Slots that shape the start of a run */
  starts: Set<number>;
  /** Slots that the solver reads for the states, and all behind them */
  solves: Set<number>;
  /** The same with the fields and the length of the run. A setting that is not here changes no solution */
  drives: Set<number>;
  /** Vars the rates need and that move, so that solving does not touch the rest */
  rateVars: Program["vars"];
  /** Those that only the changes at an event need */
  setVars: Program["vars"];
  fields: FieldProgram[];
  /** Vars that change with time and that the fields need */
  fieldVars: Program["vars"];
  /** Length of the run, which may follow the settings */
  duration: Fn;
  /** Bodies that lie on the ground once they are down: see `landed.ts` */
  land?: readonly Landing[];
  /** When the run is over before that: see `hold.ts` */
  held?: (e: Env) => number;
  /** Lengths of arrows without `len`: see `lens.ts` */
  lens?: ReadonlyMap<string, number>;
  /** The same as it was written, which can be zero or no number. For the checker */
  length: Fn;
};

const RESERVED = new Set(["t", ...Object.keys(CONSTANTS)]);
const CORE_LOCALS: Record<string, readonly string[]> = { sweep: ["px", "py"], stream: ["px", "py", "pz"], flow: ["px", "py", "pz"] };
let vocabLocals: Map<string, readonly string[]> | undefined;
function usedLocals(doc: StemDoc): Map<string, string> {
  vocabLocals ??= new Map(VOCABS.flatMap((v) => Object.entries(v.types).flatMap(([t, d]) => (d.locals?.length ? [[t, d.locals] as const] : []))));
  const used = new Map<string, string>();
  const scan = (nodes?: Record<string, { type?: unknown }>) => {
    for (const n of Object.values(nodes ?? {})) {
      const t = typeof n?.type === "string" ? n.type : "";
      const locals = CORE_LOCALS[t] ?? vocabLocals!.get(t);
      if (locals) for (const k of locals) if ((k === "px" || k === "py" || k === "pz") && !used.has(k)) used.set(k, t);
    }
  };
  scan(doc.nodes as Record<string, { type?: unknown }> | undefined);
  for (const p of Object.values(doc.parts ?? {})) scan((p as { nodes?: Record<string, { type?: unknown }> })?.nodes);
  return used;
}

/** Compiles a formula and turns what goes wrong into an issue with a path. */
export function tryCompile(src: unknown, scope: Scope, path: string, issues: Issue[], shown = String(src)): Compiled | null {
  try {
    return compile(src as string | number | Ast, scope);
  } catch (e) {
    if (!(e instanceof ExprError)) throw e;
    const s = shown;
    const near = s.length > 40 ? `...${s.slice(Math.max(0, e.pos - 12), e.pos + 16)}...` : s;
    issues.push({ level: "error", path, message: `${e.message} in "${near}"`, hint: e.hint });
    return null;
  }
}
export const varOf = (v: Var | number | string): Var => (typeof v === "object" ? v : { expr: v });

export function compileModel(doc: StemDoc): Program {
  const issues: Issue[] = [];
  const scope = new Scope();
  const seen = new Map<string, string>();
  const err = (path: string, message: string, hint?: string) => issues.push({ level: "error", path, message, hint });
  const locals = usedLocals(doc);
  const declare = (name: string, path: string, row = 0, marked = false, isFn = false): number => {
    if (RESERVED.has(name) || (isFn && (name in BUILTINS || name in BINDERS))) err(path, `"${name}" is reserved`, "Pick another name");
    else if (locals.has(name)) err(path, `"${name}" is reserved here`, `Used as a local coordinate by "${locals.get(name)}" nodes; pick another name`);
    else if (seen.has(name)) err(path, `"${name}" is already declared at ${seen.get(name)}`);
    else if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) err(path, `"${name}" cannot be used in formulas`, "Use letters, digits and _");
    seen.set(name, path);
    return row ? scope.addRow(name, row, marked) : scope.add(name);
  };
  const t = scope.add("t");
  const params = Object.entries(doc.params ?? {}).map(([name, p]) => {
    const [lo, hi] = [p.min ?? -Infinity, p.max ?? Infinity];
    if (p.options) {
      if (!p.options.some((o) => o.value === p.value)) err(`params.${name}.value`, "Is not one of the options");
    } else if (!p.hidden && (p.min === undefined || p.max === undefined)) err(`params.${name}`, "A slider needs min and max", "Add them, or set hidden: true for a constant");
    else if (lo >= hi && p.min !== undefined) err(`params.${name}.min`, "min must be below max");
    else if (p.value < lo || p.value > hi) err(`params.${name}.value`, `${p.value} is outside ${lo} to ${hi}`);
    return { name, slot: declare(name, `params.${name}`) };
  });
  const stateNames = Object.keys(doc.states ?? {});
  const stateSlots = stateNames.map((n) => {
    const { count } = doc.states![n];
    if (count !== undefined && !(Number.isInteger(count) && count > 0 && count <= 600)) err(`states.${n}.count`, "Must be a whole number from 1 to 600");
    return declare(n, `states.${n}`, count === undefined ? 0 : Math.min(600, Math.max(1, Math.round(count))));
  });
  const allStates = stateNames.flatMap((n, i) => Array.from({ length: scope.rows.get(n)?.n ?? 1 }, (_, k) => stateSlots[i] + k));
  const varNames = Object.keys(doc.vars ?? {});
  const varSlots = varNames.map((n) => declare(n, `vars.${n}`));
  const listNames = Object.keys(doc.lists ?? {});
  for (const n of listNames) {
    const { count } = doc.lists![n];
    if (!(Number.isInteger(count) && count > 0 && count <= MOST_VALUES)) err(`lists.${n}.count`, `Must be a whole number from 1 to ${MOST_VALUES}`, "To use fewer at one setting, read only the first ones: sum(k, 0, m - 1, draw[k])");
    declare(n, `lists.${n}`, Math.min(MOST_VALUES, Math.max(1, Math.round(count) || 1)), true);
  }

  // Fields are read through functions. What they rest on may be any parameter
  const fieldNames = Object.keys(doc.fields ?? {});
  fieldNames.forEach((name, k) => {
    const d = doc.fields![name];
    declare(name, `fields.${name}`, 0, false, true);
    for (const r of READS[d.kind] ?? []) {
      const own = `${name}${r.end}`;
      if (r.end && seen.has(own)) err(`fields.${name}`, `Its reader "${own}" is already declared at ${seen.get(own)}`);
      const x = new Scope(scope).add("x");
      const { get } = r;
      const body: Fn = (e) => {
        const s = e.fields?.[k];
        return s ? get(s, Math.min(s.rows - 1, Math.max(0, e[t] / s.every)), e[x]) : NaN;
      };
      scope.fns.set(own, { args: ["x"], slots: [x], body, ast: { k: "sym", name: "none", pos: 0 }, native: true, deps: new Set([t, ...params.map((p) => p.slot)]) });
    }
  });

  // Functions first, the ones that are called before the ones that call them
  const fns = doc.fns ?? {};
  const state = new Map<string, "open" | "done">();
  const addFn = (name: string) => {
    if (state.has(name)) return;
    const d = fns[name];
    const path = `fns.${name}`;
    if (name in BUILTINS || name in BINDERS) return void err(path, `"${name}" is a built-in function`);
    state.set(name, "open");
    if (d.table) {
      const { x, y, input, output } = d.table;
      if (d.expr !== undefined || d.args.length !== 1 || x.length < 2 || x.length !== y.length ||
          x.some((v, i) => !Number.isFinite(v) || !Number.isFinite(y[i]) || (i > 0 && v <= x[i - 1])) ||
          !parseUnit(input) || !parseUnit(output)) {
        return void err(path, "A table needs one argument, no expr, two known units, and as many y as increasing x");
      }
      const missed = { at: NaN };
      const slot = new Scope(scope).add(d.args[0]);
      const body: Fn = (e) => {
        const v = e[slot];
        let lo = 0, hi = x.length - 1;
        if (!(v >= x[lo] && v <= x[hi])) {
          if (v < x[lo] || v > x[hi]) missed.at = v; // The checker reads this
          return NaN;
        }
        while (hi - lo > 1) {
          const mid = (hi + lo) >>> 1;
          if (v < x[mid]) hi = mid;
          else lo = mid;
        }
        return y[lo] + (y[hi] - y[lo]) * ((v - x[lo]) / (x[hi] - x[lo]));
      };
      scope.fns.set(name, { args: d.args, slots: [slot], body, native: true, missed, deps: new Set(), ast: { k: "sym", name: "none", pos: 0 } });
      state.set(name, "done");
      return;
    }
    if (d.expr === undefined) return void err(path, "Needs expr or table");
    let ast: Ast;
    try {
      ast = parse(d.expr);
    } catch (e) {
      tryCompile(d.expr, scope, `${path}.expr`, issues);
      return;
    }
    for (const s of symbols(ast)) {
      const g = s.slice(0, -2);
      if (!s.endsWith("()") || !Object.hasOwn(fns, g)) continue;
      if (state.get(g) === "open") return void err(`${path}.expr`, `"${name}" calls itself${g === name ? "" : ` through "${g}"`}`, "Functions cannot be recursive; use sum() or integral()");
      addFn(g);
    }
    const inner = new Scope(scope);
    const slots = d.args.map((a) => inner.add(a));
    const c = tryCompile(d.expr, inner, `${path}.expr`, issues);
    state.set(name, "done");
    if (!c) return;
    const deps = new Set([...c.deps].filter((s) => !slots.includes(s)));
    scope.fns.set(name, { args: d.args, slots, body: c.f, cost: c.cost, ast: c.ast, deps });
  };
  Object.keys(fns).forEach(addFn);
  const runs = new Map(VOCABS.flatMap((v) => [...(v.model?.(doc, scope, (x, path) => tryCompile(x, scope, path, issues), err) ?? [])]));

  const raw = varNames.flatMap((name, i) => {
    const v = doc.vars![name];
    const c = tryCompile(varOf(v).expr, scope, `vars.${name}${typeof v === "object" ? ".expr" : ""}`, issues);
    return c ? [{ name, slot: varSlots[i], f: c.f, deps: c.deps, ast: c.ast, moves: false }] : [];
  });
  raw.forEach((v) => scope.made.set(v.slot, v.ast));
  for (const name of listNames) {
    const d = doc.lists![name];
    const path = `lists.${name}`;
    const { slot, n, mark } = scope.rows.get(name)!;
    const index = d.index ?? "i";
    const own = new Scope(scope);
    if (own.has(index)) err(`${path}.index`, `"${index}" already means something else`, "Set index to a free name");
    const at = own.add(index);
    const c = tryCompile(d.expr, own, `${path}.expr`, issues);
    if (!c) continue;
    // It may read its own earlier values, as in a running sum
    const deps = new Set([...c.deps].filter((s) => s !== at && s !== mark));
    raw.push({ name, slot: mark!, f: listOf(c.f, at, slot, n, mark!, [...deps]), deps, ast: { k: "num", v: 0 }, moves: false });
  }
  allStates.forEach((s) => scope.made.set(s, "state"));
  // Put them in order
  const bySlot = new Map(raw.map((v) => [v.slot, v]));
  const vars: Program["vars"] = [];
  const mark = new Map<number, 1 | 2>();
  const moving = new Set([t, ...allStates]);
  const visit = (v: (typeof raw)[number], trail: string[]) => {
    if (mark.get(v.slot) === 2) return;
    if (mark.get(v.slot) === 1) {
      const loop = [...trail.slice(trail.indexOf(v.name)), v.name];
      return void err(`${scope.rows.has(v.name) ? "lists" : "vars"}.${v.name}`, `Depends on itself: ${loop.join(" -> ")}`);
    }
    mark.set(v.slot, 1);
    for (const d of v.deps) {
      const w = bySlot.get(d);
      if (w) visit(w, [...trail, v.name]);
      if (moving.has(d) || w?.moves) v.moves = true;
    }
    mark.set(v.slot, 2);
    vars.push(v);
  };
  raw.forEach((v) => visit(v, []));
  for (const v of raw) if (v.moves && scope.rows.has(v.name)) err(`lists.${v.name}.expr`, "A list is worked out once for each setting, so it cannot change with t or with a state", "Put what changes in the formula that reads the list");
  const span = doc.time && tryCompile(doc.time.duration, scope, "time.duration", issues);
  if (span && [...span.deps].some((s) => moving.has(s) || bySlot.get(s)?.moves)) err("time.duration", "The length of the run cannot depend on t or on a state", "Use parameters, and formulas made of them");
  else if (span?.constant && !(span.f(new Float64Array(1)) > 0)) err("time.duration", "Must be above 0");
  const duration: Fn = !doc.time ? () => 0 : (e) => {
    const d = span?.f(e) ?? 1;
    // The checker says so; until then there is something to look at
    return d > 0 && d < Infinity ? d : 1;
  };

  const starts = new Set<number>();
  const begin = (s: number) => {
    if (starts.has(s)) return;
    starts.add(s);
    bySlot.get(s)?.deps.forEach(begin);
  };
  const states = stateNames.flatMap((name, i) => {
    const s = doc.states![name];
    const row = scope.rows.get(name);
    const own = row ? new Scope(scope) : scope;
    if (row && own.has(s.index ?? "i")) err(`states.${name}.index`, `"${s.index ?? "i"}" already means something else`, "Set index to a free name");
    const at = row ? own.add(s.index ?? "i") : -1;
    const init = tryCompile(s.init, own, `states.${name}.init`, issues);
    const rate = tryCompile(s.rate, own, `states.${name}.rate`, issues);
    init?.deps.delete(at);
    rate?.deps.delete(at);
    if (init && [...init.deps].some((d) => moving.has(d) || bySlot.get(d)?.moves)) err(`states.${name}.init`, "A starting value cannot depend on t or on a state");
    init?.deps.forEach(begin);
    if (!init || !rate) return [];
    if ((init.cost + rate.cost) * (row?.n ?? 1) > LIMIT) err(`states.${name}`, "The row exceeds the work limit");
    const one = { live: !!s.live, deps: rate.deps, of: name };
    if (!row) return [{ ...one, name, slot: stateSlots[i], init: init.f, rate: rate.f }];
    const fix = (f: Fn, k: number): Fn => (e) => {
      e[at] = k;
      return f(e);
    };
    return Array.from({ length: row.n }, (_, k) => ({ ...one, name: `${name}[${k}]`, slot: row.slot + k, init: fix(init.f, k), rate: fix(rate.f, k) }));
  });
  const fieldNeeds = new Set<number>();
  const fields = fieldNames.flatMap((name): FieldProgram[] => {
    const d = doc.fields![name];
    const path = `fields.${name}`;
    const own = new Scope(scope);
    const [x, span] = Object.entries(d.over)[0];
    if (own.has(x)) err(`${path}.over`, `"${x}" already means something else`, "Use a free name for the place");
    const n = d.n ?? 200;
    if (!(Number.isInteger(n) && n >= 8 && n <= 1200)) err(`${path}.n`, "Must be a whole number from 8 to 1200");
    if (!doc.time) err("time", "Fields need a time", 'Add "time": { "duration": 10 }');
    const at = own.add(x);
    const deps = new Set<number>();
    const walked = new Set<number>();
    const get = (src: unknown, where: string, place: boolean, time = false): Fn => {
      const c = tryCompile(src, place ? own : scope, `${path}.${where}`, issues);
      if (!c) return () => NaN;
      c.deps.delete(at);
      c.deps.forEach((s) => s !== t && deps.add(s));
      const need = (s: number) => {
        if (allStates.includes(s)) err(`${path}.${where}`, "Cannot depend on a state");
        const v = bySlot.get(s);
        if (!v?.moves) return;
        // What it rests on shapes this field, and its value at the start says nothing about that
        deps.delete(s);
        if (walked.has(s)) return;
        walked.add(s);
        fieldNeeds.add(s);
        v.deps.forEach((q) => (need(q), q !== t && !bySlot.get(q)?.moves && deps.add(q)));
      };
      if (time) c.deps.forEach(need);
      else if ([...c.deps].some((s) => moving.has(s) || bySlot.get(s)?.moves)) err(`${path}.${where}`, "Cannot change with time");
      return c.f;
    };
    const end = (b: FieldEnd | undefined, side: string): End => {
      if (d.kind === "quantum" && b) err(`${path}.${side}`, "The ends of a quantum field are walls");
      if (!b) return { kind: "value", f: () => 0 };
      if ("open" in b && b.open) {
        if (d.kind !== "wave") err(`${path}.${side}`, "Only a wave can leave through an open end", 'Use { "slope": 0 } to let nothing through');
        return { kind: "open", f: () => 0 };
      }
      if ("to" in b) return { kind: "to", f: get(b.to, `${side}.to`, false, true), by: get(b.by ?? 0, `${side}.by`, false) };
      if ("slope" in b) return { kind: "slope", f: get(b.slope, `${side}.slope`, false, true) };
      if ("value" in b) return { kind: "value", f: get(b.value, `${side}.value`, false, true) };
      err(`${path}.${side}`, "Needs value, slope, to with by, or open");
      return { kind: "value", f: () => 0 };
    };
    if (Array.isArray(d.start) && d.kind === "heat") err(`${path}.start`, "Heat starts from one value, not two");
    const v = d.v === undefined ? undefined : tryCompile(d.v, own, `${path}.v`, []);
    const busy = !!v && [...v.deps].some((s) => moving.has(s) || bySlot.get(s)?.moves);
    if (busy && d.kind === "quantum") err(`${path}.v`, "The potential cannot change with time");
    return [{
      name, kind: d.kind, at, n, busy,
      span: [get(span[0], `over.${x}.0`, false), get(span[1], `over.${x}.1`, false)],
      c: get(d.c, "c", d.kind !== "quantum"),
      v: d.v === undefined ? undefined : get(d.v, "v", true, busy),
      damp: d.damp === undefined ? undefined : get(d.damp, "damp", true),
      start: Array.isArray(d.start) ? d.start.map((s, i) => get(s, `start.${i}`, true)) : [get(d.start, "start", true)],
      ends: [end(d.left, "left"), end(d.right, "right")],
      deps,
    }];
  });
  if (stateNames.length && !doc.time) err("time", "States need a time", 'Add "time": { "duration": 10 }');

  const need = new Set<number>();
  /** What only the changes at an event need: worked out when one happens, not at every step */
  const late = new Set<number>();
  const into = (all: Set<number>) => function want(s: number): void {
    if (all.has(s)) return;
    all.add(s);
    bySlot.get(s)?.deps.forEach(want);
  };
  const want = into(need);
  states.filter((s) => !s.live).forEach((s) => s.deps.forEach(want));
  const stateIndex = new Map<number, number>();
  let liveIdx = 0;
  for (const s of states) if (!s.live) stateIndex.set(s.slot, liveIdx++);
  const events = (doc.events ?? []).flatMap((ev, i) => {
    const when = tryCompile(ev.when, scope, `events.${i}.when`, issues);
    when?.deps.forEach(want);
    const set = Object.entries(ev.set).flatMap(([name, x]) => {
      const at = stateNames.indexOf(name);
      if (at < 0) {
        const near = nearest(name, stateNames);
        err(`events.${i}.set.${name}`, `"${name}" is not a state`, near && `Did you mean "${near}"?`);
        return [];
      }
      if (scope.rows.has(name)) {
        err(`events.${i}.set.${name}`, "An event cannot change a row");
        return [];
      }
      const c = tryCompile(x, scope, `events.${i}.set.${name}`, issues);
      c?.deps.forEach(into(late));
      return c ? [{ slot: stateSlots[at], stateIndex: stateIndex.get(stateSlots[at]) ?? -1, f: c.f }] : [];
    });
    return when ? [{ index: i, when: when.f, dir: ev.dir ?? ("down" as const), set }] : [];
  });
  const moments = compileMoments(doc, scope, moving, (s) => !!bySlot.get(s)?.moves, tryCompile, issues);
  const momentDeps = [...new Set(moments.flatMap((m) => m.deps))];
  const solves = new Set([...need, ...late, ...starts]);
  const drives = new Set(solves);
  for (const d of [...(span?.deps ?? []), ...fields.flatMap((f) => [...f.deps]), ...fieldNeeds]) into(drives)(d);
  return { doc, runs, scope, issues, t, params, vars, states, events, moments, momentDeps, starts, solves, drives, rateVars: vars.filter((v) => v.moves && need.has(v.slot)), setVars: vars.filter((v) => v.moves && late.has(v.slot) && !need.has(v.slot)), fields, fieldVars: vars.filter((v) => fieldNeeds.has(v.slot)), duration, length: (e) => span?.f(e) ?? 0 };
}

/** The longest list */
export const MOST_VALUES = 2000;
let listVersion = 0;
/**
 * Works out a list, writes it to its row and gives the number of this version, which goes into the slot
 * that formulas depend on. With the same settings it does nothing. The last few versions are kept,
 * because the picture and the plots each have values of their own.
 */
function listOf(f: Fn, at: number, slot: number, n: number, mark: number, deps: readonly number[]): Fn {
  const kept: { from: Float64Array; values: Float64Array; version: number }[] = [];
  const same = (a: Float64Array, e: Env) => {
    for (let i = 0; i < deps.length; i++) if (a[i] !== e[deps[i]]) return false;
    return true;
  };
  return (e) => {
    const lists = (e.lists ??= new Map());
    const was = lists.get(mark);
    if (was && same(was, e)) return e[mark];
    let one = kept.find((k) => same(k.from, e));
    if (!one) {
      const { work } = e;
      const most = Math.min(work ?? Infinity, 4 * LIMIT);
      e.work = most;
      // It has no version while it is made, so nothing that reads it now is kept
      const old = e[mark];
      e[mark] = NaN;
      try {
        // Nothing of an older version may be read
        e.fill(NaN, slot, slot + n);
        for (let i = 0; i < n; i++) {
          e[at] = i;
          spend(e, 1);
          e[slot + i] = f(e);
        }
      } finally {
        e[mark] = old;
        e.work = work === undefined ? undefined : work - (most - e.work);
      }
      one = { from: Float64Array.from(deps, (s) => e[s]), values: e.slice(slot, slot + n), version: ++listVersion };
      if (kept.push(one) > 4) kept.shift();
    } else e.set(one.values, slot);
    lists.set(mark, one.from);
    return one.version;
  };
}

// ------------------------------------------------------------------ solving

/** A solved run: samples with their slopes, read back through cubic interpolation. */
export class Run {
  readonly ts: number[] = [];
  /** Exact event crossings recorded while solving */
  readonly hits: EventHit[] = [];
  /** Why it ended early, if it did */
  trouble?: string;
  private n = 0;
  private count = 0;
  private ySlab = new Float64Array(0);
  private dSlab = new Float64Array(0);
  private i = 0;
  private most?: Map<number, number>;
  /** Lazy views for compatibility with callers that inspect raw samples. */
  get ys(): Float64Array[] {
    return Array.from({ length: this.count }, (_, i) => this.ySlab.subarray(i * this.n, (i + 1) * this.n));
  }
  get ds(): Float64Array[] {
    return Array.from({ length: this.count }, (_, i) => this.dSlab.subarray(i * this.n, (i + 1) * this.n));
  }
  /** The largest size of each state, by slot */
  reach(slots: readonly number[]): ReadonlyMap<number, number> {
    if (this.most) return this.most;
    const m = new Map<number, number>();
    const { n, count, ySlab } = this;
    for (let k = 0; k < slots.length; k++) {
      let max = 0;
      for (let i = 0; i < count; i++) {
        const v = Math.abs(ySlab[i * n + k]);
        if (v > max) max = v;
      }
      m.set(slots[k], max);
    }
    return (this.most = m);
  }
  push(t: number, y: Float64Array, d: Float64Array) {
    const n = y.length;
    if (this.count === 0) this.n = n;
    const off = this.count * n;
    if (off + n > this.ySlab.length) {
      const cap = Math.max(64, this.count * 2) * n;
      const ny = new Float64Array(cap);
      const nd = new Float64Array(cap);
      if (off > 0) {
        ny.set(this.ySlab.subarray(0, off));
        nd.set(this.dSlab.subarray(0, off));
      }
      this.ySlab = ny;
      this.dSlab = nd;
    }
    this.ts.push(t);
    this.ySlab.set(y, off);
    this.dSlab.set(d, off);
    this.count++;
  }
  at(t: number, out: Float64Array): void {
    const { ts, n, count, ySlab, dSlab } = this;
    if (count === 1 || t <= ts[0]) {
      for (let k = 0; k < n; k++) out[k] = ySlab[k];
      return;
    }
    if (t >= ts[count - 1]) {
      const o = (count - 1) * n;
      for (let k = 0; k < n; k++) out[k] = ySlab[o + k];
      return;
    }
    // Usually the same step as last time, or the next one
    let i = this.i;
    if (!(ts[i] <= t && t < ts[i + 1])) {
      let lo = 0, hi = count - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (ts[m] <= t) lo = m;
        else hi = m;
      }
      i = this.i = lo;
    }
    const h = ts[i + 1] - ts[i];
    if (h <= 0) {
      const o = (i + 1) * n;
      for (let k = 0; k < n; k++) out[k] = ySlab[o + k];
      return;
    }
    hermiteSlab((t - ts[i]) / h, h, ySlab, dSlab, i * n, (i + 1) * n, n, out);
  }
}
function hermiteSlab(s: number, h: number, ySlab: Float64Array, dSlab: Float64Array, o0: number, o1: number, n: number, out: Float64Array) {
  const s2 = s * s;
  const s3 = s2 * s;
  const a = 2 * s3 - 3 * s2 + 1;
  const b = (s3 - 2 * s2 + s) * h;
  const c = 3 * s2 - 2 * s3;
  const d = (s3 - s2) * h;
  for (let k = 0; k < n; k++) out[k] = a * ySlab[o0 + k] + b * dSlab[o0 + k] + c * ySlab[o1 + k] + d * dSlab[o1 + k];
}
function hermite(s: number, h: number, y0: Float64Array, d0: Float64Array, y1: Float64Array, d1: Float64Array, out: Float64Array) {
  const s2 = s * s;
  const s3 = s2 * s;
  const a = 2 * s3 - 3 * s2 + 1;
  const b = (s3 - 2 * s2 + s) * h;
  const c = 3 * s2 - 2 * s3;
  const d = (s3 - s2) * h;
  for (let k = 0; k < out.length; k++) out[k] = a * y0[k] + b * d0[k] + c * y1[k] + d * d1[k];
}

/** The accuracy a document asks for, inside of what the solver can do. */
const looseness = (tol?: number): number | undefined => (tol && tol > 0 ? Math.min(0.01, Math.max(1e-12, tol)) : undefined);

// Dormand-Prince 5(4)
const A = [
  [1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const C = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
const MAX_STEPS = 40000;
/** Moments inside a step at which events are looked for */
const LOOKS = 4;

export function solve(p: Program, e: Env, duration: number, tol = 1e-8): Run {
  return finish(solveSteps(p, e, duration, tol));
}

function* solveSteps(p: Program, e: Env, duration: number, tol = 1e-8): Generator<void, Run> {
  const run = new Run();
  const S = p.states.filter((s) => !s.live);
  const n = S.length;
  const put = (t: number, y: Float64Array) => {
    e[p.t] = t;
    for (let i = 0; i < n; i++) e[S[i].slot] = y[i];
    for (const v of p.rateVars) e[v.slot] = v.f(e);
  };
  const rate = (t: number, y: Float64Array, o: Float64Array) => {
    put(t, y);
    for (let i = 0; i < n; i++) o[i] = S[i].rate(e);
  };
  const y = Float64Array.from(S, (s) => s.init(e));
  const k = Array.from({ length: 7 }, () => new Float64Array(n));
  const next = new Float64Array(n);
  const mid = new Float64Array(n);
  const zeros = new Float64Array(n);
  rate(0, y, k[0]);
  run.push(0, y, k[0]);
  const nEv = p.events.length;
  const g = new Float64Array(nEv);
  for (let i = 0; i < nEv; i++) g[i] = p.events[i].when(e);
  const here = new Float64Array(nEv);
  let maxSet = 0;
  for (let i = 0; i < nEv; i++) if (p.events[i].set.length > maxSet) maxSet = p.events[i].set.length;
  const setBuf = new Float64Array(maxSet);
  // With a looser accuracy the steps may also be longer: 60 smooth pieces still make a smooth path
  const hmax = Math.min(duration / (tol > 1e-6 ? 60 : 240), p.doc.time?.maxStep ?? Infinity);
  let t = 0;
  let h = hmax / 8;
  const hits = new Float64Array(nEv).fill(-Infinity);
  // The first row is the current event values. Only the four probes change
  // during a step, and none of these rows escape the solver.
  const seen: Float64Array[] = [g];
  if (nEv) for (let i = 0; i < LOOKS; i++) seen.push(new Float64Array(nEv));
  /** The largest size of each guard so far. What is 0 for one is a value for another */
  const peak = new Float64Array(nEv);
  let quick = 0;
  for (let steps = 0; t < duration * (1 - 1e-12); steps++) {
    if (!(steps & 7)) yield;
    spend(e, 6 * (n + p.rateVars.length + nEv));
    if (steps > MAX_STEPS || !y.every(Number.isFinite)) {
      run.trouble = steps > MAX_STEPS ? `Needs more than ${MAX_STEPS} steps; it stopped at t = ${t.toPrecision(4)}` : `Runs away to infinity at t = ${t.toPrecision(4)}`;
      break;
    }
    h = Math.min(h, hmax, duration - t);
    for (let s = 0; s < 6; s++) {
      const As = A[s];
      for (let i = 0; i < n; i++) {
        let v = y[i];
        for (let j = 0; j <= s; j++) v += h * As[j] * k[j][i];
        next[i] = v;
      }
      rate(t + C[s] * h, next, k[s + 1]);
    }
    let bad = 0;
    for (let i = 0; i < n; i++) {
      let d = 0;
      for (let j = 0; j < 7; j++) d += E[j] * k[j][i];
      bad = Math.max(bad, Math.abs(h * d) / (tol + tol * Math.max(Math.abs(y[i]), Math.abs(next[i]))));
    }
    if (bad > 1 && h > duration * 1e-10) {
      h *= Math.max(0.15, 0.9 * bad ** -0.2);
      continue;
    }
    // Did something cross zero in this step?
    let hit = -1;
    let when = Infinity;
    let short = false;
    if (nEv) {
      // Looked at more than once a step, so that a brief touch is not stepped over
      for (let q = 1; q <= LOOKS; q++) {
        if (q < LOOKS) hermite(q / LOOKS, h, y, k[0], next, k[6], mid);
        put(t + (q / LOOKS) * h, q < LOOKS ? mid : next);
        const row = seen[q];
        for (let i = 0; i < nEv; i++) {
          row[i] = p.events[i].when(e);
          peak[i] = Math.max(peak[i], Math.abs(row[i]));
        }
      }
      for (let i = 0; i < nEv; i++) {
        const ev = p.events[i];
        const fresh = t === hits[i];
        let at = -1;
        for (let q = 0; q < LOOKS && at < 0; q++) {
          const was = seen[q][i];
          const now = seen[q + 1][i];
          // On the line already and going down: it happens now, unless it has just happened
          const falls = ev.dir !== "up" && ((was > 0 && now <= 0) || (q === 0 && was === 0 && now < -1e-12 && !fresh));
          if (falls || (ev.dir !== "down" && was < 0 && now >= 0)) at = q;
        }
        // A bounce so short that it went up and came down before the first look
        if (fresh && g[i] === 0 && ev.dir !== "up" && seen[LOOKS][i] < -1e-12) {
          let allLe = true;
          for (let q = 0; q <= LOOKS; q++) if (!(seen[q][i] <= 0)) { allLe = false; break; }
          if (allLe) short = true;
        }
        if (at < 0) continue;
        const from = Math.sign(seen[at][i]);
        let lo = at / LOOKS;
        let hi = from === 0 ? lo : (at + 1) / LOOKS;
        if (hi - lo > 1e-14) {
          // Bracketed Illinois (modified regula falsi) with periodic bisection safeguard
          let fLo = seen[at][i];
          let fHi = seen[at + 1][i];
          let wLo = fLo;
          let wHi = fHi;
          let side = 0;
          for (let q = 0; q < 60 && hi - lo > 1e-14; q++) {
            const span = hi - lo;
            let m: number;
            if ((q & 3) === 3 || wHi === wLo || !Number.isFinite(wLo) || !Number.isFinite(wHi)) {
              m = 0.5 * (lo + hi);
            } else {
              m = (lo * wHi - hi * wLo) / (wHi - wLo);
              if (!(m > lo + 1e-3 * span && m < hi - 1e-3 * span)) m = 0.5 * (lo + hi);
            }
            hermite(m, h, y, k[0], next, k[6], mid);
            put(t + m * h, mid);
            const fm = ev.when(e);
            if (Math.sign(fm) === from) {
              lo = m;
              fLo = wLo = fm;
              if (side === -1) wHi *= 0.5;
              side = -1;
              if (hi - lo > 1e-14 && Math.abs(fm) < 1e-12 * Math.max(1, Math.abs(fHi))) {
                const probe = Math.min(hi, lo + 1e-14);
                if (probe < hi) {
                  hermite(probe, h, y, k[0], next, k[6], mid);
                  put(t + probe * h, mid);
                  const fp = ev.when(e);
                  if (Math.sign(fp) !== from) { hi = probe; fHi = wHi = fp; }
                  else { lo = probe; fLo = wLo = fp; }
                }
              }
            } else {
              hi = m;
              fHi = wHi = fm;
              if (side === 1) wLo *= 0.5;
              side = 1;
              if (hi - lo > 1e-14 && (fm === 0 || Math.abs(fm) < 1e-12 * Math.max(1, Math.abs(fLo)))) {
                const probe = Math.max(lo, hi - 1e-14);
                if (probe > lo) {
                  hermite(probe, h, y, k[0], next, k[6], mid);
                  put(t + probe * h, mid);
                  const fp = ev.when(e);
                  if (Math.sign(fp) === from) { lo = probe; fLo = wLo = fp; }
                  else { hi = probe; fHi = wHi = fp; }
                }
              }
            }
          }
        }
        if (hi * h < when) [when, hit] = [hi * h, i];
      }
    }
    if (short) {
      if (h > duration * 1e-7) {
        h *= 0.2;
        continue;
      }
      run.push(duration, y, zeros);
      break;
    }
    if (hit >= 0) {
      hermite(when / h, h, y, k[0], next, k[6], mid);
      t += when;
      y.set(mid);
      rate(t, y, k[0]);
      if (when > 0) run.push(t, y, k[0]);
      const ev = p.events[hit];
      run.hits.push({ event: ev.index, t });
      for (const v of p.setVars) e[v.slot] = v.f(e);
      for (let i = 0; i < ev.set.length; i++) setBuf[i] = ev.set[i].f(e);
      for (let i = 0; i < ev.set.length; i++) {
        const at = ev.set[i].stateIndex;
        if (at >= 0) y[at] = setBuf[i];
      }
      rate(t, y, k[0]);
      run.push(t, y, k[0]);
      // Two at the same moment run one after the other: the second is on its line, not past it
      for (let i = 0; i < nEv; i++) {
        const v = p.events[i].when(e);
        // One that its own change took off its line, as a counter that starts again, is there no more
        g[i] = Math.abs(v) < 1e-9 * Math.min(1, peak[i]) || (i === hit && Math.abs(v) < 1e-6 * peak[i]) ? 0 : v;
        here[i] = v;
      }
      // A switch goes on through its line, a bounce turns back from it. The same for one that ran
      // just before at this moment: else it looks like a ball that cannot leave the ground
      const eps = duration * 1e-9;
      for (let i = 0; i < n; i++) mid[i] = y[i] + eps * k[0][i];
      put(t + eps, mid);
      for (let i = 0; i < nEv; i++) {
        if (g[i] !== 0 || (i !== hit && hits[i] !== t)) continue;
        const q = p.events[i];
        const side = Math.sign(q.when(e) - here[i]);
        if (side < 0 && q.dir !== "up") g[i] = -Number.MIN_VALUE;
        if (side > 0 && q.dir === "up") g[i] = Number.MIN_VALUE;
      }
      // A ball that bounces ever faster has come to rest
      quick = t > hits[hit] && t - hits[hit] < duration * 1e-5 ? quick + 1 : 0;
      hits[hit] = t;
      if (quick > 4) {
        run.push(duration, y, zeros);
        break;
      }
      h = Math.min(h, hmax / 8);
      continue;
    }
    t += h;
    y.set(next);
    k[0].set(k[6]);
    put(t, y);
    for (let i = 0; i < nEv; i++) g[i] = p.events[i].when(e);
    run.push(t, y, k[0]);
    h *= Math.min(4, Math.max(0.2, 0.9 * Math.max(bad, 1e-10) ** -0.2));
  }
  return run;
}

/**
 * The last few solutions of a model or a field. The picture, its frame and the plots each run the
 * model for themselves, but with the same settings there is only one solution.
 */
const solved = new WeakMap<object, Map<string, unknown>>();
/** Only for an edit known to leave the equations and slot order unchanged. */
export function reuseSolutions(from: Program, to: Program) {
  const copy = (a: object, b: object) => {
    const cache = solved.get(a);
    if (cache) solved.set(b, new Map(cache));
  };
  copy(from, to);
  from.fields.forEach((f, i) => copy(f, to.fields[i]));
}

/** Milliseconds that the last solution took on this device */
const cost = new WeakMap<object, number>();
function* recall<T>(of: object, key: string, work: () => Generator<void, T>): Generator<void, T> {
  let m = solved.get(of) as Map<string, T> | undefined;
  if (!m) solved.set(of, (m = new Map()));
  let v = m.get(key);
  if (v === undefined) {
    const all = work();
    let ms = 0;
    for (;;) {
      const from = performance.now();
      const r = all.next();
      ms += performance.now() - from;
      if (r.done) {
        v = r.value;
        break;
      }
      yield;
    }
    cost.set(of, ms);
    if (m.size >= 3) m.delete(m.keys().next().value!);
  } else m.delete(key);
  m.set(key, v);
  return v;
}

/** The nearest value a parameter can have. Things that are counted only come whole. */
export function snapped(p: Param, v: number): number {
  if (p.options) return p.options.reduce((a, o) => (Math.abs(o.value - v) < Math.abs(a - v) ? o.value : a), p.options[0].value);
  const x = Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, v));
  if (!counts(p)) return x;
  const from = p.min ?? 0;
  return from + Math.min(Math.round((x - from) / p.step!), Math.floor(((p.max ?? Infinity) - from) / p.step!)) * p.step!;
}
/** Whole steps and no unit: a number of slices, of teeth, of turns. */
export const counts = (p: Param): boolean => !p.options && (!p.unit || p.unit === "1") && p.step !== undefined && Number.isInteger(p.step);

const LANDS = 90;
/** A body that lies on the ground from some moment on. */
export type Landing = {
  height: Fn;
  level: number;
  /** States that stand still from then on, and formulas that only the page needs to stand still */
  states: number[];
  held: Set<number>;
  /** All that moves only with this body, such as its speed: on a chart over time it ends at the landing */
  own: Set<number>;
  /** 1 once it lies there */
  mark: number;
  /** Its author hides it at the ground, so its forces go at the same moment */
  hides: boolean;
};

/**
 * When each body comes down with the settings of `sim`, and the model at that moment. Its forces go a breath later, so that
 * a run that ends here still shows them, and has all that an event writes down at the landing.
 */
export function landings(sim: Sim, all: readonly Landing[]): { at: number; gone: number; e: Env }[] {
  const T = sim.p.duration(sim.e);
  return all.map((l) => {
    const e = copyEnv(sim.e);
    const below = (t: number) => l.height(sim.fill(e, t, sim.p.vars, true)) < l.level;
    let [lo, hi] = [0, NaN];
    for (let k = 1; k <= LANDS; k++) {
      const t = (T * k) / LANDS;
      if (below(t)) {
        hi = t;
        break;
      }
      lo = t;
    }
    if (Number.isNaN(hi)) return { at: Infinity, gone: Infinity, e };
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2;
      if (below(mid)) hi = mid;
      else lo = mid;
    }
    // A hair below the ground, for a mark that an author shows once the height is under it
    below(hi);
    return { at: lo, gone: l.hides ? lo : hi + 1e-6 * T, e };
  });
}

/** A program with values: set parameters, go to a time, read anything. */
export class Sim {
  readonly p: Program;
  readonly e: Env;
  run: Run | null = null;
  fields: Solved[] = [];
  /** Phases of flows, kept by whoever plays the model */
  live: Float64Array | null = null;
  private span = 0;
  /** The run as the document writes it. The model is solved up to there, also where the page holds before */
  private length = 0;
  /** Goes to the written end, for whoever looks for the real one */
  whole = false;
  /** For a page: what has landed lies still, with all its values, while the model goes on */
  rest = false;
  private stirs: Set<number> | null = null;
  private falls: { key: string; all: ReturnType<typeof landings> } | null = null;
  /** A setting changed since the formulas that stand still were worked out */
  private stale = true;
  private readonly y: Float64Array;
  private dirty = true;
  /** The moment that `e` holds, or NaN when something in it has changed since */
  private now = NaN;
  private readonly phases: boolean;
  private readonly moving: Program["vars"];
  private readonly shown = new Map<string, Fn>();
  private readonly slow: NonNullable<Work["slow"]>[];
  /** `soon` is for a page and for measuring: see Env. */
  constructor(p: Program, soon = 0) {
    this.p = p;
    this.slow = [...p.runs.values()].flatMap((r) => r.slow ?? []);
    this.phases = p.states.some((s) => s.live);
    this.moving = p.vars.filter((v) => v.moves);
    this.e = new Float64Array(p.scope.size.n + 8);
    this.y = new Float64Array(p.states.filter((s) => !s.live).length);
    this.e.soon = soon;
    for (const { name, slot } of p.params) this.e[slot] = p.doc.params![name].value;
  }
  /** Up to which moment the slow runs are known. */
  get known(): number {
    return this.slow.reduce((t, r) => Math.min(t, r.solved(this.e)), Infinity);
  }
  /** Works on the slow runs for about so many milliseconds. True while there is more to do. */
  ahead(ms: number): boolean {
    if (!this.slow.length) return false;
    this.settle();
    // The one that is furthest behind comes first: time can only go as far as all of them are solved
    const { known } = this;
    const more = this.slow.find((r) => r.solved(this.e) === known)!.ahead(this.e, ms);
    this.stale = true;
    return more || this.known < Infinity;
  }
  set(name: string, v: number): void {
    const s = this.p.params.find((q) => q.name === name);
    if (!s || this.e[s.slot] === v) return;
    this.e[s.slot] = v;
    this.stale = true;
    if (this.p.drives.has(s.slot)) this.dirty = true;
  }
  /** Length of the run with these settings. */
  get duration(): number {
    this.settle();
    return this.span;
  }
  /** Length of the run as it is written, also where play ends before. */
  get written(): number {
    this.settle();
    return this.length;
  }
  /** Works out what does not move: formulas of the settings, and the lists. */
  private settle(): void {
    if (!this.stale) return;
    this.now = NaN;
    const { p, e } = this;
    const { work } = e;
    e.work = 12 * LIMIT;
    this.mark(e);
    for (const v of p.vars) if (!v.moves) e[v.slot] = v.f(e);
    this.length = this.span = p.duration(e);
    if (p.held && !this.whole) this.span = Math.min(this.span, p.held(e));
    e.work = work;
    this.stale = false;
  }
  get(name: string): number {
    const s = this.p.scope.find(name) ?? this.p.states.find((q) => q.name === name)?.slot;
    return s === undefined ? NaN : this.e[s];
  }
  /** The same, for a number that people read: 0 where only rounding is left. */
  read(name: string, e: Env = this.e): number {
    let f = this.shown.get(name);
    if (!f) {
      const c = this.p.scope.find(name) === undefined ? null : tryCompile(name, this.p.scope, "", []);
      this.shown.set(name, (f = c ? tidy(c, this.p.scope) : () => this.get(name)));
    }
    return f(e);
  }
  /** Milliseconds that solving it took the last time. */
  get cost(): number {
    return this.p.fields.reduce((ms, f) => ms + (cost.get(f) ?? 0), cost.get(this.p) ?? 0);
  }
  /** Solves again if a parameter changed since the last time. */
  ready(): void {
    if (this.dirty) finish(this.prepare());
  }
  *prepare(): Generator<void, void> {
    if (!this.dirty) return;
    this.now = NaN;
    const { p, e } = this;
    this.settle();
    if (!p.states.length && !p.fields.length) {
      this.dirty = false;
      return;
    }
    e.work = 12 * LIMIT;
    e[p.t] = 0;
    for (const v of p.vars) if (!v.moves) e[v.slot] = v.f(e);
    this.fields = [];
    for (const f of p.fields) {
      const key = `${this.length}|${[...f.deps].map((s) => e[s]).join()}`;
      this.fields.push(yield* recall(f, key, () => fieldSteps(f, e, this.length, (t) => {
        e[p.t] = t;
        for (const v of p.fieldVars) e[v.slot] = v.f(e);
      })));
    }
    e[p.t] = 0;
    e.fields = this.fields;
    this.run = this.y.length ? yield* recall(p, `${this.length}|${p.params.filter((s) => p.solves.has(s.slot)).map((s) => e[s.slot]).join()}`, () => solveSteps(p, e, this.length, looseness(p.doc.time?.tol))) : null;
    e.reach = this.run?.reach(p.states.filter((s) => !s.live).map((s) => s.slot));
    this.dirty = false;
  }
  at(t: number): Env {
    this.ready();
    this.settle();
    this.e.work = LIMIT;
    // The scene, the frame and each chart ask for the same moment
    if (t === this.now && t === this.e[this.p.t]) return this.e;
    // What stands still is worked out already
    this.fill(this.e, t, this.slow.length ? undefined : this.moving);
    if (!this.phases && !this.slow.length) this.now = t;
    return this.e;
  }
  /** When each body comes down with these settings. */
  private fallen(): ReturnType<typeof landings> {
    const key = this.p.params.map((p) => this.e[p.slot]).join();
    if (this.falls?.key !== key) this.falls = { key, all: landings(this, this.p.land!) };
    return this.falls.all;
  }
  /** The moment from which a curve over time that reads `deps` has nothing more to tell, as its body lies on the ground. */
  stops(deps: readonly number[]): number {
    const { land } = this.p;
    if (!land || !this.rest) return Infinity;
    this.stirs ??= new Set([this.p.t, ...this.p.states.map((s) => s.slot), ...this.moving.map((v) => v.slot)]);
    const moving = deps.filter((d) => this.stirs!.has(d));
    const i = moving.length ? land.findIndex((l) => moving.every((d) => l.own.has(d))) : -1;
    return i < 0 ? Infinity : this.fallen()[i].at;
  }
  private mark(e: Env): void {
    for (const r of this.slow) e[r.slot] = r.solved(e);
  }
  /** Fills any environment with the model at time t. `vars` are the formulas that matter, when the others are not read. */
  fill(e: Env, t: number, vars = this.p.vars, plain = false): Env {
    const { p } = this;
    const { land } = p;
    const down = land && !plain && this.rest ? this.fallen() : undefined;
    e.soon = this.e.soon;
    e[p.t] = t;
    land?.forEach((l, i) => {
      e[l.mark] = down && t > down[i].gone ? 1 : 0;
    });
    if (this.slow.length) this.mark(e);
    e.fields = this.fields;
    if (this.run) {
      this.run.at(t, this.y);
      let i = 0;
      for (const s of p.states) if (!s.live) e[s.slot] = this.y[i++];
    }
    if (down?.some((q) => t > q.at)) {
      land!.forEach((l, i) => {
        if (t > down[i].at) for (const s of l.states) e[s] = down[i].e[s];
      });
      for (const v of vars) {
        const i = land!.findIndex((l, k) => t > down[k].at && l.held.has(v.slot));
        e[v.slot] = i < 0 ? v.f(e) : down[i].e[v.slot];
      }
      return e;
    }
    if (this.phases) for (let i = 0; i < p.states.length; i++) {
      const s = p.states[i];
      if (s.live) e[s.slot] = this.live ? this.live[i] : 0;
    }
    for (const v of vars) e[v.slot] = v.f(e);
    if (this.phases && !this.live) {
      // Nobody plays it: the phase it would have if this setting had always been on
      p.states.forEach((s) => {
        if (s.live) e[s.slot] = s.init(e) + s.rate(e) * t;
      });
      for (const v of vars) e[v.slot] = v.f(e);
    }
    return e;
  }
  /** Moves the phases of flows on by dt, which may be negative. */
  advance(dt: number): void {
    const { p, e } = this;
    if (!this.phases) return;
    if (!this.live) this.live = Float64Array.from(p.states, (s) => (s.live ? s.init(e) + s.rate(e) * e[p.t] : 0));
    p.states.forEach((s, i) => {
      if (s.live) this.live![i] += s.rate(e) * dt;
    });
  }
}
