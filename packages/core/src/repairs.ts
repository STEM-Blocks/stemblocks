/**
 * What can be put right in a document without asking its author. Each repair has one clear answer, which comes as a patch, and a
 * second run finds nothing left to do. Physics, values and the meaning of the words stay. Where only the author knows
 * the answer, such as a cause that is missing, there is one short hint instead. It reads English only, as the lesson does.
 */
import { compileBlock, compiled } from "./block.ts";
import { settings } from "./check.ts";
import { parse, type Ast } from "./expr.ts";
import { arrowsOf, figures2, GOOD, toldOf } from "./lens.ts";
import { unshownControls } from "./lesson.ts";
import { dark, hex, light } from "./look.ts";
import { Sim, varOf } from "./model.ts";
import { applyPatch, type Patch } from "./patch.ts";
import { Stem } from "./stem.ts";
import { apartFrom } from "./style.ts";
import { pick } from "./text.ts";
import { parseUnit, sameDim } from "./units.ts";
import type { Beat, SceneNode, StemDoc, Text, Tone } from "./types.ts";
import { withheldReadouts } from "./withhold.ts";

export type Repairs = { /** For `applyPatch`. Empty when there is nothing to do */ patch: Patch; /** What it does, one short line each */ did: string[]; /** What only the author can mend, one short line each */ hints: string[] };
type Tree = Record<string, unknown>;
const put = (to: Tree, path: readonly string[], v: unknown): void => {
  const [k, ...rest] = path;
  if (!k || k === "__proto__" || k === "constructor" || k === "prototype") return;
  if (rest.length) {
    let next = Object.hasOwn(to, k) && typeof to[k] === "object" && to[k] !== null ? (to[k] as Tree) : undefined;
    if (!next) {
      next = {};
      Object.defineProperty(to, k, { value: next, writable: true, enumerable: true, configurable: true });
    }
    put(next, rest, v);
  } else {
    Object.defineProperty(to, k, { value: v, writable: true, enumerable: true, configurable: true });
  }
};

// ------------------------------------------------------------------ pale before it comes

const names = (n: Ast): string[] =>
  n.k === "sym" ? [n.name] : n.k === "un" || n.k === "keep" ? names(n.a) : n.k === "bin" ? [...names(n.a), ...names(n.b)] : n.k === "cond" ? [...names(n.c), ...names(n.a), ...names(n.b)] : n.k === "call" ? n.args.flatMap(names) : [];
const read = (src: unknown): Ast | undefined => {
  try {
    return parse(src as string);
  } catch {
    return undefined;
  }
};
/** Whether a formula follows the time, also through variables. */
const timed = (doc: StemDoc, n: Ast | undefined, had = new Set<string>()): boolean => !!n && names(n).some((w) => {
  if (w === "t" || doc.states?.[w]) return true;
  if (had.has(w) || doc.vars?.[w] === undefined) return false;
  had.add(w);
  return timed(doc, read(varOf(doc.vars[w]).expr), had);
});
/** The same `show` without its pale part, when it is pale first and full from a moment on. */
function unpaled(doc: StemDoc, show: unknown): string | undefined {
  const ast = typeof show === "string" && show.includes("?") ? read(show) : undefined;
  if (!ast) return undefined;
  let pale: number | undefined;
  const num = (n: Ast) => (n.k === "num" ? n.v : NaN);
  const faint = (v: number) => v > 0 && v <= 0.5;
  const walk = (n: Ast): void => {
    if (n.k !== "cond") return;
    const { c } = n;
    if (c.k === "bin") {
      const [l, r] = [timed(doc, c.a), timed(doc, c.b)];
      // "t >= 6" and "6 <= t" say the same
      const up = l && !r ? [">", ">="] : r && !l ? ["<", "<="] : [];
      const down = l && !r ? ["<", "<="] : r && !l ? [">", ">="] : [];
      if (up.includes(c.op) && num(n.a) >= 0.8 && faint(num(n.b))) pale = num(n.b);
      if (down.includes(c.op) && num(n.b) >= 0.8 && faint(num(n.a))) pale = num(n.a);
    }
    walk(n.a);
    walk(n.b);
  };
  walk(ast);
  if (pale === undefined) return undefined;
  const out = (show as string).replace(/([?:]\s*)(\d*\.\d+)/g, (all, sign: string, v: string) => (+v === pale ? `${sign}0` : all));
  return out === show ? undefined : out;
}
/** What places a body and gives it its size. Two with the same of all are one thing drawn twice. */
const SHAPE = ["type", "at", "from", "to", "r", "r0", "r1", "h", "size", "axis", "rot", "in", "repeat", "let", "over", "point", "points", "curve"];
const shape = (n: SceneNode) => JSON.stringify(SHAPE.map((k) => (n as unknown as Tree)[k] ?? null));
function unveil(doc: StemDoc, out: Repairs): void {
  if (!doc.time) return;
  const all = Object.entries(doc.nodes);
  const comes = (n: SceneNode) => typeof n.show === "string" && timed(doc, read(n.show));
  for (const [id, n] of all) {
    const show = unpaled(doc, n.show);
    if (show) {
      put(out.patch as Tree, ["nodes", id, "show"], show);
      out.did.push(`"${id}" no longer stands there pale before it comes`);
    } else if (typeof n.opacity === "number" && n.opacity <= 0.35 && !comes(n)) {
      const twin = all.find(([o, x]) => o !== id && shape(x) === shape(n) && comes(x))?.[0];
      // Something else may hold on to it
      const used = JSON.stringify({ ...doc, nodes: { ...doc.nodes, [id]: null } }).split(new RegExp(`(?<![\\w-])${id}(?![\\w-])`)).length - 1;
      if (twin && used === 1) {
        put(out.patch as Tree, ["nodes", id], null);
        out.did.push(`"${id}" is gone: a pale copy of "${twin}" that showed it before it comes`);
      }
    }
  }
}

// ------------------------------------------------------------------ names of the document in its texts

/** Short words of English that are also good names. */
const ENGLISH = new Set("a i an as at be by do go he if in is it me my no of on or so to up us we all and any are arm bar big bit box but can cut day did dot end far few fit for gap gas get had has her him his hit hot how ice its job key lag law let lid lie lot low man map may mix new net not now odd off oil old one our out own per pin pot put ray red rod row run sea see set she sum sun tap the tip too top try two use wax way wet who why yes you".split(" "));
const GREEK = /^(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|rho|sigma|tau|phi|chi|psi|omega)(\d*)$/i;
/** A name of the document as maths: rho is a letter, Cd has an index, and az is one word. */
function symbol(name: string): string {
  const g = GREEK.exec(name);
  if (g) return `\\${g[1]}${g[2] && `_${g[2]}`}`;
  const index = /^([A-Za-z])_?(\d+)$/.exec(name) ?? /^([A-Z])([a-z]{1,3})$/.exec(name) ?? /^([A-Za-z])_(\w+)$/.exec(name);
  if (index) return `${index[1]}_{${index[2]}}`;
  return name.length > 1 ? `\\text{${name.replace(/_/g, " ")}}` : name;
}
const worded = (s: string) => /\p{L}{3}/u.test(s.replace(/\$[^$]*\$|\\[A-Za-z]+/g, ""));
/** The parts of a text that are plain words: no maths, no live value, no address of a link. */
const SKIP = /\$[^$]*\$|\{[^}]*\}|\]\([^)]*\)/g;
const plainOf = (s: string) => s.replace(SKIP, (m) => " ".repeat(m.length));
/** With its power, as in H^2. */
function swap(s: string, spot: RegExp, tex: string, long: number): string {
  const bare = plainOf(s);
  let out = "", last = 0;
  for (const m of bare.matchAll(spot)) {
    out += `${s.slice(last, m.index)}$${tex}${m[0].slice(long)}$`;
    last = m.index + m[0].length;
  }
  return out + s.slice(last);
}
type Spoken = { text: string; set: (v: string) => void };
/** All texts that were written in one language, each with the way to put another one in its place. */
function texts(doc: StemDoc): Spoken[] {
  const out: Spoken[] = [];
  const of = (holder: Tree, key: string) => {
    const v = holder[key];
    if (typeof v === "string") out.push({ get text() { return holder[key] as string; }, set: (x) => void (holder[key] = x) });
  };
  of(doc as unknown as Tree, "about");
  for (const b of doc.story ?? []) {
    for (const k of ["title", "say"]) of(b as unknown as Tree, k);
    if (b.ask) of(b.ask as unknown as Tree, "question");
    for (const o of b.ask?.options ?? []) for (const k of ["text", "reply"]) of(o as unknown as Tree, k);
  }
  for (const l of doc.learn ?? []) for (const k of ["idea", "because"]) of(l as unknown as Tree, k);
  return out;
}
/**
 * "Move rho" while the slider says "Density of the air": the control gets the symbol that the text uses, and the text writes it
 * as one. A name is known already when a label shows it, or when a text says it right behind a word of its label ("speed U").
 */
function nameless(doc: StemDoc, out: Repairs): void {
  const next = structuredClone(doc);
  const all = texts(next);
  const shown = [
    ...Object.values(doc.params ?? {}).flatMap((p) => [p.label, ...(p.options ?? []).map((o) => o.label)]),
    ...(doc.readouts ?? []).flatMap((r) => (typeof r === "object" ? [r.label] : [])),
    ...Object.values(doc.plots ?? {}).flatMap((p) => [p.title, p.xLabel, p.yLabel, ...p.y.map((y) => (typeof y === "object" ? y.label : undefined))]),
    ...Object.values(doc.nodes).flatMap((n) => [n.label, n.text]),
  ].map((x) => (x === undefined ? "" : plainOf(pick(x as Text)))).join(" ").replace(/\\[A-Za-z]+/g, " ");
  // "5 V" is a voltage where the document has volts, and "1.5 U" is a product
  const units = new Set((JSON.stringify(doc).match(/"unit":"[^"]*"/g) ?? []).flatMap((u) => u.slice(8, -1).split(/[^A-Za-z]+/)));
  const told: string[] = [];
  const open: string[] = [];
  for (const [name, q] of [...Object.entries(doc.params ?? {}), ...Object.entries(doc.vars ?? {}).flatMap(([n, v]) => (typeof v === "object" ? [[n, v] as const] : []))]) {
    const control = doc.params?.[name];
    const label = q.label === undefined ? "" : pick(q.label);
    // A name that is a word, such as "speed", reads well. Greek letters are spelled like words, and are none
    if (control?.hidden || q.tex || name === "t" || !worded(label) || (/^[a-z]{4,}$/i.test(name) && !GREEK.test(name))) continue;
    if (new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(shown)) continue;
    // Only an equals sign tells the article from the letter. "3 m" and "the SI unit V" are units
    const spot = ENGLISH.has(name.toLowerCase()) ? new RegExp(`(?<![\\w{'’.-])${name}(?=\\s*=)`, "g") : new RegExp(`(?<![\\w{'’/^*.-]${units.has(name) ? "|\\d\\s" : ""})${name}(?:\\^\\d)?(?![\\w'’/^*}-])`, "g");
    const here = all.filter((x) => plainOf(x.text).match(spot));
    if (!here.length) continue;
    const words = label.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !ENGLISH.has(w));
    const known = here.some((x) => [...plainOf(x.text).matchAll(spot)].some((m) => {
      const s = plainOf(x.text).toLowerCase();
      const [before, after] = [s.slice(Math.max(0, m.index - 40), m.index), s.slice(m.index + name.length, m.index + name.length + 40)];
      return words.some((w) => new RegExp(`\\b${w.slice(0, 6)}\\w*[,(\\s]*$`).test(before) || new RegExp(`^\\s*(?:is|=|,|\\(|means)\\s*(?:the |a )?(?:\\w+ )?${w.slice(0, 6)}`).test(after));
    }));
    if (!control) {
      if (!known) open.push(`"${name}" is "${label}"`);
      continue;
    }
    const tex = symbol(name);
    put(out.patch as Tree, ["params", name, "tex"], tex);
    for (const x of here) x.set(swap(x.text, spot, tex, name.length));
    told.push(name);
  }
  if (told.length) {
    if (next.about !== doc.about) (out.patch as Tree).about = next.about;
    next.story?.forEach((b, i) => {
      const was = doc.story![i];
      for (const k of ["title", "say"] as const) if (b[k] !== was[k]) put(out.patch as Tree, ["story", b.id, k], b[k]);
      if (b.ask && b.ask.question !== was.ask!.question) put(out.patch as Tree, ["story", b.id, "ask", "question"], b.ask.question);
      if (b.ask?.options && JSON.stringify(b.ask.options) !== JSON.stringify(was.ask!.options)) put(out.patch as Tree, ["story", b.id, "ask", "options"], b.ask.options);
    });
    if (next.learn && JSON.stringify(next.learn) !== JSON.stringify(doc.learn)) (out.patch as Tree).learn = next.learn;
    out.did.push(`${told.map((n) => `"${n}"`).join(", ")}: the control shows the symbol that the text uses`);
  }
  if (open.length) out.hints.push(`A text uses a name that no reader sees: ${open.slice(0, 3).join(", ")}. Say that instead`);
}

// ------------------------------------------------------------------ arrows

type Arrow = SceneNode & { len?: unknown; vec?: unknown; head?: unknown; at?: unknown; color?: unknown };
const arrowsIn = (doc: StemDoc) => Object.entries(doc.nodes).filter((n): n is [string, Arrow] => n[1].type === "arrow");
/**
 * `head` says that the tip stands at `at`, as for a push. Where every arrow has it, somebody wanted heads on them, which they
 * have anyway, and a torque then ends at the bolt instead of starting there.
 */
function heads(doc: StemDoc, out: Repairs): void {
  const all = arrowsIn(doc);
  if (all.length < 2 || !all.every(([, n]) => n.head === true)) return;
  // A force or a pressure may push with its tip. A torque or a speed never does
  const b = compileBlock(doc);
  if (!compiled(b) || !arrowsOf(b.flat, b.program, b.scene, []).arrows.some((a) => !PUSHES.some((d) => sameDim(parseUnit(a.unit)!.d, d)))) return;
  for (const [id] of all) put(out.patch as Tree, ["nodes", id, "head"], null);
  out.did.push("The arrows start at their `at`. `head` had turned them round, and they have a head without it");
}
const PUSHES = ["N", "Pa", "N/m"].map((u) => parseUnit(u)!.d);
/** Words that name the scale of an arrow. Another length would make them wrong. */
const SCALED = /\d[^.]{0,12}(?:\btimes\b|\bper\b|×)|(?:\btimes\b|\bper\b|×)[^.]{0,12}\d/i;
/** Longer than the scene is no arrow in it, and shorter than this beside another one is a stub. */
const [LONG, SHORT, CLEAR] = [1, 0.12, 0.2];
function lengths(doc: StemDoc, out: Repairs): void {
  const plain = arrowsIn(doc).filter(([, n]) => typeof n.len === "number" && n.len > 0);
  if (!plain.length) return;
  const b = compileBlock(doc);
  if (!compiled(b) || [...b.program.runs.values()].some((r) => r.slow) || b.program.fields.length) return;
  const { size, arrows } = arrowsOf(b.flat, b.program, b.scene, toldOf(b.doc));
  if (!(size > 0)) return;
  const fixed = new Map(plain);
  const free = (id: string) => fixed.has(id) && !SCALED.test([fixed.get(id)!.label, fixed.get(id)!.about].map((x) => pick(x as Text)).join(" "));
  const give = (ids: readonly string[], k: number, why: string) => {
    for (const id of ids) put(out.patch as Tree, ["nodes", id, "len"], figures2((fixed.get(id)!.len as number) * k));
    out.did.push(`${ids.map((i) => `"${i}"`).join(", ")}: ${why}`);
  };
  const most = (all: readonly { most: number }[]) => Math.max(0, ...all.map((a) => a.most));
  const done = new Set<string>();
  // One scale that is too large: all that share it get a smaller one
  for (const key of new Set(arrows.map((a) => `${a.unit}|${a.len}`))) {
    const same = arrows.filter((a) => `${a.unit}|${a.len}` === key);
    if (most(same) <= LONG * size || !same.every((a) => free(a.id))) continue;
    give(same.map((a) => a.id), (0.5 * size) / most(same), "shorter, since it was longer than the scene and made everything else small");
    for (const a of same) done.add(a.id);
  }
  // A unit whose largest arrow is a stub beside that of another unit. They need no common length
  for (const unit of new Set(arrows.map((a) => a.unit))) {
    const same = arrows.filter((a) => a.unit === unit);
    const top = most(same);
    if (!(top > 0) || top >= SHORT * size || most(arrows.filter((a) => a.unit !== unit)) < CLEAR * size || !same.every((a) => free(a.id) && !done.has(a.id))) continue;
    give(same.map((a) => a.id), (GOOD * size) / top, `longer, since ${unit} needs no common length with the other arrows`);
  }
}
/** Of an arrow and its part from the same place, in one tone, the part gets another shade. */
function shades(doc: StemDoc, out: Repairs): void {
  const all = arrowsIn(doc).filter(([, n]) => Array.isArray(n.vec) && n.tone !== undefined && n.color === undefined);
  const s = (v: unknown) => String(v).replace(/\s/g, "");
  for (const [id, n] of all) {
    const vec = (n.vec as unknown[]).map(s);
    const whole = all.find(([o, x]) => o !== id && x.tone === n.tone && x.in === n.in && JSON.stringify(x.at) === JSON.stringify(n.at) && vec.some((v, i) => v === "0" && s((x.vec as unknown[])[i]) !== "0") && vec.every((v, i) => v === "0" || v === s((x.vec as unknown[])[i])));
    const tone = String(n.tone);
    if (!whole || !Object.hasOwn(light.tones, tone)) continue;
    const name = `${tone}_part`;
    if (!doc.tones?.[name]) put(out.patch as Tree, ["tones", name], { light: hex(apartFrom(light.tones[tone as Tone], "light")), dark: hex(apartFrom(dark.tones[tone as Tone], "dark")) });
    put(out.patch as Tree, ["nodes", id, "tone"], name);
    out.did.push(`"${id}" has another shade than "${whole[0]}", which it lies on`);
  }
}

// ------------------------------------------------------------------ counted things

/** Readouts that are whole in every setting, and would be written as 6.00. */
function counted(doc: StemDoc, out: Repairs): void {
  const b = compileBlock(doc);
  if (!compiled(b) || [...b.program.runs.values()].some((r) => r.slow) || b.program.fields.length) return;
  const rows = b.readouts.map((r, i) => ({ r, i, seen: new Set<number>(), whole: r.digits > 0 && r.step === undefined && (!r.unit || r.unit === "1") && (typeof doc.readouts![i] === "string" || (doc.readouts![i] as { digits?: number }).digits === undefined) }));
  if (b.readouts.length !== doc.readouts?.length || !rows.some((q) => q.whole)) return;
  const sim = new Sim(b.program);
  for (const s of settings(b.doc, 14, b.program)) {
    for (const n in s) sim.set(n, s[n]);
    for (const q of [0, 0.37, 1]) {
      sim.at(q * sim.duration);
      for (const row of rows) if (row.whole) {
        const v = row.r.f(sim.e);
        if (!Number.isFinite(v)) continue;
        if (Number.isInteger(v)) row.seen.add(v);
        else row.whole = false;
      }
    }
  }
  const good = rows.filter((q) => q.whole && q.seen.size > 1);
  if (!good.length) return;
  (out.patch as Tree).readouts = doc.readouts!.map((r, i) => (good.some((q) => q.i === i) ? { ...(typeof r === "string" ? { expr: r } : r), digits: 0 } : r));
  out.did.push(`${good.map((q) => `"${q.r.label ? pick(q.r.label) : q.r.src}"`).join(", ")}: whole numbers without decimals`);
}

// ------------------------------------------------------------------ controls and counters

/** The last beat asks for a try, so the controls that it names stand beside it. */
function tries(doc: StemDoc, out: Repairs): void {
  const lacks = unshownControls(doc);
  const last = doc.story?.at(-1);
  // Where no beat shows anything, its author still has to say which chart belongs to the words
  if (!lacks.length || !last || !doc.story!.some((b) => b.show?.length)) return;
  put(out.patch as Tree, ["story", last.id, "show"], [...(last.show ?? []), ...lacks]);
  out.did.push(`story.${last.id}: shows ${lacks.join(", ")}, because it asks the reader to try something`);
}
/**
 * A chart over a counter of its own, as in "M": [1, 40], that stands for a control: its marker is at the control, or it ends
 * there. The reader knows the letter of the control and not the counter, so the axis is named by the control. A curve that
 * reads the control itself has another meaning on its axis, and so has a place along a length.
 */
function counters(doc: StemDoc, out: Repairs): void {
  const quantity = (n: string) => [doc.params, doc.vars, doc.states].some((x) => x && Object.hasOwn(x, n));
  for (const [id, p] of Object.entries(doc.plots ?? {})) {
    const [name, span] = Object.entries(p.over ?? {})[0] ?? [];
    if (name === undefined || !span || name.length > 2 || name === "t" || p.x !== undefined || quantity(name)) continue;
    const marked = doc.params?.[String(p.now ?? "")] !== undefined;
    const of = String(marked ? p.now : span[1]);
    const q = doc.params && Object.hasOwn(doc.params, of) ? doc.params[of] : undefined;
    const counted = q?.step !== undefined && Number.isInteger(q.step) && (!q.unit || q.unit === "1");
    if (!q || q.hidden || q.options || !(marked || counted)) continue;
    if (p.y.some((y) => { const ast = read(typeof y === "object" ? y.expr : y); return !ast || names(ast).includes(of); })) continue;
    const label = p.xLabel ?? "";
    // A name of the author gets the letter only where the marker shows that both mean the same
    if (typeof label !== "string" || (label && !marked)) continue;
    const said: string[] = label.match(/[A-Za-z]\w*/g) ?? [];
    if (said.includes(name) || said.includes(of) || (q.tex && label.includes(q.tex)) || /[()]/.test(label)) continue;
    const sign = q.tex ? `$${q.tex}$` : of;
    put(out.patch as Tree, ["plots", id, "xLabel"], label ? `${label} ${sign}` : sign);
    out.did.push(`plots.${id}: the axis says ${of}, as the control does, and not ${name}`);
  }
}

/** Rephrase "pale" references for side-by-side (`beside`) comparisons where both cases are drawn in full colour. */
export function unpaleText(s: string): string {
  if (!/\bpale\b/i.test(s)) return s;
  let out = s
    .replace(/\((?:the\s+)?(?:pale(?:\s+(?:copy|case|one|view|scene))?|strong(?:\s+(?:copy|case|one))?)\)/gi, " ")
    .replace(/\b(the|a)\s+pale\s+(?:copy|case|one)\b/gi, (_, art: string) => `${art} other case`)
    .replace(/\b(the|a)\s+pale\s+([A-Za-z]+)/gi, (_, art: string, noun: string) => `${art} other ${noun}`)
    .replace(/\b(the)\s+strong\s+(one|copy|case|[A-Za-z]+)/gi, (_, art: string, noun: string) => `${art} current ${noun}`)
    .replace(/\bpale\b/g, "other")
    .replace(/\bPale\b/g, "Other")
    .replace(/\s{2,}/g, " ")
    .replace(/ ([,.;:!?])/g, "$1")
    .trim();
  return out;
}

/** In a comparison beat that renders side-by-side, never call the pinned case "pale". */
function unpaleBeside(doc: StemDoc, out: Repairs): void {
  const candidates = (doc.story ?? []).filter((b) => b.pin && typeof b.say === "string" && /\bpale\b/i.test(b.say));
  if (!candidates.length) return;
  let stem: Stem | undefined;
  for (const b of candidates) {
    let separated = b.pin!.beside === true;
    if (!separated && b.pin!.beside === undefined && b.pin!.scene === undefined) {
      try {
        stem ??= new Stem(doc, { calm: true });
        stem.goto(b.id);
        const items = stem.items(true);
        const cam = stem.camera();
        stem.comparison(items, cam);
        separated = !!stem.pinned?.separated;
      } catch {
        separated = false;
      }
    }
    if (!separated) continue;
    const next = unpaleText(b.say as string);
    if (next !== b.say) {
      put(out.patch as Tree, ["story", b.id, "say"], next);
      out.did.push(`story.${b.id}: side-by-side comparison no longer calls the other case "pale"`);
    }
  }
}

/** Constant readouts that are first introduced in a later timed step wait until that step instead of leaking early. */
function heldReadouts(doc: StemDoc, out: Repairs): void {
  const story = doc.story ?? [];
  if (!doc.time || !doc.readouts?.length || story.length < 2) return;
  const b = compileBlock(doc);
  if (!compiled(b)) return;
  const early = new Set(withheldReadouts(doc, 0, b.program));
  if (!early.size) return;
  const base = ((out.patch as Tree).readouts as unknown[] | undefined) ?? doc.readouts;
  const mentions = (beat: Beat, name: string) =>
    !!beat.show?.includes(name) || new RegExp(`\\{${name}(?:[:|][^}]*)?\\}`).test(`${pick(beat.title)} ${pick(beat.say)}`);
  const gated: string[] = [];
  const next = base.map((r) => {
    const name = typeof r === "string" ? r : typeof r === "object" && r && (r as { show?: unknown }).show === undefined ? String((r as { expr: unknown }).expr) : "";
    if (!early.has(name)) return r;
    const first = story.find((beat, idx) => idx > 0 && mentions(beat, name));
    const at = first?.at ?? 0;
    if (!(at > 0)) return r;
    gated.push(name);
    return { ...(typeof r === "string" ? { expr: r } : (r as Tree)), show: `t >= ${at}` };
  });
  if (!gated.length) return;
  (out.patch as Tree).readouts = next;
  out.did.push(`readouts (${[...new Set(gated)].join(", ")}): hidden until their step so earlier steps do not leak the answer`);
}

// ------------------------------------------------------------------ what only the author knows

const CAUSE = /\b(?:because|so|therefore|since|thus|hence|as a result|that is why|which (?:makes|gives|lets|means)|(?:cause|lead|force|pull|make|keep)s?|push(?:es)?|then)\b/i;
const count = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const TERMS = /\b(?:azimuth|cross product|eigen(?:value|vector|problem|mode)s?|heave|root mean square|rms error|harmonics?|boundary layers?|partial sums?|centripetal force|lowest terms|common denominator|kinematic viscosity|drag coefficient|adiabatic|isentropic|determinant)\b|\\?\bdet(?=\s*\()/gi;
function open(doc: StemDoc, story: readonly Beat[], out: Repairs): void {
  const bare = story.flatMap((b) => (b.ask?.options ?? []).flatMap((o) => {
    const reply = pick(o.reply);
    return !o.right && reply && !CAUSE.test(reply) && count(reply) < 8 ? [`Beat "${b.id}": the reply "${reply}" only says that it is wrong. Say what really happens, and why`] : [];
  }));
  const why = story.find((b) => /\bwhy\b|\bcause\b|\breason\b/i.test(`${b.id.replace(/[_-]/g, " ")} ${pick(b.title)}`) && !CAUSE.test(pick(b.say)));
  if (why) out.hints.push(`Beat "${why.id}" is about the cause and names none. Write it in steps: "... pushes ..., so ..., and therefore ..."`);
  if (bare.length) out.hints.push(bare[0]);
  const said = [doc.about, ...story.flatMap((b) => [b.say, b.ask?.question, ...(b.ask?.options ?? []).flatMap((o) => [o.text, o.reply])]), ...Object.values(doc.params ?? {}).map((p) => p.label)].map((x) => pick(x).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"));
  const found = new Map<string, boolean>();
  for (const s of said) for (const m of s.matchAll(TERMS)) {
    const key = m[0].endsWith("det") ? "det(...)" : m[0].toLowerCase();
    const [before, after] = [s.slice(0, m.index), s.slice(m.index + m[0].length)];
    const plain = /^[^.!?]{0,20}(?:\b(?:is|are|means|says|tells|measures)\b|[:,(]\s*(?:the|a|an|how|that|which|or)\b)/i.test(after) || /(?:\bcalled|\bnamed|\bis|\bare|[(:]|, or) (?:the |a |an )?$/i.test(before);
    found.set(key, found.get(key) || plain);
  }
  const unsaid = [...found].flatMap(([k, plain]) => (plain ? [] : [`"${k}"`]));
  if (unsaid.length) out.hints.push(`No text says what ${unsaid.slice(0, 3).join(", ")} ${unsaid.length > 1 ? "mean" : "means"}. Add a few plain words where it comes first`);
}

/** All of it at once. The document itself stays as it is. */
export function repairs(doc: StemDoc): Repairs {
  const out: Repairs = { patch: {}, did: [], hints: [] };
  // A document that does not compile has other worries
  if (!compiled(compileBlock(doc))) return out;
  unveil(doc, out);
  nameless(doc, out);
  counted(doc, out);
  heldReadouts(doc, out);
  heads(doc, out);
  lengths(doc, out);
  shades(doc, out);
  tries(doc, out);
  counters(doc, out);
  unpaleBeside(doc, out);
  open(doc, doc.story ?? [], out);
  // No repair may break what it repairs
  if (out.did.length && !compiled(compileBlock(applyPatch(doc, out.patch)))) return { patch: {}, did: [], hints: out.hints };
  return out;
}
