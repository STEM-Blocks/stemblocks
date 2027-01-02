/**
 * The check of the numbers that a reader sees. A measured or computed value has three significant figures
 * everywhere, a counted one is whole, and no number stands in a text that the model could give.
 */
import { counted, type Block } from "./block.ts";
import type { Env, Fn } from "./expr.ts";
import { settingsAt } from "./guess.ts";
import { stepOf, told } from "./shown.ts";
import { fmt, unitText, valuesOf, type Part } from "./text.ts";
import type { Issue } from "./types.ts";
import { parseUnit, sameDim } from "./units.ts";

/** A place that writes a value */
type Spot = { path: string; src: string; f: Fn; digits: number; step?: number; unit?: string; /** Between braces in a text */ text: boolean };
type Seen = { spot: Spot; count: boolean; whole: boolean; values: number[]; /** Written with a power of ten, and at all */ far: number; n: number; least: number; most: number; point?: string };
const HOW = (s: Spot, n: number) => (s.text ? `{${s.src}:${n}${s.unit && s.unit !== "1" ? `|${s.unit}` : ""}}` : `"digits": ${n}`);
const squeezed = (s: string) => s.replace(/\s+/g, "");

/** The words in the language that the author wrote first. */
const first = (w: Record<string, Part[]> | undefined): Part[] => w?.[""] ?? w?.en ?? Object.values(w ?? {})[0] ?? [];

function spotsOf(b: Block): Spot[] {
  const out: Spot[] = [];
  const text = (path: string, w: Record<string, Part[]> | undefined) => valuesOf(first(w)).forEach((p) => out.push({ path, src: p.src, f: p.f, digits: p.digits, step: p.step, unit: p.unit, text: true }));
  b.readouts.forEach((r, i) => out.push({ path: `readouts.${i}`, src: r.src, f: r.f, digits: r.digits, step: r.step, unit: r.unit, text: false }));
  b.log?.forEach((r, i) => out.push({ path: `log.${i}`, src: r.src, f: r.f, digits: r.digits, unit: r.unit, text: false }));
  text("about", b.about);
  b.say.forEach(({ words, ask }, i) => {
    text(`story.${i}.say`, words);
    text(`story.${i}.ask.question`, ask?.question);
    ask?.options.forEach((o, k) => (text(`story.${i}.ask.options.${k}.text`, o.text), text(`story.${i}.ask.options.${k}.reply`, o.reply)));
  });
  b.learn.forEach((l, i) => (text(`learn.${i}.idea`, l.idea), text(`learn.${i}.because`, l.because)));
  // The names in a copy or in an own part mean something else in each
  for (const n of b.scene.nodes) if (!n.id.includes("/@") && !n.scope.slots.size && !n.parent?.scope.slots.size) text(`nodes.${n.id}.${n.type === "label" ? "text" : "label"}`, n.label);
  return out;
}

/** Looks at every value while the physics is tested, so that no run is solved for it. */
export class Figures {
  private readonly b: Block;
  private readonly seen: Seen[];
  /** Pairs of places that give the same formula other figures, and those that were caught at it */
  private readonly pairs: [Spot, Spot][] = [];
  private readonly apart = new Map<string, { path: string; said: string; fix: string }>();
  constructor(b: Block) {
    this.b = b;
    this.seen = spotsOf(b).map((spot) => ({ spot, count: (!spot.unit || spot.unit === "1") && counted(b.doc, spot.src), whole: true, values: [], far: 0, n: 0, least: Infinity, most: 0 }));
    const by = new Map<string, Spot>();
    // A readout, which stands beside the scene all the time, comes first
    for (const { spot } of this.seen) {
      const k = `${squeezed(spot.src)}|${unitText(spot.unit)}`;
      const other = by.get(k);
      if (!other) by.set(k, spot);
      else if (other.digits !== spot.digits || other.step !== spot.step) this.pairs.push([other, spot]);
    }
  }
  look(e: Env): void {
    for (const [a, z] of this.pairs) {
      if (this.apart.has(a.src)) continue;
      const v = a.f(e);
      const [one, two] = [a, z].map((s) => told(v, s.digits, { step: s.step }, undefined));
      if (one !== two) this.apart.set(a.src, { path: z.path, said: `${a.src} is ${one} in ${a.path} and ${two} in ${z.path}`, fix: a.step !== undefined && z.text ? `{${z.src}} in ${z.path}` : z.step !== undefined && !a.text ? `"digits": null in ${a.path}` : `${HOW(z, a.digits)} in ${z.path}` });
    }
    for (const q of this.seen) {
      const v = q.spot.f(e);
      if (!Number.isFinite(v)) continue;
      q.n++;
      q.most = Math.max(q.most, Math.abs(v));
      q.least = Math.min(q.least, Math.abs(v));
      if (!Number.isInteger(v)) q.whole = false;
      else if (q.values.length < 4 && !q.values.includes(v)) q.values.push(v);
      if (q.spot.step !== undefined || v === 0) continue;
      const size = Math.abs(v);
      if (size >= 10 ** Math.max(3, q.spot.digits) && q.spot.digits > 0) q.far++;
      if (q.whole && !q.point && q.spot.digits > 0) {
        const s = fmt(v, q.spot.digits);
        if (/[.×]/.test(s)) q.point = s;
      }
    }
  }
  *issues(): Generator<Issue, void> {
    const { doc } = this.b;
    const done = new Set<string>();
    for (const q of this.seen) {
      const { spot } = q;
      const k = squeezed(spot.src);
      const once = (what: string) => !done.has(`${what}|${k}`) && !!done.add(`${what}|${k}`);
      if (q.point && q.count && once("count")) yield { level: "error", path: spot.path, message: `${spot.src} is counted, and a reader sees ${q.point}`, hint: `Write ${HOW(spot, 0)}` };
      else if (q.point && q.whole && !q.count && (!spot.unit || spot.unit === "1") && q.values.length > 3 && once("count")) yield { level: "warning", path: spot.path, message: `${spot.src} is a whole number in every setting that was tried, and a reader sees ${q.point}`, hint: `If it is counted, write ${HOW(spot, 0)}` };
      // A constant may have all its figures, and so may a value that only moves in the last of them
      if (spot.digits > 4 && q.most - q.least > 0.05 * q.most && once("many")) yield { level: "warning", path: spot.path, message: `${spot.src} is written with ${spot.digits} figures, more than a model knows`, hint: `Write ${HOW(spot, 3)}, or 4 where the fourth one tells something` };
      if (spot.digits > 0 && q.n && q.far > q.n / 2) {
        const larger = bigger(spot.unit, q.most);
        const src = /^\w+$/.test(spot.src) ? spot.src : `(${spot.src})`;
        if (larger && once("unit")) yield { level: "warning", path: spot.path, message: `${spot.src} is written as ${told(q.most, spot.digits, { unit: spot.unit }, undefined)}, which is hard to read`, hint: `Give it in ${larger.unit}: ${spot.text ? `{${src}/${larger.by}:${spot.digits}|${larger.unit}}` : `"expr": "${src}/${larger.by}", "unit": "${larger.unit}"`}${q.most < 1e4 ? `, or all four figures with ${HOW(spot, 4)}` : ""}` };
      }
    }
    if (this.apart.size) {
      const all = [...this.apart].filter(([src]) => !done.has(`count|${squeezed(src)}`)).map(([, q]) => q);
      if (!all.length) return;
      yield { level: "warning", path: all[0].path, message: `The same quantity has more figures in one place than in another: ${all.map((q) => q.said).join("; ")}`, hint: `Write ${all.map((q) => q.fix).join("; ")}` };
    }
  }
}
/** The larger unit that makes a short number of this one: kJ for J. */
function bigger(unit: string | undefined, most: number): { unit: string; by: number } | undefined {
  const m = /^(m|k)?(N|J|W|Pa|V|A|Hz|eV|ohm|Ω|g)((?:[*·/].*)?)$/.exec(unit ?? "");
  if (!m || most >= 1e6) return undefined;
  const to = `${{ m: "", k: "M" }[m[1] ?? ""] ?? "k"}${m[2]}${m[3]}`;
  return parseUnit(to) ? { unit: to, by: 1000 } : undefined;
}

/** A number with a unit that somebody typed, where a value that the reader can change stands at the same number. */
export function* typedIssues(b: Block): Generator<Issue, void> {
  const { doc } = b;
  const sliders = Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden && p.unit && p.unit !== "1" && stepOf(p) !== undefined);
  if (!sliders.length) return;
  const look = function* (path: string, w: Record<string, Part[]> | undefined, at: Record<string, number>): Generator<Issue, void> {
    const text = first(w).map((p) => (p.t === "text" || p.t === "ref" ? p.s : "\ue000")).join("");
    for (const m of text.matchAll(/(?<![\w.,\ue000^/])(\d+(?:\.\d+)?)[ \u202f\u00a0-]?([A-Za-zµΩ°%][\w°·*/^²³⁻¹Ω]*)/g)) {
      if (/\b(?:to|from|between|and|or|than|above|below|over|under|least|most|every|each|per)\s+$|[–-]\s*$/i.test(text.slice(0, m.index))) continue;
      const u = parseUnit(m[2]);
      if (!u || u.d.every((x) => x === 0) && !/[°%]/.test(m[2])) continue;
      const hit = sliders.find(([n, p]) => unitText(p.unit) === unitText(m[2]) && at[n] === +m[1] && sameDim(parseUnit(p.unit!)!.d, u.d));
      if (hit) yield { level: "warning", path, message: `"${m[0]}" is typed, and it is wrong as soon as the reader moves ${hit[0]}`, hint: `Write {${hit[0]}}` };
    }
  };
  const start = settingsAt(doc, -1);
  yield* look("about", b.about, start);
  for (const [i, { words }] of b.say.entries()) yield* look(`story.${i}.say`, words, settingsAt(doc, i));
  // They stand below the last beat, with its settings
  for (const [i, l] of b.learn.entries()) for (const k of ["idea", "because"] as const) yield* look(`learn.${i}.${k}`, l[k], settingsAt(doc, b.say.length - 1));
  for (const n of b.scene.nodes) yield* look(`nodes.${n.id}.${n.type === "label" ? "text" : "label"}`, n.label, start);
}
