/**
 * Whether a reader can use what stands beside the scene: charts whose fixed range cuts off what they draw,
 * rows of the legend that name one quantity and show another, and controls that only have a letter.
 */
import { first } from "./apart.ts";
import type { Block } from "./block.ts";
import { copyEnv } from "./expr.ts";
import type { Sim } from "./model.ts";
import { samplePlot, type CPlot } from "./plot.ts";
import { pick, plainMaths } from "./text.ts";
import type { Issue, Readout, StemDoc } from "./types.ts";
import { parseUnit, sameDim } from "./units.ts";

/** What sticks out by less than this share of the height is still seen: it is about the width of a line. */
const EDGE = 0.015;

type Cut = { k: number; right: boolean; to: number; end: number; with: string; range: [number, number]; lo: number; hi: number };
export class Ranges {
  private readonly b: Block;
  private readonly plots: readonly CPlot[];
  private readonly cuts = new Map<string, Cut>();
  /** Curves that the author lets run out of the chart: those towards a pole, or a parabola that goes on. The lines beside one may do so too */
  private readonly free = new Set<string>();
  private opening = true;
  constructor(b: Block) {
    this.b = b;
    this.plots = b.plots.filter((c) => (c.range || c.right?.range) && !c.polar && !([...b.program.runs.values()].some((r) => r.slow)));
  }
  /** Looks at the run that `sim` holds. The first one has the values that the block opens with. */
  look(sim: Sim, setting: string): void {
    const { opening } = this;
    this.opening = false;
    for (const c of this.plots) for (const q of c.lively && sim.duration ? [0, 0.4] : [0]) {
      sim.at(q * sim.duration);
      const got = samplePlot(c, sim, copyEnv(sim.e));
      c.y.forEach((y, k) => {
        const range = y.right ? c.right?.range && got.y2 : c.range && got.y;
        const key = `${c.id}|${k}`;
        if (!range || !(range[1] > range[0]) || this.free.has(key) || (y.as === "line" && c.y.some((o, i) => o.right === y.right && this.free.has(`${c.id}|${i}`)))) return;
        const log = y.right ? !!c.right?.log : c.log.y;
        const f = log ? (v: number) => (v > 0 ? Math.log10(v) : NaN) : (v: number) => v;
        const ys = got.ys[k];
        let [lo, hi, low, top] = [Infinity, -Infinity, -1, -1];
        for (let i = 0; i < ys.length; i++) {
          if (!Number.isFinite(f(ys[i]))) continue;
          if (ys[i] < lo) [lo, low] = [ys[i], i];
          if (ys[i] > hi) [hi, top] = [ys[i], i];
        }
        const span = f(range[1]) - f(range[0]);
        const [over, below] = [f(hi) - f(range[1]), f(range[0]) - f(lo)].map((v) => v / span);
        if (!(Math.max(over, below) > EDGE)) return;
        const at = over >= below ? top : low;
        // A line that is still on its way out at its end was cut on purpose. The end of a stem or of a bar is its value
        const ends = at <= 1 || at >= ys.length - 2 || !Number.isFinite(ys[at - 1]) || !Number.isFinite(ys[at + 1]);
        if (opening && y.as === "line" && c.kind !== "time" && ends) return void this.free.add(key);
        const id = `${c.id}|${y.right}`;
        const was = this.cuts.get(id);
        if (was) [was.lo, was.hi] = [Math.min(was.lo, lo), Math.max(was.hi, hi)];
        else this.cuts.set(id, { k, right: y.right, to: over >= below ? hi : lo, end: over >= below ? range[1] : range[0], with: opening ? "" : setting, range: [range[0], range[1]], lo, hi });
      });
    }
  }
  issues(out: Issue[]): void {
    for (const [id, q] of this.cuts) {
      const c = this.plots.find((p) => p.id === id.split("|")[0])!;
      const { as, label, src } = c.y[q.k];
      const log = q.right ? !!c.right?.log : c.log.y;
      const [a, b] = [q.lo < q.range[0] ? around(q.lo, q.range[1] - q.lo, log, -1) : q.range[0], q.hi > q.range[1] ? around(q.hi, q.hi - q.range[0], log, 1) : q.range[1]];
      const n = (v: number) => +v.toPrecision(3);
      out.push({
        level: "warning", path: `plots.${c.id}.${q.right ? "right.range" : "range"}`,
        message: `The range cuts off ${as === "stems" ? "stems" : as === "bars" ? "bars" : as === "dots" ? "dots" : as === "boxes" ? "boxes" : "a part"} of "${label ? plainMaths(pick(label)) : src}": ${q.to > q.end ? "up" : "down"} to ${n(q.to)}, and the chart ends at ${n(q.end)}${q.with ? `, with ${q.with}` : ""}`,
        hint: `Write "range": [${+a.toPrecision(6)}, ${+b.toPrecision(6)}], or leave \`range\` out`,
      });
    }
  }
}
/** A round number a little beyond `v`. */
function around(v: number, span: number, log: boolean, way: 1 | -1): number {
  if (log) return way > 0 ? 10 ** Math.ceil(Math.log10(v * 1.05)) : 10 ** Math.floor(Math.log10(v / 1.05));
  const p = 10 ** Math.floor(Math.log10(span));
  const step = p * (span / p < 2 ? 0.1 : span / p < 5 ? 0.2 : 0.5);
  return way * Math.ceil((way * v + span * 0.04) / step) * step;
}

/** What the name of an arrow says it is, and the unit of that. */
const KINDS: readonly { unit: string; words: RegExp; is: string }[] = [
  { unit: "N", words: /\b(force|weight|drag|tension|thrust|friction|lift|buoyancy|push|pull)\b/i, is: "force" },
  { unit: "m/s", words: /\b(velocity|speed)\b/i, is: "velocity" },
  { unit: "m/s^2", words: /\bacceleration\b/i, is: "acceleration" },
];
/** An arrow may have any length on the screen, but its row in the legend has to show what its name says. */
function rows(b: Block, out: Issue[]): void {
  for (const r of b.legend) {
    if (r.node === undefined || r.sign !== "arrow" || r.bare || !r.unit) continue;
    const name = plainMaths(pick(r.label));
    const said = KINDS.filter((k) => k.words.test(name));
    const unit = parseUnit(r.unit);
    const has = unit && KINDS.find((k) => sameDim(parseUnit(k.unit)!.d, unit.d));
    // "Lift speed" is about both, and a force per mass is an acceleration
    if (said.length !== 1 || !has || has === said[0] || /\bper\b/i.test(name)) continue;
    const [kind] = said;
    const good = valueFor(b.doc, name, kind);
    out.push({
      level: "warning", path: `nodes.${r.node}`, message: `The legend says "${name}", but its value is in ${r.unit}, the unit of ${has.is === "acceleration" ? "an" : "a"} ${has.is}`,
      hint: `Give the row the ${kind.is} itself: "legend": { "value": ${JSON.stringify(good ?? `the formula of the ${kind.is}`)}, "unit": "${kind.unit}" }. The arrow keeps its length`,
    });
  }
}
/** A formula of the document that is this quantity: the same word in its name, and the right unit. */
function valueFor(doc: StemDoc, name: string, kind: (typeof KINDS)[number]): string | undefined {
  const word = kind.words.exec(name)![0].toLowerCase();
  const all = [
    ...(doc.readouts ?? []).flatMap((r) => (typeof r === "object" ? [{ src: String((r as Readout & object).expr), of: r as { label?: unknown; unit?: string } }] : [])),
    ...Object.entries(doc.vars ?? {}).flatMap(([n, v]) => (typeof v === "object" ? [{ src: n, of: v as { label?: unknown; unit?: string } }] : [])),
  ];
  const wants = parseUnit(kind.unit)!;
  return all.find(({ of }) => {
    const u = of.unit === undefined ? null : parseUnit(of.unit);
    return !!u && sameDim(u.d, wants.d) && pick((of.label ?? "") as string).toLowerCase().includes(word);
  })?.src;
}

/** Words of three letters or more. What is left of "$x_q$" or "N" is a letter. */
const worded = (s: string) => /\p{L}{3}/u.test(s.replace(/\$[^$]*\$|\\[A-Za-z]+/g, ""));
/**
 * A control that only has a letter, though the document knows more: it says in `about` what the letter is, or it
 * has a unit. A pure number without a word, as the a in y = a x, is its letter and nothing else.
 */
function controls(doc: StemDoc, out: Issue[]): void {
  for (const [name, p] of Object.entries(doc.params ?? {})) {
    const label = pick(p.label ?? name);
    if (p.hidden || worded(label)) continue;
    const told = p.about === undefined ? undefined : first(p.about);
    if (p.about === undefined && (!p.unit || p.unit === "1")) continue;
    const tex = p.tex ?? label.replace(/\$/g, "").trim();
    const words = told === undefined ? undefined : short(pick(told));
    out.push({
      level: "warning", path: `params.${name}.label`, message: `The control is only called "${label}", so a reader does not know what it sets`,
      hint: `Name it in words and keep the letter as its symbol: "label": ${JSON.stringify(words && worded(words) ? words : "what it is")}, "tex": ${JSON.stringify(tex)}`,
    });
  }
}
/** The first words of a sentence, where a name of a control ends. */
const short = (s: string) => (s.length <= 24 ? s : s.replace(/^(.{6,}?) (in|of|at|on|for|from|with|to|that|which|when|di|pada|dari|untuk|yang) .*$/i, "$1"));

export function pageIssues(b: Block): Issue[] {
  const out: Issue[] = [];
  rows(b, out);
  controls(b.doc, out);
  return out;
}
