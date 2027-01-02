/** Curves of the model: over time, over a place, or over a parameter ("what if"). */
import { realTex } from "./apart.ts";
import { copyEnv, nearest, Scope, symbols, type Ast, type Env, type Fn } from "./expr.ts";
import { figures, isGap, type Gap, type Quantity } from "./shown.ts";
import { compileSide, type Side } from "./side.ts";
import { unitsOf } from "./legend.ts";
import { isForce, speedStop } from "./landed.ts";
import { counts, Sim, tryCompile, type Program } from "./model.ts";
import { light, type RGB, type Tone } from "./look.ts";
import { fiveOf } from "./marking.ts";
import { themeOf } from "./style.ts";
import { checkTex, hold, mathSpans, richText, valuesOf, type Known, type Part } from "./text.ts";
import { tidy } from "./tidy.ts";
import type { Issue, Plot, Series, Text } from "./types.ts";
import { parseUnit, sameDim } from "./units.ts";

export type Way = "line" | "stems" | "bars" | "dots" | "boxes";
export type CSeries = { f: Fn; /** The same for people: 0 where only rounding is left */ read: Fn; src: string; label?: Text;
  /** The author gave this curve its own name, which is then shown next to the symbol */
  named?: boolean;
  tex?: string; unit?: string; /** A difference between two temperatures */ gap?: Gap; tone: Tone; fill: boolean; dash: boolean; /** Another broken line, where a curve of the same colour is dashed already */ pattern?: Pattern; digits: number; step?: number;
  /** 0 holds the value in the curve key back behind a dash until its moment */
  show?: Fn;
  /** Its own horizontal value */
  x?: Fn; inside: boolean; mark: boolean;
  /** How it is drawn, and how wide: pixels, or the unit of the axis for bars */
  as: Way; width?: Fn;
  /** The other end of a band, a bar, a stem or a residual line */
  to?: Fn; between?: [Fn, Fn]; err?: [Fn, Fn]; errX?: [Fn, Fn];
  /** The values of one box */
  sample?: { slot: number; count: Fn };
  /** Only a shaded region, without a line */
  band: boolean;
  /** Against the second axis */
  right: boolean;
  /** Model slots this curve reads directly, for linking */
  deps: number[];
  /** Landing time for an analytical ballistic speed curve without its own body node */
  stop?: (sim: Sim) => number };
export type Pattern = "dots" | "mixed";
/** The words of a name in each language, or under "" when there is only one */
export type Name = Record<string, readonly Part[]>;
/** A point that is not shown has no place, and nothing is drawn or named there */
const shownIf = (show: Fn | undefined, x: Fn): Fn => (show ? (e) => (show(e) > 0.5 ? x(e) : NaN) : x);
export type CPoint = { id: string; x: Fn; y: Fn; label: Name; side: ReturnType<typeof compileSide>;
  /** It goes along with the run, while the curves around it stay as they are */
  moves: boolean };
export type CPlot = {
  id: string; raw: Plot; slot: number; name: string;
  /** What has to be worked out again for each point */
  kind: "time" | "param" | "local";
  from: Fn; to: Fn; x: Fn; /** The same for people: 0 where only rounding is left */ xRead: Fn; y: CSeries[]; /** Where the marker stands, without what rounding leaves */ now?: Fn; range?: [Fn, Fn]; deps: number[];
  /** Over a parameter that changes the motion, and a curve that shows it: the equations are solved again for each point */
  solve: boolean;
  /** One unit is as long along x as along y */
  equal: boolean | "auto";
  /** How many steps the author wants */
  steps?: Fn;
  /** Runs over something that is counted: only whole steps exist, so only those are worked out */
  whole?: { step: number; from: number };
  xUnit?: string; yUnit?: string;
  /** How the value on the x axis is written */
  xAs: Quantity & { digits: number };
  log: { x: boolean; y: boolean };
  /** The plot it stands below */
  under?: string;
  points: CPoint[];
  /** A shared, adjustable position at which to read the curves while paused. */
  probe?: Fn;
  /** Has to be worked out again while time runs */
  lively: boolean;
  /** The formulas of the model that its curves read and that change along its axis, in order */
  along: Program["vars"];
  /** Height in pixels */
  high: number;
  /** The second axis, when a curve uses it */
  right?: { unit?: string; range?: [Fn, Fn]; log: boolean };
  polar?: { zero: number; turn: 1 | -1; angles: "degrees" | "radians" | "none" };
};
/** A name that says no more than the marker does */
const NOW = /^(now|sekarang|kini|saat ini)$/i;
/** A path in space: both axes are lengths in one unit, and each curve has a horizontal value of its own. */
function inSpace(raw: Plot, y: readonly CSeries[], xUnit?: string, yUnit?: string): boolean {
  if (raw.polar || raw.log || raw.under !== undefined || !y.length || y.some((s) => s.right || s.as === "bars" || s.as === "boxes")) return false;
  const own = y.map((s, i) => (raw.y[i] as Series).x);
  if (raw.x === undefined && own.some((x) => x === undefined)) return false;
  const [a, b, m] = [xUnit, yUnit, "m"].map((u) => (u ? parseUnit(u) : undefined));
  return !!a && !!b && !!m && sameDim(a.d, m.d) && sameDim(b.d, m.d) && Math.abs(a.f / b.f - 1) < 1e-9 && y.every((s) => s.unit === undefined || s.unit === yUnit);
}
/** A path that a body takes: the height alone beside its name would be read as the length of the path. */
export const flight = (plot: CPlot): boolean => plot.raw.x !== undefined && plot.equal !== false && plot.kind === "time";
const TONES: Tone[] = ["velocity", "force", "reaction", "acceleration", "moment", "muted"];

/** How far two colours are apart for the eye, in OKLab. Black and white are 1 apart. */
function apart(a: RGB, b: RGB): number {
  const lab = ([r, g, b]: RGB) => {
    const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
/** Below this two thin lines look alike: the blues of a velocity and of a field are 0.077 apart, the reds of a force and an acceleration 0.092 */
const ALIKE = 0.08;
/**
 * Two curves with one look cannot be told apart by their names. A line gets another dash, and dots, stems and
 * bars get another colour. Pieces of one curve and curves with the same name are meant to look the same.
 */
function tellApart(doc: Program["doc"], y: CSeries[], raw: Plot["y"]): void {
  const { tones } = themeOf(doc, light);
  const alike = (a: Tone, b: Tone) => a === b || (!!tones[a] && !!tones[b] && apart(tones[a], tones[b]) < ALIKE);
  const own = (i: number) => (typeof raw[i] === "string" ? undefined : raw[i]);
  const twins = (i: number, k: number) => {
    const [a, b] = [y[i], y[k]];
    return i !== k && a.as === b.as && !a.band && !b.band && a.fill === b.fill && a.inside === b.inside && !(a.between && b.between) && String(own(i)?.width) === String(own(k)?.width) &&
      JSON.stringify(a.label ?? a.src) !== JSON.stringify(b.label ?? b.src) && alike(a.tone, b.tone);
  };
  const lineOf = (s: CSeries) => s.pattern ?? (s.dash ? "dash" : "solid");
  y.forEach((s, i) => {
    if (s.as === "boxes" || s.band) return;
    const before = y.flatMap((_, k) => (k < i && twins(i, k) ? [k] : []));
    if (s.as !== "line") {
      const free = before.length ? TONES.find((t) => !y.some((q) => alike(q.tone, t))) : undefined;
      if (free) s.tone = free;
      return;
    }
    if (!before.some((k) => lineOf(y[k]) === lineOf(s))) return;
    // A dash that the author gave to a later one stays with it
    const taken = new Set(y.flatMap((q, k) => (twins(i, k) && (k < i || q.dash) ? [lineOf(q)] : [])));
    const next = (["dash", "dots", "mixed"] as const).find((d) => !taken.has(d));
    if (!next) return;
    s.dash = true;
    s.pattern = next === "dash" ? undefined : next;
  });
}

export function compilePlots(p: Program, about: Known = () => undefined): { plots: CPlot[]; issues: Issue[] } {
  const { doc } = p;
  const issues: Issue[] = [];
  const info = (name: string) => {
    const v = doc.vars?.[name];
    return doc.params?.[name] ?? doc.states?.[name] ?? doc.lists?.[name] ?? (typeof v === "object" ? v : undefined);
  };
  let units: ReturnType<typeof unitsOf> | undefined;
  const moving = new Set([p.t, ...p.states.map((s) => s.slot), ...p.vars.filter((v) => v.moves).map((v) => v.slot)]);
  const plots = Object.entries(doc.plots ?? {}).map(([id, raw]): CPlot => {
    const path = `plots.${id}`;
    const names = Object.keys(raw.over ?? {});
    if (names.length > 1) issues.push({ level: "error", path: `${path}.over`, message: "A plot runs over one variable" });
    const name = names[0] ?? "t";
    if (name === "t" && !doc.time) issues.push({ level: "error", path: `${path}.over`, message: "There is no time to plot over", hint: 'Add "time", or run over another variable: { "s": [0, "L"] }' });
    if (doc.states?.[name] || doc.vars?.[name] !== undefined) issues.push({ level: "error", path: `${path}.over`, message: `"${name}" is worked out by the model and cannot run freely`, hint: "Run over t, a parameter, or a new name" });
    const own = new Scope(p.scope);
    const known = p.scope.find(name);
    const slot = known ?? own.add(name);
    const kind = name === "t" ? "time" : known === undefined ? "local" : "param";
    const deps = new Set<number>();
    const made = (src: unknown, at: string, scope = own) => {
      const x = tryCompile(src, scope, `${path}.${at}`, issues);
      x?.deps.forEach((d) => deps.add(d));
      return x;
    };
    const c = (src: unknown, at: string, scope = own): Fn => made(src, at, scope)?.f ?? (() => NaN);
    // The name of a point may hold values. One that moves is written again as it goes
    const told = new Set<number>();
    const named = (x: Text, at: string): Name => Object.fromEntries(Object.entries(typeof x === "string" ? { "": x } : x).map(([l, s]) => {
      const words = richText(s, p.scope, about, at, issues);
      for (const v of valuesOf(words)) for (const d of v.deps) told.add(d);
      return [l, words];
    }));
    const checkWords = (x: Text | undefined, at: string) => {
      if (x === undefined) return;
      for (const s of typeof x === "string" ? [x] : Object.values(x)) for (const q of mathSpans(s)) if (q.t === "tex") checkTex(q.s, at, issues);
    };
    checkWords(raw.title, `${path}.title`);
    checkWords(raw.xLabel, `${path}.xLabel`);
    checkWords(raw.yLabel, `${path}.yLabel`);
    checkWords(raw.right?.label, `${path}.right.label`);
    raw.names?.forEach((n, i) => checkWords(n, `${path}.names.${i}`));
    const ends = raw.over?.[name];
    // One curve without a unit among others that share one: it says the same unit when its formula has it
    const said = raw.y.map((s) => {
      const q: Series = typeof s === "string" ? { expr: s } : s;
      return { unit: q.unit ?? info(String(q.expr))?.unit, right: q.axis === "right" };
    });
    const unitAt = (i: number): string | undefined => {
      if (said[i].unit !== undefined) return said[i].unit;
      const [one, ...more] = new Set(said.flatMap((q) => (q.unit !== undefined && q.right === said[i].right ? [q.unit] : [])));
      if (!one || one === "1" || more.length) return undefined;
      const [has, wants] = [(units ??= unitsOf(doc, p.scope))(String((raw.y[i] as Series).expr ?? raw.y[i])), parseUnit(one)];
      const u = has === undefined ? undefined : parseUnit(has);
      return u && wants && sameDim(u.d, wants.d) && Math.abs(u.f / wants.f - 1) < 1e-6 ? one : undefined;
    };
    /** How many whole numbers the axis runs over, at most, when it goes from one to another */
    const most = ends?.slice(0, 2).map((v) => (typeof v === "string" && doc.params?.[v] && counts(doc.params[v]) ? (doc.params[v].max ?? NaN) : Number(v)));
    const few = (raw.x === undefined || raw.x === name) && !!most && most.every(Number.isInteger) && most[1] - most[0] <= DOTS;
    const y = raw.y.map((s, i): CSeries => {
      const q: Series = typeof s === "string" ? { expr: s } : s;
      checkWords(q.label, `${path}.y.${i}.label`);
      const src = String(q.expr);
      const known = info(src);
      const err = (message: string, hint: string, key: string) => issues.push({ level: "error", path: `${path}.y.${i}.${key}`, message, hint });
      const as = q.as ?? (kind === "local" && few && q.to === undefined && q.err === undefined && !q.fill && !q.inside && !raw.polar && addsUp(tryCompile(q.expr, own, "", [])?.ast, name, own) ? "dots" : "line");
      const pair = (v: Series["err"], key: string): [Fn, Fn] | undefined => {
        if (v === undefined) return undefined;
        if (Array.isArray(v)) return [c(v[0], `y.${i}.${key}.0`), c(v[1], `y.${i}.${key}.1`)];
        const one = c(v, `y.${i}.${key}`);
        return [one, one];
      };
      const [index] = Object.keys(q.sample ?? {});
      const inner = index === undefined ? own : new Scope(own);
      const sample = index === undefined ? undefined : { slot: inner.add(index), count: c(q.sample![index], `y.${i}.sample.${index}`) };
      if (as === "boxes" && !sample) err("A box needs the values it stands for", 'Add "sample": { "i": 20 } and use i in `expr`, such as "score[i + 20*k]"', "as");
      if (sample && as !== "boxes") err("`sample` is only for boxes", 'Add "as": "boxes"', "sample");
      if (sample && (index === name || index === "t" || doc.params?.[index] || doc.vars?.[index] !== undefined || doc.states?.[index])) err(`"${index}" already means something`, "Count with another name", "sample");
      if (as === "boxes" && (q.to !== undefined || q.err !== undefined)) err("A box shows its spread already", "Leave `to` and `err` out", q.to === undefined ? "err" : "to");
      if (as === "line" && q.errX !== undefined) err("Error bars along x are for dots", 'Add "as": "dots", and put a plain curve beside them', "errX");
      if (as === "line" && q.to !== undefined && q.err !== undefined) err("`to` and `err` both shade a region", "Keep one. Give each region a curve of its own", "err");
      if (q.axis === "right" && raw.polar) err("A round chart has one scale", "Leave `axis` out", "axis");
      if (raw.polar && (as === "bars" || as === "boxes" || q.errX !== undefined)) err("A round chart draws lines, dots and stems", "Leave `polar` out for this one", q.errX === undefined ? "as" : "errX");
      const band = as === "line" && q.to !== undefined;
      const yCompiled = tryCompile(q.expr, inner, `${path}.y.${i}${typeof s === "string" ? "" : ".expr"}`, issues);
      yCompiled?.deps.forEach((d) => deps.add(d));
      const sDeps = [...(yCompiled?.deps ?? [])].filter((d) => d !== slot && d !== sample?.slot);
      const visible = q.show === undefined ? undefined : tryCompile(q.show, p.scope, `${path}.y.${i}.show`, issues)?.f;
      const force = p.land && kind === "time" && isForce(unitAt(i) ?? raw.yUnit) ? sDeps.filter((d) => moving.has(d)) : [];
      const body = force.length && p.land?.find((l) => force.every((d) => l.own.has(d)));
      const show = body ? (e: Env) => (e[body.mark] ? 0 : visible?.(e) ?? 1) : visible;
      const moved = sDeps.filter((d) => moving.has(d));
      const landedAlready = moved.length > 0 && !!p.land?.some((l) => moved.every((d) => l.own.has(d)));
      const stop = kind === "time" && p.land?.length && yCompiled && !sample && !band && !landedAlready
        ? speedStop(p, yCompiled.f, yCompiled.deps, unitAt(i) ?? raw.yUnit)
        : undefined;
      const label = q.label ?? known?.label;
      const tex = realTex(src, q.tex ?? known?.tex, label);
      return { band, right: q.axis === "right", sample, to: q.to === undefined ? undefined : c(q.to, `y.${i}.to`), between: q.between && [c(q.between[0], `y.${i}.between.0`), c(q.between[1], `y.${i}.between.1`)], err: pair(q.err, "err"), errX: pair(q.errX, "errX"),
        f: yCompiled?.f ?? (() => NaN), read: yCompiled ? tidy(yCompiled, inner) : () => NaN, deps: sDeps, stop, src, label, named: !!q.label, tex, unit: unitAt(i), ...figures(q.digits, about(src), yCompiled?.ast, unitAt(i), about), gap: isGap(src, unitAt(i), info), show, tone: (q.tone as Tone) ?? TONES[i % TONES.length], fill: !!q.fill, dash: !!q.dash, as, width: q.width === undefined ? undefined : c(q.width, `y.${i}.width`), x: q.x === undefined ? undefined : c(q.x, `y.${i}.x`), inside: !!q.inside, mark: as !== "boxes" && (q.mark ?? !band) };
    });
    tellApart(doc, y, raw.y);
    const second = y.find((s) => s.right);
    if (second && y.every((s) => s.right)) issues.push({ level: "error", path: `${path}.y`, message: "Every curve stands on the right axis", hint: "Leave `axis` out for the first one" });
    if (raw.right && !second) issues.push({ level: "error", path: `${path}.right`, message: "No curve uses the right axis", hint: 'Add "axis": "right" to one of `y`' });
    if (raw.polar && raw.under !== undefined) issues.push({ level: "error", path: `${path}.under`, message: "A round chart shares no axis", hint: "Leave `under` out" });
    if (raw.polar && (raw.log === "y" || raw.log === "both")) issues.push({ level: "error", path: `${path}.log`, message: "The distance from the middle does not go in powers of ten", hint: 'Plot decibels, "20*log10(abs(y))", with a `range` such as [-40, 0]' });
    const round = typeof raw.polar === "object" ? raw.polar : {};
    const run = kind === "param" ? doc.params?.[name] : undefined;
    const xSrc = raw.x === undefined ? name : String(raw.x);
    const xUnit = raw.xUnit ?? (raw.x === undefined ? (name === "t" ? (doc.time?.unit ?? "s") : info(name)?.unit) : info(String(raw.x))?.unit);
    const xMade = raw.x === undefined ? undefined : made(raw.x, "x");
    const nowMade = raw.now === undefined ? undefined : made(raw.now, "now");
    // A place that a setting or a counted value gives is written as that value is: n = 25, not 25.0
    const xFigures = figures(undefined, about(xSrc) ?? (raw.x === undefined && nowMade ? about(String(raw.now)) : undefined), raw.x === undefined ? nowMade?.ast : undefined, xUnit, about);
    // The marker of this moment. A point that is only called "Now" there says it twice
    const here = String(raw.now ?? (kind === "local" ? "" : name));
    const twice = (q: { x: unknown; label?: Text }, k: string) => raw.x === undefined && String(q.x) === here && y.some((s) => s.mark) && Object.values(typeof q.label === "object" ? q.label : { "": q.label ?? k }).every((s) => NOW.test(s.trim()));
    const out: CPlot = {
      id, raw, slot, name, kind, whole: run && counts(run) ? { step: run.step!, from: run.min ?? 0 } : few && y.some((s, i) => s.as === "dots" && (raw.y[i] as Series).as === undefined) ? { step: 1, from: 0 } : undefined,
      from: ends ? c(ends[0], `over.${name}.0`) : () => 0,
      to: ends ? c(ends[1], `over.${name}.1`) : (e) => Math.min(p.duration(e), p.held?.(e) ?? Infinity),
      steps: ends?.[2] === undefined ? undefined : c(ends[2], `over.${name}.2`),
      log: { x: raw.log === "x" || raw.log === "both", y: raw.log === "y" || raw.log === "both" }, under: raw.under,
      x: raw.x === undefined ? (e) => e[slot] : (xMade?.f ?? (() => NaN)),
      xRead: raw.x === undefined ? (e) => e[slot] : xMade ? tidy(xMade, own) : () => NaN,
      equal: raw.equal ?? (inSpace(raw, y, xUnit, raw.yUnit ?? y[0]?.unit) ? "auto" : false),
      y, now: raw.now === undefined ? undefined : nowMade ? tidy(nowMade, own) : () => NaN,
      range: raw.range && [c(raw.range[0], "range.0"), c(raw.range[1], "range.1")],
      deps: [], solve: false, along: [], lively: kind === "local", xUnit, xAs: { src: xSrc, unit: xUnit, gap: isGap(xSrc, xUnit, info), ...xFigures },
      yUnit: raw.yUnit ?? y[0]?.unit,
      points: Object.entries(raw.points ?? {}).map(([k, q]) => ({ id: k, x: shownIf(q.show === undefined ? undefined : c(q.show, `points.${k}.show`), c(q.x, `points.${k}.x`)), y: c(q.y, `points.${k}.y`), label: twice(q, k) ? {} : named(q.label ?? k, `${path}.points.${k}.label`), side: compileSide(q.side, own, `${path}.points.${k}.side`, issues, deps), moves: false })),
      high: Math.min(400, Math.max(80, raw.high ?? (raw.polar ? 260 : 148))),
      right: second && { unit: raw.right?.unit ?? second.unit, range: raw.right?.range && [c(raw.right.range[0], "right.range.0"), c(raw.right.range[1], "right.range.1")], log: !!raw.right?.log },
      polar: raw.polar ? { zero: round.zero === "top" ? Math.PI / 2 : 0, turn: round.clockwise ? -1 : 1, angles: round.angles ?? "degrees" } : undefined,
    };
    const pins = Object.values(raw.points ?? {});
    const probe = pins[0]?.x;
    if (kind === "local" && out.now && raw.x === undefined && !out.polar && !y.some((s) => s.x) &&
        typeof probe === "string" && doc.params?.[probe] && probe !== name && pins.every((q) => q.x === probe)) {
      out.probe = out.points[0].x;
    }
    // A curve over time already holds every moment, so time itself does not change it
    const inputs = new Set(p.params.map((s) => s.slot));
    out.solve = kind === "param" && (p.states.some((s) => s.live) || p.drives.has(slot)) && [...deps].some((d) => moving.has(d));
    const read = new Set(deps);
    for (const v of [...p.vars].reverse()) if (read.has(v.slot)) v.deps.forEach((d) => read.add(d));
    const runs = new Set(kind === "time" ? [p.t, ...p.states.map((s) => s.slot)] : [slot]);
    for (const v of p.vars) if ([...v.deps].some((d) => runs.has(d))) runs.add(v.slot);
    // A flow that nobody plays works out its phase from the formulas too
    out.along = kind === "time" && p.states.some((s) => s.live) ? p.vars : p.vars.filter((v) => runs.has(v.slot) && read.has(v.slot));
    const slow = [...p.runs.values()].flatMap((r) => (r.slow && deps.has(r.slow.slot) ? [r.slow.slot] : []));
    if (slow.length && kind === "param") issues.push({ level: "error", path: `${path}.over`, message: "Grains cannot be solved again for each point of a chart over a parameter", hint: "Let the chart run over t, and let the reader move the slider" });
    const goes = [...told].filter((d) => moving.has(d));
    // A slow run fills its curves in as more of it is known
    if (goes.length || slow.length) out.lively = true;
    // A curve over a setting that reads what moves is drawn for this moment. It follows the time, unless each point of it is a run of its own
    const runsOn = kind === "param" && !out.solve ? [p.t, ...p.states.map((s) => s.slot)].filter((d) => read.has(d)) : [];
    if (runsOn.length) out.lively = true;
    if (!out.lively) for (const q of out.points) {
      const { x, y, show } = raw.points![q.id];
      q.moves = [x, y, ...(show === undefined ? [] : [show])].some((src) => [...(tryCompile(src, own, "", [])?.deps ?? [])].some((d) => moving.has(d)));
    }
    if (kind === "time" || kind === "param") out.deps = [...new Set([...inputs, ...goes, ...slow, ...runsOn])];
    else out.deps = [...new Set([...deps, ...told])].filter((d) => d !== slot && (moving.has(d) || inputs.has(d) || slow.includes(d) || p.vars.some((v) => v.slot === d)));
    return out;
  });
  for (const c of plots) {
    if (c.under === undefined) continue;
    const path = `plots.${c.id}.under`;
    const top = plots.find((q) => q.id === c.under);
    if (!top) {
      const near = nearest(c.under, plots.map((q) => q.id));
      issues.push({ level: "error", path, message: `There is no plot "${c.under}"`, hint: near && `Did you mean "${near}"?` });
      continue;
    }
    const seen = new Set([c.id]);
    for (let q: CPlot | undefined = top; q; q = plots.find((w) => w.id === q!.under)) {
      if (seen.has(q.id)) {
        issues.push({ level: "error", path, message: `"${c.id}" and "${c.under}" stand below each other`, hint: "Leave `under` out of the upper one" });
        break;
      }
      seen.add(q.id);
    }
    if (top.polar) issues.push({ level: "error", path, message: `"${c.under}" is a round chart and shares no axis`, hint: "Leave `under` out" });
    else if (top.name !== c.name) issues.push({ level: "error", path, message: `"${c.under}" runs over ${top.name} and this plot over ${c.name}, so they cannot share an axis`, hint: "Give both the same `over`" });
    else if (top.log.x !== c.log.x) issues.push({ level: "error", path, message: "One of the two has a log axis along x", hint: "Give both the same `log`" });
  }
  return { plots, issues };
}
/** Plots that share an x axis, each group from the top down. One whose partner is not here stands alone. */
export function stacks(plots: readonly CPlot[]): CPlot[][] {
  const here = new Map(plots.map((p) => [p.id, p]));
  const top = (p: CPlot): CPlot => {
    let q = p;
    for (let k = 0; k < plots.length && q.under !== undefined && here.has(q.under); k++) q = here.get(q.under)!;
    return q;
  };
  const out = new Map<string, CPlot[]>();
  for (const p of plots) if (top(p) === p) out.set(p.id, [p]);
  for (const p of plots) if (top(p) !== p) out.get(top(p).id)?.push(p);
  return [...out.values()];
}

/** So many points still stand apart along an axis */
const DOTS = 80;
/**
 * Whether a formula adds up terms, and a name says how many: in the bounds of the sum, or in a condition on its counter.
 * Between two whole numbers such a formula tells nothing, and a line through there would show false values.
 */
function addsUp(n: Ast | undefined, name: string, scope: Scope, inSum = false, deep = 0): boolean {
  if (!n || deep > 8) return false;
  const go = (a: Ast, s = inSum) => addsUp(a, name, scope, s, deep);
  const has = (a: Ast) => symbols(a).has(name);
  if (n.k === "un" || n.k === "keep") return go(n.a);
  if (n.k === "bin") return (inSum && ["<", ">", "<=", ">=", "=="].includes(n.op) && has(n.a) !== has(n.b)) || go(n.a) || go(n.b);
  if (n.k === "cond") return go(n.c) || go(n.a) || go(n.b);
  if (n.k === "at") return go(n.i);
  if (n.k !== "call") return false;
  if (n.fn === "sum") return n.args.slice(1, 3).some(has) || (!!n.args[3] && go(n.args[3], true));
  if (n.args.some((a) => go(a))) return true;
  // A function of the document: what it does with the argument that gets the name
  const f = scope.fns.get(n.fn);
  return !!f && !f.native && n.args.some((a, i) => a.k === "sym" && a.name === name && addsUp(f.ast, f.args[i], scope, inSum, deep + 1));
}

export type Curves = {
  /** Horizontal values, for the curves that have none of their own */
  xs: Float64Array;
  /** The running variable at each of them */
  run: Float64Array;
  /** The horizontal values of each curve */
  xss: Float64Array[]; ys: Float64Array[]; x: [number, number]; y: [number, number];
  points: { id: string; x: number; y: number; label: Name; side?: Side }[];
  /** What else stands at each sample of a curve: the other end, the ends of error bars, and boxes */
  more: (More | undefined)[];
  /** The second vertical axis */
  y2?: [number, number];
  now: { x: number; /** The place of the marker on each curve */ xs: number[]; y: number[] } | null;
};

export type More = {
  to?: Float64Array;
  /** Lower and upper end, as values */
  err?: [Float64Array, Float64Array]; errX?: [Float64Array, Float64Array];
  /** Whisker, quartile, median, quartile, whisker of each box, and what lies outside */
  box?: { five: Float64Array; out: number[] }[];
};

const N = 240;
/** A bend that differs from a straight line by less than this share of the height of a chart is not seen: a quarter of a pixel */
const FINE = 0.002;
/** Between two even samples there are at most this many steps, and in all curves of one pass this many samples more */
const PARTS = 8;
const MORE = 2 * N;
/** Stems and bars where nothing says how many */
const FEW = 24;
const single = (s: CSeries) => s.as !== "line";
/** Formulas that came after a model was made give a later one more names, so its values may need more room */
const roomFor = (given: Env, e: Env): Env => (given.length < e.length ? copyEnv(e) : given);
const copyInto = (into: Env, from: Env) => {
  into.set(from);
  into.fields = from.fields;
  // A copy: what a sample works out is not what the block shows
  if (!from.lists) into.lists = undefined;
  else {
    const lists = (into.lists ??= new Map());
    lists.clear();
    for (const [mark, made] of from.lists) lists.set(mark, made);
  }
  into.reach = from.reach;
  into.soon = from.soon;
  into.flat = from.flat;
};
/** Works out the curves of a plot, and where the marker is now. */
export function samplePlot(c: CPlot, sim: Sim, given: Env, n = N): Omit<Curves, "now"> {
  sim.ready();
  const { e, p } = sim;
  const scratch = roomFor(given, e);
  copyInto(scratch, e);
  const t = e[p.t];
  const [from, rawTo] = [c.from(e), c.to(e)];
  const stopOf = (s: CSeries) => {
    const end = sim.stops(s.deps);
    return Number.isFinite(end) ? end : (s.stop?.(sim) ?? Infinity);
  };
  const stops = c.kind === "time" && p.land && sim.rest ? c.y.map(stopOf) : undefined;
  const b = !c.raw.over && stops ? Math.min(p.duration(e), Math.max(rawTo, ...stops.filter(Number.isFinite))) : rawTo;
  // An axis in powers of ten has no zero
  const even = c.log.x && (c.raw.x === undefined || !!c.polar);
  const a = even && !(from > 0) ? b * 1e-4 : from;
  const { whole } = c;
  const said = c.steps && Math.max(1, Math.min(2000, Math.round(c.steps(e)) || 1));
  const lone = c.y.some(single);
  // A parameter that runs changes the solution of the equations too, so they are solved again
  const other = c.solve ? sweep(sim) : null;
  const xss: Float64Array[] = [];
  const ys: Float64Array[] = [];
  const more: (More | undefined)[] = c.y.map((s) => (s.to || s.err || s.errX || s.sample ? {} : undefined));
  const limits = c.y.map((s) => s.between && ([s.between[0](e), s.between[1](e)] as const));
  let main: { xs: Float64Array; run: Float64Array } | undefined;
  // Where a point that goes along will come, so that the axis has room for it from the start
  const goes = c.kind === "time" ? c.points.filter((q) => q.moves) : [];
  const far = goes.map((): [number, number] => [Infinity, -Infinity]);
  const pass = (n: number, at: (i: number) => number, of: (s: CSeries) => boolean, had?: { from: (i: number) => number; run: Float64Array; xs: Float64Array }) => {
    const run = new Float64Array(n + 1);
    // What the even samples have worked out already is taken over
    const old = had && { ys: [...ys], xss: [...xss], more: [...more] };
    const xs = new Float64Array(n + 1);
    c.y.forEach((s, k) => {
      if (!of(s)) return;
      ys[k] = new Float64Array(n + 1);
      xss[k] = s.x ? new Float64Array(n + 1) : xs;
      const m = old && more[k] ? (more[k] = {}) : more[k];
      if (!m) return;
      const two = (): [Float64Array, Float64Array] => [new Float64Array(n + 1), new Float64Array(n + 1)];
      if (s.to) m.to = new Float64Array(n + 1);
      if (s.err) m.err = two();
      if (s.errX) m.errX = two();
      if (s.sample) m.box = [];
    });
    for (let i = 0; i <= n; i++) {
      const v = (run[i] = at(i));
      const j = had ? had.from(i) : -1;
      if (j >= 0) {
        xs[i] = had!.xs[j];
        for (let k = 0; k < c.y.length; k++) {
          if (!of(c.y[k])) continue;
          ys[k][i] = old!.ys[k][j];
          if (c.y[k].x) xss[k][i] = old!.xss[k][j];
          const [m, w] = [more[k], old!.more[k]];
          if (m?.to) m.to[i] = w!.to![j];
          if (m?.err) for (const q of [0, 1]) m.err[q][i] = w!.err![q][j];
        }
        continue;
      }
      let q = scratch;
      if (c.kind === "time") sim.fill(scratch, v, c.along);
      else if (other) {
        other.set(c.name, v);
        q = other.at(t);
      } else {
        scratch[c.slot] = v;
        if (c.kind === "param") for (const w of c.along) scratch[w.slot] = w.f(scratch);
      }
      xs[i] = c.x(q);
      if (!main) for (let k = 0; k < goes.length; k++) {
        const v = goes[k].y(q);
        if (Number.isFinite(v)) [far[k][0], far[k][1]] = [Math.min(far[k][0], v), Math.max(far[k][1], v)];
      }
      for (let k = 0; k < c.y.length; k++) {
        const s = c.y[k];
        if (!of(s)) continue;
        const [lim, m] = [limits[k], more[k]];
        const x = s.x ? (xss[k][i] = s.x(q)) : xs[i];
        // A little over the edge is still on it
        const y = stops && v > stops[k] + 1e-12 * Math.max(1, Math.abs(b - a)) ? NaN : lim && !(v >= lim[0] - 1e-9 * Math.abs(b - a) && v <= lim[1] + 1e-9 * Math.abs(b - a)) ? NaN : s.sample ? 0 : s.f(q);
        ys[k][i] = y;
        if (!m) continue;
        if (m.to) m.to[i] = s.to!(q);
        if (m.err) [m.err[0][i], m.err[1][i]] = [y - Math.abs(s.err![0](q)), y + Math.abs(s.err![1](q))];
        if (m.errX) [m.errX[0][i], m.errX[1][i]] = [x - Math.abs(s.errX![0](q)), x + Math.abs(s.errX![1](q))];
        if (m.box) {
          const { slot, count } = s.sample!;
          const all: number[] = [];
          const many = y === y ? Math.min(1000, Math.round(count(q))) : 0;
          for (let w = 0; w < many; w++) {
            q[slot] = w;
            all.push(s.f(q));
          }
          m.box[i] = fiveOf(all);
          ys[k][i] = m.box[i].five[2];
        }
      }
    }
    if (had && main?.run === had.run) main = { xs, run };
    main ??= { xs, run };
    return { xs, run };
  };
  /**
   * Even samples, and more of them only where a curve bends more than these can show. Each point that is another run
   * of the equations costs too much for that.
   */
  const bent = (m: number, at: (i: number) => number, of: (s: CSeries) => boolean) => {
    // Include each impact in the shared timeline. Otherwise the line stops one
    // sample short of its marker, particularly on a short flight beside a long one.
    if (stops) {
      const ends = stops.filter((t, i) => of(c.y[i]) && t > at(0) && t < at(m));
      if (ends.length) {
        const times = [...new Set([...Array.from({ length: m + 1 }, (_, i) => at(i)), ...ends])].sort((a, b) => a - b);
        m = times.length - 1;
        at = (i) => times[i];
      }
    }
    const even = pass(m, at, of);
    if (n !== N || said || other) return;
    const parts = partsOf(c, even.xs, xss, ys, of);
    if (!parts) return;
    const run: number[] = [];
    const from: number[] = [];
    for (let i = 0; i <= m; i++) {
      run.push(even.run[i]);
      from.push(i);
      for (let k = 1; i < m && k < parts[i]; k++) {
        run.push(even.run[i] + ((even.run[i + 1] - even.run[i]) * k) / parts[i]);
        from.push(-1);
      }
    }
    pass(run.length - 1, (i) => run[i], of, { from: (i) => from[i], ...even });
  };
  /** Steps of a fixed size from the first one that lies in the range */
  const steps = (first: number, step: number, most: number, of: (s: CSeries) => boolean) => {
    const jump = step * Math.max(1, Math.ceil((b - first) / step / most));
    pass(Math.max(0, Math.floor((b - first) / jump + 1e-9)), (i) => first + i * jump, of);
  };
  const all = () => true;
  const own = (s: CSeries) => !single(s) && !!s.between;
  const curve = (s: CSeries) => !single(s) && !s.between;
  if (whole) steps(whole.from + Math.ceil((a - whole.from) / whole.step - 1e-9) * whole.step, whole.step, n, all);
  else {
    const m = said && !lone ? said : n;
    if (c.y.some(curve) || !lone) bent(m, even ? (i) => a * (b / a) ** (i / m) : (i) => a + ((b - a) * i) / m, curve);
    // A piece of a curve begins and ends exactly at its limits
    c.y.forEach((s, k) => {
      if (!own(s)) return;
      const [lo, hi] = [Math.max(a, Math.min(limits[k]![0], b)), Math.min(b, Math.max(limits[k]![1], a))];
      bent(m, !(hi > lo) ? () => NaN : even ? (i) => (i === m ? hi : lo * (hi / lo) ** (i / m)) : (i) => (i === m ? hi : lo + ((hi - lo) * i) / m), (q) => q === s);
    });
    if (lone) {
      const step = c.kind === "param" ? p.doc.params?.[c.name]?.step : c.kind === "local" ? 1 : undefined;
      // From 1 to 40 in 40 steps: the author has counted the stems and not the steps between them
      const count = said === b - a + 1 && Number.isInteger(a) && c.kind === "local" ? said - 1 : said;
      if (count) pass(count, (i) => a + ((b - a) * i) / count, single);
      else if (step && (b - a) / step >= 1 && (b - a) / step <= 400) steps(Math.ceil(a / step - 1e-9) * step, step, 400, single);
      else pass(FEW, (i) => a + ((b - a) * i) / FEW, single);
    }
  }
  const { xs, run } = main!;
  const points = c.points.map((q) => ({ id: q.id, x: q.x(e), y: q.y(e), label: Object.fromEntries(Object.entries(q.label).map(([l, ps]) => [l, hold(ps, e)])), side: q.side(e) }));
  const good = (v: number, log: boolean) => Number.isFinite(v) && (!log || v > 0);
  const y2 = c.right && (c.right.range ? ([c.right.range[0](e), c.right.range[1](e)] as [number, number]) : reach(c, ys, more, true, c.right.log, e));
  let [lo, hi] = [Infinity, -Infinity];
  if (c.range) [lo, hi] = [c.range[0](e), c.range[1](e)];
  else [lo, hi] = reach(c, ys, more, false, c.log.y, e, [...points.map((q) => q.y), ...far.flat()]);
  // The name of a point at the top needs room above it, and one that has to stand below needs room there
  if (!c.range && !c.polar && hi > lo && (!c.log.y || lo > 0)) for (const [i, q] of points.entries()) {
    // One that goes along finds room at its side
    if (goes.includes(c.points[i])) continue;
    if (Number.isFinite(q.y) && (!c.log.y || q.y > 0) && Object.values(q.label).some((ps) => ps.length) && q.side !== "left" && q.side !== "right") {
      const share = 20 / Math.max(60, c.high - 40);
      if (c.log.y) {
        const by = (hi / lo) ** share;
        if (q.side !== "bottom") hi = Math.max(hi, q.y * by);
        else lo = Math.min(lo, q.y / by);
        continue;
      }
      const room = (hi - lo) * share;
      if (q.side !== "bottom") hi = Math.max(hi, q.y + room);
      // An axis that starts at zero stays there
      if (q.side === "bottom" || (!q.side && q.y < 0)) lo = Math.min(lo, q.y - room);
    }
  }
  if (c.log.y && !(lo > 0)) lo = hi > 0 ? hi * 1e-4 : ((hi = 10), 1);
  let [x0, x1] = [Infinity, -Infinity];
  // A place that no curve uses, such as the running number of a cycle, does not stretch the axis
  for (const q of c.y.length && c.y.every((s) => s.x) ? xss : [xs, ...xss]) for (const v of q) if (good(v, c.log.x)) [x0, x1] = [Math.min(x0, v), Math.max(x1, v)];
  for (const m of more) for (const vs of m?.errX ?? []) for (const v of vs) if (good(v, c.log.x)) [x0, x1] = [Math.min(x0, v), Math.max(x1, v)];
  // The first and the last bar have a half that sticks out, and a stem at the edge looks like the axis
  if (!c.log.x) {
    let room = 0;
    c.y.forEach((s, k) => {
      if (s.as === "bars" || s.as === "boxes") room = Math.max(room, 0.5 * Math.max(s.width?.(e) || 0, gapOf(xss[k])));
      else if (s.as === "stems" && c.kind !== "time") room = Math.max(room, (x1 - x0) * 0.03);
    });
    [x0, x1] = [x0 - room, x1 + room];
  }
  if (!Number.isFinite(x0)) [x0, x1] = c.log.x ? [1, 10] : [0, 1];
  if (!(x1 > x0)) [x0, x1] = c.log.x ? [x0 / 2, x0 * 2] : [x0 - 1, x0 + 1];
  // A path that stays on a straight line has as much room on both sides of it
  if (c.equal === true && !c.range && !c.log.y && c.y.every((s, k) => !s.right && ys[k].every((v) => !Number.isFinite(v) || Math.abs(v - ys[0][0]) <= 1e-9 * (x1 - x0)))) {
    const mid = ys[0]?.[0];
    if (Number.isFinite(mid) && !c.log.x) [lo, hi] = [mid - (x1 - x0) / 6, mid + (x1 - x0) / 6];
  }
  return { xs, run, xss, ys, more, y2, points, x: [x0, x1], y: [lo, hi] };
}
/**
 * How many steps each interval between two even samples needs, or nothing when all are fine. The second difference of
 * three neighbours tells how far the curve leaves the straight line between two of them.
 */
function partsOf(c: CPlot, xs: Float64Array, xss: readonly Float64Array[], ys: readonly Float64Array[], of: (s: CSeries) => boolean): Uint8Array | undefined {
  const m = xs.length - 1;
  const out = new Uint8Array(m).fill(1);
  const spanOf = (vs: readonly ArrayLike<number>[], log: boolean): number => {
    let [lo, hi] = [Infinity, -Infinity];
    for (const q of vs) for (let i = 0; i < q.length; i++) if (Number.isFinite(q[i]) && (!log || q[i] > 0)) [lo, hi] = [Math.min(lo, q[i]), Math.max(hi, q[i])];
    return log ? Math.log10(hi / lo) : hi - lo;
  };
  const look = (vs: Float64Array, log: boolean, span: number) => {
    if (!(span > 0)) return;
    const f = log ? Math.log10 : (v: number) => v;
    let [a, b] = [f(vs[0]), f(vs[1])];
    for (let i = 1; i < m; i++) {
      const d = f(vs[i + 1]);
      const off = Math.abs(a - 2 * b + d) / 8 / span;
      if (off > FINE && off < Infinity) {
        const k = Math.min(PARTS, Math.ceil(Math.sqrt(off / FINE)));
        if (k > out[i - 1]) out[i - 1] = k;
        if (k > out[i]) out[i] = k;
      }
      [a, b] = [b, d];
    }
  };
  for (const right of [false, true]) {
    const all = c.y.flatMap((s, k) => (of(s) && s.right === right ? [k] : []));
    const log = !c.polar && (right ? !!c.right?.log : c.log.y);
    const span = spanOf(all.map((k) => ys[k]), log);
    for (const k of all) look(ys[k], log, span);
  }
  // A path bends along x too
  const paths = c.y.flatMap((s, k) => (of(s) && s.x ? [xss[k]] : [])).concat(c.raw.x === undefined || c.polar ? [] : [xs]);
  const wide = spanOf(paths, c.log.x);
  for (const q of paths) look(q, c.log.x, wide);
  let extra = 0;
  for (const k of out) extra += k - 1;
  if (!extra) return undefined;
  // Where there are too many, each interval gets its share
  if (extra > MORE) for (let i = 0, had = 0, given = 0; i < m; i++) {
    had += out[i] - 1;
    const upTo = Math.floor((had * MORE) / extra);
    out[i] = 1 + upTo - given;
    given = upTo;
  }
  return out;
}
/** The values that the curves of one axis reach, with some room, and with everything that stands around them. */
function reach(c: CPlot, ys: readonly Float64Array[], more: readonly (More | undefined)[], right: boolean, log: boolean, e: Env, extra: readonly number[] = []): [number, number] {
  let [lo, hi] = [Infinity, -Infinity];
  const see = (vs: ArrayLike<number>) => {
    for (let i = 0; i < vs.length; i++) if (Number.isFinite(vs[i]) && (!log || vs[i] > 0)) [lo, hi] = [Math.min(lo, vs[i]), Math.max(hi, vs[i])];
  };
  c.y.forEach((s, k) => {
    if (s.right !== right) return;
    see(ys[k]);
    const m = more[k];
    if (m?.to) see(m.to);
    m?.err?.forEach(see);
    m?.box?.forEach((q) => (see(q.five), see(q.out)));
    if (!log && !s.to && (s.fill || s.as === "stems" || s.as === "bars")) see([0]);
  });
  see(extra);
  // Dots and thick lines go on around their value. The lowest chart has a field of 60 pixels
  const wide = Math.max(0, ...c.y.flatMap((s) => (s.right !== right || s.as === "bars" || s.as === "boxes" || s.band ? [] : [((s.as === "line" ? (s.width?.(e) || 2) / 2 : Math.min(40, s.width?.(e) || 2.8) + (s.as === "stems" ? 1.4 : 0)) + 1) / 60])));
  // A round chart begins in the middle. What is below zero lies on the other side
  if (c.polar) return [0, Math.max(Math.abs(lo), Math.abs(hi)) || 1];
  if (!Number.isFinite(lo)) return log ? [1, 10] : [0, 1];
  if (log) {
    // What is a million million times smaller says nothing more
    lo = Math.max(lo, hi * 1e-12);
    const pad = Math.max(1.12, (hi / lo) ** 0.05);
    return [lo / pad, hi * pad];
  }
  // A curve that differs from a level one only by rounding is level. Its last digits are no scale
  const flat = hi - lo <= 1e-9 * Math.max(Math.abs(lo), Math.abs(hi));
  const pad = (flat ? 0 : (hi - lo) * Math.max(0.06, wide)) || Math.abs(hi) * 0.1 || 1;
  return [Math.abs(lo) > 1e-12 * Math.max(1, Math.abs(hi)) || lo < 0 ? lo - pad : lo, hi + pad];
}
/** The last sample that is not after `v`. The samples of a curve are not evenly spaced where it bends. */
export function lastAt(run: ArrayLike<number>, v: number): number {
  let [lo, hi] = [0, run.length - 1];
  if (v < run[0]) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (run[mid] <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
/** The smallest distance between two neighbours. */
export function gapOf(xs: ArrayLike<number>): number {
  let g = Infinity;
  for (let i = 1; i < xs.length; i++) {
    const d = Math.abs(xs[i] - xs[i - 1]);
    if (d > 0) g = Math.min(g, d);
  }
  return Number.isFinite(g) ? g : 1;
}
function sweep(sim: Sim): Sim {
  const s = new Sim(sim.p, sim.e.soon);
  s.rest = sim.rest;
  for (const { name, slot } of sim.p.params) s.set(name, sim.e[slot]);
  return s;
}
const place = (c: CPlot, q: Env, live: Env) => {
  const x = c.xRead(q);
  const xs = c.y.map((s) => (s.x ? s.x(q) : x));
  const y = c.y.map((s, i) => {
    if (s.show && !(s.show(live) > 0)) return (xs[i] = NaN);
    if (!s.mark || (s.between && !(q[c.slot] >= s.between[0](q) && q[c.slot] <= s.between[1](q)))) return NaN;
    return s.read(q);
  });
  return { x, xs, y };
};
/** The marker: the state of the model right now, on its own curve. */
export function markerOf(c: CPlot, sim: Sim, given: Env, paused = false): Curves["now"] {
  const { e, p } = sim;
  if (c.kind === "local" && !c.now) return null;
  if (c.now && c.solve) {
    const other = sweep(sim);
    other.set(c.name, c.now(e));
    const q = other.at(e[p.t]);
    return place(c, q, e);
  }
  sim.ready();
  const scratch = roomFor(given, e);
  copyInto(scratch, e);
  if (c.now) {
    const probe = paused && c.probe ? c.probe(e) : NaN;
    scratch[c.slot] = Number.isFinite(probe) && probe >= c.from(e) && probe <= c.to(e) ? probe : c.now(e);
    if (c.kind === "time") sim.fill(scratch, scratch[c.slot], c.along);
    else if (c.kind === "param") for (const w of c.along) scratch[w.slot] = w.f(scratch);
  }
  const out = place(c, scratch, e);
  // The marker of a body that has landed rests where its curve ends
  if (c.kind === "time" && p.land) {
    const now = scratch[c.slot];
    let last = -Infinity;
    c.y.forEach((s, i) => {
      const a = sim.stops(s.deps);
      const end = Number.isFinite(a) ? a : (sim.rest ? (s.stop?.(sim) ?? Infinity) : Infinity);
      last = Math.max(last, end);
      if (!(now > end) || !Number.isFinite(out.xs[i])) return;
      const q = place(c, sim.fill(scratch, end, c.along), e);
      [out.xs[i], out.y[i]] = [q.xs[i], q.y[i]];
    });
    if (c.raw.x === undefined && now > last && Number.isFinite(last)) out.x = last;
  }
  return out;
}
/** Ticks along the bottom of a chart `w` pixels wide, few enough that long numbers keep apart. */
export function ticksAcross(lo: number, hi: number, w: number, whole = false): number[] {
  for (let n = w < 300 ? 3 : 5; ; n--) {
    let at = ticks(lo, hi, n);
    // Between the third and the fourth there is nothing to point at
    if (whole && at.some((v) => v % 1)) at = at.filter((v) => !(v % 1));
    const long = Math.max(...at.map((v) => (+v.toPrecision(4)).toLocaleString("en").length)) * 7.5;
    // A number at the end of the axis stands left of its mark, so it comes closer to the one before
    const last = at.at(-1)! > hi - (hi - lo) * 0.03 ? 1.5 : 1;
    const gap = at.length > 1 ? ((at[1] - at[0]) / (hi - lo)) * w * 0.85 : Infinity;
    if (n < 2 || (at.length * (long + 10) <= w * 0.85 && gap >= long * last + 5)) return at;
  }
}
/** Round values for an axis. */
export function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / n;
  if (!(raw > 0) || !Number.isFinite(raw)) return [lo];
  const p = 10 ** Math.floor(Math.log10(raw));
  const s = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw * 0.999)! * p;
  // A step below the last digit of the numbers would never arrive at the end
  if (s < Math.max(Math.abs(lo), Math.abs(hi)) * 1e-13) return [lo];
  const out: number[] = [];
  for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-9; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v);
  return out;
}
/** Round values for an axis in powers of ten: the powers, or 1, 2 and 5 of each where it is short. */
export function ticksLog(lo: number, hi: number, n = 4): number[] {
  const [a, b] = [Math.ceil(Math.log10(lo) - 1e-9), Math.floor(Math.log10(hi) + 1e-9)];
  const out: number[] = [];
  if (b - a >= 2 || Math.log10(hi / lo) >= 2.3) {
    const jump = Math.max(1, Math.ceil((b - a + 1) / n));
    for (let k = Math.ceil(a / jump) * jump; k <= b; k += jump) out.push(+`1e${k}`);
    return out;
  }
  for (let k = a - 1; k <= b; k++) for (const m of [1, 2, 5]) {
    const v = m * 10 ** k;
    if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(+v.toPrecision(12));
  }
  return out.length > 1 ? out : ticks(lo, hi, n);
}
