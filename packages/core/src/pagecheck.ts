/**
 * Whether a reader can use what stands beside the scene: charts whose fixed range cuts off what they draw,
 * rows of the legend that name one quantity and show another, and controls that only have a letter.
 */
import { first } from "./apart.ts";
import { infoOf, type Block } from "./block.ts";
import { copyEnv, rand } from "./expr.ts";
import { Sim, snapped, tryCompile } from "./model.ts";
import { samplePlot, type CPlot } from "./plot.ts";
import { pick, plainMaths } from "./text.ts";
import type { Issue, Readout, StemDoc } from "./types.ts";
import { parseUnit, sameDim } from "./units.ts";
import { findMagnitudeSlots, isWrappedAbs } from "./wording.ts";

/** What sticks out by less than this share of the height is still seen: it is about the width of a line. */
const EDGE = 0.015;

type Cut = { k: number; right: boolean; to: number; end: number; with: string; range: [number, number]; lo: number; hi: number };
export class Ranges {
  private readonly plots: readonly CPlot[];
  private readonly cuts = new Map<string, Cut>();
  private opening = true;
  constructor(b: Block) {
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
        // A stem or a bar ends at its value. A line that runs out of the chart is how an author comes closer to one part
        if (!range || !(range[1] > range[0]) || (y.as !== "stems" && y.as !== "bars")) return;
        const log = y.right ? !!c.right?.log : c.log.y;
        const f = log ? (v: number) => (v > 0 ? Math.log10(v) : NaN) : (v: number) => v;
        const ys = got.ys[k];
        let [lo, hi] = [Infinity, -Infinity];
        for (let i = 0; i < ys.length; i++) {
          if (!Number.isFinite(f(ys[i]))) continue;
          lo = Math.min(lo, ys[i]);
          hi = Math.max(hi, ys[i]);
        }
        const span = f(range[1]) - f(range[0]);
        const [over, below] = [f(hi) - f(range[1]), f(range[0]) - f(lo)].map((v) => v / span);
        if (!(Math.max(over, below) > EDGE)) return;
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
        message: `The range cuts off ${as} of "${label ? plainMaths(pick(label)) : src}": ${q.to > q.end ? "up" : "down"} to ${n(q.to)}, and the chart ends at ${n(q.end)}${q.with ? `, with ${q.with}` : ""}`,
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
/** Raw code abbreviations that should not appear as plain words in control titles. */
const RAW_ABBREV = /\b(?:fn|az|el|func|param|idx|cfg|opt|var)\b/;
/** Bare code words for choice/enum options instead of formulas or plain descriptions. */
const CODE_CHOICE = /^(?:root|bump|quad|poly|lin|exp|fn|opt|val)$/i;
const FUNC_PARAM = /\b(?:fn|func(?:tion)?|curve|formula|profile)\b|f\s*\(/i;

/**
 * A control that only has a letter, though the document knows more: it says in `about` what the letter is, or it
 * has a unit. A pure number without a word, as the a in y = a x, is its letter and nothing else.
 * Also warns on raw code abbreviations in control labels and bare code-word choice options.
 */
function controls(doc: StemDoc, out: Issue[]): void {
  for (const [name, p] of Object.entries(doc.params ?? {})) {
    const label = pick(p.label ?? name);
    if (p.hidden) continue;
    const plain = label.replace(/\$[^$]*\$/g, " ");
    const abbr = RAW_ABBREV.exec(plain);
    if (abbr) {
      out.push({
        level: "warning", path: `params.${name}.label`,
        message: `The control label "${label}" uses a raw code abbreviation ("${abbr[0]}") instead of plain words or a formula`,
        hint: `Replace "${abbr[0]}" with plain words (for example "Curve $f(x)$", "Azimuth", or "Elevation")`,
      });
    } else if (!worded(label)) {
      const told = p.about === undefined ? undefined : first(p.about);
      if (p.about !== undefined || (p.unit && p.unit !== "1") || p.options?.length) {
        const tex = p.tex ?? label.replace(/\$/g, "").trim();
        const words = told === undefined ? undefined : short(pick(told));
        out.push({
          level: "warning", path: `params.${name}.label`, message: `The control is only called "${label}", so a reader does not know what it sets`,
          hint: `Name it in words and keep the letter as its symbol: "label": ${JSON.stringify(words && worded(words) ? words : "what it is")}, "tex": ${JSON.stringify(tex)}`,
        });
      }
    }
    if (p.options?.length) {
      const labels = p.options.map((o) => pick(o.label).trim());
      const bareFunc = FUNC_PARAM.test(`${name} ${plain}`) && labels.every((l) => /^[a-z]+$/.test(l));
      const codeLike = labels.some((l) => CODE_CHOICE.test(l) || /[a-z][A-Z]/.test(l) || /_/.test(l) || /^[a-z]+\d+$/i.test(l));
      if (bareFunc || codeLike) {
        out.push({
          level: "warning", path: `params.${name}.options`,
          message: `The choices (${labels.join(", ")}) look like bare code words instead of formulas or plain descriptions`,
          hint: 'Give each choice a formula or clear plain label (for example "√x", "x/2", "1 + sin(x)/2")',
        });
      }
    }
  }
}
/** The first words of a sentence, where a name of a control ends. */
const short = (s: string) => (s.length <= 24 ? s : s.replace(/^(.{6,}?) (in|of|at|on|for|from|with|to|that|which|when|di|pada|dari|untuk|yang) .*$/i, "$1"));

/** Multi-curve charts and multi-curve axes scenes where a curve has no label or legend entry. */
function unlabelledCurves(b: Block, out: Issue[]): void {
  for (const c of b.plots) {
    if (c.y.length < 2) continue;
    c.y.forEach((y, k) => {
      if (!y.label) {
        out.push({
          level: "warning", path: `plots.${c.id}.y.${k}`,
          message: `This curve ("${y.src}") has no label in a chart with ${c.y.length} curves, so the reader cannot tell it apart in the key`,
          hint: 'Add a plain "label" naming what this curve shows',
        });
      }
    });
  }
  const byAxes = new Map<string, [string, Record<string, unknown>][]>();
  for (const [id, n] of Object.entries(b.doc.nodes ?? {})) {
    const raw = n as Record<string, unknown>;
    if (n.type === "line" && raw.curve !== undefined && typeof raw.on === "string") {
      const list = byAxes.get(raw.on) ?? [];
      list.push([id, raw]);
      byAxes.set(raw.on, list);
    }
  }
  for (const [axesId, curves] of byAxes) {
    if (curves.length < 2) continue;
    for (const [id, raw] of curves) {
      if (raw.label || raw.legend !== undefined || b.legend.some((r) => r.node === id)) continue;
      out.push({
        level: "warning", path: `nodes.${id}`,
        message: `This curve on "${axesId}" has no label or legend entry, so the reader cannot tell what it shows`,
        hint: 'Add a short "label" or "legend" entry naming this curve',
      });
    }
  }
}

const RAW_LATEX_OUTSIDE = /\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Sigma|Phi|Psi|Omega|det|sin|cos|tan|sqrt|frac|sum|int|cdot|times|pm|approx|le|ge|ne|to|infty)\b/;
const RAW_LATEX_INSIDE = /\\\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Sigma|Phi|Psi|Omega|det|sin|cos|tan|sqrt|frac|sum|int|mathbf|mathrm|text|quad|qquad|cdot|times)\b|"\\+[A-Za-z]+"/;
const INTERNAL_NAME = /^(?:[a-z]+[A-Z][A-Za-z0-9]*|[a-z]{3,}\d+|[a-z]{2,}_[a-z0-9_]+)$/;

/** Visible text with raw backticks, unescaped/double-escaped LaTeX, or raw internal model names. */
function rawText(doc: StemDoc, out: Issue[]): void {
  const names = new Map<string, string>();
  const addName = (k: string, q?: unknown) => {
    if (!INTERNAL_NAME.test(k)) return;
    const lbl = q && typeof q === "object" && "label" in q ? pick((q as { label?: unknown }).label as string | undefined) : "";
    names.set(k, lbl);
  };
  for (const [k, v] of Object.entries(doc.vars ?? {})) addName(k, v);
  for (const [k, v] of Object.entries(doc.states ?? {})) addName(k, v);
  for (const [k, v] of Object.entries(doc.params ?? {})) addName(k, v);
  for (const k of Object.keys(doc.fns ?? {})) addName(k);

  const texts: [string, string][] = [];
  const add = (path: string, v: unknown) => {
    const s = pick(v as string | undefined);
    if (s) texts.push([path, s]);
  };
  add("title", doc.title);
  add("about", doc.about);
  for (const [k, n] of Object.entries(doc.nodes ?? {})) {
    add(`nodes.${k}.label`, n.label);
    add(`nodes.${k}.text`, n.text);
  }
  for (const [k, p] of Object.entries(doc.plots ?? {})) {
    add(`plots.${k}.title`, p.title);
    add(`plots.${k}.xLabel`, p.xLabel);
    add(`plots.${k}.yLabel`, p.yLabel);
    p.y.forEach((y, i) => { if (typeof y === "object") add(`plots.${k}.y.${i}.label`, y.label); });
  }
  (doc.readouts ?? []).forEach((r, i) => { if (typeof r === "object") add(`readouts.${i}.label`, r.label); });
  for (const [k, p] of Object.entries(doc.params ?? {})) if (!p.hidden) add(`params.${k}.label`, p.label);
  (doc.story ?? []).forEach((b, i) => {
    add(`story.${i}.title`, b.title);
    add(`story.${i}.say`, b.say);
    if (b.ask) {
      add(`story.${i}.ask.question`, b.ask.question);
      (b.ask.options ?? []).forEach((o, j) => {
        add(`story.${i}.ask.options.${j}.text`, o.text);
        add(`story.${i}.ask.options.${j}.reply`, o.reply);
      });
    }
  });
  (doc.learn ?? []).forEach((l, i) => {
    add(`learn.${i}.idea`, l.idea);
    add(`learn.${i}.because`, l.because);
  });

  for (const [path, s] of texts) {
    const tick = /`[^`]+`/.exec(s);
    if (tick) {
      out.push({
        level: "warning", path,
        message: `Visible text contains raw backticks (${tick[0]}), which render literally`,
        hint: "Use $...$ for maths or plain words without backticks",
      });
    }
    const noMath = s.replace(/\$[^$]*\$/g, " ").replace(/\{[^}]*\}/g, " ");
    const badOutside = RAW_LATEX_OUTSIDE.exec(noMath);
    const badInside = [...s.matchAll(/\$([^$]*)\$/g)].map((m) => RAW_LATEX_INSIDE.exec(m[1])).find(Boolean);
    if (badOutside || badInside) {
      const token = (badOutside ?? badInside)![0];
      out.push({
        level: "warning", path,
        message: `Visible text contains raw or double-escaped LaTeX (${token})`,
        hint: badOutside ? `Wrap "${token}" inside $...$` : "Remove the extra backslash or quotes inside $...$",
      });
    }
    const bare = noMath.replace(/\]\([^)]*\)/g, "]");
    for (const [name, lbl] of names) {
      if (new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(bare)) {
        out.push({
          level: "warning", path,
          message: `Visible text exposes the internal name "${name}"`,
          hint: lbl ? `Write plain words (such as "${lbl}") or a math symbol instead of "${name}"` : `Use plain words or a math symbol instead of "${name}"`,
        });
        break;
      }
    }
  }
}

/** Stems or bars that return 0 instead of `none` when excluded print "0" in the key beside nonzero bars. */
function zeroStems(doc: StemDoc, out: Issue[]): void {
  for (const [id, p] of Object.entries(doc.plots ?? {})) {
    if (p.now === undefined) continue;
    p.y.forEach((y, k) => {
      if (typeof y !== "object" || (y.as !== "stems" && y.as !== "bars")) return;
      if (/\?[^:]+:\s*0\s*$/.test(String(y.expr))) {
        out.push({
          level: "warning",
          path: `plots.${id}.y.${k}.expr`,
          message: `This ${y.as} curve returns 0 in its excluded branch, so the key prints 0 beside nonzero ${y.as}`,
          hint: "Return `none` instead of `0` in the excluded branch (for example `k > N ? amp(k) : none`)",
        });
      }
    });
  }
}

/** Magnitude labels (`|X| = {expr}`) whose expression evaluates to a negative number. */
function magnitudeLabels(b: Block, out: Issue[]): void {
  const { doc } = b;
  const texts: [string, string][] = [];
  const add = (path: string, v: unknown) => {
    const s = pick(v as string | undefined);
    if (s && (s.includes("|") || s.includes("\\lvert"))) texts.push([path, s]);
  };
  add("title", doc.title);
  add("about", doc.about);
  for (const [k, n] of Object.entries(doc.nodes ?? {})) {
    add(`nodes.${k}.label`, n.label);
    add(`nodes.${k}.text`, n.text);
  }
  for (const [k, p] of Object.entries(doc.plots ?? {})) {
    add(`plots.${k}.title`, p.title);
    p.y.forEach((y, i) => { if (typeof y === "object") add(`plots.${k}.y.${i}.label`, y.label); });
    for (const [pk, pt] of Object.entries(p.points ?? {})) add(`plots.${k}.points.${pk}.label`, pt.label);
  }
  (doc.readouts ?? []).forEach((r, i) => { if (typeof r === "object") add(`readouts.${i}.label`, r.label); });
  (doc.cases ?? []).forEach((c, i) => add(`cases.${i}.watch`, c.watch));
  (doc.story ?? []).forEach((st, i) => {
    add(`story.${i}.title`, st.title);
    add(`story.${i}.say`, st.say);
    if (st.ask) {
      add(`story.${i}.ask.question`, st.ask.question);
      (st.ask.options ?? []).forEach((o, j) => {
        add(`story.${i}.ask.options.${j}.text`, o.text);
        add(`story.${i}.ask.options.${j}.reply`, o.reply);
      });
    }
  });
  (doc.learn ?? []).forEach((l, i) => {
    add(`learn.${i}.idea`, l.idea);
    add(`learn.${i}.because`, l.because);
  });
  if (!texts.length) return;

  const unitOf = (name: string) => infoOf(doc, name)?.unit;
  const pending: { path: string; match: string; body: string; fixed: string; f: (e: Float64Array) => number }[] = [];
  for (const [path, s] of texts) {
    for (const hit of findMagnitudeSlots(s, unitOf)) {
      if (isWrappedAbs(hit.body)) continue;
      const c = tryCompile(hit.body, b.program.scope, path, []);
      if (c) pending.push({ path, match: hit.match, body: hit.body, fixed: hit.fixed, f: c.f });
    }
  }
  if (!pending.length) return;

  const numSet = (s: Record<string, unknown>): Record<string, number> =>
    Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v === "number")) as Record<string, number>;
  const defaults = Object.fromEntries(Object.entries(doc.params ?? {}).map(([k, p]) => [k, p.value]));
  const sets: Record<string, number>[] = [{}];
  for (const c of doc.cases ?? []) sets.push(numSet(c.set));
  for (const st of doc.story ?? []) {
    if (st.set) sets.push(numSet(st.set));
    if (st.pin?.set) sets.push(numSet(st.pin.set));
  }
  const free = Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden);
  for (const [name, p] of free) {
    if (p.options?.length) {
      for (const o of p.options) sets.push({ [name]: o.value });
    } else if (p.min !== undefined && p.max !== undefined && p.max > p.min) {
      for (const q of [0, 0.25, 0.5, 0.75, 1]) sets.push({ [name]: snapped(p, p.min + (p.max - p.min) * q) });
    }
  }
  if (free.length) {
    for (let k = 0; k < 12; k++) {
      const sample: Record<string, number> = {};
      free.forEach(([name, p], j) => {
        const u = rand(k + 1, j + 1);
        if (p.options?.length) sample[name] = p.options[Math.floor(u * p.options.length)].value;
        else if (p.min !== undefined && p.max !== undefined && p.max > p.min) sample[name] = snapped(p, p.min + (p.max - p.min) * u);
      });
      sets.push(sample);
    }
  }

  const sim = new Sim(b.program, 2);
  const flagged = new Set<number>();
  for (const set of sets) {
    if (flagged.size === pending.length) break;
    for (const [n, v] of Object.entries(defaults)) sim.set(n, set[n] ?? v);
    const moments = doc.time && sim.duration > 0 ? [0, sim.duration * 0.5, sim.duration] : [0];
    for (const t of moments) {
      if (flagged.size === pending.length) break;
      sim.at(t);
      for (let i = 0; i < pending.length; i++) {
        if (flagged.has(i)) continue;
        let v = NaN;
        try { v = pending[i].f(sim.e); } catch { continue; }
        if (Number.isFinite(v) && v < -1e-9) {
          flagged.add(i);
          out.push({
            level: "warning",
            path: pending[i].path,
            message: `Magnitude label "${pending[i].match}" can print a negative value (${+v.toPrecision(3)}) because "${pending[i].body}" can be negative`,
            hint: `Wrap the value in abs(): "${pending[i].fixed}"`,
          });
        }
      }
    }
  }
}

export function pageIssues(b: Block): Issue[] {
  const out: Issue[] = [];
  rows(b, out);
  controls(b.doc, out);
  unlabelledCurves(b, out);
  rawText(b.doc, out);
  zeroStems(b.doc, out);
  magnitudeLabels(b, out);
  return out;
}
