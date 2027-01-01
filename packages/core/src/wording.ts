/**
 * The words of a lesson as a reader should see them: a unit that is written once, and maths that looks like maths.
 * It changes only what can be read in one way. Text in dollars, live values and the addresses of links stay.
 */
import type { StemDoc } from "./types.ts";
import { parseUnit } from "./units.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const GREEK = "alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|omega";
/** Units that are also written out */
const SPOKEN: Record<string, string> = {
  deg: "degrees?|deg|°", rad: "radians?", "%": "percent|per cent|%", s: "seconds?", min: "minutes?", h: "hours?", m: "met(?:re|er)s?", mm: "millimet(?:re|er)s?", cm: "centimet(?:re|er)s?",
  km: "kilomet(?:re|er)s?", kg: "kilograms?", N: "newtons?", J: "joules?", W: "watts?", V: "volts?", A: "amperes?|amps?", Hz: "hertz", K: "kelvins?", Pa: "pascals?",
};
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "{angle} degrees" shows 360° degrees, because a live value brings its unit. */
export function unitOnce(s: string, unitOf: (name: string) => string | undefined): string {
  return s.replace(/\{([^{}|]+?)(?::\d+)?(?:\|([^{}]+))?\}/g, (all: string, name: string, own: string | undefined, at: number) => {
    const unit = own ?? unitOf(name.trim());
    if (!unit || unit === "1") return all;
    const forms = [escaped(unit), escaped(unit.replace(/\*/g, " ")), escaped(unit.replace(/\*/g, "·")), escaped(unit.replace(/\*/g, "").replace(/\^2/g, "²").replace(/\^3/g, "³")), ...(SPOKEN[unit] ? [SPOKEN[unit]] : [])];
    const after = new RegExp(`^[\\s-]*(?:${forms.join("|")})(?![\\w/*^²³·°])`).exec(s.slice(at + all.length));
    return after ? `${all}\u0000${"\u0001".repeat(after[0].length)}` : all;
    // The marks say how many characters go. They cannot stand in a document
  }).replace(/\u0000(\u0001+)([\s\S]*)/g, (_, n: string, rest: string) => cutMarks(n.length, rest));
}
const cutMarks = (n: number, rest: string): string => rest.slice(n).replace(/\u0000(\u0001+)([\s\S]*)/, (_, m: string, more: string) => cutMarks(m.length, more));

const KEPT = /\$[^$]*\$|\{[^}]*\}|\]\([^)]*\)|`[^`]*`/g;
const plainly = (s: string, f: (part: string) => string): string => {
  let out = "", last = 0;
  for (const m of s.matchAll(KEPT)) {
    out += f(s.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  return out + f(s.slice(last));
};
const POWER = String.raw`(?:\^(?:-?\d+|\([^()]+\)))?`;
const CALL = String.raw`(?:sin|cos|tan|sqrt|exp|ln)\([A-Za-z]\w*\)`;
const FACTOR = String.raw`(?:${CALL}|(?:${GREEK})(?![A-Za-z_])|[A-Za-z]\([a-z](?:_\w)?\)|[B-HJ-Zb-hj-z](?:_\w{1,3})?(?![A-Za-z_(])|A(?=\s+[A-Za-z](?:\^|\b)))${POWER}`;
const NUMBER = String.raw`\d+(?:\.\d+)?(?!\w|\.\d)`;
const RUN = new RegExp(String.raw`(?<![\w{\\.'’^/])(?:(?:${NUMBER}|${FACTOR})(?:\s*[*/]\s*|\s+))*(?:${FACTOR}|${NUMBER})(?![\w(^'’])`, "g");
const tex = (s: string) => s
  .replace(/\b(sin|cos|tan|sqrt|exp|ln)\(([A-Za-z]\w*)\)/g, (_, f: string, x: string) => {
    const arg = x.length === 1 ? x : new RegExp(`^(?:${GREEK})$`).test(x) ? `\\${x}` : `\\text{${x.replace(/_/g, " ")}}`;
    return f === "sqrt" ? `\\sqrt{${arg}}` : `\\${f}(${arg})`;
  })
  .replace(new RegExp(String.raw`(?<![\\A-Za-z{])(${GREEK})(?![A-Za-z])`, "g"), "\\$1")
  .replace(/\^\(([^()]+)\)/g, "^{$1}").replace(/\^(-?\d+)/g, "^{$1}").replace(/_(\w{2,})/g, "_{$1}").replace(/\s*\*\s*/g, " ");

/** "pi f(x)^2" and "r x F" as maths. `known` are the names of the document, and `used` hears which of them became maths. */
export function asMaths(s: string, known: ReadonlySet<string>, used?: (name: string) => void): string {
  const wrap = (run: string) => {
    for (const m of run.matchAll(/[A-Za-z]\w*/g)) if (known.has(m[0])) used?.(m[0]);
    return `$${tex(run)}$`;
  };
  const crossed = plainly(s, (p) => p.replace(/(?<![\w'’])([A-Za-z])\s+x\s+([A-Za-z])(?![\w'’])/g, (_, a: string, b: string) => `$${a} \\times ${b}$`));
  return plainly(crossed, (p) => p.replace(RUN, (run: string, at: number) => {
    const unit = run.replace(/^\d+(?:\.\d+)?\s*/, "");
    const letters = [...unit.matchAll(/[A-Za-z]\w*/g)].map((m) => m[0]);
    if (run === "pi") return known.has("pi") ? run : "$\\pi$";
    if (/[\^(]/.test(run)) {
      // "9.81 m/s^2" is a value with its unit, and "m^2" alone is one too, unless these are names here
      const quantity = parseUnit(unit.replace(/\s+/g, "*")) && (unit !== run || !letters.every((n) => known.has(n)));
      return quantity ? run : wrap(run);
    }
    // b/n and x/2
    if (/^[A-Za-z]\/[A-Za-z0-9]$/.test(run) && letters.every((n) => n === "x" || known.has(n)) && !/[\d}]\s*$|[-+=*(]\s*$/.test(p.slice(0, at)) && !/^\s*[-+=*)]/.test(p.slice(at + run.length))) return wrap(run);
    return /(?:^|\s)pi(?:\s|$)/.test(run) ? wrap(run) : run;
  }));
}

/** A title is plain text, so it gets the characters themselves */
const inTitle = (s: string) => s
  .replace(/(?<![\w'’])([A-Za-z]) x ([A-Za-z])(?![\w'’])/g, "$1 × $2")
  .replace(/(?<=[\w)])\^2(?![\d.])/g, "²").replace(/(?<=[\w)])\^3(?![\d.])/g, "³").replace(/\bpi(?= [A-Za-z]\b)/g, "π");

const PROSE = new Set(["about", "say", "question", "text", "reply", "idea", "because", "label", "title"]);
/** All the words of a document at once. Nothing else in it changes, apart from the symbol of a control that a text now writes as maths. */
export function reworded(doc: StemDoc): { doc: StemDoc; did: string[] } {
  const units = new Map<string, string | undefined>();
  for (const all of [doc.params, doc.vars, doc.states]) for (const [n, q] of Object.entries(all ?? {})) units.set(n, isObj(q) ? (q.unit as string | undefined) : undefined);
  const known = new Set(units.keys());
  const symbols = new Set<string>();
  let [twice, maths] = [0, 0];
  const walk = (v: unknown, key = ""): unknown => {
    if (typeof v === "string") {
      if (!PROSE.has(key)) return v;
      const once = unitOnce(v, (n) => units.get(n));
      const out = key === "title" ? inTitle(once) : asMaths(once, known, (n) => symbols.add(n));
      twice += +(once !== v);
      maths += +(out !== once);
      return out;
    }
    return Array.isArray(v) ? v.map((x) => walk(x, key)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : v;
  };
  const out = { ...doc } as unknown as Obj;
  for (const k of ["about", "story", "learn", "nodes"] as const) if (doc[k] !== undefined) out[k] = walk(doc[k], k === "about" ? k : "");
  if (!twice && !maths) return { doc, did: [] };
  // The reader meets the letter in the text, so the control shows it too
  out.params = doc.params && Object.fromEntries(Object.entries(doc.params).map(([n, p]) => [n, symbols.has(n) && !p.hidden && !p.tex && p.label !== undefined && /^[A-Za-z]$/.test(n) ? { ...p, tex: n } : p]));
  return { doc: out as unknown as StemDoc, did: [...(twice ? ["a unit that stood twice behind a live value is written once"] : []), ...(maths ? ["formulas in the words are written as maths"] : [])] };
}
