/**
 * What a check is worth. A law that can never fail proves nothing, so an author who writes one is told.
 * `prove` goes further: it makes each formula wrong on purpose, and names those that no check notices.
 */
import { compileBlock, compiled, type Block, type Words } from "./block.ts";
import { CONSTANTS, ExprError, parse, symbols, type Ast } from "./expr.ts";
import { checkEquationSums } from "./links.ts";
import { Sim, tryCompile, varOf } from "./model.ts";
import type { Check, Issue, StemDoc } from "./types.ts";
import { parseUnit, sameDim } from "./units.ts";

// ------------------------------------------------------------------ one check, over a run

export type Law = { raw: Check; condition: string; path: string; f?: (e: Sim["e"]) => number; g?: (e: Sim["e"]) => number; s?: (e: Sim["e"]) => number; worst: number; runs: number; failed: boolean; /** Moments at which it was looked at */ seen: number; /** The largest size of its two sides */ peak: number; /** A gap between two sides that are both nearly 0. It is only rounding when they are larger elsewhere */ doubt?: string; /** The smallest gap between the two sides, without `scale` */ nearest: number; /** What a typed number may be off, as it was rounded */ slack: number };
/** 3.21 stands for all from 3.205 to 3.215. With fewer figures a number is taken as it is. */
function slackOf(v: unknown): number {
  const m = /^-?(\d+)(?:\.(\d+))?$/.exec(String(v ?? "").trim());
  return m && `${m[1]}${m[2] ?? ""}`.replace(/^0+/, "").length >= 3 && m[2] ? 0.5001 * 10 ** -m[2].length : 0;
}

export const lawsOf = ({ doc, program: p }: Block, issues: Issue[]): Law[] => (doc.checks ?? []).map((raw, i) => ({
  raw, condition: JSON.stringify(raw.with ?? {}), path: `checks.${i}`, f: tryCompile(raw.expr, p.scope, `checks.${i}.expr`, issues)?.f,
  g: raw.equals === undefined ? undefined : tryCompile(raw.equals, p.scope, `checks.${i}.equals`, issues)?.f,
  s: raw.scale === undefined ? undefined : tryCompile(raw.scale, p.scope, `checks.${i}.scale`, issues)?.f,
  worst: 0, runs: 0, failed: false, seen: 0, peak: 0, nearest: Infinity, slack: slackOf(raw.equals),
}));

/** What one run remembers of a check that stays `constant`. */
export type Kept = { first: number; size: number };

/** The error of a law at one moment. Everything that is not a finite number is an error without limit. */
export function errorOf(c: Law, e: Sim["e"], kept: Kept): { err: number; text: string } {
  const v = c.f!(e);
  const s = c.s ? Math.abs(c.s(e)) : undefined;
  const say = (x: number) => String(+x.toPrecision(6));
  if (!Number.isFinite(v)) return { err: Infinity, text: `it gives ${Number.isNaN(v) ? "no number" : v}` };
  if (s !== undefined && !Number.isFinite(s)) return { err: Infinity, text: `its scale is ${s}` };
  // An exact 0 has no size of its own, so what is compared with it is only rounding below this
  const over = (gap: number, a: number, b: number) => gap / Math.max(s ?? Math.max(Math.abs(a), Math.abs(b)), s !== undefined || a === 0 || b === 0 ? 1e-12 : 0) || 0;
  if (c.g) {
    const w = c.g(e);
    if (!Number.isFinite(w)) return { err: Infinity, text: `${say(v)} against ${Number.isNaN(w) ? "no number" : w}` };
    const off = Math.abs(v - w);
    const gap = off <= c.slack ? 0 : off;
    const big = Math.max(Math.abs(v), Math.abs(w));
    c.peak = Math.max(c.peak, big);
    // A remainder that is compared with 0 needs its scale
    if (w === 0 || (s !== undefined && gap <= 1e-12 * s)) c.nearest = 0;
    else if (v !== 0) c.nearest = Math.min(c.nearest, gap / Math.max(Math.abs(v), Math.abs(w)));
    const [err, text] = [over(gap, v, w), `${say(v)} against ${say(w)}`];
    if (s === undefined && big < 1e-12 && err > (c.raw.tol ?? 1e-3)) return c.doubt ??= text, { err: 0, text };
    return { err, text };
  }
  if (c.raw.constant) {
    if (Number.isNaN(kept.first)) kept.first = v;
    kept.size = Math.max(kept.size, s ?? Math.abs(kept.first), kept.first === 0 || s !== undefined ? 1e-12 : 0);
    return { err: Math.abs(v - kept.first) / kept.size || 0, text: `${say(kept.first)} became ${say(v)}` };
  }
  return { err: v ? 0 : Infinity, text: "it is false" };
}

/**
 * Moments of a run. They stand a little beside an even grid, because on one a swing that repeats with it
 * looks as if it stood still.
 */
export const momentsOf = (T: number, n = 25): number[] => (T ? Array.from({ length: n }, (_, i) => (i === 0 ? 0 : i === n - 1 ? T : (T * (i + 0.7 * (((i * 0.6180339887498949) % 1) - 0.5))) / (n - 1))) : [0]);

// ------------------------------------------------------------------ checks that cannot fail

/** A formula with the variables in it written out, as text. Undefined when it gets too long. */
function whole(doc: StemDoc, src: string | number | Ast): string | undefined {
  let room = 4000;
  const go = (n: Ast, open: readonly string[]): string => {
    if (--room < 0) throw new RangeError();
    switch (n.k) {
      case "num": return n.unit === undefined ? String(n.v) : `${n.v} ${n.unit}`;
      case "sym": {
        const v = doc.vars?.[n.name];
        if (v === undefined || open.includes(n.name)) return n.name;
        return go(parse(varOf(v).expr), [...open, n.name]);
      }
      case "at": return `${n.name}[${go(n.i, open)}]`;
      case "un": return `(${n.op}${go(n.a, open)})`;
      case "keep": return go(n.a, open);
      case "cond": return `(${go(n.c, open)}?${go(n.a, open)}:${go(n.b, open)})`;
      case "bin": {
        const [a, b] = [go(n.a, open), go(n.b, open)];
        // The order of a sum or a product says nothing
        return n.op === "+" || n.op === "*" || n.op === "==" ? `(${[a, b].sort().join(n.op)})` : `(${a}${n.op}${b})`;
      }
      case "call": return `${n.fn}(${n.args.map((a) => go(a, open)).join(",")})`;
    }
  };
  try {
    return go(typeof src === "object" ? src : parse(src), []);
  } catch (e) {
    if (e instanceof RangeError || e instanceof ExprError) return undefined;
    throw e;
  }
}

/** Only numbers. A function of numbers may still be compared with a published table. */
function literal(src: string | number): boolean {
  const plain = (n: Ast): boolean => n.k === "num" || (n.k === "un" && plain(n.a)) || (n.k === "bin" && plain(n.a) && plain(n.b)) || (n.k === "cond" && [n.c, n.a, n.b].every(plain)) || (n.k === "sym" && n.name in CONSTANTS);
  try {
    return plain(parse(src));
  } catch {
    return false;
  }
}

/** Checks that hold whatever the model does. */
export function emptyChecks(doc: StemDoc): Issue[] {
  const out: Issue[] = [];
  const say = (i: number, message: string, hint: string) => out.push({ level: "error", path: `checks.${i}`, message, hint });
  const other = "Compare two ways to the same value: a balance, a conserved quantity, a known limit, or the solution in closed form against the one from the solver";
  for (const [i, c] of (doc.checks ?? []).entries()) {
    if (c.constant && c.at !== undefined) say(i, "Looks at one moment only, so it cannot tell whether the value stays constant", "Take out `at`");
    if (c.tol !== undefined && !(c.tol >= 0 && c.tol < 1) && (c.equals !== undefined || c.constant)) say(i, `Allows an error of ${+(c.tol * 100).toPrecision(3)} %, so it can hardly fail`, `\`tol\` is relative: 0.01 is one percent${c.tol >= 1 && c.tol <= 20 ? `. For ${c.tol} % write "tol": ${c.tol / 100}` : ""}`);
    const a = whole(doc, c.expr);
    const b = c.equals === undefined ? undefined : whole(doc, c.equals);
    if (a !== undefined && a === b) say(i, "Proves nothing: both sides are the same formula", other);
    else if (literal(c.expr) && (c.equals === undefined || literal(c.equals))) say(i, "Proves nothing: it uses no part of the model", other);
  }
  return out;
}

/** Comparisons in a `holds`, each on its own: "a < b && b < c" is two. Undefined when it compares nothing. */
export function comparisons(n: Ast): { a: Ast; b: Ast; all: Ast }[] | undefined {
  if (n.k !== "bin") return undefined;
  if (n.op === "&&") {
    const [a, b] = [comparisons(n.a), comparisons(n.b)];
    return a && b && [...a, ...b];
  }
  return ["<", ">", "<=", ">=", "==", "!="].includes(n.op) ? [{ a: n.a, b: n.b, all: n }] : undefined;
}
/** Why a `holds` would be true whatever the picture shows. */
export function emptyHolds(doc: StemDoc, n: Ast): string | undefined {
  const all = comparisons(n);
  if (!all) return n.k === "bin" && n.op === "||" ? undefined : "It compares nothing";
  const twice = (x: Ast): boolean => {
    if (x.k === "bin" && ["-", "/", "<", ">", "<=", ">=", "=="].includes(x.op)) {
      const a = whole(doc, x.a);
      if (a !== undefined && a === whole(doc, x.b)) return true;
    }
    return x.k === "bin" ? twice(x.a) || twice(x.b) : x.k === "un" ? twice(x.a) : x.k === "call" ? x.args.some(twice) : false;
  };
  if (all.some((c) => twice(c.all))) return "Proves nothing: both sides are the same formula";
  const model = [...symbols(n)].filter((s) => !(s in CONSTANTS) && s !== "t" && !Object.hasOwn(doc.params ?? {}, s));
  return model.length ? undefined : "Proves nothing: it uses only numbers and the settings, and no value that the model works out";
}

// ------------------------------------------------------------------ constants

/** Constants of nature under their usual names, CODATA 2022. */
const NATURE: Record<string, [number, string]> = {
  g: [9.80665, "m/s^2"], R: [8.314462618, "J/(mol*K)"], k_B: [1.380649e-23, "J/K"], kB: [1.380649e-23, "J/K"], c: [299792458, "m/s"], c0: [299792458, "m/s"],
  epsilon_0: [8.8541878188e-12, "F/m"], eps0: [8.8541878188e-12, "F/m"], mu_0: [1.25663706127e-6, "N/A^2"], mu0: [1.25663706127e-6, "N/A^2"],
  G: [6.6743e-11, "m^3/(kg*s^2)"], h: [6.62607015e-34, "J*s"], hbar: [1.054571817e-34, "J*s"], e: [1.602176634e-19, "C"], q_e: [1.602176634e-19, "C"],
  N_A: [6.02214076e23, "1/mol"], NA: [6.02214076e23, "1/mol"], F: [96485.33212, "C/mol"], sigma: [5.670374419e-8, "W/(m^2*K^4)"], sigma_SB: [5.670374419e-8, "W/(m^2*K^4)"],
  m_e: [9.1093837139e-31, "kg"], m_p: [1.67262192595e-27, "kg"], a_0: [5.29177210544e-11, "m"], k_e: [8987551786.17, "N*m^2/C^2"],
};
/** A constant of nature that was typed wrong. Only fixed values: with a slider it is a "what if". */
export function wrongConstants(doc: StemDoc): Issue[] {
  const out: Issue[] = [];
  for (const [n, p] of Object.entries(doc.params ?? {})) {
    const known = Object.hasOwn(NATURE, n) ? NATURE[n] : undefined;
    const u = known && p.hidden && !p.options && p.unit ? parseUnit(p.unit) : null;
    if (!known || !u) continue;
    const real = parseUnit(known[1])!;
    const off = (p.value * u.f) / (known[0] * real.f) - 1;
    // Far away it is another quantity with the same letter, such as the gravity of the Moon
    if (sameDim(u.d, real.d) && Math.abs(off) > 0.005 && Math.abs(off) < 0.2) out.push({ level: "warning", path: `params.${n}.value`, message: `${p.value} ${p.unit} is ${+(off * 100).toPrecision(2)} % away from the constant ${n} = ${+((known[0] * real.f) / u.f).toPrecision(7)} ${p.unit}`, hint: "Take constants from the data tool. If this is another quantity, give it another name" });
  }
  return out;
}

// ------------------------------------------------------------------ formulas that no check covers

const wordsOf = (w: Words | undefined) => Object.values(w ?? {}).flat().flatMap((p) => (p.t === "value" ? [p.src] : []));

/** Quantities whose value a reader reads, with all that they are worked out from. */
function shown(b: Block): Set<string> {
  const { doc } = b;
  const first = [
    ...b.readouts.map((r) => r.src), ...(b.log ?? []).map((r) => r.src), ...b.equations.flatMap((e) => e.terms.map((t) => t.src)), ...(doc.legend ?? []).map((r) => (r as { expr?: unknown }).expr),
    ...Object.values(doc.plots ?? {}).flatMap((p) => p.y.map((y) => (typeof y === "string" || typeof y === "number" ? y : y.expr))),
    ...wordsOf(b.about), ...b.say.flatMap((s) => [...wordsOf(s.words), ...wordsOf(s.ask?.question)]), ...b.learn.flatMap((l) => [...wordsOf(l.idea), ...wordsOf(l.because)]),
  ];
  const out = new Set<string>();
  const add = (src: unknown) => {
    if (typeof src !== "string") return;
    let names: Set<string>;
    try {
      names = symbols(parse(src));
    } catch {
      return;
    }
    for (const n of names) {
      if (out.has(n)) continue;
      out.add(n);
      const [v, s] = [doc.vars?.[n], doc.states?.[n]];
      if (v !== undefined) add(varOf(v).expr);
      if (s) [s.rate, s.init].forEach(add);
    }
  };
  first.forEach(add);
  return out;
}

export type Proof = { /** Formulas that were made wrong */ tried: number; caught: number; /** Places in the document that no check looks at */ open: { path: string; name: string; formula: string }[]; /** Not tried, because the time was over */ left: number };

/** Whether any check, or any sum of an equation, fails for a document. */
function fails(b: Block, settings: readonly Record<string, number>[]): boolean {
  const issues: Issue[] = [];
  const laws = lawsOf(b, issues);
  if (issues.length) return true;
  const sim = new Sim(b.program);
  const base = Object.fromEntries(Object.entries(b.doc.params ?? {}).map(([n, p]) => [n, p.value]));
  for (const w of new Set(["{}", ...laws.map((c) => c.condition)])) for (const s of settings) {
    for (const [n, v] of Object.entries({ ...base, ...s, ...JSON.parse(w) })) sim.set(n, v as number);
    const kept = laws.map((): Kept => ({ first: NaN, size: 0 }));
    const times = momentsOf(sim.duration, 9);
    if (sim.run?.trouble) return true;
    for (const t of times) for (const [i, c] of laws.entries()) {
      if (c.condition !== w || (c.raw.at !== undefined && t !== times[0])) continue;
      if (!(errorOf(c, sim.at(c.raw.at ?? t), kept[i]).err <= (c.raw.tol ?? 1e-3))) return true;
    }
    const sums: Issue[] = [];
    checkEquationSums(b.equations, sim, times, "", new Set(), sums);
    if (sums.length) return true;
  }
  return laws.some((c) => c.doubt !== undefined && c.peak < 1e-9);
}

/**
 * Makes each formula behind a number that the reader sees 10 % too large, one at a time, and looks
 * whether a check fails. Where none does, the formula could be wrong and nobody would know.
 */
export function prove(doc: StemDoc, seconds = 12): Proof {
  const until = performance.now() + seconds * 1000;
  const b = compileBlock(doc);
  if (!compiled(b)) throw new Error("The document has errors. Run the check and fix them first");
  const seen = shown(b);
  const jobs: { path: string; name: string; formula: string; next: StemDoc }[] = [];
  const more = (e: string | number) => `1.1*(${e})`;
  for (const [n, s] of Object.entries(doc.states ?? {})) if (seen.has(n) && String(s.rate).trim() !== "0") jobs.push({ path: `states.${n}.rate`, name: n, formula: String(s.rate), next: { ...doc, states: { ...doc.states, [n]: { ...s, rate: more(s.rate) } } } });
  for (const [n, raw] of Object.entries(doc.vars ?? {})) {
    const v = varOf(raw);
    // Without a unit it is mostly a share or a switch of the picture
    if (seen.has(n) && v.unit !== undefined && !/^[\s\d.e+-]+$/i.test(String(v.expr))) jobs.push({ path: typeof raw === "object" ? `vars.${n}.expr` : `vars.${n}`, name: n, formula: String(v.expr), next: { ...doc, vars: { ...doc.vars, [n]: { ...v, expr: more(v.expr) } } } });
  }
  // The defaults, and one setting inside the range of all sliders
  const inside = Object.fromEntries(Object.entries(doc.params ?? {}).flatMap(([n, p]) => (p.hidden || p.options || p.min === undefined || p.max === undefined || Number.isInteger(p.step) ? [] : [[n, p.min + 0.7 * (p.max - p.min)]])));
  const settings = [{}, ...(Object.keys(inside).length ? [inside] : [])];
  if (fails(b, settings)) throw new Error("A check fails already. Run the check and fix it first");
  const open: Proof["open"] = [];
  let tried = 0;
  for (const { next, ...job } of jobs) {
    if (performance.now() > until) break;
    tried++;
    let caught = true;
    try {
      const m = compileBlock(next);
      caught = !compiled(m) || fails(m, settings);
    } catch (e) {
      if (!(e instanceof ExprError)) throw e;
    }
    if (!caught) open.push(job);
  }
  return { tried, caught: tried - open.length, open, left: jobs.length - tried };
}

/** The same in words, for an agent. */
export const proofInWords = (p: Proof): string => [
  p.tried ? `${p.caught} of ${p.tried} formulas behind numbers that a reader sees are covered: a check fails when they are 10 % off.` : "No formula stands behind a number that a reader sees.",
  ...p.open.map((o) => `not covered: ${o.path} = ${o.formula.length > 90 ? `${o.formula.slice(0, 90)}...` : o.formula}`),
  ...(p.left ? [`${p.left} more were not tried, because the time was over.`] : []),
  ...(p.open.length ? ["For each of these add a check that gets the same value in another way: a balance, a conserved quantity, a known limit, or a measured value with its source in `about`. Do not repeat the formula in the check."] : []),
].join("\n");
