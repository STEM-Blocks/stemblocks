/**
 * The words of a lesson as a reader should see them: a unit that is written once, and maths that looks like maths.
 * It changes only what can be read in one way. Text in dollars, live values and the addresses of links stay.
 */
import { isCommand, plainMaths, texText, unitText } from "./text.ts";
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
    return after ? `${all}\uE000${"\uE001".repeat(after[0].length)}` : all;
    // The marks say how many characters go. They cannot stand in a document
  }).replace(/\uE000(\uE001+)([\s\S]*)/g, (_, n: string, rest: string) => cutMarks(n.length, rest));
}
const cutMarks = (n: number, rest: string): string => rest.slice(n).replace(/\uE000(\uE001+)([\s\S]*)/, (_, m: string, more: string) => cutMarks(m.length, more));

const KEPT = /(?<!\\)\$(?:[^$\\]|\\[^])*\$|\{[^}]*\}|\]\([^)]*\)|`[^`]*`/g;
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
const inTitle = (s: string) => plainly(s, (p) => p
  .replace(/(?<![\w'’])([A-Za-z]) x ([A-Za-z])(?![\w'’])/g, "$1 × $2")
  .replace(/(?<=[\w)])\^2(?![\d.])/g, "²").replace(/(?<=[\w)])\^3(?![\d.])/g, "³").replace(/\bpi(?= [A-Za-z]\b)/g, "π"));

// ------------------------------------------------------------------ code in the words

/** What the document says about a name of its model */
export type Symbols = ReadonlyMap<string, { tex?: string; label?: string }>;
/** What is no plain text stands as one sign while the words around it are read: maths as one of the first row, live values and links as one of the second */
const [MATH, LIVE] = ["\ue100-\ue2ff", "\ue300-\ue4ff"];
const HELD = /(?<!\\)\$(?:[^$\\]|\\[^])+\$|\{[^{}]*\}|\]\([^)\s]*\)/g;
const FN = "sin|cos|tan|exp|ln|log|sqrt";
const GREEK_NAME = new RegExp(`^(?:${GREEK})$`);
/** uCircle is u with an index, v0 and F_d too. Other names, such as pKa, are no symbol by their shape. */
function shaped(name: string): string | undefined {
  const m = /^([A-Za-z])(?:_(\w+)|(\d+)|([A-Z][a-z]{2,}(?:[A-Z][a-z]+)*))$/.exec(name);
  if (!m) return undefined;
  const sub = m[2] ?? m[3] ?? m[4].replace(/(?!^)(?=[A-Z])/g, " ").toLowerCase();
  return `${m[1]}_{${/[a-z]{3}/i.test(sub) ? `\\text{${sub.replace(/_/g, " ")}}` : sub}}`;
}
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** A name in a formula */
const symbolOf = (name: string, known: Symbols): string => {
  const own = known.get(name);
  // The dx of an integral stays one
  if (/^d[a-z]$/.test(name)) return name;
  // A tex such as |M| is a formula of its own
  if (own?.tex && /^[\w\\{}', ]+$/.test(own.tex) && !/\\[dt]?frac|\\sqrt/.test(own.tex)) return own.tex;
  if (name.length === 1) return name;
  if (GREEK_NAME.test(name)) return `\\${name}`;
  if (/^[A-Z][a-z]{1,2}$/.test(name)) return `${name[0]}_{${name.slice(1)}}`;
  return shaped(name) ?? `\\text{${own?.label && !/[$\\{]/.test(own.label) ? lower(own.label) : name.replace(/_/g, " ")}}`;
};

const ROUND = String.raw`\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`;
const ONE = String.raw`(?:[${MATH}]|\d+(?:\.\d+)?(?![\w.]*\w)|[A-Za-z]\w*(?:${ROUND})?|${ROUND})(?:\^(?:-?\w+|${ROUND}))?`;
/** A row of things with signs of a program between them */
const CODE = new RegExp(String.raw`(?<![\w.*/^)}\]${MATH}${LIVE}])(?:-(?=\S))?${ONE}(?:(?:[-+*/]|\s+[-+*/]\s+)-?${ONE})*`, "g");
const TIMES = new RegExp(String.raw`[\w)${MATH}](?:\*|\s+\*\s+)-?[\w(${MATH}]`);
const TOKEN = new RegExp(String.raw`\s*(?:([${MATH}])|(\d+(?:\.\d+)?)|([A-Za-z]\w*)|(.))`, "gu");
/** A formula of a program as maths: "-c*v" is -cv, and sqrt(g*l) has a root. `mathOf` gives the maths that stands in it already. */
function texOfCode(run: string, known: Symbols, mathOf: (sign: string) => string): string {
  const all = [...run.matchAll(TOKEN)].map((m) => ({ math: m[1], num: m[2], name: m[3], sign: m[4] }));
  let p = 0;
  /** Up to the bracket that closes, or to the end */
  const row = (): string => {
    let out = "";
    let times = false;
    const put = (s: string, wide = false) => {
      const gap = !times ? "" : /\d$/.test(out) && /^\d/.test(s) ? " \\cdot " : wide || /\\text\{[^{}]*\}\}?$|\)$/.test(out) ? "\\," : /\\[A-Za-z]+$/.test(out) && /^[A-Za-z]/.test(s) ? " " : "";
      out += gap + s;
      times = false;
    };
    while (p < all.length) {
      const { math, num, name, sign } = all[p++];
      if (math) {
        const s = mathOf(math);
        put(times && /[-+]/.test(s.replace(/\([^()]*\)|\{[^{}]*\}/g, "")) ? `(${s})` : s);
      } else if (num) put(num);
      else if (name) {
        const fn = all[p]?.sign === "(" && new RegExp(`^(?:${FN})$`).test(name);
        if (fn) {
          p++;
          const inner = row();
          put(name === "sqrt" ? `\\sqrt{${inner}}` : `\\${name}(${inner})`, true);
        } else {
          const s = symbolOf(name, known);
          put(s, /\\text|^d[a-z]$/.test(s));
        }
      } else if (sign === "(") put(`(${row()})`);
      else if (sign === ")") return out;
      else if (sign === "*") times = true;
      else if (sign === "^") {
        const round = all[p]?.sign === "(";
        const minus = all[p]?.sign === "-";
        if (round || minus) p++;
        out += `^{${round ? row() : `${minus ? "-" : ""}${all[p].num ?? symbolOf(all[p].name ?? "", known)}`}}`;
        if (!round) p++;
      } else out += sign === "/" ? " / " : sign === "-" || sign === "+" ? (out && !/[*/(]\s*$/.test(out) ? ` ${sign} ` : sign) : /[=<>]/.test(sign) ? ` ${sign} ` : sign;
    }
    return out;
  };
  return row();
}

/** Words of two letters that could also be a name, such as the time `at` */
const SMALL_WORD = /^(?:a[mnst]|b[ey]|d[io]|go|h[aei]|i[dfnst]|ke|m[aey]|no|o[fhknr]|so|to|u[ps]|we|ya)$/i;
/** How a name of the model is written when it stands in the words, or nothing when it may stay as it is. */
function inWords(name: string, known: Symbols, word = SMALL_WORD.test(name)): string | undefined {
  const own = known.get(name);
  if (!own || name.length < 2) return undefined;
  const flat = (q: string) => q.normalize("NFKC").replace(/[\s_{}()]/g, "").toLowerCase();
  let said = "";
  try { said = own.tex ? texText(own.tex) : ""; } catch { return undefined; }
  const code = /[a-z][A-Z][a-z]{2}|[a-z]{2}[A-Z]|[A-Za-z]{2}\w*\d|_/.test(name);
  // Mz is M with an index, and rho is a letter. A name that is a word, or its own symbol, stays
  if (own.tex && said !== name && (code || GREEK_NAME.test(name) || (flat(said) === flat(name) && !word))) return `$${own.tex}$`;
  if (own.tex || !code) return undefined;
  const sign = /^[A-Za-z]\d/.test(name) ? undefined : shaped(name);
  return sign ? `$${sign}$` : own.label && !/[$\\{]/.test(own.label) ? lower(own.label) : undefined;
}

/** Commands of TeX with two backslashes or in quotes, as they come out of JSON that was escaped twice. */
const oneSlash = (s: string) => s.replace(/\\{2,}([A-Za-z]+)/g, (all, cmd: string) => (isCommand(cmd) ? `\\${cmd}` : all));
const BRACE_SUB = /\\(?:sym|term|text|mathrm|operatorname|mathbf|textbf|textit|textrm|live)\{[^{}]*\}|\{([A-Za-z_]\w*)(?::\d+)?(?:\|[^{}]*)?\}|\\_|(?<!\\)_([A-Za-z]{2,})/g;
const inMaths = (s: string, known: Symbols): string => {
  const own = oneSlash(s).replace(/^\s*(["'])(.*)\1\s*$/, "$2").replace(/(["'])(\\[A-Za-z]+)\1/g, "$2");
  return own
    .replace(/\\(?:text|mathrm)\{([A-Za-z]\w*)\}/g, (all, n: string) => (/[A-Z\d_]/.test(n.slice(1)) && known.get(n)?.tex ? known.get(n)!.tex! : all))
    // Unbraced multi-letter subscripts such as f_obs become f_{\text{obs}} while skipping commands and live value slots
    .replace(BRACE_SUB, (all, live: string | undefined, sub: string | undefined, at: number, whole: string) => {
      if (sub) return `_{\\text{${sub}}}`;
      if (live && (!known.has(live) || /\\[A-Za-z]+\s*$/.test(whole.slice(0, at))) && !/[_^]\s*$/.test(whole.slice(0, at))) {
        return all.replace(/(?<!\\)_([A-Za-z]{2,})/g, "_{\\text{$1}}");
      }
      return all;
    })
    // A star between two things. One that is raised, and one in a live value, is meant
    .replace(/\{[^{}]*\}|(?<=[\w)}])\s*\*\s*(?=[\w(\\{])/g, (m, at: number, all: string) => (m[0] === "{" ? m : /\d\s*$/.test(all.slice(0, at)) && /^\d/.test(all.slice(at + m.length)) ? " \\cdot " : " "));
};

/**
 * The words without what belongs to a program or a draft: backticks, "Wait:", `-c*v`, `\theta` with no dollars around
 * it, and names such as range0 that only the model uses. Live values and links stay.
 */
export function cleaned(s: string, known: Symbols): string {
  if (!/[`*\\$]|[A-Za-z][A-Z_\d]|sqrt|\bWait\b/.test(s) && ![...known.keys()].some((n) => n.length > 1 && s.includes(n))) return s;
  let out = s.replace(/(^|[.!?]\s+)(?:Wait|Hmm)(?::|,? (?:\u2013|\u2014|-)|\u2014)\s+(\S+)/g, (_, from: string, word: string) => from + (/^[a-z]+(?:[-'’][a-z]+)*[,.;:!?]?$/.test(word) && (word.length > 1 || word === "a") && !known.has(word) ? word[0].toUpperCase() + word.slice(1) : word))
    .replace(/\$\$([^$]+)\$\$/g, (_, q: string) => `$${q}$`).replace(/\\\(([^$]+?)\\\)/g, (_, q: string) => `$${q}$`);
  // What stands between backticks is a formula when it reads as one, and otherwise words
  out = out.replace(/`+([^`]*)`+/g, (_, q: string) => {
    const code = q.trim();
    if (/[${]/.test(code)) return code;
    if (/^[A-Za-z]$/.test(code) || (known.has(code) && known.get(code)!.tex)) return `$${symbolOf(code, known)}$`;
    if (known.has(code) || /^[\w-]+$/.test(code)) return inWords(code, known) ?? (shaped(code) ? `$${shaped(code)}$` : code);
    if (/^[\w\s+\-*/^()=.,|<>\\]+$/.test(code) && /[=*^<>]|\\[A-Za-z]/.test(code) && !(code.match(/[A-Za-z]{2,}/g) ?? []).some((w) => !known.has(w) && !isCommand(w) && !/^(?:sqrt|d[a-z]|[A-Za-z][a-z])$/.test(w))) return `$${texOfCode(oneSlash(code), known, () => "")}$`;
    return code;
  }).replaceAll("`", "");
  const held: string[] = [];
  let text = out.replace(HELD, (all) => {
    const maths = all[0] === "$";
    // There are not more signs than these, with some left for what is made below
    if (held.length > 400) return all;
    return String.fromCharCode((maths ? 0xe100 : 0xe300) + held.push(maths ? inMaths(all.slice(1, -1), known) : all) - 1);
  });
  // A command in quotes stands there without its dollars
  text = oneSlash(text).replace(/(["'])(\\+[A-Za-z]+(?:[_^](?:\w|\{[^{}]*\}))*)\1/g, (all, _, q: string) => (isCommand(/[A-Za-z]+/.exec(q)![0]) ? String.fromCharCode(0xe100 + held.push(oneSlash(q)) - 1) : all));
  const mathOf = (c: string) => held[c.charCodeAt(0) - 0xe100];
  text = text.replace(CODE, (run: string, at: number) => {
    const signs = run.match(new RegExp(`[${MATH}]`, "g")) ?? [];
    const root = /\bsqrt\(/.test(run);
    if ((!TIMES.test(run) && !root && !(signs.length > 1 && /\/\s*\(/.test(run))) || signs.some((c) => /=/.test(mathOf(c)))) return run;
    const names: string[] = run.match(/[A-Za-z]\w*/g) ?? [];
    // "5 N*m" is a value with its unit, and so is "kg*m" when nothing here has these names
    if (!signs.length && !root && parseUnit(run) && (new RegExp(`[\\d${LIVE}]\\s*$`).test(text.slice(0, at)) || !names.every((n) => known.has(n)))) return unitText(run);
    // Words before and behind the formula, as in "drag - c*v", are no part of it
    const word = (w: string) => /^[A-Za-z]{2,}$/.test(w) && !known.has(w) && !GREEK_NAME.test(w) && !shaped(w);
    const head = /^([A-Za-z]+)\s+[-+]\s+/.exec(run);
    const from = head && word(head[1]) ? head[0].length : 0;
    const tail = /\s+[-+]\s+([A-Za-z]+)$/.exec(run.slice(from));
    const to = tail && word(tail[1]) ? from + tail.index : run.length;
    held.push(texOfCode(run.slice(from, to), known, mathOf));
    return run.slice(0, from) + String.fromCharCode(0xe100 + held.length - 1) + run.slice(to);
  });
  // A star that is left stands beside a live value or between words
  text = text.replace(new RegExp(String.raw`(?<=[\w)${LIVE}])(?:\*(?=[\w(${LIVE}])| \* (?=[\w(${LIVE}]))`, "g"), "·")
    .replace(new RegExp(`[${MATH}${LIVE}]`, "g"), (c) => (c < "\ue300" ? `$${mathOf(c)}$` : held[c.charCodeAt(0) - 0xe300]));
  // "u = " before maths belongs to it
  return named(text, known).replace(HEAD, (all, n: string | undefined, right: string) => (n && (n.length === 1 || known.get(n)?.tex || shaped(n)) ? `$${symbolOf(n, known)} = ${right}$` : all));
}
/** Maths is passed over, unless one name and an equals sign stand before it */
const HEAD = /(?<!\\)\$(?:[^$\\]|\\[^])*\$|(?<![\w.$]|[-+*/^=<>]\s*)([A-Za-z]\w*) = \$([^$=]+)\$(?!\s*[-+*/=^])/g;
/** Names of the model in the words, as the reader knows them. */
function named(s: string, known: Symbols): string {
  return plainly(s, (p) => p.replace(/(?<![\w\\.])[A-Za-z]\w*(?![\w(]|\.\w)/g, (name, at: number) => {
    // "Mx and My": in the middle of a sentence no word starts with a capital letter
    const own = inWords(name, known, SMALL_WORD.test(name) && !(/^[A-Z]/.test(name) && /[a-z,] $/.test(p.slice(0, at))));
    if (own === undefined) return name;
    // "Circle speed uCircle" has the name already
    const before = p.slice(0, at).trimEnd();
    return own[0] !== "$" && before.toLowerCase().endsWith(own.toLowerCase()) ? "\ue000" : own;
  }).replace(/\s*\ue000/g, ""));
}

// ------------------------------------------------------------------ magnitude labels

/** Matches `|X| = {expr...}` (and TeX forms like `$|M_z|$ = {Mz:1}` or `$\|F\| = {F:1}$`). */
const MAG_EQ = /((?:\\left)?(?:\|(?!\|)|\\\||\\lvert\b))([^|\n{}]*(?:\{[^{}]*\}[^|\n{}]*)*)((?:\\right)?(?:\|(?!\|)|\\\||\\rvert\b))(\$?\s*(?:=|≈|\\approx)\s*\$?)\{([^{}]+)\}/g;

/** Splits a live value slot `expr:digits|unit` without mistaking `|x|` bars for a unit separator. */
export function splitSlot(s: string): { body: string; digits: string; unit?: string } {
  const cut = /^(.*[^|])\|(?!\|)([^|]*)$/.exec(s);
  const open = cut && cut[1].replaceAll("||", "").split("|").length % 2 === 0;
  const [, left, unit] = cut && !open ? cut : [null, s, undefined];
  const d = /^(.*)(:\s*\d\s*)$/.exec(left!);
  const count = (x: string, c: string) => x.split(c).length - 1;
  const hasDigits = !!d && count(d[1], "?") === count(d[1], ":");
  return { body: (hasDigits ? d[1] : left!).trim(), digits: hasDigits ? d[2].trim() : "", unit };
}

/** Whether `expr` is already wrapped in a top-level `abs(...)`, `|...|`, or a non-negative number literal. */
export function isWrappedAbs(body: string): boolean {
  if (/^\d+(?:\.\d+)?$/.test(body)) return true;
  if (body.startsWith("|") && body.endsWith("|") && !body.slice(1, -1).includes("|")) return true;
  if (!body.startsWith("abs(") || !body.endsWith(")")) return false;
  let depth = 0;
  for (let i = 3; i < body.length; i++) {
    if (body[i] === "(") depth++;
    else if (body[i] === ")" && --depth === 0) return i === body.length - 1;
  }
  return false;
}

function isCall(body: string, names: RegExp): boolean {
  const m = names.exec(body);
  if (!m || !body.endsWith(")")) return false;
  let depth = 0;
  for (let i = m[0].length - 1; i < body.length; i++) {
    if (body[i] === "(") depth++;
    else if (body[i] === ")" && --depth === 0) return i === body.length - 1;
  }
  return false;
}

const isSyntacticNonNeg = (expr: string): boolean => isWrappedAbs(expr) || isCall(expr, /^(?:sqrt|hypot|norm)\(/);
const flatSym = (q: string) => q
  .replace(/\$/g, "")
  .replace(/\\(?:vec|mathbf|mathrm|text|hat|bar|tilde|left|right)\b/g, "")
  .replace(/\\([A-Za-z]+)/g, "$1")
  .replace(/[{}_\s]/g, "");

export type MagnitudeHit = { match: string; lhs: string; body: string; digits: string; unit?: string; fixed: string };

/** Finds `|...| = {expr}` spans in visible text. */
export function findMagnitudeSlots(s: string, unitOf?: (name: string) => string | undefined): MagnitudeHit[] {
  if (!s.includes("|") && !s.includes("\\lvert")) return [];
  const out: MagnitudeHit[] = [];
  for (const m of s.matchAll(MAG_EQ)) {
    const before = s.slice(0, m.index).replace(/\$\s*$/, "").trimEnd();
    if (/[+\-*/·×−]$/.test(before)) continue;
    const [, openBar, rawLhs, closeBar, eq, rawSlot] = m;
    const lhs = rawLhs.trim();
    if (!lhs || lhs.length > 40 || /[;,?!]|\.\s/.test(lhs)) continue;
    const { body, digits, unit } = splitSlot(rawSlot);
    if (!body) continue;
    const ownUnit = unit !== undefined ? `|${unit}` : (() => {
      const u = unitOf?.(body);
      return u && u !== "1" ? `|${u}` : "";
    })();
    const fixed = `${openBar}${rawLhs}${closeBar}${eq}{abs(${body})${digits}${ownUnit}}`;
    out.push({ match: m[0], lhs, body, digits, unit, fixed });
  }
  return out;
}

/** Whether a named parameter or variable in `doc` is guaranteed non-negative by definition. */
function guaranteedNonNeg(expr: string, doc: Obj, seen = new Set<string>()): boolean {
  const e = expr.trim();
  if (isSyntacticNonNeg(e)) return true;
  if (!/^[A-Za-z_]\w*$/.test(e) || seen.has(e)) return false;
  seen.add(e);
  const p = isObj(doc.params) ? doc.params[e] : undefined;
  if (isObj(p)) {
    const val = typeof p.value === "number" ? p.value : 0;
    const min = typeof p.min === "number" ? p.min : val;
    const max = typeof p.max === "number" ? p.max : val;
    const opts = Array.isArray(p.options) ? p.options : undefined;
    return val >= 0 && min >= 0 && max >= 0 && (!opts || opts.every((o) => isObj(o) && typeof o.value === "number" && o.value >= 0));
  }
  const v = isObj(doc.vars) ? doc.vars[e] : undefined;
  if (typeof v === "number") return v >= 0;
  if (typeof v === "string") return guaranteedNonNeg(v, doc, seen);
  if (isObj(v)) {
    if (typeof v.expr === "number") return v.expr >= 0;
    if (typeof v.expr === "string") return guaranteedNonNeg(v.expr, doc, seen);
  }
  return false;
}

/** Rewrites `|X| = {X:1}` to `|X| = {abs(X):1|unit}` when `X` can be negative or the point plots `abs(X)`. */
export function magnitudeValues(
  s: string,
  known: Symbols,
  unitOf: (name: string) => string | undefined,
  canBeNeg: (expr: string) => boolean,
  at?: Obj,
): string {
  if (!s.includes("|") && !s.includes("\\lvert")) return s;
  const ySq = at && typeof at.y === "string" ? at.y.replace(/\s+/g, "") : "";
  return s.replace(MAG_EQ, (all: string, openBar: string, rawLhs: string, closeBar: string, eq: string, rawSlot: string, index: number) => {
    const before = s.slice(0, index).replace(/\$\s*$/, "").trimEnd();
    if (/[+\-*/·×−]$/.test(before)) return all;
    const lhs = rawLhs.trim();
    if (!lhs || lhs.length > 40 || /[;,?!]|\.\s/.test(lhs)) return all;
    const { body, digits, unit } = splitSlot(rawSlot);
    if (!body || isWrappedAbs(body)) return all;
    const bSq = body.replace(/\s+/g, "");
    const yIsAbs = ySq === `abs(${bSq})` || ySq === `|${bSq}|`;
    const lhsFlat = flatSym(lhs);
    const tex = known.get(body)?.tex;
    const matchesSym = lhsFlat.length > 0 && (lhsFlat === flatSym(body) || (tex !== undefined && lhsFlat === flatSym(tex)));
    if (!yIsAbs && !(matchesSym && canBeNeg(body))) return all;
    const ownUnit = unit !== undefined ? `|${unit}` : (() => {
      const u = unitOf(body);
      return u && u !== "1" ? `|${u}` : "";
    })();
    return `${openBar}${rawLhs}${closeBar}${eq}{abs(${body})${digits}${ownUnit}}`;
  });
}

/** Where a reader meets words, with the keys that hold them. Formulas and notes for the checker stay as they are. */
const SPOTS = ["about", "title", "story", "learn", "nodes", "cases", "plots", "readouts", "legend", "params", "vars", "states"] as const;
const WORDS = new Set(["about", "say", "question", "text", "reply", "idea", "because", "label", "title", "watch", "xLabel", "yLabel"]);
/** An axis writes plain letters, in which F_d has no index. So it gets the name of the quantity, with its unit. */
function axisName(s: string, plot: Obj, all: readonly Obj[]): string {
  const [, sign, unit = ""] = /^\s*(.*?)\s*(\((?:[^()]|\([^()]*\))*\)|\[[^\]]*\])?\s*$/.exec(s)!;
  if (!/^\$?[A-Za-z]{1,2}_(?:\w+|\{[^{}]+\})\$?$/.test(sign)) return s;
  const flat = (q: string) => q.replace(/[${}\s]|\\(?:text|mathrm)/g, "");
  const curves = Array.isArray(plot.y) ? plot.y : [plot.y];
  const own = all.find((q) => typeof q.tex === "string" && flat(q.tex) === flat(sign))?.label ?? (curves.length === 1 && isObj(curves[0]) ? curves[0].label : undefined);
  return typeof own === "string" && !/[$\\{]/.test(own) ? [own, unit].filter(Boolean).join(" ") : s;
}
/** All the words of a document without code in them. `more` may go on with each of them. It writes into `doc`, and says whether anything changed. */
export function cleanWords(doc: Obj, more: (s: string, key: string) => string, onMag?: () => void): boolean {
  const quantities = [doc.params, doc.vars, doc.states].flatMap((q) => (isObj(q) ? Object.entries(q) : [])).map(([n, q]): [string, Obj] => [n, isObj(q) ? q : {}]);
  const text = (v: unknown) => (typeof v === "string" ? v : undefined);
  const known: Symbols = new Map(quantities.map(([n, q]) => [n, { tex: text(q.tex), label: text(q.label) }]));
  const units = new Map(quantities.map(([n, q]) => [n, text(q.unit)]));
  const unitOf = (n: string) => units.get(n);
  const canBeNeg = (expr: string) => !guaranteedNonNeg(expr, doc);
  const all = quantities.map(([, q]) => q);
  let did = false;
  /** Under these keys stand names of the author with their formulas, and a name may be "text" */
  const names = new Set(["let", "over", "repeat", "set", "vars", "inputs", "sample"]);
  const walk = (v: unknown, key: string, at?: Obj): unknown => {
    if (typeof v === "string") {
      if (!WORDS.has(key)) return v;
      const clean = more(cleaned(v, known), key);
      const mag = magnitudeValues(clean, known, unitOf, canBeNeg, at);
      if (mag !== clean) onMag?.();
      const own = key === "yLabel" && at ? axisName(mag, at, all) : mag;
      // No index that the axis would write as M_z
      const out = key === "yLabel" && plainMaths(own).includes("_") && !v.includes("_") ? v : own;
      did ||= out !== v;
      return out;
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    // The same words in several languages
    if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => {
      const lang = WORDS.has(key) && /^[a-z]{2}(?:-\w+)?$/.test(k);
      return [k, names.has(k) ? x : walk(x, lang ? key : k, lang ? at : v)];
    }));
    return v;
  };
  for (const k of SPOTS) if (doc[k] !== undefined) {
    const quantity = k === "params" || k === "vars" || k === "states";
    const out = quantity && isObj(doc[k]) ? Object.fromEntries(Object.entries(doc[k]).map(([n, q]) => [n, walk(q, "")])) : walk(doc[k], k === "about" || k === "title" ? k : "");
    // The title of the whole is plain text
    doc[k] = k === "title" && typeof out === "string" && out !== doc[k] ? plainMaths(out) : out;
  }
  return did;
}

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
