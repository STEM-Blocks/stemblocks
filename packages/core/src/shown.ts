/**
 * Units as a reader sees them: what a unit is made of, which others it can be shown in, and the change
 * of a value on its way to the screen. The model, the checks, patches, trials and pins keep the units of
 * the document. Only what is written changes, so nothing here ever writes a value back but `typed`.
 *
 * All factors come from units.ts. The tables below hold names alone.
 */
import type { Block } from "./block.ts";
import { parse, type Ast, type Env } from "./expr.ts";
import { decimalsOf, firstFigure, fixed, fmt, mark, power, unitText, valuesOf, withUnit, type Known, type Part } from "./text.ts";
import type { Issue, Param, StemDoc } from "./types.ts";
import { convert, parseUnit, sameDim, type Dim } from "./units.ts";

/** The unit that stands for another one on the screen. The keys are written as `unitText` writes them, so degC and °C are one. */
export type ShownUnits = Readonly<Record<string, string>>;
/** Whether a value is a difference between two temperatures. Nobody knows of an "unsure" one, so it keeps its unit */
export type Gap = boolean | "unsure";
/** A value to write, with its unit in the document */
export type Quantity = { unit?: string; gap?: Gap; /** Its formula. Places with the same one share their decimals while it moves */ src?: string; /** The step of the slider that sets it, which decides its decimals */ step?: number };
/** How the values of a block are shown: in which units, and while it plays also how large each has been in this run */
export type Showing = { now: ShownUnits; moves?: () => boolean; tops?: Map<string, number> };

/** What a reader is offered when the document says nothing. Only where people really use both. */
const CHOICES: Record<string, readonly string[]> = {
  degC: ["K", "degF"], degF: ["degC", "K"],
  "m/s": ["km/h", "mph"], "km/h": ["m/s", "mph"], mph: ["km/h", "m/s"],
  Pa: ["kPa", "mmHg"], kPa: ["bar", "atm", "psi"], MPa: ["bar", "psi"], bar: ["kPa", "atm", "psi"], atm: ["kPa", "bar"], psi: ["kPa", "bar"], mmHg: ["kPa"],
  kJ: ["kWh", "kcal"], MJ: ["kWh"], kWh: ["MJ"], kW: ["hp"], hp: ["kW"],
  deg: ["rad"], rad: ["deg"], rpm: ["rad/s"], "m^3": ["L"], "kg/m^3": ["g/cm^3"], "g/cm^3": ["kg/m^3"],
};
/** Made at its first use, because text.ts reads this file too */
let table: Map<string, readonly string[]> | undefined;
const chosen = () => (table ??= new Map(Object.entries(CHOICES).map(([u, all]) => [unitText(u), all])));
/** The words that define a unit with a name of its own. */
export const MADE: Readonly<Record<string, string>> = {
  N: "", Hz: "", Pa: "N/m^2", J: "N*m", W: "J/s", C: "A*s", V: "J/C", ohm: "V/A", S: "A/V", F: "C/V", Wb: "V*s", T: "Wb/m^2", H: "Wb/A",
};
const SI = ["m", "kg", "s", "A", "K", "mol", "cd"];
/** Units of temperature, whose zero lies elsewhere */
const HOT = new Set(["°C", "°F", "K"]);
export const isTemperature = (unit: string | undefined): boolean => unit !== undefined && HOT.has(unitText(unit));

// ------------------------------------------------------------------ the change of a value

type Change = { k: number; b: number; unit: string };
const changes = new Map<string, Change>();
function change(from: string, to: string): Change {
  const key = `${from}|${to}`;
  let c = changes.get(key);
  if (!c) changes.set(key, (c = { k: +(parseUnit(from)!.f / parseUnit(to)!.f).toPrecision(12), b: convert(0, from, to), unit: to }));
  return c;
}
const holders = new WeakMap<Env, Showing>();
/** The values of a running block know in which units they are shown, so every painter that has them writes the same. */
export const showIn = (e: Env, units: Showing): void => void holders.set(e, units);
/** The units that these values are shown in now. A new object after each change. */
export const shownBy = (e: Env): ShownUnits | undefined => holders.get(e)?.now;
/** A copy of the values is shown as they are. */
export const showLike = <T extends Env>(copy: T, e: Env): T => {
  const h = holders.get(e);
  if (h) holders.set(copy, h);
  return copy;
};
/** How a value is changed for the screen: `k` times it, and `b` more. Null when it is shown as it is. */
export function changeOf(q: Quantity, e: Env | undefined): Change | null {
  if (!q.unit || !e || q.gap === "unsure") return null;
  const now = holders.get(e)?.now;
  if (!now) return null;
  const to = now[unitText(q.unit)];
  if (!to) return null;
  const c = change(q.unit, to);
  return q.gap && c.b ? { ...c, b: 0 } : c;
}
/** The unit that stands beside a value. */
export const unitNow = (q: Quantity, e: Env | undefined): string | undefined => changeOf(q, e)?.unit ?? q.unit;
/**
 * The largest size that the value of a formula has had in this run, while the run plays. At rest it is 0:
 * nothing can flicker then, and every value has all its figures.
 */
export function topOf(src: string | undefined, v: number, e: Env | undefined): number {
  const h = e && src ? holders.get(e) : undefined;
  if (!h?.tops || !h.moves?.()) return 0;
  const was = h.tops.get(src!) ?? 0;
  const size = Math.abs(v);
  if (!(size > was) || size === Infinity) return was;
  h.tops.set(src!, size);
  return size;
}
/**
 * A value and its unit as the reader wants them. `top` is for a value under a hand: the largest it can be, in the unit of the document.
 * In another unit it has as many figures as in its own: 7.20 m/s is 25.9 km/h. A temperature has another zero there, so
 * the place of its last figure stays instead: 20.0 °C is 293.2 K and 68.0 °F.
 */
export function told(v: number, digits: number, q: Quantity, e: Env | undefined, locale = "en", top = topOf(q.src, v, e)): string {
  if (q.step !== undefined && Number.isFinite(v)) return toldStep(v, q.step, q, e, locale);
  const c = changeOf(q, e);
  if (!c) return withUnit(fmt(v, digits, locale, top), q.unit, locale);
  const to = +(v * c.k + c.b).toPrecision(12);
  if (c.b && Number.isFinite(v)) return withUnit(atPlace(v, to, c.k, digits, locale, top), c.unit, locale);
  // Whole is only whole in its own unit: 5 m is 16.4 ft
  const n = digits > 0 ? digits : v ? Math.max(3, Math.floor(Math.log10(Math.abs(v))) + 1) : 3;
  return withUnit(fmt(to, n, locale, top * c.k), c.unit, locale);
}
/** A temperature on another scale. It gets one figure more than `digits` at most, or 0.0123 °C would be 273.1623 K. */
function atPlace(v: number, to: number, k: number, digits: number, locale: string, top: number): string {
  const size = Math.max(Math.abs(v), top / 10);
  // The place of the last figure, as a power of ten: here, and on the other scale
  const last = digits < 1 ? 0 : size ? firstFigure(size, digits) - digits + 1 : -Infinity;
  const place = Math.floor(last + Math.log10(k) + 1e-9);
  const p = to ? Math.floor(Math.log10(Math.abs(to))) : 0;
  if (p >= 3 && place > 0) return fmt(to, Math.max(1, p - place + 1), locale);
  const s = fixed(to, Math.min(6, Math.max(0, Math.min(-place, Math.max(3, digits) - p))), locale);
  return /[1-9]/.test(s) ? s : "0";
}
/** Whether a formula only gives whole numbers, because all that is in it is counted. */
export function isWhole(n: Ast, counted: (name: string) => boolean, index: readonly string[] = []): boolean {
  const go = (a: Ast) => isWhole(a, counted, index);
  switch (n.k) {
    case "num": return Number.isInteger(n.v);
    case "sym": return index.includes(n.name) || counted(n.name);
    case "at": return false;
    case "un": return n.op === "!" || go(n.a);
    case "keep": return go(n.a);
    case "cond": return go(n.a) && go(n.b);
    case "bin":
      if (n.op === "/") return false;
      if (n.op === "^") return n.b.k === "num" && n.b.v >= 0 && go(n.a) && go(n.b);
      return !["+", "-", "*", "%"].includes(n.op) || (go(n.a) && go(n.b));
    case "call":
      if (["floor", "ceil", "round", "sign"].includes(n.fn)) return true;
      if (n.fn === "sum") return n.args.length === 4 && n.args[0].k === "sym" && isWhole(n.args[3], counted, [...index, n.args[0].name]);
      // The steps and comparisons of an algorithm in the scene
      if (/_(steps|comparisons)$/.test(n.fn)) return true;
      return ["abs", "min", "max", "clamp"].includes(n.fn) && n.args.every(go);
  }
}
/** The step of a setting, also when its document gives none. A choice and a constant have none. */
export const stepOf = (p: Param): number | undefined => (p.options || p.min === undefined || p.max === undefined || !(p.max > p.min) ? undefined : (p.step ?? (p.max - p.min) / 100));
/** A setting as its slider writes it, wherever it stands. */
export const toldSetting = (v: number, p: Param, e: Env | undefined, locale = "en"): string => told(v, 3, { unit: p.unit, step: stepOf(p) }, e, locale, 0);
/**
 * How a place writes its value: with the figures that the author gives there, else with those of the
 * quantity, else whole when it is counted, else with three.
 */
export function figures(own: number | undefined, about: ReturnType<Known>, ast?: Ast, unit?: string, known?: Known): { digits: number; step?: number } {
  if (own !== undefined) return { digits: own };
  if (about?.step !== undefined) return { digits: about.digits ?? 3, step: about.step };
  return { digits: about?.digits ?? (ast && known && (!unit || unit === "1") && isWhole(ast, (n) => known(n)?.digits === 0) ? 0 : 3) };
}
/** Decimals for a setting that moves in steps. A step of 1 m/s is 3.6 km/h, and needs one. */
export const decimals = (step: number): number => Math.min(6, decimalsOf(step));
/**
 * A setting that moves in steps, written with as many decimals as they need. A value that the document
 * sets between two steps, 0.25 on a slider of 0.1, keeps up to two more.
 */
export function toldStep(v: number, step: number, q: Quantity, e: Env | undefined, locale = "en"): string {
  const c = changeOf(q, e);
  const by = c ? +(step * c.k).toPrecision(9) : step;
  const at = c ? +(v * c.k + c.b).toPrecision(12) : v;
  let fine = by;
  if (!c) {
    const x = at * 10 ** decimalsOf(by);
    const off = (y: number) => Math.abs(y - Math.round(y)) > 1e-6;
    if (off(x)) fine = !off(x * 10) ? 10 ** -(decimalsOf(by) + 1) : !off(x * 100) ? 10 ** -(decimalsOf(by) + 2) : by;
  }
  return withUnit(mark(at, fine, locale), c ? c.unit : q.unit, locale);
}
/** A value that a reader typed in the shown unit, in the unit of the document again. An end that is typed is that end exactly. */
export function typed(v: number, q: Quantity, e: Env, ends: readonly number[]): number {
  const c = changeOf(q, e);
  if (!c) return v;
  const own = +((v - c.b) / c.k).toPrecision(12);
  const near = ends.find((x) => Math.abs(+(x * c.k + c.b).toPrecision(12) - v) <= 1e-9 * Math.max(1, Math.abs(v)));
  return near ?? own;
}

// ------------------------------------------------------------------ readings and differences

/**
 * 20 °C is 293 K, but 20 degrees more are 20 K more. A name says with its unit which one it is: a reading
 * in °C, a difference in K. A formula that takes one temperature from another is a difference in any unit.
 * Where a text writes °C behind a value in K it can be either, and "unsure" leaves it as it is: 43 °C
 * apart must never become 109 °F apart.
 */
export function isGap(src: string, unit: string | undefined, known: (name: string) => { unit?: string; expr?: string | number } | undefined): Gap {
  if (!isTemperature(unit)) return false;
  const kelvin = unitText(unit) === "K";
  type Kind = "at" | "gap" | "unsure" | null;
  const kinds = new Map<string, Kind>();
  const go = (n: Ast): Kind => {
    if (n.k === "sym" || n.k === "at") {
      const info = known(n.name);
      const own = info?.unit;
      if (isTemperature(own) && (kelvin || unitText(own) !== "K") && typeof info?.expr === "string") {
        if (!kinds.has(n.name)) {
          kinds.set(n.name, null);
          kinds.set(n.name, go(parse(info.expr)));
        }
        if (kinds.get(n.name) === "gap") return "gap";
      }
      return !isTemperature(own) ? null : kelvin || unitText(own) !== "K" ? "at" : "unsure";
    }
    if (n.k === "un") return n.op === "-" ? go(n.a) : null;
    if (n.k === "keep") return go(n.a);
    if (n.k === "cond") return go(n.a) ?? go(n.b);
    if (n.k === "call" && n.fn.endsWith("_minus")) return "gap";
    if (n.k === "call") return ["abs", "max", "min", "clamp"].includes(n.fn) && n.args.length ? go(n.args[0]) : null;
    if (n.k !== "bin") return null;
    const [a, b] = [go(n.a), go(n.b)];
    if (n.op === "-") return a === "at" && b === "at" ? "gap" : a === "at" || !b ? a : "unsure";
    if (n.op === "+") return a === "at" || b === "at" ? "at" : (a ?? b);
    // T/K is a plain number, and the author says what it stands for
    if (n.op === "/" && b) return null;
    if (n.op === "*" || n.op === "/") return a === "gap" || b === "gap" ? "gap" : (a ?? b);
    return null;
  };
  try {
    const kind = go(parse(src));
    return kind === "gap" ? true : kind === "unsure" && "unsure";
  } catch {
    return "unsure";
  }
}

// ------------------------------------------------------------------ what a reader is offered

// Only customary counterparts at familiar scales. Matching the dimension AND the
// scale admits W/m/K and W/(m*K), without turning microscopy into inches.
// First match is also the default when starting from a US document.
export const PAIRS = [
  ["m", "ft"], ["cm", "in"], ["mm", "in"], ["km", "mi"], ["kg", "lb"], ["g", "oz"],
  ["N", "lbf"], ["kN", "kip"], ["N*m", "lbf*ft"], ["kPa", "psi"], ["Pa", "psi"], ["bar", "psi"], ["atm", "psi"],
  ["MPa", "ksi"], ["GPa", "ksi"], ["m/s", "ft/s"], ["km/h", "mph"], ["m/s^2", "ft/s^2"],
  ["m^2", "ft^2"], ["cm^2", "in^2"], ["mm^2", "in^2"], ["m^3", "ft^3"], ["L", "gal"],
  ["kg/m^3", "lb/ft^3"], ["g/cm^3", "lb/ft^3"], ["degC", "degF"], ["K", "degF"],
  ["J", "ft*lbf"], ["kJ", "ft*lbf"], ["kJ", "Btu"], ["J", "Btu"],
  ["kW", "hp"], ["W", "hp"], ["W", "Btu/h"], ["kW", "Btu/h"],
  ["W/(m^2*K)", "Btu/(h*ft^2*degF)"], ["W/(m*K)", "Btu/(h*ft*degF)"],
  ["J/(kg*K)", "Btu/(lb*degF)"], ["kJ/(kg*K)", "Btu/(lb*degF)"],
] as const;
type Pair = { si: string; us: string };
const scales = new Map<string, Pair & { side: keyof Pair }>();
const atoms = new Set(PAIRS.flatMap(([si, us]) => (si + " " + us).match(/[a-zA-Z]+/g) ?? []));
atoms.add("lbm");
atoms.add("BTU");
function scaleKey(name: string): string {
  if (isTemperature(name)) return unitText(name);
  // Do not turn V*A into horsepower or a per-radian quantity into a length.
  const parts = name.replace(/°([CF])/g, "deg$1").match(/[a-zA-ZΩµμÅ]+/g);
  if (!parts || parts.some((atom) => !atoms.has(atom))) return "";
  const u = parseUnit(name);
  if (!u) return "";
  // Energy and torque have identical dimensions. Preserve the author's notation.
  const energy = (parts.length === 1 && ["J", "kJ"].includes(parts[0])) || parts.join() === "ft,lbf";
  return u.d.join(",") + ":" + u.f.toPrecision(12) + (energy ? ":energy" : "");
}
function pairOf(doc: StemDoc, unit: string): Pair | undefined {
  if (!scales.size) for (const [si, us] of PAIRS) for (const name of [si, us]) {
    const key = scaleKey(name);
    if (!scales.has(key)) scales.set(key, { si, us, side: name === si ? "si" : "us" });
  }
  const pair = scales.get(scaleKey(unit));
  if (!pair) return;
  if (pair.side === "us") return { si: pair.si, us: unit };
  // Temperature or heat-transfer data indicate thermal energy and heat flow.
  // Never infer a field from a title, translated prose or a document id.
  const heat = ["J", "kJ", "W", "kW"].includes(pair.si) && [doc.params, doc.vars, doc.states].some((group) =>
    Object.values(group ?? {}).some((v) => typeof v === "object" && v?.unit && parseUnit(v.unit)?.d[4]));
  return { si: unit, us: heat ? (pair.si.endsWith("J") ? "Btu" : "Btu/h") : pair.us };
}

/** The units that a value in `unit` can be shown in besides its own. */
export function choicesOf(doc: StemDoc, unit: string): readonly string[] {
  const own = Object.entries(doc.units ?? {}).find(([u]) => unitText(u) === unitText(unit));
  if (own) return own[1];
  const choices = chosen().get(unitText(unit)) ?? [];
  const pair = pairOf(doc, unit);
  if (!pair) return choices;
  const other = pair.si === unit ? pair.us : pair.si;
  return choices.includes(other) ? choices : [...choices, other];
}
export type UnitRow = { system?: Pair; /** As the document writes it */ unit: string; /** What it is made of: "1 kPa = 1000 N/m² = 1000 kg/(m·s²)" */ made: string; choices: readonly string[] };

/** 1000, 0.2778 or 10⁶ in front of a unit. */
function factor(f: number, locale: string): string {
  if (Math.abs(f - 1) < 1e-9) return "1\u202f";
  const p = Math.round(Math.log10(f));
  if (Math.abs(p) > 3 && Math.abs(f / 10 ** p - 1) < 1e-9) return `${power(p)}\u202f`;
  if (f >= 1e7 || f < 1e-3) return `${fmt(f, 4, locale)}\u202f`;
  const v = Math.abs(f - Math.round(f)) < 1e-6 * f ? Math.round(f) : +f.toPrecision(4);
  return `${v.toLocaleString(locale, { maximumFractionDigits: 6, useGrouping: v >= 1e4 })}\u202f`;
}
/** Exponents as people write them, the mass first: kg*m/s^2 */
function inBase(d: Dim): string {
  const part = (sign: number) => [1, 0, 2, 3, 4, 5, 6].filter((i) => d[i] * sign > 1e-9).map((i) => {
    const p = +Math.abs(d[i]).toFixed(3);
    return SI[i] + (p === 1 ? "" : `^${p}`);
  });
  const [up, down] = [part(1), part(-1)];
  return `${up.join("*") || "1"}${down.length ? `/${down.length > 1 ? `(${down.join("*")})` : down[0]}` : ""}`;
}
/**
 * What a unit is made of, for a reader: "1 kPa = 1000 N/m² = 1000 kg/(m·s²)". First in the words that
 * define it, then in the seven base units. Nothing where it would say nothing new, as for cm, L or rad/s.
 */
export function madeOf(unit: string, locale = "en"): string {
  const u = parseUnit(unit);
  if (!u || u.d.every((p) => Math.abs(p) < 1e-9)) return "";
  if (isTemperature(unit)) return unitText(unit) === "K" ? "" : `0\u202f${unitText(unit)} = ${fmt(convert(0, unit, "K"), 5, locale)}\u202fK`;
  const steps: string[] = [];
  const names = unit.match(/[A-Za-zΩ]+/g) ?? [];
  // N, kPa and mΩ, with at most one letter in front
  const named = (n: string) => Object.keys(MADE).find((k) => n.length <= k.length + 1 && n.endsWith(k) && sameDim(parseUnit(k)!.d, parseUnit(n)?.d ?? []));
  const alone = names.length === 1 && !/[\^/]/.test(unit);
  const own = alone ? named(unitName(unit)) : undefined;
  if (own) MADE[own] && steps.push(factor(u.f, locale) + MADE[own]);
  else if (alone) {
    // psi, atm and hp: how many of the SI unit
    const si = Object.keys(MADE).find((k) => k !== "Hz" && sameDim(parseUnit(k)!.d, u.d));
    if (!si) return "";
    steps.push(factor(u.f, locale) + si);
  } else if (Math.abs(u.f - 1) > 1e-9 ? !chosen().has(unitText(unit)) : !names.some((n) => named(n))) return "";
  const base = inBase(u.d);
  // 1 Hz is 1/s, and not 1 1/s
  if (unitText(base) !== unitText(unit)) steps.push(base.startsWith("1/") ? factor(u.f, locale).replace(/^1\u202f$/, "") + base : factor(u.f, locale) + base);
  return steps.length ? [`1\u202f${unitText(unit)}`, ...steps.map(unitText)].join(" = ") : "";
}
const unitName = (unit: string) => (unit.trim() === "Ω" ? "ohm" : unit.trim().replace(/Ω$/, "ohm"));

/** The units of a block that a reader can ask about, in the order in which they meet them. */
export function unitsOf(b: Block, locale = "en"): UnitRow[] {
  const values = (w: Record<string, readonly Part[]>) => Object.values(w).flatMap(valuesOf);
  const all: { unit?: string }[] = [
    ...Object.values(b.doc.params ?? {}).filter((p) => !p.hidden && !p.options), ...b.legend, ...b.readouts,
    ...b.equations.flatMap((q) => [...q.terms, ...values(q.words)]), ...(b.log ?? []), { unit: b.doc.view?.scale?.unit },
    ...b.scene.nodes.flatMap((n) => [...values(n.label ?? {}), { unit: typeof n.p.unitOf === "string" ? n.p.unitOf : typeof n.raw.unit === "string" ? n.raw.unit : undefined }]),
    ...b.plots.flatMap((p) => [{ unit: p.yUnit }, ...p.y, ...p.points.flatMap((point) => values(point.label)), ...(p.right ? [p.right] : []), { unit: p.xUnit }]), ...values(b.about),
    ...b.say.flatMap(({ words, ask }) => [
      ...values(words), ...(ask ? [...values(ask.question), ...ask.options.flatMap((o) => [...values(o.text), ...values(o.reply)])] : []),
    ]),
    ...b.learn.flatMap((l) => [...values(l.idea), ...values(l.because)]),
  ];
  const seen = new Set<string>();
  const out: UnitRow[] = [];
  for (const { unit } of all) {
    if (!unit || unit === "1" || seen.has(unitText(unit))) continue;
    seen.add(unitText(unit));
    const row = { unit, made: madeOf(unit, locale), choices: choicesOf(b.doc, unit) };
    const pair = pairOf(b.doc, unit);
    // A restricted list may specify another scale (m to in, for example).
    // Only use a counterpart the author actually offers.
    let system: Pair | undefined;
    if (pair) {
      const side = pair.si === unit ? "us" : "si";
      const other = row.choices.find((v) => unitText(v) === unitText(pair[side]))
        ?? row.choices.find((v) => scales.get(scaleKey(v))?.side === side);
      if (other) system = { ...pair, [side]: other };
    }
    if (row.made || row.choices.length) out.push({ ...row, system });
  }
  // What can be changed goes first
  return [...out.filter((r) => r.choices.length), ...out.filter((r) => !r.choices.length)];
}

/** What is wrong with `units` of a document. */
export function checkUnits(doc: StemDoc, issues: Issue[], used: (unit: string) => boolean, gaps: () => string[]): void {
  for (const [unit, all] of Object.entries(doc.units ?? {})) {
    const path = `units.${unit}`;
    const u = parseUnit(unit);
    if (!u) {
      issues.push({ level: "error", path, message: `"${unit}" is not a unit`, hint: "Write it as the document does, such as kPa or m/s" });
      continue;
    }
    if (!used(unit)) issues.push({ level: "warning", path, message: `Nothing in this document has the unit ${unit}` });
    for (const [i, to] of all.entries()) {
      const v = parseUnit(to);
      if (!v) issues.push({ level: "error", path: `${path}.${i}`, message: `"${to}" is not a unit`, hint: "Write it like bar, km/h or degF" });
      else if (!sameDim(u.d, v.d)) issues.push({ level: "error", path: `${path}.${i}`, message: `${unit} cannot be shown in ${to}. They measure different things` });
      else if (unitText(to) === unitText(unit)) issues.push({ level: "warning", path: `${path}.${i}`, message: `${to} is the unit it has already`, hint: "List only the others" });
    }
    if (unitText(unit) === "K" && all.some((to) => unitText(to) !== "K" && isTemperature(to))) for (const name of gaps()) issues.push({ level: "warning", path, message: `${name} is a difference in K, and would be shown as if it were a temperature`, hint: "Leave out this list, or write the temperatures in degC and only the differences in K" });
  }
}
