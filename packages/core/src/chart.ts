/**
 * Where everything in a chart stands: axes, numbers, curves and names, in pixels. The page and the
 * preview both draw what is worked out here, so they cannot disagree.
 */
import { infoOf } from "./block.ts";
import type { Env } from "./expr.ts";
import type { StemDoc, Text } from "./types.ts";
import { lap, spokes, type Round } from "./polar.ts";
import { gapOf, ticks, ticksAcross, ticksLog, type CPlot, type Curves, type Name, type Way } from "./plot.ts";
import { changeOf, type Gap } from "./shown.ts";
import type { Side } from "./side.ts";
import { through } from "./math.ts";
import { fmt, mark, mathSpans, plain, plainMaths, power, rawPick, unitless, unitText, valuesOf } from "./text.ts";

type P2 = [number, number];
type Box = [x0: number, y0: number, x1: number, y1: number];
export type Tick = { v: number; at: number; s: string; end?: boolean };
export type PointName = { id: string; x: number; y: number; s: string; side: Side; tx: number; ty: number; anchor: "start" | "middle" | "end";
  /** It stands on a stem or a dot, so its mark is a ring of this size around that */ on?: number;
  /** A point on a curve follows it when the reader singles another curve out. */ series?: number;
  /** A value written in free space, without a dot. */ annotation?: boolean };
export type Chart = {
  plot: CPlot; curves: Omit<Curves, "now">;
  w: number; h: number;
  /** The field of the chart */
  l: number; r: number; t: number; b: number;
  X: (v: number) => number; Y: (v: number) => number;
  /** From a place back to a value of the x axis */
  xAt: (px: number) => number;
  xt: Tick[]; yt: Tick[];
  /** Short marks between the powers of ten */
  small: { x: number[]; y: number[] };
  xName: string; /** Raw x-axis name before `$...$` is flattened, when it contains maths */ xNameRaw?: string; yName: string;
  /** Where areas, stems and bars begin */
  base: number;
  points: PointName[];
  /** The second axis, on the right */
  y2?: { Y: (v: number) => number; ticks: Tick[]; name: string; base: number };
  /** A round chart */
  round?: Round;
  /** It is narrower than its place, and its names stand beside it */
  slim?: boolean;
};
/** The place of a value on the axis of its curve. Without a curve it is the axis on the left. */
export const upOf = (c: Chart, i?: number): ((v: number) => number) => (c.y2 && i !== undefined && c.plot.y[i].right ? c.y2.Y : c.Y);
/** Where an area, a stem or a bar of this curve begins. */
export const baseOf = (c: Chart, i: number): number => (c.y2 && c.plot.y[i].right ? c.y2.base : c.base);
/** A point of a chart in pixels, or NaN when it lies outside. */
export const spot = (c: Chart, x: number, y: number, i?: number): P2 => (c.round ? c.round.at(x, y) : [c.X(x), seen(c, y, i)]);
/** What the marker is at when a hand is there: the running variable at a place of the chart. */
export const under = (c: Chart, px: number, py: number, near: number): number => (c.round ? c.round.angle(px, py, near) : c.xAt(px));
/** `sides` remembers the side each name had, so that it does not jump */
export type Sheet = { plot: CPlot; curves: Omit<Curves, "now">; sides?: Map<string, Side> };
export type Measure = (s: string, size: number, bold?: boolean) => number;

/** About as wide as the letters of most fonts. */
export const about: Measure = (s, size, bold = false) => {
  let w = 0;
  for (const ch of s) w += /[.,:;'|il\u202f ]/.test(ch) ? 0.3 : /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/.test(ch) ? 0.4 : /[A-ZMWmw−×]/.test(ch) ? 0.72 : 0.57;
  return w * size * (bold ? 1.07 : 1);
};
export const SMALL = 12.5;
export const BOLD = 13;
const PAD = { l: 44, r: 10, t: 8, b: 24 };

/** The numbers of an axis, and the power of ten that they have in common. */
function numbers(all: readonly number[], log: boolean, locale: string): { s: string[]; p: number } {
  const top = Math.max(0, ...all.map(Math.abs));
  if (log) {
    const far = all.some((v) => v && (Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3));
    return { p: 0, s: all.map((v) => (far && Math.abs(Math.log10(v) - Math.round(Math.log10(v))) < 1e-9 ? power(Math.round(Math.log10(v))) : far ? fmt(v, 1, locale) : v.toLocaleString(locale, { maximumFractionDigits: 6 }))) };
  }
  const p = top >= 1e5 || (top > 0 && top < 1e-3) ? Math.floor(Math.log10(top * 1.0000001)) : 0;
  const k = 10 ** p;
  const step = Math.abs((all[1] ?? k) - (all[0] ?? 0)) / k || 1;
  // Each has the decimals that the step needs: 0, 0.5, 1.0
  const by = +step.toPrecision(9);
  return { p, s: all.map((v) => (Math.abs(v / k) < by * 1e-6 ? "0" : mark(v / k, by, locale))) };
}
/** "Pressure (10⁵ Pa)" */
const named = (name: string, unit: string | undefined, p: number) => {
  const u = [p ? power(p) : "", unit && unit !== "1" ? unitText(unit) : ""].filter(Boolean).join(" ");
  return u ? (name ? `${name} (${u})` : p ? `(${u})` : u) : name;
};
/** Whether an axis label is only the unit itself, as in "mm" or "(mm)" for unit "mm". */
const isJustUnit = (s: string, unit: string | undefined): boolean => {
  if (!unit || unit === "1") return false;
  const flat = (u: string) => unitText(u.trim()).replace(/[\s·\u202f]+/g, "·");
  const bare = s.trim().replace(/^[([](.+)[)\]]$/, "$1");
  return flat(bare) === flat(unit);
};

/**
 * Before the answer a chart over time shows only the past, and its scale must not tell the rest. So it
 * ends at a round number, well above what will come, and goes to both sides as soon as the run does.
 */
export function open(c: CPlot, q: Omit<Curves, "now">): Omit<Curves, "now"> {
  const wide = ([lo, hi]: [number, number], values: readonly ArrayLike<number>[], log: boolean): [number, number] => {
    let [a, b] = [Infinity, -Infinity];
    for (const vs of values) for (let i = 0; i < vs.length; i++) if (Number.isFinite(vs[i])) [a, b] = [Math.min(a, vs[i]), Math.max(b, vs[i])];
    if (!(b >= a)) return [lo, hi];
    if (log) return [10 ** Math.floor(Math.log10(lo) - 0.3), 10 ** Math.ceil(Math.log10(hi) + 0.3)];
    const round = (v: number) => {
      const p = 10 ** Math.floor(Math.log10(v));
      return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((k) => k * p >= v * 0.9999)! * p;
    };
    const top = Math.max(Math.abs(a), Math.abs(b));
    if (!top) return [-1, 1];
    // Far from zero, as a temperature in kelvin: round numbers around it, with room for as much again
    if (a * b > 0 && b - a < 0.3 * top) {
      const s = round(Math.max(b - a, top * 1e-3));
      return [Math.floor((a - s / 2) / s) * s, Math.ceil((b + s / 2) / s) * s];
    }
    const m = round(top * 1.2);
    return a < -1e-6 * top ? (b > 1e-6 * top ? [-m, m] : [-m, 0]) : [0, m];
  };
  if (c.kind !== "time") return q;
  const free = c.raw.x !== undefined || (c.y.length > 0 && c.y.every((s) => s.x));
  const of = (right: boolean) => q.ys.filter((_, i) => c.y[i].right === right);
  if (c.polar) return { ...q, y: c.range ? q.y : [0, q.y[1] * 1.6] };
  return { ...q, y2: !q.y2 || c.right?.range ? q.y2 : wide(q.y2, of(true), !!c.right?.log), y: c.range ? q.y : wide(q.y, [...of(false), q.points.map((p) => p.y)], c.log.y), x: free ? wide(q.x, q.xss, c.log.x) : q.x };
}

/** Only whole numbers stand along the x axis. Bars that stand a little beside theirs still count from 1 to 2 */
const counted = ({ plot, curves }: Sheet) => {
  const whole = (xs: Float64Array) => xs.every((v) => !(v % 1));
  // A line over the same index, such as the envelope of a spectrum, does not make halves of it
  const single = plot.raw.x === undefined && plot.kind !== "time" ? curves.xss.filter((_, k) => plot.y[k].as !== "line" && !plot.y[k].x) : [];
  return curves.xss.every(whole) || (single.length > 0 && single.every(whole)) || (plot.raw.x === undefined && plot.y.every((s, k) => s.as === "bars" && curves.xss[k].every((v, i) => Math.abs(v - curves.run[i]) < 0.5)) && whole(curves.run));
};
/** One number alone gives no scale. */
const few = (lo: number, hi: number) => [3, 4, 5, 6].map((n) => ticks(lo, hi, n)).find((at) => at.length > 1) ?? ticks(lo, hi, 3);

export type ChartLook = { compact?: boolean; /** Less room than the charts would like, or more, as a share of their height. They stay high enough to be read, and grow up to a height that suits a column */ share?: number; doc: StemDoc; locale: string; measure?: Measure; /** The values of the running block, which know the units that the reader chose */ env?: Env };
/** The unit of an axis on the screen. Curves stay as they are, and only the round numbers beside them are worked out in this unit. */
type Scale = { to: (v: number) => number; from: (v: number) => number; unit?: string };
const unitTold = (t: Text | undefined, unit: string | undefined, locale: string) => unitless(rawPick(t, locale), unit);
const plainScale = (unit?: string): Scale => ({ to: (v) => v, from: (v) => v, unit });
function scaleOf(unit: string | undefined, gap: Gap, log: boolean, env: Env | undefined): Scale {
  const c = changeOf({ unit, gap }, env);
  // Powers of ten need a zero that stays where it is
  return !c || (log && c.b) ? plainScale(unit) : { to: (v) => v * c.k + c.b, from: (v) => (v - c.b) / c.k, unit: c.unit };
}
const gaps = (c: CPlot, right: boolean): Gap => {
  const all = c.y.filter((s) => s.right === right);
  return all.some((s) => s.gap === "unsure") ? "unsure" : all.length > 0 && all.every((s) => s.gap);
};
/** A chart that is lower or narrower than this cannot be read */
const MIN = { high: 92, equal: 176, round: 190, l: 96 };
/** Pixels in which a title and the names of curves can stand beside a chart */
const SIDE = 130;
/** The height of a chart, in the room that there is for all of them. */
function tall(plot: CPlot, o: ChartLook, equal = false): number {
  const { raw } = plot;
  const own = equal ? 300 : o.compact && raw.high === undefined && !plot.polar ? 112 : plot.high;
  if (o.share !== undefined && o.share > 1) return Math.round(Math.max(own, Math.min(equal || plot.polar ? 360 : 300, own * o.share)));
  return o.share === undefined ? own : Math.round(Math.min(own, Math.max(equal ? MIN.equal : plot.polar ? MIN.round : MIN.high, own * o.share)));
}
/** The longer axis is at most this many times the other, for a path that gets one scale by itself */
const LIKE = 3;
const decided = new WeakMap<CPlot, boolean>();
/** Whether one unit is as long along x as along y. What the author leaves open is decided once, so that a chart does not jump under a slider. */
function even(plot: CPlot, x: readonly [number, number], y: readonly [number, number]): boolean {
  if (plot.equal !== "auto") return plot.equal;
  let on = decided.get(plot);
  if (on === undefined) {
    const by = (x[1] - x[0]) / (y[1] - y[0]);
    decided.set(plot, (on = by >= 1 / LIKE && by <= LIKE));
  }
  return on;
}
/** A common scale can swallow the padding of a much smaller run, or even
 * cut through a curve. Allow the radius of the marker on an automatic axis. */
function clearMarkers({ plot, curves }: Sheet, o: ChartLook): Chart["curves"] {
  if (plot.equal || (plot.kind === "local" && !plot.now)) return curves;
  const height = tall(plot, o) - PAD.t - PAD.b;
  const padded = (range: [number, number], right: boolean): [number, number] => {
    if (right ? plot.right?.range || plot.right?.log : plot.range || plot.log.y) return range;
    let lo = Infinity, hi = -Infinity;
    plot.y.forEach((s, i) => {
      if (s.right !== right || s.as !== "line" || s.band) return;
      for (const v of curves.ys[i]) if (Number.isFinite(v)) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    });
    const [a, b] = range;
    const room = 5 * (Math.max(hi, b) - Math.min(lo, a)) / (height - 10);
    return lo - a < room || b - hi < room ? [Math.min(a, lo - room), Math.max(b, hi + room)] : range;
  };
  const y = padded(curves.y, false), y2 = curves.y2 && padded(curves.y2, true);
  return y === curves.y && y2 === curves.y2 ? curves : { ...curves, y, y2 };
}

/** Leave space between the actual, localised numbers, after the field has
 * narrowed for an equal scale and the last number has moved to the left. */
function apart(ticks: Tick[], measure: Measure): Tick[] {
  if (ticks.length < 2) return ticks;
  const boxes = ticks.map((q) => {
    const width = measure(q.s, SMALL);
    const left = q.at - width * (q.end ? 1 : 0.5);
    return { left, right: left + width };
  });
  const zero = Math.max(0, ticks.findIndex((q) => q.v === 0));
  for (let step = 1; step < ticks.length; step *= 2) {
    const first = zero % step;
    if (first + step >= ticks.length) break;
    let i = first + step;
    while (i < ticks.length && boxes[i].left >= boxes[i - step].right + 6) i += step;
    if (i >= ticks.length) return step === 1 ? ticks : ticks.filter((_, j) => j % step === first);
  }
  return boxes.at(-1)!.left >= boxes[0].right + 6 ? [ticks[0], ticks.at(-1)!] : [ticks[zero]];
}
/** Lays out charts that share an x axis, from the top down. Most often it is one. */
export function layout(all: readonly Sheet[], w: number, o: ChartLook): Chart[] {
  const { locale, measure = about } = o;
  if (all[0].plot.polar) return all.map((q) => ring(q, w, o));
  const symTex = (n: string) => infoOf(o.doc, n)?.tex;
  const text = (t: Text | undefined) => plainMaths(rawPick(t, locale), symTex);
  const log = all[0].plot.log.x;
  const sx = scaleOf(all[0].plot.xUnit, all[0].plot.xAs.gap ?? false, log, o.env);
  let x: [number, number] = [Math.min(...all.map((q) => q.curves.x[0])), Math.max(...all.map((q) => q.curves.x[1]))];
  const rows = all.map((sheet, i) => {
    const { plot, sides } = sheet;
    const curves = clearMarkers(sheet, o);
    const last = i === all.length - 1;
    const round = (s: Scale, ends: readonly [number, number], log: boolean) => {
      const [lo, hi] = [s.to(ends[0]), s.to(ends[1])];
      return log ? ticksLog(lo, hi, Math.max(3, Math.round(plot.high / 50))) : few(lo, hi);
    };
    const sy = scaleOf(plot.yUnit, gaps(plot, false), plot.log.y, o.env);
    const yShown = round(sy, curves.y, plot.log.y);
    const yAt = yShown.map(sy.from);
    const n = numbers(yShown, plot.log.y, locale);
    // Its name is only written where it says more than the title and the name of the curve
    const rawY = rawPick(plot.raw.yLabel, locale);
    const onlyUnitY = isJustUnit(rawY, plot.yUnit);
    const said = onlyUnitY ? "" : text(unitless(rawY, plot.yUnit));
    const known = [text(plot.raw.title), ...(plot.y.length === 1 ? [text(plot.y[0].label)] : [])].map((s) => s.toLowerCase());
    const name = known.includes(said.toLowerCase()) ? "" : said;
    const yName = name || n.p || onlyUnitY ? named(name, name || onlyUnitY || plot.y.length === 1 || plot.raw.yUnit ? sy.unit : undefined, n.p) : "";
    const { right } = plot;
    const s2 = scaleOf(right?.unit, gaps(plot, true), !!right?.log, o.env);
    const shown2 = !right || !curves.y2 ? [] : round(s2, curves.y2, right.log);
    const at2 = shown2.map(s2.from);
    const n2 = numbers(shown2, !!right?.log, locale);
    const rawR = rawPick(plot.raw.right?.label, locale);
    const name2 = right ? named(isJustUnit(rawR, right.unit) ? "" : text(unitless(rawR, right.unit)), s2.unit, n2.p) : "";
    return { plot, curves, sides, last, sy, yAt, n, yName, at2, n2, name2, need2: right ? Math.max(0, ...n2.s.map((s) => measure(s, SMALL))) + 12 : 0, need: Math.max(0, ...n.s.map((s) => measure(s, SMALL))) + 12 };
  });
  const l = Math.round(Math.min(w * 0.4, Math.max(PAD.l, ...rows.map((q) => q.need))));
  let r = w - Math.round(Math.min(w * 0.3, Math.max(PAD.r, ...rows.map((q) => q.need2))));
  // One unit is as long along x as along y. Where the height ends, the chart gets narrower and does not bend
  const [alone] = rows;
  const equal = all.map(({ plot, curves }) => even(plot, x, curves.y));
  if (rows.length === 1 && equal[0]) {
    const { y } = alone.curves;
    const room = tall(alone.plot, o, true) - PAD.t - (alone.yName || alone.name2 ? 16 : 0) - PAD.b;
    // A path that is much higher than wide gets more room at its sides. Stretched, an oval would look like a circle
    const more = (MIN.l / room) * (y[1] - y[0]) - (x[1] - x[0]);
    if (more > 0 && !log) x = [x[0] - more / 2, x[1] + more / 2];
    r = Math.min(r, l + Math.max(MIN.l, Math.round((room * (x[1] - x[0])) / (y[1] - y[0]))));
  }
  const flat = Math.log10;
  const xr: [number, number] = log ? [flat(x[0]), flat(x[1])] : x;
  const X = (v: number) => l + (((log ? (v > 0 ? flat(v) : NaN) : v) - xr[0]) / (xr[1] - xr[0])) * (r - l);
  const xAt = (px: number) => {
    const v = xr[0] + ((px - l) / (r - l)) * (xr[1] - xr[0]);
    return log ? 10 ** v : v;
  };
  // A power of ten in the name leaves short numbers, and room for more of them
  const u: [number, number] = [sx.to(x[0]), sx.to(x[1])];
  const far = Math.max(Math.abs(u[0]), Math.abs(u[1]));
  const k = !log && (far >= 1e5 || far < 1e-3) ? 10 ** Math.floor(flat(far)) : 1;
  const tags = tagged(all[0], x, X, locale, measure);
  const whole = !log && k === 1 && all.every(counted);
  const across = log ? ticksLog(...u, w < 300 ? 4 : 6) : ticksAcross(u[0] / k, u[1] / k, w, whole).map((v) => v * k);
  const xShown = across.length < 2 && !log && !whole ? few(...u) : across;
  const xAll = tags ? tags.map((q) => q.v) : xShown.map(sx.from);
  const xn = tags ? { p: 0, s: tags.map((q) => q.s) } : numbers(xShown, log, locale);
  // The key beside a path also needs the line sample, column gap and menu button.
  const side = w - r - 14;
  const slim = rows.length === 1 && equal[0] && !alone.plot.right && side >= SIDE && alone.plot.y.every((s) => measure(text(s.label), 14) + 76 <= side);
  const edge = slim ? r + 14 : w;
  const xt = apart(xAll.map((v, i) => ({ v, at: X(v), s: xn.s[i], end: !tags && X(v) > edge - 22 && X(v) > r - 12 })), measure);
  return rows.map(({ plot, curves, sides, last, sy, yAt, n, yName, at2, n2, name2 }, i) => {
    const { raw } = plot;
    const t = PAD.t + (yName || name2 ? 16 : 0);
    const under = last ? PAD.b : 8;
    const high = tall(plot, o, equal[i]);
    const h = equal[i] ? Math.min(rows.length > 1 ? 300 : high, (r - l) * ((curves.y[1] - curves.y[0]) / (x[1] - x[0])) + t + under) : high + t - PAD.t - (PAD.b - under);
    const b = h - under;
    const yr: [number, number] = plot.log.y ? [flat(curves.y[0]), flat(curves.y[1])] : curves.y;
    const Y = (v: number) => b - (((plot.log.y ? (v > 0 ? flat(v) : NaN) : v) - yr[0]) / (yr[1] - yr[0])) * (b - t);
    const own = infoOf(o.doc, raw.x === undefined ? plot.name : String(raw.x));
    const minor = (from: number, to: number, on: boolean, s: Scale, at: (v: number) => number) => {
      const out: number[] = [];
      const [lo, hi] = [s.to(from), s.to(to)];
      if (on && hi / lo < 1e5) for (let d = Math.floor(flat(lo)); d <= flat(hi); d++) for (let m = 2; m < 10; m++) if (m * 10 ** d > lo && m * 10 ** d < hi) out.push(at(s.from(m * 10 ** d)));
      return out;
    };
    const base = plot.log.y ? b : Y(Math.min(Math.max(0, curves.y[0]), curves.y[1]));
    let y2: Chart["y2"];
    if (curves.y2 && plot.right) {
      const { log } = plot.right;
      const [lo, hi] = log ? [flat(curves.y2[0]), flat(curves.y2[1])] : curves.y2;
      const Y2 = (v: number) => b - (((log ? (v > 0 ? flat(v) : NaN) : v) - lo) / (hi - lo)) * (b - t);
      y2 = { Y: Y2, ticks: at2.map((v, i) => ({ v, at: Y2(v), s: n2.s[i] })), name: name2, base: log ? b : Y2(Math.min(Math.max(0, curves.y2[0]), curves.y2[1])) };
    }
    const xRawPick = last ? (rawPick(raw.xLabel, locale) || rawPick(own?.label, locale)) : "";
    const rawX = last && !isJustUnit(xRawPick, plot.xUnit) ? unitless(xRawPick, plot.xUnit) : "";
    const xName = last ? named(plainMaths(rawX, symTex), sx.unit, xn.p) : "";
    const xNameRaw = mathSpans(rawX).some((q) => q.t === "tex") ? named(rawX, sx.unit, xn.p) : undefined;
    const chart: Chart = {
      plot, curves, w: edge, h, l, r, t, b, X, Y, xAt, base, ...(slim && { slim }),
      xt: last ? xt : xt.map((q) => ({ ...q, s: "" })),
      yt: yAt.map((v, i) => ({ v, at: Y(v), s: n.s[i] })),
      small: { x: minor(...x, log, sx, X), y: minor(...curves.y, plot.log.y, sy, Y) },
      xName, ...(xNameRaw && { xNameRaw }), yName,
      points: [], y2,
    };
    chart.points = place(chart, o, sides);
    return chart;
  });
}

/** A round chart: the angle goes around, and the value is the distance from the middle. */
function ring({ plot, curves, sides }: Sheet, w: number, o: ChartLook): Chart {
  const { locale, measure = about } = o;
  const polar = plot.polar!;
  // Without a range the rim is a round number
  const s = scaleOf(plot.yUnit, gaps(plot, false), true, o.env);
  const ends: [number, number] = [s.to(curves.y[0]), s.to(curves.y[1])];
  const said = ticks(...ends, 3);
  const step = said.length > 1 ? said[1] - said[0] : ends[1] - ends[0];
  const out: [number, number] = plot.range ? ends : [ends[0], Math.ceil(ends[1] / step - 1e-6) * step];
  const shown = plot.range ? few(...out) : Array.from({ length: Math.round(out[1] / step) + 1 }, (_, i) => i * step);
  const n = numbers(shown, false, locale);
  const at = shown.map(s.from);
  const rim: [number, number] = [s.from(out[0]), s.from(out[1])];
  const rawY = rawPick(plot.raw.yLabel, locale);
  const onlyUnitY = isJustUnit(rawY, plot.yUnit);
  const name = onlyUnitY ? "" : plainMaths(unitless(rawY, plot.yUnit), (q) => infoOf(o.doc, q)?.tex);
  const yName = name || n.p || onlyUnitY ? named(name, s.unit, n.p) : "";
  const t = yName ? 18 : 2;
  const side = polar.angles === "none" ? 6 : Math.ceil(measure(polar.angles === "degrees" ? "180°" : "3π/2", SMALL)) + 9;
  const R = Math.max(30, Math.min(tall(plot, o, plot.equal === true) / 2 - 18, w / 2 - side));
  const [cx, cy, lip] = [w / 2, t + R + (polar.angles === "none" ? 6 : 18), polar.angles === "none" ? 6 : 18];
  const h = cy + R + lip;
  const round = spokes(polar, cx, cy, R, rim, at.map((v, i) => ({ v, s: n.s[i] })));
  const chart: Chart = {
    plot, curves: { ...curves, y: rim }, w, h, l: cx - R, r: cx + R, t: cy - R, b: cy + R, round, base: cy,
    X: (v) => round.at(v, rim[1])[0], Y: (v) => round.at(0, v)[1], xAt: () => NaN, xt: [], yt: [], small: { x: [], y: [] }, xName: "", yName, points: [],
  };
  round.write(plot.y.flatMap((_, i) => stretches(chart, i).map((q) => q.p)), (s) => measure(s, SMALL));
  chart.points = place(chart, o, sides);
  return chart;
}
/** Names in place of whole numbers. One that has no room is cut, never written over the next. */
function tagged({ plot, curves }: Sheet, x: [number, number], X: (v: number) => number, locale: string, measure: Measure): { v: number; s: string }[] | undefined {
  const { names } = plot.raw;
  if (!names?.length) return undefined;
  const first = Math.round(plot.whole ? curves.xs[0] : Math.min(...curves.xss.map((q) => q[0]).filter(Number.isFinite)));
  const room = X(first + 1) - X(first) - 8;
  return names.flatMap((q, i) => {
    let s = plainMaths(rawPick(q, locale));
    if (measure(s, SMALL) > room) {
      while (s.length > 1 && measure(`${s}…`, SMALL) > room) s = s.slice(0, -1);
      s = `${s.trimEnd()}…`;
    }
    return first + i >= x[0] - 1e-9 && first + i <= x[1] + 1e-9 ? [{ v: first + i, s }] : [];
  });
}

/** A value kept inside the field: where an area, a bar or a stem that goes on is cut. */
export const inside = (c: Chart, v: number, i?: number): number => Math.min(Math.max(upOf(c, i)(v), c.t), c.b);
/** The place of a value, or NaN when it lies outside a fixed range. A dot at the edge would be a lie. */
export function seen(c: Chart, v: number, i?: number): number {
  const y = upOf(c, i)(v);
  return y >= c.t - 0.5 && y <= c.b + 0.5 ? y : NaN;
}
/** A piece of a curve in pixels. `at` is the sample each point belongs to; between two samples it is no whole number. */
export type Stretch = { p: P2[]; at: number[] };
/**
 * A curve as it is drawn. A value that does not exist leaves a gap. Where the curve leaves a fixed range it
 * ends exactly on the edge, and starts again where it comes back.
 */
export const stretches = (c: Chart, i: number): Stretch[] => trace(c, i, true);
/** The same for an area, which goes along the edge while the curve is outside. */
export const edges = (c: Chart, i: number): Stretch[] => trace(c, i, false);
function trace(c: Chart, i: number, cut: boolean): Stretch[] {
  const [xs, ys] = [c.curves.xss[i], c.curves.ys[i]];
  if (c.round) return lap(c.round, xs, ys);
  const { t, b } = c;
  const Y = upOf(c, i);
  const out: Stretch[] = [];
  let run: Stretch | null = null;
  const add = (x: number, y: number, at: number) => {
    if (!run) out.push((run = { p: [], at: [] }));
    run.p.push([x, y]);
    run.at.push(at);
  };
  const zone = (y: number) => (y < t - 1e-6 ? -1 : y > b + 1e-6 ? 1 : 0);
  let [px, py, was, on] = [0, 0, 0, false];
  for (let n = 0; n < ys.length; n++) {
    const [x, y] = [c.X(xs[n]), Y(ys[n])];
    if (!Number.isFinite(x + y)) {
      run = null;
      on = false;
      continue;
    }
    const now = zone(y);
    if (on && now !== was) {
      // Both edges when it goes right through the field
      const cross = (edge: number) => {
        const s = (edge - py) / (y - py);
        add(px + (x - px) * s, edge, n - 1 + s);
      };
      if (was) cross(was < 0 ? t : b);
      if (now) cross(now < 0 ? t : b);
      if (now && cut) run = null;
    }
    if (!now) add(x, y, n);
    else if (!cut) add(x, now < 0 ? t : b, n);
    [px, py, was, on] = [x, y, now, true];
  }
  return out;
}

/** The bars of one series: left, right, top and bottom of each. For a box plot these are the places of the medians. */
export function bars(c: Chart, k: number, env: Float64Array): Box[] {
  const { plot, curves } = c;
  const group = plot.y.flatMap((s, i) => (s.as === "bars" || s.as === "boxes" ? [i] : []));
  const xs = curves.xss[k];
  const s = plot.y[k];
  const width = s.width?.(env);
  const all = width ?? gapOf(xs) * 0.8;
  // Several series stand beside each other. A width of their own puts them where they are
  const [part, off] = width === undefined ? [all / group.length, group.indexOf(k) * (all / group.length) - all / 2] : [all, -all / 2];
  const out: Box[] = [];
  const log = s.right ? plot.right?.log : plot.log.y;
  const from = curves.more[k]?.to;
  xs.forEach((x, i) => {
    const y = curves.ys[k][i];
    const base = from ? inside(c, from[i], k) : baseOf(c, k);
    if (!Number.isFinite(y) || !Number.isFinite(x)) return;
    const [a, z] = plot.log.x ? [c.X(x) - 5, c.X(x) + 5] : [c.X(x + off), c.X(x + off + part)];
    const top = log && !(y > 0) ? base : inside(c, y, k);
    if (!Number.isFinite(a + base)) return;
    const slim = z - a > 3 ? 0.5 : 0;
    out.push([a + slim, Math.min(top, base), z - slim, Math.max(top, base)]);
  });
  return out;
}
/** A path: over time, with a place along x. A line through the marker would say nothing there. */
export const pathOf = (c: CPlot): boolean => c.kind === "time" && c.raw.x !== undefined && !c.polar;
/** The size of a mark in pixels. */
export const sizeOf = (way: Way, width: number | undefined): number => Math.min(40, Math.max(0.25, way === "boxes" ? 2 : width ?? (way === "line" ? 2 : way === "stems" ? 2 : 2.8)));
/** The dot of a stem or of a series of dots. Where a stem has no height, a small one is enough. */
export const dotOf = (way: Way, size: number, rest = false): number => (way !== "stems" ? size : rest ? Math.min(2, size) : size + 1.4);
/** The ring that marks a stem or a dot. A curve has none: there the mark is a dot. */
export const ringOf = (s: CPlot["y"][number], env: Env): number | undefined => (s.as === "stems" || s.as === "dots" ? dotOf(s.as, sizeOf(s.as, s.width?.(env) || undefined)) + 2 : undefined);
/**
 * A stem of no height. Where another group has one that is not 0 it is gone: "In the sum" and "Left out" share
 * their places, and a dot at 0 would stand there as if it told something. Where all are 0 one quiet dot stays.
 */
export function restOf(c: Chart, i: number, n: number): "gone" | "quiet" | undefined {
  const { plot, curves } = c;
  // Dots that only pick out one or two samples: a row of them at 0 tells nothing
  if (plot.y[i].as === "dots" && !plot.y[i].to) return curves.ys[i][n] === 0 && picks(curves.ys[i]) ? "gone" : undefined;
  const group = (k: number) => plot.y[k].as === "stems" && !plot.y[k].to;
  if (!group(i) || c.round) return undefined;
  const nil = (k: number) => {
    const [lo, hi] = plot.y[k].right && curves.y2 ? curves.y2 : curves.y;
    return Math.abs(curves.ys[k][n]) <= 1e-9 * (hi - lo);
  };
  if (!nil(i)) return undefined;
  const others = plot.y.flatMap((_, k) => (k !== i && group(k) && curves.xss[k][n] === curves.xss[i][n] ? [k] : []));
  return others.some((k) => (nil(k) ? k < i : Number.isFinite(curves.ys[k][n]))) ? "gone" : "quiet";
}
const picked = new WeakMap<Float64Array, boolean>();
/** Whether nearly all of the values are 0, and there are many */
function picks(ys: Float64Array): boolean {
  let q = picked.get(ys);
  if (q === undefined) {
    const nils = ys.reduce((n, v) => n + +(v === 0), 0);
    picked.set(ys, (q = nils >= 8 && nils >= ys.length * 0.8 && nils < ys.length));
  }
  return q;
}
/** What the marker reads on each curve, without the zeros of groups of stems that have none at this place. */
export function readAt(plot: CPlot, m: { xs: readonly number[]; y: readonly number[] }): number[] {
  const group = (k: number) => plot.y[k].as === "stems" && !plot.y[k].to;
  return m.y.map((v, i) => (v === 0 && group(i) && m.y.some((w, k) => k !== i && group(k) && m.xs[k] === m.xs[i] && Number.isFinite(w) && w !== 0) ? NaN : v));
}

// ------------------------------------------------------------------ names of points

/** As far as a word has to go up to leave the line through its point, in pixels */
const LIFT = 11;
/** Minimum horizontal and vertical clearance between any two chart point labels, in pixels */
const LABEL_PAD_X = 9;
const LABEL_PAD_Y = 5;
const BOX_H = BOLD * 1.05;
const STACK_Y = Math.ceil(BOX_H) + LABEL_PAD_Y;
const SIDES: Side[] = ["top", "right", "left", "bottom"];
/** Where the words start, and the box they fill. Along the diagonal they sit a little closer. */
function stand(x: number, y: number, side: Side, w: number, dx = 0, dy = 0, off = 0): { tx: number; ty: number; anchor: PointName["anchor"]; box: Box } {
  const [tx, ty, anchor] = side === "left" ? [x - 8 - off, y + dy + 4.5, "end" as const] : side === "right" ? [x + 8 + off, y + dy + 4.5, "start" as const] : [x + dx, y + (side === "top" ? -8 - off : side === "bottom" ? 17 + off : 4.5), "middle" as const];
  const left = anchor === "end" ? tx - w : anchor === "start" ? tx : tx - w / 2;
  return { tx, ty, anchor, box: [left, ty - BOLD * 0.8, left + w, ty + BOLD * 0.25] };
}
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const labelHit = (a: Box, b: Box) => overlap([a[0] - LABEL_PAD_X, a[1] - LABEL_PAD_Y, a[2] + LABEL_PAD_X, a[3] + LABEL_PAD_Y], b);
const nameOf = (x: Name, locale: string, env: Env) => plain(x[locale] ?? x[locale.split("-")[0]] ?? x.en ?? Object.values(x)[0] ?? [], env, locale);
/** The points of a chart where they are now. Those that go along with the run have left the place they were laid out at. */
export function pointsNow(c: Chart, e: Env, o: ChartLook, sides?: Map<string, Side>): PointName[] {
  const { plot, curves } = c;
  if (!plot.points.some((q) => q.moves)) return c.points;
  const points = curves.points.map((q, i) => (plot.points[i].moves ? { ...q, x: plot.points[i].x(e), y: plot.points[i].y(e) } : q));
  return place({ ...c, curves: { ...curves, points } }, { ...o, env: e }, sides);
}
/** The curves of a chart as short lines. Laid out again it has another scale upwards, and so another key */
const drawnLines = new WeakMap<Chart["Y"], { lines: [P2, P2][]; dots: Box[]; ends: number[] }>();
/** Its values are held already */
const NOTHING = new Float64Array(0);
function place(c: Chart, { locale, measure = about, env = NOTHING }: ChartLook, sides?: Map<string, Side>): PointName[] {
  const { curves, plot } = c;
  const pts = curves.points.flatMap((q) => {
    const [x, y] = spot(c, q.x, q.y);
    const s = nameOf(q.label, locale, env);
    return Number.isFinite(x + y) && s ? [{ q, x, y, s, w: measure(s, BOLD, true) }] : Number.isFinite(x + y) ? [{ q, x, y, s, w: 0 }] : [];
  });
  if (!pts.length) return [];
  // The curves as short lines in pixels, without the pieces that nobody could tell apart
  const had = drawnLines.get(c.Y);
  const { lines, dots, ends } = had ?? { lines: [], dots: [], ends: [] };
  if (!had) drawnLines.set(c.Y, { lines, dots, ends });
  // The line at zero is as dark as a curve, and goes through a word that stands on it
  if (!had && !c.round && !plot.log.y && curves.y[0] <= 0 && curves.y[1] >= 0) lines.push([[c.l, c.Y(0)], [c.r, c.Y(0)]]);
  if (!had) plot.y.forEach((s, k) => {
    ends[k] = lines.length;
    if (s.as === "bars" || s.as === "boxes" || s.band) return;
    if (s.as !== "line") return curves.ys[k].forEach((v, i) => {
      const rest = restOf(c, k, i);
      if (rest === "gone") return;
      const p: P2 = c.round ? c.round.at(curves.xss[k][i], v) : [c.X(curves.xss[k][i]), inside(c, v, k)];
      if (!Number.isFinite(p[0] + p[1])) return;
      if (s.as === "stems") lines.push([c.round ? [c.round.cx, c.round.cy] : [p[0], baseOf(c, k)], p]);
      const size = dotOf(s.as, sizeOf(s.as, s.width?.(env) || undefined), !!rest);
      dots.push([p[0] - size, p[1] - size, p[0] + size, p[1] + size]);
    });
    for (const { p: run } of stretches(c, k)) {
      let last = run[0];
      for (const p of run) if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 2.5) {
        lines.push([last, p]);
        last = p;
      }
    }
  });
  ends[plot.y.length] = lines.length;
  // A point can name a curve even where two curves coincide. Otherwise it belongs
  // to a line only where that line alone goes through it.
  const belongs = ({ q, x, y }: typeof pts[number]) => {
    const raw = plot.raw.points![q.id];
    const name = String(raw.y);
    const named = plot.y.flatMap((s, i) => s.src === name || rawPick(s.label, locale) === name ? [i] : []);
    if (named.length === 1) return { series: named[0] };
    const box: Box = [x - 1, y - 1, x + 1, y + 1];
    let series: number | undefined;
    for (let k = 0; k < plot.y.length; k++) {
      if (plot.y[k].as !== "line") continue;
      for (let i = ends[k]; i < ends[k + 1]; i++) {
        if (!through(box, lines[i][0], lines[i][1])) continue;
        if (series !== undefined) return {};
        series = k;
        break;
      }
    }
    if (series !== undefined) return { series };
    // Both coordinates are fixed while the label reports a different quantity,
    // e.g. a frequency above a mode shape. The coordinates only place the words.
    if (typeof raw.x === "number" && typeof raw.y === "number" && !dots.length &&
        Object.values(q.label).some((ps) => valuesOf(ps).some((v) => v.unit && v.unit !== plot.xUnit && v.unit !== plot.yUnit))) return { annotation: true };
    return {};
  };
  // A point on a stem or on a dot: the mark goes around it
  const on = pts.map((p) => {
    const d = dots.find((q) => Math.hypot((q[0] + q[2]) / 2 - p.x, (q[1] + q[3]) / 2 - p.y) < 1.5);
    return d && (d[2] - d[0]) / 2 + 2;
  });
  // The line of the marker goes through the chart where the reader reads the curves
  const here = String(plot.raw.now ?? (plot.kind === "param" ? plot.name : ""));
  const ruled = (id: string) => !c.round && !pathOf(plot) && !!here && String(plot.raw.points?.[id]?.x) === here && !plot.y.some((s) => s.x);
  let nowPx = NaN;
  if (!c.round && !pathOf(plot) && !plot.y.some((s) => s.x) && env.length > 0) {
    const nv = plot.now ? plot.now(env) : plot.kind === "param" ? env[plot.slot] : NaN;
    if (Number.isFinite(nv)) {
      const px = c.X(nv);
      if (px >= c.l && px <= c.r) nowPx = px;
    }
  }
  const field: Box = c.round ? [1, c.t, c.w - 1, c.b] : [c.l + 2, 1, c.y2 ? c.r : c.w - 1, c.b - 1];
  /** A name moves along until it is inside the chart */
  const keep = (at: ReturnType<typeof stand>) => {
    const [x0, y0, x1, y1] = at.box;
    const dx = x0 < field[0] ? Math.min(field[0] - x0, Math.max(0, field[2] - x1)) : x1 > field[2] ? field[2] - x1 : 0;
    const dy = y0 < field[1] ? field[1] - y0 : y1 > field[3] ? field[3] - y1 : 0;
    return { ...at, tx: at.tx + dx, ty: at.ty + dy, box: [x0 + dx, y0 + dy, x1 + dx, y1 + dy] as Box, moved: Math.abs(dx) + Math.abs(dy) };
  };
  const done: (PointName & { box: Box })[] = [];
  /** How far a point stands off a word */
  const away = (b: Box, x: number, y: number) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
  const hitsLabel = (b: Box) => done.some((d) => d.s && labelHit(b, d.box) > 0);
  const cost = (at: ReturnType<typeof keep>, x: number, y: number, rule: boolean) => {
    let n = at.moved * 0.4;
    // A name that stands closer to another point would be read as the name of that one
    const own = away(at.box, x, y);
    if (pts.some((p) => Math.hypot(p.x - x, p.y - y) > 4 && away(at.box, p.x, p.y) < own + 3)) n += 40;
    const box: Box = [at.box[0] - 2, at.box[1] - 1, at.box[2] + 2, at.box[3] + 1];
    // Never let two point labels touch or merge: enforce clearance strongly
    for (const d of done) if (d.s) {
      const hit = labelHit(at.box, d.box);
      if (hit > 0) n += 1000 + hit * 10;
    }
    for (const p of pts) n += overlap(box, p.x === x && p.y === y ? [x - 3.5, y - 3.5, x + 3.5, y + 3.5] : [p.x - 5, p.y - 5, p.x + 5, p.y + 5]) * (p.x === x && p.y === y ? 1 : 0.6);
    if (rule) n += through(box, [x, c.t], [x, c.b]);
    else if (Number.isFinite(nowPx)) n += through(box, [nowPx, c.t], [nowPx, c.b]) * 0.85;
    if (!c.round) {
      n += through(box, [c.l, c.b], [c.r, c.b]) * 0.6;
      n += through(box, [c.l, c.t], [c.l, c.b]) * 0.6;
    }
    for (const [a, b] of lines) n += through(box, a, b);
    for (const d of dots) n += overlap(box, d) * 0.6;
    return n;
  };
  const sideFor = (b: Box, x: number, y: number): Side => {
    const dx = (b[0] + b[2]) / 2 - x;
    const dy = (b[1] + b[3]) / 2 - y;
    return Math.abs(dy) >= Math.abs(dx) ? (dy <= 0 ? "top" : "bottom") : (dx <= 0 ? "left" : "right");
  };
  // Those with a side of their own come first, so that the others keep off them
  for (const p of [...pts.filter((p) => p.q.side), ...pts.filter((p) => !p.q.side)]) {
    const ring = on[pts.indexOf(p)];
    const off = ring ? Math.max(0, ring - 3.4) : 0;
    let best = keep(stand(p.x, p.y, p.q.side ?? "top", p.w, 0, 0, off));
    let side: Side = p.q.side ?? "top";
    if (p.w) {
      const own = p.q.side;
      const was = own ? undefined : sides?.get(p.q.id);
      const goes = plot.points.some((q) => q.id === p.q.id && q.moves);
      const rule = ruled(p.q.id);
      let low = Infinity;
      const crowded = done.some((d) => d.s && Math.abs(d.y - p.y) < BOLD * 3);
      for (const [i, one] of SIDES.entries()) {
        if (own && one !== own) continue;
        const upright = one === "top" || one === "bottom";
        // A little along its side: beside the point, or above and below the line that the point stands on. The side that the author gave stays. One that moves would jump
        const bys = own && goes ? [0] : upright ? [0, p.w / 2 + 4, -p.w / 2 - 4] : goes && !crowded ? [0] : crowded ? [0, -LIFT, LIFT, -STACK_Y, STACK_Y] : [0, -LIFT, LIFT];
        for (const by of bys) {
          // Two points near each other: one name stacks cleanly above/below the other with clearance
          for (const row of upright && crowded ? [0, STACK_Y] : [0]) {
            const at = keep(stand(p.x, p.y, one, p.w, upright ? by : 0, upright ? 0 : by, off + row));
            const n = cost(at, p.x, p.y, rule) + (own ? 0 : i * 1.5) + (by ? (own ? 12 : 5) : 0) + row - (was === one ? 8 : 0);
            if (n < low - 1e-6) [low, best, side] = [n, at, one];
          }
        }
      }
      // When every tight spot still crosses a curve, axis, cursor line or another label, step further into open space
      const stepOut = (allowAllSides: boolean) => {
        for (const [i, one] of SIDES.entries()) {
          if (!allowAllSides && own && one !== own) continue;
          const upright = one === "top" || one === "bottom";
          for (const more of [10, 18, 26, 36, 48, 60]) {
            const shifts = upright
              ? [0, p.w / 2 + 4, -p.w / 2 - 4, p.w + 8, -p.w - 8]
              : [0, -LIFT, LIFT, -STACK_Y, STACK_Y, -STACK_Y * 2, STACK_Y * 2];
            for (const by of shifts) {
              const at = keep(stand(p.x, p.y, one, p.w, upright ? by : 0, upright ? 0 : by, off + more));
              const n = cost(at, p.x, p.y, rule) + (own && one === own ? 0 : i * 1.5 + (own ? 20 : 0)) + more * 0.25 + Math.abs(by) * 0.05 - (was === one ? 6 : 0);
              if (n < low - 1e-6) [low, best, side] = [n, at, one];
            }
          }
        }
      };
      if ((!own && low > 4) || hitsLabel(best.box)) stepOut(!own);
      if (own && hitsLabel(best.box)) stepOut(true);
      // Last resort when points cluster in a corner: directly dodge around placed label boxes inside chart bounds
      if (hitsLabel(best.box)) {
        const tryBox = (x0: number, y0: number) => {
          const cx0 = Math.max(field[0], Math.min(field[2] - p.w, x0));
          const cy0 = Math.max(field[1], Math.min(field[3] - BOX_H, y0));
          const b: Box = [cx0, cy0, cx0 + p.w, cy0 + BOX_H];
          if (b[0] < field[0] - 0.5 || b[2] > field[2] + 0.5 || b[1] < field[1] - 0.5 || b[3] > field[3] + 0.5) return;
          const at = { tx: cx0 + p.w / 2, ty: cy0 + BOLD * 0.8, anchor: "middle" as const, box: b, moved: away(b, p.x, p.y) };
          const n = cost(at, p.x, p.y, rule) + 12;
          if (n < low - 1e-6) [low, best, side] = [n, at, sideFor(b, p.x, p.y)];
        };
        for (const d of done) {
          if (!d.s) continue;
          const xs = [p.x - p.w / 2, d.box[0], d.box[2] - p.w, d.box[0] - LABEL_PAD_X - p.w, d.box[2] + LABEL_PAD_X];
          const ys = [d.box[3] + LABEL_PAD_Y, d.box[1] - LABEL_PAD_Y - BOX_H, d.box[3] + LABEL_PAD_Y + STACK_Y, d.box[1] - LABEL_PAD_Y - BOX_H - STACK_Y];
          for (const y0 of ys) for (const x0 of xs) tryBox(x0, y0);
          for (const x0 of [d.box[0] - LABEL_PAD_X - p.w, d.box[2] + LABEL_PAD_X]) {
            for (const y0 of [p.y - BOX_H / 2, d.box[1], p.y - BOX_H - 6, p.y + 6]) tryBox(x0, y0);
          }
        }
      }
      if (!own) sides?.set(p.q.id, side);
    }
    // The letters of some fonts are wider than the usual ones, and at this edge the last of them would be cut
    const past = best.box[2] + (best.box[2] - best.box[0]) * 0.1 - field[2];
    if (p.w && past > 0) {
      const at = { ...best, tx: best.tx - past, box: [best.box[0] - past, best.box[1], best.box[2] - past, best.box[3]] as Box };
      if (at.box[0] >= field[0] && cost(at, p.x, p.y, ruled(p.q.id)) <= cost(best, p.x, p.y, ruled(p.q.id)) + 1) best = at;
    }
    done.push({ id: p.q.id, x: p.x, y: p.y, s: p.s, side, tx: best.tx, ty: best.ty, anchor: best.anchor, ...(ring && { on: ring }), ...belongs(p), box: best.box });
  }
  return done;
}
