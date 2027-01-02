/**
 * Words with values and maths in them: "At {t} the force is {F}, so $\ddot{x}$ is zero."
 * Maths is a small part of TeX, drawn with plain elements and read aloud as text.
 */
import { BUILTINS, CONSTANTS, nearest, type Env, type Fn, type Scope } from "./expr.ts";
import { tryCompile } from "./model.ts";
import { tidy } from "./tidy.ts";
import { figures, isGap, isTemperature, told, type Gap } from "./shown.ts";
import type { Issue, Text } from "./types.ts";

/** `\$` is a dollar sign. One that stands alone starts maths. */
export const dollars = (s: string): string => s.replaceAll("\\$", "$");
/** Maths between two dollar signs, for a regular expression. Its first group is what stands between them. */
export const MATHS = String.raw`(?<!\\)\$((?:[^$\\]|\\[^])+)\$`;
/** The raw words of a text in one language, before unescaping `\$` or reading `$...$`. */
export const rawPick = (x: Text | undefined, locale = "en"): string => (x === undefined ? "" : typeof x === "string" ? x : (x[locale] ?? x[locale.split("-")[0]] ?? x.en ?? Object.values(x)[0] ?? ""));
/** The words of a text in one language, as plain words. */
export const pick = (x: Text | undefined, locale = "en"): string => dollars(rawPick(x, locale));

const LETTER_NAMES = "alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega";
const LETTER = String.raw`(?<![\w\\$.])(?:\\?(?:${LETTER_NAMES})|[A-Za-zα-ωΑ-Ω])`;
// What it depends on may follow in brackets, as in S_N(x) and v_0(t, x_1). Longer words in there belong to a program
const GIVEN = (() => {
  const one = String.raw`(?:(?:${LETTER_NAMES})|[A-Za-zα-ωΑ-Ω]|\d+(?:\.\d+)?)(?:_(?:\{[^{}]+\}|[A-Za-z0-9]+))?`;
  return String.raw`\(${one}(?:\s*[-+,]\s*${one})*\)`;
})();
const SYMBOL = String.raw`${LETTER}_(?:\{[^{}]+\}|[A-Za-z0-9]+)(?:${GIVEN})?(?![\w(]|\.\w)`;
// A short formula in words: q = [y_G, theta]^T, d_1 = L/6 - x_G. A letter may have a number or one more letter before it, as in 2k and kd_1
const FORMULA = (() => {
  const up = String.raw`(?:\^(?:\{[^{}]+\}|-?\d+|[A-Za-z]))?`;
  const name = String.raw`(?:\\?(?:${LETTER_NAMES})|[A-Za-z](?=[A-Za-z]_)[A-Za-z]|[A-Za-zα-ωΑ-Ω])(?:_(?:\{[^{}]+\}|[A-Za-z0-9]+))?(?![A-Za-z_])${up}`;
  const one = String.raw`-?(?:\d+(?:\.\d+)?${name}|${name}|\d+(?:\.\d+)?(?![\w.]*\w)${up})`;
  const call = "(?:sin|cos|tan|exp|ln|log|sqrt)";
  // Also a cross product, as in r x F, and factors side by side that lead to a function, as in R F sin(angle)
  const sign = String.raw`(?:\s*(?:[-+*/=<>≤≥≈·−×]|<=|>=)\s*|\s+x\s+(?=[A-Za-z]\b)|\s+(?=(?:[A-Za-z]\s+)*${call}\s*\())`;
  const group = String.raw`${call}\s*\(\s*[A-Za-z]{2,}\s*\)|(?:${call}\s*)?[([]\s*${one}(?:(?:${sign}|,\s*)${one})*\s*[)\]]${up}`;
  const part = `(?:${group}|${one}(?:${group})?)`;
  return String.raw`(?<![\w\\$.^/*?&#])${part}(?:${sign}${part})+(?![\w(]|\.\w)`;
})();
const PLAIN = new RegExp(`(${FORMULA})|(${SYMBOL})`, "g");
/** What an author wrote in plain letters, as TeX */
const texOf = (s: string): string => s
  .replace(/\b(sin|cos|tan|exp|ln|log|sqrt)\s*\(\s*([A-Za-z]{3,})\s*\)/g, (all, f: string, w: string) => (new RegExp(`^(?:${LETTER_NAMES})$`).test(w) ? all : `${f}(\\text{${w}})`))
  .replace(/(?<=\S)\s+x\s+(?=[A-Za-z]\b)/g, " \\times ")
  .replace(/_([A-Za-z0-9]+)/g, "_{$1}").replace(/\^(-?\d+|[A-Za-z])/g, "^{$1}")
  .replace(/sqrt\s*\(([^()]*)\)/g, "\\sqrt{$1}")
  .replace(new RegExp(String.raw`(?<![\\A-Za-z{])(${LETTER_NAMES}|sin|cos|tan|exp|ln|log)(?![A-Za-z])`, "g"), "\\$1")
  .replace(/\s*\*\s*/g, " \\cdot ").replace(/<=/g, "\\le ").replace(/>=/g, "\\ge ");
/** Plain words in which an author forgot the dollar signs: x_G, K_12 and x = L/6 are maths, wherever they stand. */
export function bare(s: string): ({ t: "text"; s: string } | { t: "tex"; s: string })[] {
  if (!/[_=≈^]/.test(s)) return s ? [{ t: "text", s }] : [];
  const out: ({ t: "text"; s: string } | { t: "tex"; s: string })[] = [];
  let last = 0;
  for (const m of s.matchAll(PLAIN)) {
    // C=O is a molecule
    if (/^[A-Z]=[A-Z]$/.test(m[0])) continue;
    // Without an equals sign it may be a unit, a date or a path
    if (m[1] && !/[=≈]/.test(m[1]) && !/_|[)\]]\^/.test(m[1])) continue;
    if (m.index > last) out.push({ t: "text", s: s.slice(last, m.index) });
    out.push({ t: "tex", s: texOf(m[0]).trim() });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ t: "text", s: s.slice(last) });
  return out;
}

/** Splits plain text into plain words and `$...$` maths spans. */
export function mathSpans(src: string): ({ t: "text"; s: string } | { t: "tex"; s: string })[] {
  if (!src.includes("$")) return bare(src);
  const out: ({ t: "text"; s: string } | { t: "tex"; s: string })[] = [];
  const re = new RegExp(MATHS, "g");
  let last = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index > last) out.push(...bare(dollars(src.slice(last, m.index))));
    out.push({ t: "tex", s: m[1] });
    last = re.lastIndex;
  }
  if (last < src.length) out.push(...bare(dollars(src.slice(last))));
  return out;
}
/** Turns `$...$` in plain text into maths characters, for SVG labels, measurement and speech. */
export function plainMaths(src: string, symTex?: (n: string) => string | undefined): string {
  if (!/[$_=≈^]/.test(src)) return src;
  return mathSpans(src).map((p) => (p.t === "tex" ? texText(p.s, symTex) : p.s)).join("");
}

/** The signs beside ASCII that glyphs.ts has outlines for. They stand here so that a page can check words without the font. */
export const DRAWN = "°²³·×±µßæøåéèêëáàäãâíïóöôõúüçñÆØÅÄÖÜÉ–—‘’“”…′″αβγδεζηθϑικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩℏℓ∞∂∇≈≤≥≠∓→←⇒⇐⇔↔↑↓⇌∝≡∼≃≅¬∧∨∀∃∉⊂⊆∪∩∅∘•⊕⊗∠⌊⌋⌈⌉∴ıȷ∫∑∏√∬∮⊥∥‖∣∗÷≪≫∈⋯⟨⟩−⁰¹⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ";
/** The signs of a text that a PNG would draw as a box, or without their accent. */
export const undrawn = (s: string): string[] => [...new Set(s.normalize("NFC").match(/[^\s!-~]/gu) ?? [])].filter((c) => !DRAWN.includes(c));

const formats = new Map<string, Intl.NumberFormat>();
/** A number with a fixed number of decimals. A comma or point between thousands comes from 10,000 on. */
export function fixed(v: number, d: number, locale: string): string {
  const key = `${locale}|${d}`;
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "min2" })));
  // -0.00 is 0.00
  return f.format(v).replace("-", "\u2212").replace(/^\u2212(0([.,]0+)?)$/, "$1");
}
const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 10⁻³ */
export const power = (p: number): string => `10${[...String(p)].map((c) => (c === "-" ? "⁻" : RAISED[+c])).join("")}`;
/**
 * The power of ten of the first figure, once `v` is rounded to so many figures: 9.996 with three of them
 * is 10.0, so 1.
 */
export function firstFigure(v: number, digits: number): number {
  const p = Math.floor(Math.log10(v));
  return v / 10 ** p >= 10 - 0.5 * 10 ** (1 - digits) ? p + 1 : p;
}
/**
 * A measured or computed value for people, with exactly `digits` significant figures: 7.20, 0.0123,
 * 1.23×10³. The power of ten comes as soon as plain digits would say more than is known, and below 0.001.
 * With fewer than three figures a value below 1000 is still written to the unit: 118, not 120. `digits: 0`
 * is for what is counted or exact, and writes it whole.
 *
 * `top` is for a value that moves: the largest size it has had in this run. Below a tenth of that the last
 * decimal and the power of ten stay where they are, so that a swing through zero does not flicker between
 * 0.12 and 1.2×10⁻⁴. No value ever gets more figures from it. Zero is always 0. "Zero but for rounding" is
 * for tidy.ts, which knows the formula.
 */
export function fmt(v: number, digits = 3, locale = "en", top = 0): string {
  if (!Number.isFinite(v)) return "–";
  const size = Math.abs(v);
  if (size === 0 || size < top * 1e-9) return "0";
  if (digits < 1) {
    if (size < 1e15) return fixed(v, 0, locale);
    digits = 3;
  }
  const p = firstFigure(Math.max(size, top / 10), digits);
  if (p >= Math.max(3, digits) || p < -3) return `${fixed(v / 10 ** p, digits - 1, locale)}×${power(p)}`;
  return fixed(v, Math.max(0, digits - 1 - p), locale);
}
/** Decimals that a step needs: 0.05 needs two, and so does 0.25. */
export function decimalsOf(step: number): number {
  const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const x = step * 10 ** d;
  return Math.abs(x - Math.round(x)) > 1e-6 * x ? d + 1 : d;
}
/** A round number of a scale or a setting, with the decimals that its step needs. `top` is the largest number of the scale. */
export function mark(v: number, step: number, locale = "en", top = 0): string {
  if (!Number.isFinite(v)) return "–";
  if (v === 0) return "0";
  const size = Math.max(Math.abs(v), top);
  const p = Math.floor(Math.log10(size * 1.0000001));
  const d = decimalsOf(step);
  if (p === 0 || (p < 6 && d <= 6)) return fixed(v, Math.min(6, d), locale);
  return `${fixed(v / 10 ** p, Math.min(6, decimalsOf(+(step / 10 ** p).toPrecision(9))), locale)}×${power(p)}`;
}
const PREFIX_CURRENCY = /^(\$|€|£|Rp)(\/.*)?$/;
const SUFFIX_CURRENCY = /^(?:USD|EUR|GBP|IDR)(?:\/.*)?$/;
const UNRAISE: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9" };
/** Formats currency amounts up to 1e9 with grouped plain digits instead of scientific notation. */
function currencyNumber(v: string, locale = "en"): string {
  const id = locale === "id";
  const sci = /^([−-])?(\d+)(?:([.,])(\d+))?×10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(v);
  if (sci) {
    const p = Number([...sci[5]].map((c) => UNRAISE[c]).join(""));
    if (p < 9) {
      const sign = sci[1] ?? "";
      const intPart = sci[2];
      const decSep = sci[3] ?? (id ? "," : ".");
      const fracPart = sci[4] ?? "";
      const groupSep = id || decSep === "," ? "." : ",";
      if (fracPart.length <= p) {
        const raw = (intPart + fracPart + "0".repeat(p - fracPart.length)).replace(/^0+(?=\d)/, "");
        return `${raw === "0" ? "" : sign}${raw.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep)}`;
      }
      const raw = (intPart + fracPart.slice(0, p)).replace(/^0+(?=\d)/, "");
      const frac = fracPart.slice(p);
      const zero = raw === "0" && /^0+$/.test(frac);
      return `${zero ? "" : sign}${raw.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep)}${decSep}${frac}`;
    }
    return v;
  }
  const plain = /^([−-])?(\d{4,})(?:([.,])(\d+))?$/.exec(v);
  if (plain && plain[2].length <= 9) {
    const groupSep = id || plain[3] === "," ? "." : ",";
    return `${plain[1] ?? ""}${plain[2].replace(/\B(?=(\d{3})+(?!\d))/g, groupSep)}${plain[3] ? `${plain[3]}${plain[4]}` : ""}`;
  }
  return v;
}
/** Units as people write them: m/s^2 becomes m/s². */
export const unitText = (u?: string) =>
  (u ?? "").replace(/\^(?:\((-?\d+)\)|(-?\d+))/g, (_, q?: string, p = q!) => [...p].map((c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c])).join("")).replace(/\*/g, "·").replace(/\b([a-zA-Z]?)ohm\b/g, "$1Ω").replace(/\bu(?=(?:A|C|F|H|J|K|L|N|Pa|S|T|V|W|g|m|mol|s)\b|Ω)/g, "µ").replace(/\bdeg([CFR])\b/g, "°$1").replace(/\bdeg\b/g, "°");
export const withUnit = (v: string, u?: string, locale = "en") => {
  if (!u || u === "1" || v === "–") return v;
  const pre = PREFIX_CURRENCY.exec(u);
  if (pre) {
    const num = currencyNumber(v, locale);
    const neg = num.startsWith("−") || num.startsWith("-");
    const rest = pre[2] ? unitText(pre[2]) : "";
    return `${neg ? num[0] : ""}${pre[1]}${neg ? num.slice(1) : num}${rest}`;
  }
  if (SUFFIX_CURRENCY.test(u)) return `${currencyNumber(v, locale)}\u202f${unitText(u)}`;
  return v + (u === "°" || u === "deg" ? "" : "\u202f") + unitText(u);
};

/** Two spellings of one unit: "N m" and "N*m", "m/s^2" and "m/s²" */
const sameUnit = (a: string, b: string) => {
  const flat = (u: string) => unitText(u.trim()).replace(/[\s·\u202f]+/g, "·");
  return flat(a) === flat(b);
};
/** A name and what stands behind it: in brackets, after the last comma, or after the last "in". Without a pattern that gets slow on long names. */
function behind(s: string): [name: string, rest: string] | undefined {
  const cut = (at: number, from: number, to = s.length): [string, string] | undefined => {
    const name = at < 0 ? "" : s.slice(0, at).trimEnd();
    return name.trim() && s.slice(from, to).trim() ? [name, s.slice(from, to)] : undefined;
  };
  const open = s.endsWith(")") ? "(" : s.endsWith("]") ? "[" : "";
  if (open) {
    let at = s.length - 1;
    for (let depth = 1; depth > 0 && --at >= 0;) depth += s[at] === s.at(-1) ? 1 : s[at] === open ? -1 : 0;
    const m = cut(at, at + 1, s.length - 1);
    if (m) return m;
  }
  const comma = s.lastIndexOf(",");
  const word = [...s.matchAll(/\s(?:in|dalam)(?=\s)/g)].at(-1);
  return cut(comma, comma + 1) ?? (word && cut(word.index, word.index + word[0].length));
}
/**
 * A name without the unit that its author wrote behind it, for a place that writes the unit itself:
 * "Energy, J", "Speed (m/s)" and "Height in m" are "Energy", "Speed" and "Height".
 */
export function unitless(name: string, unit: string | undefined): string {
  if (!unit || unit === "1") return name;
  const m = behind(name.trimEnd());
  return m && sameUnit(m[1], unit) ? m[0] : name;
}

// ------------------------------------------------------------------ rich text

export type ValuePart = { t: "value"; f: Fn; src: string; unit?: string; /** A difference between two temperatures */ gap?: Gap; digits: number; /** Of the slider that sets it */ step?: number; deps: Set<number> };
export type Part =
  | { t: "text"; s: string }
  /** `live` are the values in it. They stand in `s` as \live{0}, \live{1}, and `src` is what the author wrote */
  | { t: "tex"; s: string; src?: string; live?: ValuePart[] }
  | ValuePart
  | { t: "ref"; s: string; to: string };

/** What the document says about a name: its unit, the figures it is written with, and the step of its slider. */
export type Known = (name: string) => { unit?: string; digits?: number; step?: number } | undefined;

/** Reads `expression:digits|unit`. A colon that belongs to `a ? b : c` stays in the expression. */
function slot(s: string): { body: string; digits?: number; unit?: string } {
  const cut = /^(.*[^|])\|(?!\|)([^|]*)$/.exec(s);
  // The last bar of |v| closes what the first one opens. It is no start of a unit
  const open = cut && cut[1].replaceAll("||", "").split("|").length % 2 === 0;
  const [, left, unit] = cut && !open ? cut : [null, s, undefined];
  const d = /^(.*):\s*(\d)\s*$/.exec(left!);
  const count = (x: string, c: string) => x.split(c).length - 1;
  return d && count(d[1], "?") === count(d[1], ":") ? { body: d[1].trim(), digits: +d[2], unit } : { body: left!.trim(), unit };
}

/**
 * Finds the live values in maths: braces that nothing asks for, as in `v = {v}`. The braces of `x_{0}`,
 * `\frac{a}{b}` and `\text{m}` belong to TeX; a value in there has braces of its own, `\frac{{a}}{{b}}`.
 */
export function liveIn(src: string, put: (body: string, before: string) => string): string {
  let p = 0;
  const close = () => {
    let depth = 0;
    const from = p;
    for (; p < src.length; p++) {
      if (src[p] === "{") depth++;
      else if (src[p] === "}" && --depth === 0) return src.slice(from + 1, p++);
    }
    return src.slice(from + 1);
  };
  const run = (end: string): string => {
    let out = "";
    // How many groups that follow belong to what stands before them
    let wants = 0;
    while (p < src.length && src[p] !== end) {
      const ch = src[p];
      if (ch === "\\") {
        const cmd = /^\\([A-Za-z]+|.?)/.exec(src.slice(p))![0];
        p += cmd.length;
        out += cmd;
        const name = cmd.slice(1);
        if (WORDS.has(name) || name === "sym") {
          for (let k = 0; src[p] === "{" && k < (name === "sym" ? 2 : 1); k++) out += `{${close()}}`;
          wants = 0;
        } else if (name === "term") {
          if (src[p] === "{") out += `{${close()}}`;
          wants = 1;
        } else wants = FRACS.has(name) ? 2 : name === "sqrt" || OVER.has(name) || GROUPED.has(name) ? 1 : 0;
      } else if (ch === "{" && !wants) {
        const from = p;
        const body = close();
        if (/[\\{}]/.test(body) || !body.trim()) {
          p = from + 1;
          out += `{${run("}")}}`;
          p++;
        } else out += put(body, src.slice(0, from));
      } else if (ch === "{") {
        p++;
        out += `{${run("}")}}`;
        p++;
        wants--;
      } else {
        p++;
        out += ch;
        if (ch === "_" || ch === "^") wants = 1;
        else if (ch !== " ") wants = Math.max(0, wants - 1);
      }
    }
    return out;
  };
  return run("");
}

/**
 * Braces in maths that hold no value of the model, as in `\\sin{x}` or `{n+1}`, only group what is in them. A longer name that
 * nothing has is a slip, and so is a letter after an equals sign: both ask for a value.
 */
function onlyTex(body: string, before: string, scope: Scope): boolean {
  const names = body.match(/[A-Za-z_]\w*/g) ?? [];
  const odd = names.filter((n) => !scope.has(n) && !(n in CONSTANTS) && !(n in BUILTINS) && !scope.fns.has(n));
  if (!odd.length) return !names.length && !/\d/.test(body);
  if (names.length === 1 && /[=≈]\s*$/.test(before) && body.trim() === names[0]) return false;
  return odd.every((n) => n.length === 1 || (n.length === 2 && !nearest(n, scope.names())));
}

export function richText(src: string, scope: Scope, known: Known, path: string, issues: Issue[]): Part[] {
  const out: Part[] = [];
  // Marks for bold that come from habit are no part of the words
  src = src.replace(/\*\*(?=\S)([^*{}$]+?)\*\*/g, "$1");
  const re = new RegExp(`${MATHS}|\\{([^{}]+)\\}|\\[([^\\]]+)\\]\\(([^)\\s]+)\\)|(${LETTER}_\\{[^{}]+\\})`, "g");
  let last = 0;
  const value = (s: string): ValuePart | null => {
    const { body, digits, unit } = slot(s);
    const c = tryCompile(body, scope, path, issues);
    if (!c) return null;
    const about = known(body);
    const of = unit === undefined ? about?.unit : dollars(unit);
    return { t: "value", f: tidy(c, scope), src: body, unit: of, ...(isTemperature(of) && { gap: isGap(body, of, known) }), ...figures(digits, about, c.ast, of, known), deps: c.deps };
  };
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index > last) out.push(...bare(dollars(src.slice(last, m.index))));
    last = re.lastIndex;
    if (m[1]) {
      checkTex(m[1], path, issues);
      const live: ValuePart[] = [];
      const s = liveIn(m[1], (body, before) => {
        if (onlyTex(body, before, scope)) return `{${body}}`;
        const v = value(body);
        return v ? `\\live{${live.push(v) - 1}}` : "?";
      });
      out.push(live.length ? { t: "tex", s, src: m[1], live } : { t: "tex", s });
    } else if (m[2]) {
      const v = value(m[2]);
      // A temperature suffix directly after a live number belongs to it.
      // Leave prose, constants and compound units alone.
      const suffix = v && !v.unit && /^\s*(°[CF])(?![\w/·*])/.exec(src.slice(last));
      if (v && suffix) {
        v.unit = suffix[1];
        v.gap = isGap(v.src, v.unit, known);
        last += suffix[0].length;
        re.lastIndex = last;
      }
      if (v) out.push(v);
    } else if (m[5]) {
      // `x_{time}` with a quantity of the model shows its value, as it always did. Any other name is a subscript
      const at = m[5].indexOf("{");
      const c = tryCompile(slot(m[5].slice(at + 1, -1)).body, scope, path, []);
      const v = c?.deps.size ? value(m[5].slice(at + 1, -1)) : null;
      out.push(...(v ? [...bare(m[5].slice(0, at)), v] : bare(m[5])));
    }
    else out.push({ t: "ref", s: dollars(m[3]), to: m[4] });
  }
  if (last < src.length) out.push(...bare(dollars(src.slice(last))));
  return once(out);
}
/** A value brings its unit along, so the same unit beside it, as in "{v} m/s" or "${v}", is not said twice. */
function once(ps: Part[]): Part[] {
  ps.forEach((p, i) => {
    if (p.t !== "value" || !p.unit || p.unit === "1") return;
    const pre = PREFIX_CURRENCY.exec(p.unit);
    if (pre) {
      const prev = ps[i - 1];
      if (prev?.t === "text" && prev.s.endsWith(pre[1]) && (pre[1] !== "Rp" || !/\p{L}$/u.test(prev.s.slice(0, -pre[1].length)))) {
        ps[i - 1] = { ...prev, s: prev.s.slice(0, -pre[1].length) };
      }
      const next = ps[i + 1];
      if (pre[2] && next?.t === "text") {
        for (const u of [pre[2], unitText(pre[2])]) if (next.s.startsWith(u) && !/^[\p{L}\d_/^·*²³⁻⁰¹]/u.test(next.s.slice(u.length))) {
          ps[i + 1] = { ...next, s: next.s.slice(u.length) };
          return;
        }
      }
    }
    const next = ps[i + 1];
    if (next?.t !== "text") return;
    const room = /^[\s\u202f\u00a0]*/.exec(next.s)![0].length;
    for (const u of [p.unit, unitText(p.unit)]) if (next.s.startsWith(u, room) && !/^[\p{L}\d_/^·*²³⁻⁰¹]/u.test(next.s.slice(room + u.length))) {
      ps[i + 1] = { ...next, s: next.s.slice(room + u.length) };
      return;
    }
  });
  return ps;
}
/** All live values of a text, also those inside its maths. */
export const valuesOf = (ps: readonly Part[]): ValuePart[] => ps.flatMap((p) => (p.t === "value" ? [p] : p.t === "tex" ? (p.live ?? []) : []));
/** What the author wrote, near enough to compare and to read. */
export const sourceOf = (p: Part): string => (p.t === "value" ? `{${p.src}}` : p.t === "tex" ? (p.src ?? p.s) : p.s);
/** The maths of a part with its values as they are now. */
export const texNow = (p: Part & { t: "tex" }, e: Env, locale: string): string => (p.live ? p.s.replace(/\\live\{(\d+)\}/g, (_, k: string) => `\\text{${partText(p.live![+k], e, locale)}}`) : p.s);
export const partText = (p: Part, e: Env, locale: string): string =>
  p.t === "value" ? told(p.f(e), p.digits, p, e, locale) : p.t === "tex" ? texText(texNow(p, e, locale)) : p.t === "ref" && p.s.includes("$") ? plainMaths(p.s) : p.s;
/** The same words with their values as they are now, for what is laid out later or in another language. */
export const hold = (ps: readonly Part[], e: Env): Part[] => {
  const now = (p: ValuePart): ValuePart => {
    const v = p.f(e);
    return { ...p, f: () => v };
  };
  return ps.map((p) => (p.t === "value" ? now(p) : p.t === "tex" && p.live ? { ...p, live: p.live.map(now) } : p));
};
export const plain = (ps: readonly Part[], e: Env, locale = "en") => ps.map((p) => partText(p, e, locale)).join("");

// ------------------------------------------------------------------ TeX

export type Tex =
  | { t: "i" | "n" | "o" | "w"; v: string }
  | { t: "row"; c: Tex[] }
  | { t: "frac"; a: Tex; b: Tex }
  | { t: "root"; a: Tex }
  | { t: "script"; a: Tex; sub?: Tex; sup?: Tex }
  | { t: "over"; a: Tex; v: string }
  | { t: "sym"; name: string; a: Tex }
  | { t: "term"; id: string; a: Tex }
  | { t: "gap"; w: number };

const GREEK = "alpha α beta β gamma γ delta δ epsilon ε varepsilon ε zeta ζ eta η theta θ vartheta ϑ iota ι kappa κ lambda λ mu μ nu ν xi ξ pi π rho ρ sigma σ tau τ upsilon υ phi φ varphi φ chi χ psi ψ omega ω Gamma Γ Delta Δ Theta Θ Lambda Λ Xi Ξ Pi Π Sigma Σ Phi Φ Psi Ψ Omega Ω hbar ℏ ell ℓ imath ı jmath ȷ infty ∞ partial ∂ nabla ∇ degree °";
const OPER = "cdot · times × approx ≈ le ≤ leq ≤ ge ≥ geq ≥ ne ≠ neq ≠ pm ± mp ∓ to → rightarrow → longrightarrow → mapsto → longmapsto → Rightarrow ⇒ Longrightarrow ⇒ propto ∝ equiv ≡ int ∫ iint ∬ oint ∮ sum ∑ prod ∏ perp ⊥ parallel ∥ ll ≪ gg ≫ in ∈ cdots ⋯ dots … langle ⟨ rangle ⟩ lvert | rvert | vert | Vert ‖ lfloor ⌊ rfloor ⌋ lceil ⌈ rceil ⌉ mid ∣ neg ¬ lnot ¬ circ ∘ ast ∗ star ∗ bullet • land ∧ wedge ∧ lor ∨ vee ∨ forall ∀ exists ∃ notin ∉ subset ⊂ subseteq ⊆ cup ∪ cap ∩ emptyset ∅ varnothing ∅ leftarrow ← longleftarrow ← gets ← leftrightarrow ↔ longleftrightarrow ↔ Longleftrightarrow ⇔ Leftarrow ⇐ Leftrightarrow ⇔ iff ⇔ implies ⇒ uparrow ↑ downarrow ↓ rightleftharpoons ⇌ sim ∼ simeq ≃ cong ≅ oplus ⊕ otimes ⊗ angle ∠ therefore ∴ div ÷ ldots … prime ′ colon :";
const dict = (s: string) => {
  const w = s.split(" ");
  return new Map(w.flatMap((k, i) => (i % 2 ? [] : [[k, w[i + 1]] as const])));
};
const [greek, oper] = [dict(GREEK), dict(OPER)];
const NAMED = new Set(["sin", "cos", "tan", "exp", "ln", "log", "max", "min", "arctan", "arcsin", "arccos", "sinh", "cosh", "tanh", "det", "lim", "sec", "csc", "cot", "arg", "gcd", "sup", "inf", "Pr"]);
const OVER = new Map([["dot", "˙"], ["ddot", "¨"], ["vec", "→"], ["hat", "^"], ["bar", "¯"], ["overline", "¯"], ["tilde", "~"]]);
const FRACS = new Set(["frac", "dfrac", "tfrac"]);
/** What takes plain words */
const WORDS = new Set(["text", "mathrm", "operatorname", "mathbf", "textbf", "textit", "textrm", "live"]);
/** Only a change of style: what is in it is drawn as it is */
const GROUPED = new Set(["mathit", "boldsymbol", "mathcal", "mathbb"]);
/** Asked for by habit, and not needed here */
const IDLE = new Set(["left", "right", "displaystyle", "textstyle", "limits", "nolimits", "big", "Big", "bigl", "bigr", "Bigl", "Bigr"]);
const GAPS: Record<string, number> = { ",": 0.17, ":": 0.22, ";": 0.28, "!": 0, quad: 1, qquad: 2, " ": 0.25 };

/** Whether a word behind a backslash is a command that is drawn. */
export const isCommand = (cmd: string): boolean => greek.has(cmd) || oper.has(cmd) || NAMED.has(cmd) || OVER.has(cmd) || FRACS.has(cmd) || GROUPED.has(cmd) || IDLE.has(cmd) || cmd === "sqrt" || (WORDS.has(cmd) && cmd !== "live") || cmd === "quad" || cmd === "qquad";

export function parseTex(src: string, symTex: (name: string) => string | undefined = () => undefined, unknown?: (cmd: string) => void): Tex {
  let p = 0;
  const row = (end?: string): Tex => {
    const c: Tex[] = [];
    while (p < src.length && src[p] !== end) {
      const a = atom();
      if (!a) continue;
      let q = a;
      while (src[p] === "_" || src[p] === "^") {
        const k = src[p++];
        const sub = k === "_" ? /^[A-Za-z]{2,}/.exec(src.slice(p)) : null;
        const s = sub ? ((p += sub[0].length), { t: "w" as const, v: sub[0] }) : group();
        // Degrees: 90^\circ
        if (k === "^" && s.t === "o" && s.v === "∘") {
          c.push(q);
          q = { t: "n", v: "°" };
          continue;
        }
        const old = q.t === "script" ? q : { t: "script" as const, a: q };
        q = k === "_" ? { ...old, sub: s } : { ...old, sup: s };
      }
      c.push(q);
    }
    if (end) p++;
    return c.length === 1 ? c[0] : { t: "row", c };
  };
  const group = (): Tex => {
    while (src[p] === " ") p++;
    if (src[p] === "{") {
      p++;
      return row("}");
    }
    return atom() ?? { t: "row", c: [] };
  };
  /** One of the two parts of a fraction. Without braces it is a single digit: \frac12 is a half */
  const half = (): Tex => {
    while (src[p] === " ") p++;
    return /\d/.test(src[p] ?? "") ? { t: "n", v: src[p++] } : group();
  };
  const word = (): string => {
    if (src[p] !== "{") return src[p++] ?? "";
    let depth = 0;
    const from = ++p;
    while (p < src.length && (src[p] !== "}" || depth)) {
      if (src[p] === "{") depth++;
      if (src[p] === "}") depth--;
      p++;
    }
    return src.slice(from, p++);
  };
  const atom = (): Tex | null => {
    const ch = src[p];
    if (ch === " " || ch === "&") return p++, null;
    if (ch === "{") {
      p++;
      return row("}");
    }
    const n = /^\d+(?:\.\d+)?/.exec(src.slice(p));
    if (n) {
      p += n[0].length;
      return { t: "n", v: n[0] };
    }
    if (ch !== "\\") {
      p++;
      return /[A-Za-z]/.test(ch) ? { t: "i", v: ch } : ch === "'" ? { t: "o", v: "′" } : { t: "o", v: ch === "-" ? "−" : ch };
    }
    p++;
    const cmd = /^([A-Za-z]+|.)/.exec(src.slice(p))?.[0] ?? "";
    p += cmd.length;
    if (cmd in GAPS) return { t: "gap", w: GAPS[cmd] };
    if (FRACS.has(cmd)) return { t: "frac", a: half(), b: half() };
    if (cmd === "sqrt") return { t: "root", a: group() };
    if (WORDS.has(cmd)) return { t: "w", v: dollars(word()) };
    if (GROUPED.has(cmd)) return group();
    if (IDLE.has(cmd)) return (cmd === "left" || cmd === "right") && src[p] === "." ? (p++, null) : null;
    if (cmd === "sym") {
      const name = word();
      const explicit = src[p] === "{";
      let own = explicit ? word() : symTex(name);
      // A plain lowercase word (such as "tension") without its own tex is a word, not "t_{ension}"
      if (!explicit && (!own || own === `${name[0]}_{${name.slice(1)}}`)) {
        if (greek.has(name)) own = `\\${name}`;
        else if (/^[a-z]{3,}$/.test(name) && !/^[a-z](?:max|min|avg|rms|tot|net|eff|eq|in|out|end|ref)$/.test(name)) own = `\\text{${name}}`;
      }
      return { t: "sym", name, a: parseTex(own ?? name, undefined, unknown) };
    }
    if (cmd === "term") {
      const id = word();
      return { t: "term", id, a: group() };
    }
    const o = OVER.get(cmd);
    if (o) return { t: "over", v: o, a: group() };
    if (greek.has(cmd)) return { t: "i", v: greek.get(cmd)! };
    if (oper.has(cmd)) return { t: "o", v: oper.get(cmd)! };
    if (NAMED.has(cmd)) return { t: "w", v: cmd };
    if (cmd === "|") return { t: "o", v: "‖" };
    if (/^[A-Za-z]/.test(cmd)) unknown?.(cmd);
    return { t: "o", v: cmd };
  };
  const all: Tex[] = [];
  while (p < src.length) {
    all.push(row());
    if (src[p] === "}") p++;
  }
  return all.length === 1 ? all[0] : { t: "row", c: all };
}

/** A command that is not known would be printed as its own name. */
export function checkTex(src: string, path: string, issues: Issue[]): void {
  parseTex(src, undefined, (cmd) => {
    const near = nearest(cmd, [...oper.keys(), ...greek.keys(), ...NAMED, ...OVER.keys(), ...FRACS, ...WORDS, "sqrt"]);
    issues.push({ level: "warning", path, message: `The maths command \\${cmd} is not known, so its name is printed`, hint: near && near !== "live" ? `Did you mean \\${near}?` : `For words write \\text{${cmd}}` });
  });
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const RELATION = /^[=<>≈≤≥≠→⇒∝≡≪≫∈∣∼≃≅⊂⊆∉←⇐⇔↔⇌]$/;
const BINARY = /^[+−±∓×·÷∧∨∪∩⊕⊗∘∗]$/;
/** Signs that need room on both sides also where there is no stylesheet */
export const ROOMY = "∣∼≃≅⊂⊆∉←⇐⇔↔⇌÷∧∨∪∩⊕⊗∘∗";
/** A sign between two things, as in `a = b` and not in `-a`: a line may break before it. */
const joint = (c: readonly Tex[], i: number): "r" | "b" | null => {
  const x = c[i];
  if (x.t !== "o") return null;
  const before = c[i - 1];
  const lone = !before || (before.t === "o" && !/^[)\]|]$/.test(before.v)) || before.t === "gap";
  return RELATION.test(x.v) ? "r" : BINARY.test(x.v) && !lone ? "b" : null;
};
/** The equations of a row, "a = 1, b = 2". A comma in a list or in brackets does not part them. */
function statements(c: readonly Tex[]): Tex[][] {
  const out: Tex[][] = [[]];
  let depth = 0;
  for (const x of c) {
    out.at(-1)!.push(x);
    const o = x.t === "o" ? x.v : x.t === "script" && x.a.t === "o" ? x.a.v : "";
    if (/^[([]$/.test(o)) depth++;
    else if (/^[)\]]$/.test(o)) depth--;
    else if (!depth && (o === "," || o === ";" || (x.t === "gap" && x.w >= 1))) out.push([]);
  }
  const whole = (p: Tex[]) => p.some((x) => x.t === "o" && RELATION.test(x.v));
  return out.reduce<Tex[][]>((all, p) => (all.length && (!whole(p) || !whole(all.at(-1)!)) ? [...all.slice(0, -1), [...all.at(-1)!, ...p]] : [...all, p]), []);
}
/** Maths in the parts between which a line may break. */
export function pieces(x: Tex): Tex[] {
  if (x.t !== "row") return [x];
  const out: Tex[][] = [[]];
  x.c.forEach((q, i) => {
    if (i && joint(x.c, i)) out.push([]);
    out.at(-1)!.push(q);
  });
  return out.map((c) => ({ t: "row", c }));
}
/** The bar of "given" is drawn as the plain one: many fonts have no other */
export const drawn = (s: string) => (s === "∣" ? "|" : s);
export type MathOptions = {
  /** Interactive equation rendering: makes linked terms and symbols focusable buttons outside aria-hidden. */
  interactive?: boolean;
  /** Accessible name for a term or symbol when interactive is true. */
  labelOf?: (kind: "term" | "sym", id: string) => string | undefined;
  /** Term ids that have live numbers and bars when "Show numbers" is toggled on. */
  numbers?: ReadonlyMap<string, { ch: number }>;
};

const leadingOp = (x: Tex): boolean => {
  const first = x.t === "row" ? x.c[0] : x;
  return !!first && first.t === "o" && BINARY.test(first.v);
};

/**
 * Maths as plain elements, laid out by a few rules in the stylesheet. Many phones have no font
 * for MathML and draw roots and fractions badly; this looks the same everywhere, and breaks
 * before = and + where a line is too short. Safe to insert: all text is escaped.
 */
export function math(src: string, symTex?: (n: string) => string | undefined, opts?: MathOptions): string {
  const inter = !!opts?.interactive;
  const wrapRuns = inter && !!opts?.numbers?.size;
  const row = (c: readonly Tex[], top: boolean, inTerm: boolean, afterExpr = false): string => {
    if (top && !wrapRuns) {
      // A line breaks between two equations before it breaks inside one
      const all = statements(c);
      if (all.length > 1) return all.map((x) => `<span data-t="part">${row(x, true, inTerm)}</span>`).join("<wbr>");
    }
    const tall = c.map(() => false);
    const open: number[] = [];
    c.forEach((x, i) => {
      if (x.t === "o" && /^[([]$/.test(x.v)) open.push(i);
      const y = x.t === "script" ? x.a : x;
      if (y.t === "o" && /^[)\]]$/.test(y.v)) {
        const from = open.pop() ?? i;
        if (c.slice(from, i).some((q) => q.t === "frac" || (q.t === "script" && q.a.t === "o" && "∫∬∮∑∏".includes(q.a.v)))) tall[from] = tall[i] = true;
      }
    });
    const parts = c.map((x, i) => {
      if (tall[i]) return { term: false, html: go(x, false, true, inTerm) };
      if (x.t === "term") {
        const before = c[i - 1];
        const after = !!before && (before.t !== "o" || /^[)\]|]$/.test(before.v)) && before.t !== "gap";
        const lead = after && leadingOp(x.a);
        return { term: true, html: `${top && lead ? "<wbr>" : ""}${termHtml(x, top, lead)}` };
      }
      if (x.t !== "o") return { term: false, html: go(x, top, false, inTerm) };
      const kind = i === 0 && afterExpr && BINARY.test(x.v) ? "b" : joint(c, i);
      if (kind) return { term: false, html: `${top && i ? "<wbr>" : ""}<b data-o="${kind}">${esc(drawn(x.v))}</b>` };
      return { term: false, html: go(x, false, false, inTerm) };
    });
    if (!top || !wrapRuns || !parts.some((p) => p.term)) return parts.map((p) => p.html).join("");
    let out = "";
    let run = "";
    const flush = () => {
      if (!run) return;
      out += `<span data-slot="stem-math-run">${run}</span>`;
      run = "";
    };
    for (const p of parts) {
      if (p.term) {
        flush();
        out += p.html;
      } else run += p.html;
    }
    flush();
    return out;
  };
  const termHtml = (x: Tex & { t: "term" }, top: boolean, afterExpr: boolean): string => {
    const inner = x.a.t === "row" ? row(x.a.c, false, true, afterExpr) : afterExpr && x.a.t === "o" && BINARY.test(x.a.v) ? `<b data-o="b">${esc(drawn(x.a.v))}</b>` : go(x.a, false, false, true);
    if (!inter) return `<span data-stem-term="${esc(x.id)}">${inner}</span>`;
    const label = opts?.labelOf?.("term", x.id) ?? texText(src, symTex);
    const num = opts?.numbers?.get(x.id);
    const numHtml = num
      ? `<span data-slot="stem-term-num" style="--term-w:${num.ch}ch" aria-hidden="true"><span data-slot="stem-term-val"></span><span data-slot="stem-term-bar"><i data-slot="stem-term-fill"></i></span></span>`
      : "";
    return `<span data-stem-term="${esc(x.id)}"${num ? ' data-has-val=""' : ""} role="button" tabindex="0" aria-label="${esc(label)}"><span data-slot="stem-term-tex" aria-hidden="true">${inner}</span>${numHtml}</span>`;
  };
  const go = (x: Tex, top = false, tall = false, inTerm = false): string => {
    switch (x.t) {
      case "i": return `<i>${esc(x.v)}</i>`;
      case "n": return esc(x.v);
      case "o": return `<b${"∫∬∮∑∏".includes(x.v) ? ' data-o="big"' : tall ? ' data-o="tall"' : ""}>${esc(x.v)}</b>`;
      case "w": return NAMED.has(x.v) ? `${x.v}<u style="width:.17em"></u>` : `<span>${esc(x.v)}</span>`;
      case "gap": return `<u style="width:${x.w}em"></u>`;
      case "row": return row(x.c, top, inTerm);
      case "frac": return `<span data-t="frac"><span>${go(x.a, false, false, inTerm)}</span><span>${go(x.b, false, false, inTerm)}</span></span>`;
      case "root": return `<span data-t="root"><svg viewBox="0 0 10 20" preserveAspectRatio="none"><path d="M.4 12.4 2.6 11 5.4 19 9.6.5" vector-effect="non-scaling-stroke"/></svg><span>${go(x.a, false, false, inTerm)}</span></span>`;
      case "over": return `<span data-t="over" data-v="${{ "→": "vec", "¯": "bar" }[x.v] ?? "dot"}">${go(x.a, false, false, inTerm)}<s>${{ "˙": ".", "¨": "..", "^": "ˆ", "¯": "", "~": "˜" }[x.v] ?? esc(x.v)}</s></span>`;
      case "sym": {
        const inner = go(x.a, false, false, inTerm);
        if (!inter) return `<span data-stem-ref="${esc(x.name)}">${inner}</span>`;
        if (inTerm) return inner;
        const label = opts?.labelOf?.("sym", x.name) ?? x.name;
        return `<span data-stem-ref="${esc(x.name)}" role="button" tabindex="0" aria-label="${esc(label)}"><span aria-hidden="true">${inner}</span></span>`;
      }
      case "term": return termHtml(x, top, false);
      case "script": {
        const [s, p] = [x.sub && go(x.sub, false, false, inTerm), x.sup && go(x.sup, false, false, inTerm)];
        const over = x.a.t === "o" && "∑∏".includes(x.a.v);
        if (over) return `<span data-t="sum"><span>${p ?? ""}</span>${go(x.a, false, false, inTerm)}<span>${s ?? ""}</span></span>`;
        return go(x.a, false, tall, inTerm) + (s && p ? `<span data-t="both"><span>${p}</span><span>${s}</span></span>` : s ? `<sub>${s}</sub>` : `<sup>${p}</sup>`);
      }
    }
  };
  const tree = parseTex(src, symTex);
  if (inter) return `<span data-slot="stem-math" role="group" aria-label="${esc(texText(src, symTex))}">${go(tree, true)}</span>`;
  const said = texText(src, symTex);
  const html = go(tree, true);
  // A short formula in a text stays in one line
  return `<span data-slot="stem-math" role="math" aria-label="${esc(said)}"><span aria-hidden="true">${said.length <= 18 ? html.replaceAll("<wbr>", "") : html}</span></span>`;
}
/** Maths as characters, for names, search and plain pictures. */
export function texText(src: string, symTex?: (n: string) => string | undefined): string {
  const SUP = new Map([..."0123456789+-n"].map((c, i) => [c, [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ"][i]]));
  const SUB = new Map([..."0123456789aehijklmnoprstuvx"].map((c, i) => [c, [..."₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ"][i]]));
  const small = (s: string, m: Map<string, string>, mark: string) => ([...s].every((c) => m.has(c.replace("−", "-"))) ? [...s].map((c) => m.get(c.replace("−", "-"))).join("") : mark + (s.length > 1 ? `(${s})` : s));
  const go = (x: Tex): string => {
    switch (x.t) {
      case "i": case "n": return x.v;
      case "o": return /^[=<>≈≤≥≠+±→⇒∝≡]$/.test(x.v) || ROOMY.includes(x.v) ? ` ${drawn(x.v)} ` : x.v;
      case "w": return NAMED.has(x.v) ? `${x.v} ` : x.v;
      case "gap": return x.w > 0.2 ? " " : "";
      case "row": return x.c.map(go).join("");
      case "frac": return `${wrap(x.a)}/${wrap(x.b)}`;
      case "root": return `√${wrap(x.a)}`;
      case "over": return go(x.a) + ({ "˙": "\u0307", "¨": "\u0308", "→": "\u20d7", "^": "\u0302", "¯": "\u0304", "~": "\u0303" }[x.v] ?? "");
      case "sym": return go(x.a);
      case "term": return go(x.a);
      case "script": return go(x.a) + (x.sub ? small(go(x.sub), SUB, "_") : "") + (x.sup ? small(go(x.sup), SUP, "^") : "");
    }
  };
  const wrap = (x: Tex) => (x.t === "row" && x.c.length > 1 ? `(${go(x)})` : go(x));
  return go(parseTex(src, symTex)).replace(/\s+/g, " ").trim();
}

/**
 * Approximate width (in average characters) and height (in lines) of a rich text,
 * accounting for stacked TeX fractions, roots, and scripts.
 */
export function labelExtent(ps: readonly Part[], e: Env, locale = "en"): { chars: number; rows: number } {
  const texExtent = (x: Tex): { chars: number; rows: number } => {
    switch (x.t) {
      case "i": case "n": case "w": return { chars: x.v.length, rows: 1 };
      case "o": return { chars: (/^[=<>≈≤≥≠+±→⇒∝≡]$/.test(x.v) || ROOMY.includes(x.v)) ? 2.6 : x.v.length, rows: 1 };
      case "gap": return { chars: x.w * 1.4, rows: 1 };
      case "row": {
        let chars = 0, rows = 1;
        for (const c of x.c) {
          const q = texExtent(c);
          chars += q.chars;
          if (q.rows > rows) rows = q.rows;
        }
        return { chars, rows };
      }
      case "frac": {
        const a = texExtent(x.a), b = texExtent(x.b);
        return { chars: Math.max(a.chars, b.chars) * 0.85 + 0.5, rows: Math.max(1.85, (a.rows + b.rows) * 0.88 + 0.25) };
      }
      case "root": {
        const a = texExtent(x.a);
        return { chars: a.chars + 1.1, rows: a.rows + 0.15 };
      }
      case "over": {
        const a = texExtent(x.a);
        return { chars: a.chars, rows: a.rows + 0.2 };
      }
      case "sym": case "term": return texExtent(x.a);
      case "script": {
        const a = texExtent(x.a);
        const sub = x.sub ? texExtent(x.sub) : null;
        const sup = x.sup ? texExtent(x.sup) : null;
        return { chars: a.chars + Math.max(sub?.chars ?? 0, sup?.chars ?? 0) * 0.72, rows: Math.max(a.rows, sub || sup ? 1.25 : 1) };
      }
    }
  };
  let chars = 0, rows = 1;
  for (const p of ps) {
    if (p.t === "tex") {
      const q = texExtent(parseTex(texNow(p, e, locale)));
      chars += q.chars * 1.05;
      if (q.rows > rows) rows = q.rows;
    } else {
      chars += partText(p, e, locale).length;
    }
  }
  return { chars, rows };
}

/**
 * How thick the casing of words in the scene is, in pixels: a rim in the colour of the paper, so that no
 * line strikes them through. The numbers of an axis have nearly all of it. In small print it gets thin
 * faster than the letters: as thick as their strokes, it looks like a second word.
 */
export const casingOf = (size = 1): number => (size >= 0.8 ? 4 : 4 * size ** 3);
