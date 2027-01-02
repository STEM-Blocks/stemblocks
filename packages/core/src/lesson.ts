// What a document still lacks as a lesson. A model that is right, with sliders, leaves a student alone: nobody says where
// to look, asks for a guess or says why. The checker does not ask for this, because a figure in a page may stand without a
// story. The tools for assistants do, since they write for a reader who has nothing else.
import { liveIn, mathSpans, parseTex, rawPick, type Tex } from "./text.ts";
import type { Beat, Param, StemDoc, Text } from "./types.ts";

const pickEn = (t: Text | undefined): string => rawPick(t, "en");
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const GREEK_MAP = new Map<string, string>([
  ["α", "alpha"], ["β", "beta"], ["γ", "gamma"], ["δ", "delta"], ["ε", "epsilon"], ["ζ", "zeta"],
  ["η", "eta"], ["θ", "theta"], ["ι", "iota"], ["κ", "kappa"], ["λ", "lambda"], ["μ", "mu"],
  ["ν", "nu"], ["ξ", "xi"], ["π", "pi"], ["ρ", "rho"], ["σ", "sigma"], ["τ", "tau"], ["υ", "upsilon"],
  ["φ", "phi"], ["χ", "chi"], ["ψ", "psi"], ["ω", "omega"], ["Γ", "Gamma"], ["Δ", "Delta"],
  ["Θ", "Theta"], ["Λ", "Lambda"], ["Ξ", "Xi"], ["Π", "Pi"], ["Σ", "Sigma"], ["Φ", "Phi"],
  ["Ψ", "Psi"], ["Ω", "Omega"],
]);

/** Symbols that need no explanation (axes, time, standard maths constants/operators). */
const IGNORE_SYM = new Set(["x", "y", "z", "t", "e", "i", "d", "π", "∞", "∂", "∇", "°", "Δ"]);

/** Collects symbol names from a TeX expression, skipping bound indices, differentials, and function calls. */
function texSyms(src: string, rhsOnly = false): string[] {
  const clean = liveIn(src, () => "0");
  const part = rhsOnly && clean.includes("=") ? clean.slice(clean.indexOf("=") + 1) : clean;
  const tree = parseTex(part);
  const out: string[] = [];
  const flat = (n: Tex | undefined): string => {
    if (!n) return "";
    if (n.t === "i" || n.t === "n" || n.t === "w") return n.v;
    if (n.t === "row") return n.c.map(flat).join("");
    if (n.t === "script") return flat(n.a) + (n.sub ? `_${flat(n.sub)}` : "");
    return "";
  };
  const walk = (n: Tex | undefined, bound: Set<string>): void => {
    if (!n || n.t === "sym") return;
    if (n.t === "term" || n.t === "over" || n.t === "root") return walk(n.a, bound);
    if (n.t === "frac") { walk(n.a, bound); walk(n.b, bound); return; }
    if (n.t === "script") {
      if (n.a.t === "o" && "∑∏∫∬∮".includes(n.a.v)) {
        const m = /^([A-Za-z])=/.exec(flat(n.sub));
        if (m) bound.add(m[1]);
        walk(n.sup, bound);
        return;
      }
      const base = flat(n.a);
      const sub = n.sub ? flat(n.sub) : "";
      const supStr = n.sup ? flat(n.sup) : "";
      if (base && sub && /^[A-Za-zα-ωΑ-Ω]$/.test(base) && /^[A-Za-z0-9]+$/.test(sub)) {
        if (!bound.has(base) && !(/^[xyzt]$/.test(base) && /^[ijkmn0-9]$/.test(sub))) out.push(`${base}_${sub}`);
        if (n.sup && supStr !== "T") walk(n.sup, bound);
        return;
      }
      walk(n.a, bound);
      if (n.sub) walk(n.sub, bound);
      if (n.sup && supStr !== "T") walk(n.sup, bound);
      return;
    }
    if (n.t === "row") {
      for (let k = 0; k < n.c.length; k++) {
        const cur = n.c[k];
        const next = n.c[k + 1];
        if (cur.t === "i" && cur.v === "d" && next?.t === "i") { k++; continue; }
        if (cur.t === "i" && cur.v === "Δ" && next) { k++; continue; }
        if (cur.t === "i" && next?.t === "o" && next.v === "(") continue;
        walk(cur, bound);
      }
      return;
    }
    if (n.t === "i" && !bound.has(n.v) && !IGNORE_SYM.has(n.v)) out.push(n.v);
  };
  walk(tree, new Set());
  return out;
}

/** Symbols visible to the reader in controls, readouts, plots, scene labels, legend, or story show. */
function visibleSymbols(doc: StemDoc): Set<string> {
  const seen = new Set<string>();
  const addTex = (tex: string | undefined) => {
    if (!tex) return;
    for (const s of texSyms(tex)) {
      seen.add(s);
      seen.add(s.replace("_", ""));
    }
  };
  const addEntry = (k: string, obj: unknown) => {
    if (k) {
      seen.add(k);
      if (/^[A-Za-z][A-Za-z0-9]$/.test(k)) seen.add(`${k[0]}_${k[1]}`);
      for (const [u, name] of GREEK_MAP) if (k === name) seen.add(u);
    }
    if (obj && typeof obj === "object") {
      const o = obj as { tex?: string; label?: Text };
      if (o.tex) addTex(o.tex);
      if (o.label) for (const sp of mathSpans(pickEn(o.label))) if (sp.t === "tex") addTex(sp.s);
    }
  };
  for (const [k, p] of Object.entries(doc.params ?? {})) addEntry(k, p);
  for (const r of doc.readouts ?? []) {
    if (typeof r === "string") addEntry(r, doc.vars?.[r] ?? doc.states?.[r]);
    else if (r && typeof r === "object") {
      if (typeof r.expr === "string" && /^\w+$/.test(r.expr)) addEntry(r.expr, doc.vars?.[r.expr] ?? doc.states?.[r.expr]);
      addEntry("", r);
    }
  }
  for (const p of Object.values(doc.plots ?? {})) {
    if (p.over) for (const k of Object.keys(p.over)) seen.add(k);
    if (typeof p.x === "string" && /^\w+$/.test(p.x)) addEntry(p.x, doc.vars?.[p.x] ?? doc.states?.[p.x]);
    for (const y of p.y ?? []) {
      const expr = typeof y === "string" ? y : y?.expr;
      if (typeof expr === "string" && /^\w+$/.test(expr)) addEntry(expr, doc.vars?.[expr] ?? doc.states?.[expr]);
      if (typeof y === "object" && y?.tex) addTex(y.tex);
    }
  }
  for (const n of Object.values(doc.nodes ?? {})) {
    if (n.label) for (const sp of mathSpans(pickEn(n.label as Text))) if (sp.t === "tex") addTex(sp.s);
  }
  for (const l of doc.legend ?? []) {
    if (typeof l === "object" && l.label) for (const sp of mathSpans(pickEn(l.label))) if (sp.t === "tex") addTex(sp.s);
  }
  for (const b of doc.story ?? []) {
    for (const s of b.show ?? []) {
      if (doc.vars?.[s]) addEntry(s, doc.vars[s]);
      if (doc.states?.[s]) addEntry(s, doc.states[s]);
    }
  }
  return seen;
}

/** Whether a symbol is introduced or explained anywhere in the document's prose. */
function explainedIn(prose: string, sym: string): boolean {
  const forms = [sym];
  if (sym.includes("_")) forms.push(sym.replace("_", "_{") + "}");
  const g = GREEK_MAP.get(sym[0]);
  if (g) {
    const rest = sym.slice(1);
    forms.push(`\\${g}${rest}`);
    if (rest.startsWith("_")) forms.push(`\\${g}_{${rest.slice(1)}}`);
  }
  const alts = forms.map(escRe).join("|");
  if (new RegExp(`\\$(?:${alts})\\$`).test(prose)) return true;
  if (g && prose.includes(sym)) return true;
  if (new RegExp(`(?<![A-Za-z_])(?:${alts})\\s*=`).test(prose)) return true;
  return false;
}

/** Beats whose `say` mentions "pale" but describes the `set` case instead of the `pin` case. */
function paleGaps(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  const defaults = Object.fromEntries(Object.entries(doc.params ?? {}).map(([k, p]) => [k, p.value]));
  let cur: Record<string, number> = { ...defaults };
  for (const [i, b] of story.entries()) {
    if (b.set) for (const [k, v] of Object.entries(b.set)) if (typeof v === "number") cur[k] = v;
    if (!b.pin) continue;
    const say = pickEn(b.say);
    if (!/\bpale\b/i.test(say)) continue;
    const label = pickEn(b.pin.label).trim();
    const sents = say.split(/(?<=[.!?])\s+/).filter((s) => /\bpale\b/i.test(s));
    let hit = false;
    for (const s of sents) {
      const mWith = /^with\s+/i.exec(label);
      const mNo = /^(?:no|without)\s+/i.exec(label);
      if (mWith) {
        const noun = label.slice(mWith[0].length).trim().replace(/^(?:the|a|an)\s+/i, "");
        if (noun.length >= 3 && new RegExp(`\\b(?:no|without)\\s+(?:the\\s+|a\\s+|an\\s+)?${escRe(noun)}\\b`, "i").test(s)) {
          out.push(`Beat "${b.id}" (${i + 1}) says the pale case has no ${noun}, but \`pin\` is labelled "${label}". Describe the \`pin\` setting as pale and the \`set\` setting as the bright/active one`);
          hit = true;
          break;
        }
      } else if (mNo) {
        const noun = label.slice(mNo[0].length).trim().replace(/^(?:the|a|an)\s+/i, "");
        if (noun.length >= 3 && new RegExp(`\\bwith\\s+(?:the\\s+|a\\s+|an\\s+)?${escRe(noun)}\\b`, "i").test(s) && !/\b(?:no|without)\b/i.test(s)) {
          out.push(`Beat "${b.id}" (${i + 1}) says the pale case is with ${noun}, but \`pin\` is labelled "${label}". Describe the \`pin\` setting as pale and the \`set\` setting as the bright/active one`);
          hit = true;
          break;
        }
      }
      const clause = s.split(/[,;]/).find((c) => /\bpale\b/i.test(c)) ?? s;
      for (const [k, pv] of Object.entries(b.pin.set ?? {})) {
        const cv = cur[k];
        if (typeof pv !== "number" || typeof cv !== "number" || pv === cv) continue;
        const ps = String(pv), cs = String(cv);
        if (new RegExp(`\\b${escRe(cs)}\\b`).test(clause) && !new RegExp(`\\b${escRe(ps)}\\b`).test(clause)) {
          out.push(`Beat "${b.id}" (${i + 1}) says the pale case has ${k} = ${cs}, which is \`set\`, while \`pin\` has ${k} = ${ps}. Swap the wording so "pale" names the \`pin\` case`);
          hit = true;
          break;
        }
      }
      if (hit) break;
    }
  }
}

/** Beat says "watch" / "see how ... moves" while standing still (`at` equals `until`). */
const WATCH_MOTION = /\bwatch\b|\bsee how\b[^.!?]*\b(?:move|swing|turn|travel|slide|fall|rise|grow|shrink|flow|run|spin|bounce|roll|fly|oscillate|vibrate|spread|cool|warm|drain|fill)s?\b/i;
function stillWatchGaps(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  if (!doc.time) return;
  for (const [i, b] of story.entries()) {
    const still = (b.at !== undefined && b.until !== undefined && b.at === b.until) || b.play === false;
    if (!still) continue;
    const say = pickEn(b.say);
    if (!WATCH_MOTION.test(say)) continue;
    // "Move x to see how..." with a slider shown is asking the reader to drag, not watch time run
    if (!/\bwatch\b/i.test(say) && b.show?.some((k) => doc.params?.[k] && !doc.params[k].hidden)) continue;
    out.push(`Beat "${b.id}" (${i + 1}) asks the reader to watch motion, but stands still (\`at\` equals \`until\`). Give \`until\` a later time so it plays, or describe the still frame`);
  }
}

const PARAM_STOP = new Set(["from", "with", "that", "this", "start", "initial", "total", "value", "number", "size", "between", "above", "below", "along", "about", "part", "rate", "ratio", "length", "height", "width", "depth", "distance"]);
function paramMentioned(k: string, p: Param, v: number, text: string, textLow: string): boolean {
  if (new RegExp(`\\{${escRe(k)}(?:[:|}]|\\b)`).test(text) || text.includes(`](${k})`)) return true;
  if (v !== 0 && v !== 1) {
    const valStr = String(+v.toPrecision(4));
    if (new RegExp(`(?<!\\d)${escRe(valStr)}(?!\\d)`).test(text)) return true;
  }
  if (p.tex) {
    const hit = p.tex.length > 1 ? text.includes(p.tex) : new RegExp(`\\$[^$]*\\b${escRe(p.tex)}\\b[^$]*\\$`).test(text);
    if (hit) return true;
  }
  if (k.length >= 2 && new RegExp(`\\b${escRe(k)}\\b`).test(text)) return true;
  const label = pickEn(p.label).toLowerCase();
  const labelWords = label.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !PARAM_STOP.has(w));
  const check = labelWords.length ? labelWords : label.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  if (check.some((w) => textLow.includes(w.slice(0, Math.min(w.length, 5))))) return true;
  const opt = p.options?.find((o) => o.value === v);
  if (opt && pickEn(opt.label).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3).some((w) => textLow.includes(w))) return true;
  return false;
}

/**
 * Beat changes three or more settings, and its words do not name them all. The page itself writes what a beat changes, which is
 * enough for one or two.
 */
function silentParamGaps(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  const params = doc.params ?? {};
  const defaults = Object.fromEntries(Object.entries(params).map(([k, p]) => [k, p.value]));
  let cur: Record<string, number> = { ...defaults };
  let prevWasPin = false;
  for (const [i, b] of story.entries()) {
    const prev = { ...cur };
    if (b.set) for (const [k, v] of Object.entries(b.set)) if (typeof v === "number") cur[k] = v;
    if (i > 0 && b.set) {
      const text = [
        pickEn(b.title), pickEn(b.say), pickEn(b.ask?.question),
        ...(b.ask?.options ?? []).map((o) => `${pickEn(o.text)} ${pickEn(o.reply)}`),
      ].join(" ");
      const textLow = text.toLowerCase();
      const silent: string[] = [];
      for (const [k, v] of Object.entries(b.set)) {
        const p = params[k];
        if (!p || p.hidden || typeof v !== "number" || prev[k] === v) continue;
        // Restoring the default after a comparison, with a pin, or on the last beat is a reset
        if (v === defaults[k] && (prevWasPin || !!b.pin || i === story.length - 1)) continue;
        if (b.show?.includes(k)) continue;
        if (!paramMentioned(k, p, v, text, textLow)) silent.push(k);
      }
      const many = Object.entries(b.set).filter(([k, v]) => params[k] && !params[k].hidden && prev[k] !== v).length > 2;
      if (silent.length && many) {
        out.push(`Beat "${b.id}" (${i + 1}) changes ${silent.map((k) => `\`${k}\``).join(", ")} without naming it in its words. Say what changed, or leave it at its previous value`);
      }
    }
    prevWasPin = !!b.pin;
  }
}

/** Words in `about` that give away a short `right` option of an `ask`. */
const OUTCOME = new Set([
  "short", "far", "big", "small", "large", "high", "low", "fast", "slow", "zero", "more", "less",
  "long", "heavy", "light", "warm", "cool", "strong", "weak", "early", "late", "close", "wide",
  "narrow", "steep", "flat", "same", "equal", "double", "half", "rise", "fall", "drop", "grow",
  "shrink", "stop", "sink", "float", "left", "right", "up", "down", "clockwise", "inward", "outward",
  "straight", "circle", "increase", "decrease", "constant", "unchanged", "vanish", "disappear",
  "stay", "remain", "higher", "lower", "faster", "slower", "larger", "smaller", "longer", "shorter",
  "farther", "further", "bigger", "heavier", "lighter", "stronger", "weaker", "earlier", "later",
  "closer", "wider", "narrower", "steeper", "flatter", "greater", "fewer", "lesser",
]);
const stemWord = (w: string) => w.replace(/(?:ing|ed|es|er|est|ly|s)$/, "");
const OUTCOME_STEMS = new Set([...OUTCOME].flatMap((w) => [w, stemWord(w)]));
/** Replace `$...$`, `{...}`, and optionally `](...)` spans in a single linear pass. */
function stripSpans(s: string, rep: string, links = false): string {
  let out = "", noDollar = false, noBrace = false, noParen = false;
  for (let i = 0; i < s.length; ) {
    const ch = s[i];
    if (ch === "$" && !noDollar) {
      const end = s.indexOf("$", i + 1);
      if (end >= 0) { out += rep; i = end + 1; continue; }
      noDollar = true;
    } else if (ch === "{" && !noBrace) {
      const end = s.indexOf("}", i + 1);
      if (end >= 0) { out += rep; i = end + 1; continue; }
      noBrace = true;
    } else if (links && ch === "]" && s[i + 1] === "(" && !noParen) {
      const end = s.indexOf(")", i + 2);
      if (end >= 0) { out += rep; i = end + 1; continue; }
      noParen = true;
    }
    out += ch;
    i++;
  }
  return out;
}
const plainWords = (s: string) => [...new Set(stripSpans(s.toLowerCase(), " ").split(/[^a-z]+/).filter((w) => w.length >= 3))];

function aboutSpoilerGaps(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  const about = pickEn(doc.about);
  if (!about) return;
  const aboutStems = new Set(plainWords(about).map(stemWord));
  for (const [i, b] of story.entries()) {
    const opts = b.ask?.options;
    if (!opts?.length) continue;
    const right = opts.find((o) => o.right);
    const wrongs = opts.filter((o) => !o.right);
    if (!right || !wrongs.length) continue;
    const rText = pickEn(right.text);
    if (rText.split(/\s+/).length > 5) continue;
    const rStems = plainWords(rText).map(stemWord);
    const wStems = new Set(wrongs.flatMap((o) => plainWords(pickEn(o.text)).map(stemWord)));
    const rOnly = rStems.filter((w) => !wStems.has(w) && OUTCOME_STEMS.has(w));
    const wOnly = [...wStems].filter((w) => !rStems.includes(w) && OUTCOME_STEMS.has(w));
    if (!rOnly.length || !wOnly.length) continue;
    const hitR = rOnly.filter((w) => aboutStems.has(w));
    const hitW = wOnly.filter((w) => aboutStems.has(w));
    if (hitR.length && !hitW.length) {
      out.push(`\`about\` gives away the right option "${rText}" of beat "${b.id}" (${i + 1}). Describe the setup in \`about\` without stating the answer before the question`);
    }
  }
}

/** Last beat asks the reader to try or find a setting, but shows no slider in `show`. `repairs` adds those that it names. */
const TASK_IMPERATIVE = /(?:^|[.!?]\s+)(?:(?:now|then|next)\s+)?(?:find|try|set|drag|move|change|raise|lower|turn|adjust|slide|pick|choose|pull|push|switch|increase|decrease|double|halve)\b/i;
export function unshownControls(doc: StemDoc): string[] {
  const story = doc.story ?? [];
  const open = Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden);
  if (!open.length || !story.length) return [];
  const last = story.at(-1)!;
  const say = pickEn(last.say);
  if (!TASK_IMPERATIVE.test(say)) return [];
  const show = new Set(last.show ?? []);
  if (open.some(([k]) => show.has(k))) return [];
  const sayLow = say.toLowerCase();
  const named = open.filter(([k, p]) => paramMentioned(k, p, NaN, say, sayLow)).map(([k]) => k);
  return named.length ? named : open.map(([k]) => k);
}
function lastBeatSliderGap(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  const lacks = unshownControls(doc);
  if (lacks.length) out.push(`The last beat "${story.at(-1)!.id}" asks the reader to try something, but \`show\` has no control. Add ${lacks.map((k) => `"${k}"`).join(", ")} to its \`show\` list`);
}

/** Unexplained symbols in story beat maths (on the RHS of a formula, neither visible nor explained in prose). */
function unexplainedSymbolGaps(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  const visible = visibleSymbols(doc);
  const prose = [
    pickEn(doc.about),
    ...story.flatMap((b) => [pickEn(b.title), pickEn(b.say), pickEn(b.ask?.question), ...(b.ask?.options ?? []).flatMap((o) => [pickEn(o.text), pickEn(o.reply)])]),
    ...Object.values(doc.equations ?? {}).map((e) => pickEn(e.about)),
  ].join("\n");
  const missing = new Set<string>();
  for (const b of story) {
    for (const sp of mathSpans(pickEn(b.say))) {
      if (sp.t !== "tex" || !/[=<>≈+\-*/^\\]/.test(sp.s)) continue;
      for (const s of texSyms(sp.s, true)) {
        // r_x is the part along x of an r that the reader knows
        if ([s, s.replace(/_[xyz]$/, "")].some((q) => visible.has(q) || visible.has(q.replace("_", "")) || explainedIn(prose, q))) continue;
        missing.add(s);
      }
    }
  }
  if (missing.size) {
    const list = [...missing].slice(0, 4).join(", ");
    out.push(`Formula in the story uses ${list}, which is not a shown quantity and is explained nowhere. Name what each symbol stands for in words or show it`);
  }
}

/** Document names two numbered modes ("mode 1" and "mode 2") without `cases` to jump to each. */
function modeCasesGap(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  if (doc.cases && Object.keys(doc.cases).length) return;
  const text = [
    pickEn(doc.title), pickEn(doc.about),
    ...story.map((b) => `${pickEn(b.title)} ${pickEn(b.say)}`),
    ...Object.values(doc.plots ?? {}).flatMap((p) => (p.y ?? []).map((y) => (typeof y === "object" ? pickEn(y.label) : ""))),
  ].join(" ");
  if (/\b(?:mode\s*1|first mode)\b/i.test(text) && /\b(?:mode\s*2|second mode)\b/i.test(text)) {
    out.push('The document names two modes ("mode 1" and "mode 2") but has no `cases`. Add `cases` so the reader can jump straight to each pure mode');
  }
}

const LITTLE = new Set(["about", "after", "again", "also", "because", "been", "before", "both", "does", "each", "every", "from", "have", "into", "itself", "just", "makes", "more", "most", "much", "only", "other", "over", "same", "some", "such", "than", "that", "their", "them", "then", "there", "therefore", "they", "this", "through", "very", "what", "when", "where", "which", "while", "will", "with", "would", "your"]);
/** What a text is about: the beginnings of its longer words, its numbers, and its names and symbols. */
function topics(s: string): Set<string> {
  const out = new Set<string>();
  const name = (x: string) => void out.add(x).add(x.replace("_", ""));
  for (const sp of mathSpans(s)) if (sp.t === "tex") texSyms(sp.s).forEach(name);
  for (const m of s.matchAll(/(?:\{|\]\(|\\sym\{)([A-Za-z_][\w-]*)/g)) name(m[1]);
  const words = stripSpans(s, " ", true).toLowerCase().split(/[^\p{L}\p{N}]+/u);
  for (const w of words) {
    if (/^\d+$/.test(w)) out.add(w);
    else if (w.length >= 4 && !LITTLE.has(w)) out.add(stemWord(w).slice(0, 4));
  }
  return out;
}
const wordCount = (s: string) => stripSpans(s, " x ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** All that a beat says and points at: its words, and what the document says about each name that it shows, sets or has in its focus. */
function seenIn(doc: StemDoc, b: Beat): Set<string> {
  const said = [b.title, b.say, b.ask?.question, ...(b.ask?.options ?? []).flatMap((o) => [o.text, o.reply]), ...(b.ask?.replies ?? []).map((r) => r.text), b.pin?.label].map(pickEn);
  const out = new Set(said.flatMap((s) => [...topics(s)]));
  const names = [...(b.show ?? []), ...(b.focus ?? []), ...Object.keys(b.set ?? {}), ...(b.view?.at ? [b.view.at] : []), ...(b.look ? b.look.split(".") : []), ...out];
  const add = (v: unknown): void => {
    if (v && typeof v === "object") return Object.values(v).forEach(add);
    if (typeof v !== "string") return;
    for (const x of [...topics(v), ...topics(`$${v}$`), ...(v.match(/[A-Za-z_]\w*/g) ?? [])]) out.add(x);
  };
  for (const n of names) {
    out.add(n);
    for (const group of [doc.params, doc.vars, doc.states, doc.plots, doc.equations, doc.nodes]) if (group && Object.hasOwn(group, n)) add((group as Record<string, unknown>)[n]);
  }
  return out;
}

/** What the reader takes along: each conclusion has a reason, and a beat in which it is seen. */
function learnGaps(doc: StemDoc, story: readonly Beat[], out: string[]): void {
  const learn = doc.learn ?? [];
  if (!learn.length) {
    out.push('There is no `learn`, so the story ends without a conclusion. Write two to five entries { "idea", "because", "beat" }: what the reader can say afterwards, how the cause leads to it, and the beat that shows it');
    return;
  }
  for (const [i, l] of learn.entries()) {
    const at = `\`learn\` ${i + 1}`;
    const idea = pickEn(l.idea), because = pickEn(l.because);
    const about = topics(idea);
    const beat = story.find((b) => b.id === l.beat);
    if (!beat) out.push(`${at} names the beat "${l.beat}", which does not exist. Name the beat that shows "${idea}" (${story.map((b) => b.id).join(", ")}), or write one`);
    else if (about.size) {
      const seen = seenIn(doc, beat);
      if (![...about].some((x) => seen.has(x))) out.push(`${at} says "${idea}", but beat "${l.beat}" neither says nor shows any of it. Put it there with \`say\`, \`show\` or \`focus\`, or name the beat that has it`);
    }
    const why = topics(because);
    if (wordCount(because) < 6) out.push(`The reason in ${at} ("${because}") only names a cause. Say how it works: what acts on what, and why that gives the result`);
    else if (why.size && [...why].every((w) => about.has(w))) out.push(`The reason in ${at} only repeats its idea. Say what causes it, and how`);
  }
  const sure = learn.filter((l) => l.holds !== undefined).length;
  if (sure < Math.min(2, learn.length)) out.push(`${sure ? "Only one entry" : "No entry"} of \`learn\` has \`holds\`, so nothing tests that the picture shows the idea. Give ${sure ? "one more" : "two of them"} a comparison that must be true at the end of the beat, such as "holds": "speed(0) < 0.01*vmax" for "it stands still at the wall". Take it from the task or from common knowledge, and do not repeat a formula of the model`);
}

/** Gaps in the lesson, each with what to write. Empty when the story leads from a first look to a rule. */
export function lessonGaps(doc: StemDoc): string[] {
  const nodes = Object.keys(doc.nodes ?? {});
  if (!nodes.length) return [];
  const story = doc.story ?? [], out: string[] = [];
  const open = Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden);
  if (!story.length) return ['There is no "story", so nothing leads the reader. Write five beats as the skill says under "The lesson": look, predict (`ask`), why, compare (`pin`), rule'];
  if (story.length < 4) out.push(`The story has ${story.length} ${story.length === 1 ? "beat" : "beats"}. A lesson needs four to six: look, predict, why, compare, rule`);
  if (!story.some((b) => b.ask)) out.push("No beat asks for a guess. Give the beat with the decisive moment an `ask`: one question about what people get wrong, two or three options, a `reply` for each that says why");
  if (open.length && !story.some((b) => b.pin || b.ensemble)) {
    const [name, p] = open[0];
    out.push(`No beat puts two cases beside each other. Change one parameter in \`set\` and keep the other case in \`pin\`, such as "set": { "${name}": ${p.max ?? p.value} }, "pin": { "set": { "${name}": ${p.value} }, "label": "Before" }`);
  }
  const beside = (doc.plots && Object.keys(doc.plots).length) || (doc.equations && Object.keys(doc.equations).length);
  if (beside && !story.some((b) => b.show?.length)) out.push("No beat has `show`, so no chart or equation stands beside the words. Name in `show` the one that the beat is about");
  learnGaps(doc, story, out);
  paleGaps(doc, story, out);
  unexplainedSymbolGaps(doc, story, out);
  stillWatchGaps(doc, story, out);
  silentParamGaps(doc, story, out);
  aboutSpoilerGaps(doc, story, out);
  lastBeatSliderGap(doc, story, out);
  modeCasesGap(doc, story, out);
  return out;
}
