/**
 * Bodies that come down to the ground of a scene and, in the formulas, go on below it. Nothing says that they stop there,
 * as the author only drew a line or a slab and called it the ground. On the page such a body lies where it came down: what
 * moves it stands still from then on, and so do its values. Its forces are gone. The model itself goes on, so that checks,
 * answers to an assistant and whoever asks for a later moment get what the formulas say. `hold.ts` ends play when the last
 * body is down.
 */
import { copyEnv, Scope, type Ast, type Env, type Fn } from "./expr.ts";
import { Sim, tryCompile, varOf, type Landing, type Program } from "./model.ts";
import { alikeOf, TURNED } from "./parts.ts";
import { pick } from "./text.ts";
import type { SceneNode, StemDoc, Text } from "./types.ts";
import { parseUnit, sameDim } from "./units.ts";

const NAME = /^(the |level )?(ground|floor|turf|grass|lawn|field|tanah|lantai|rumput)\b/i;
/** Kinds that fall, and paths of what falls */
const FALLS = new Set(["sphere", "box", "cylinder", "trail"]);
const STEPS = 90;

type Raw = Record<string, unknown>;
/** The places as the author wrote them, by those that replace them */
const wrote = new WeakMap<object, unknown>();
/** What the author wrote as the place of a node. Whoever compares places asks here. */
export const writtenAt = (at: unknown): unknown => (typeof at === "object" && at !== null ? (wrote.get(at) ?? at) : at);
type Same = (src: unknown) => number;
const numbers = (q: unknown, same?: Same): number[] | undefined => {
  if (!Array.isArray(q)) return undefined;
  const out = q.map((v) => (v === "" || v === undefined ? NaN : Number.isFinite(Number(v)) ? Number(v) : same ? same(v) : NaN));
  return out.every(Number.isFinite) ? out : undefined;
};

/** The value of a formula that is the same at every setting, such as the top of a slab that grows downwards. Else NaN. */
function sameAlways(program: Program): Same {
  const sim = new Sim(program, 2);
  const start = program.params.map((p) => [p.name, program.doc.params![p.name]] as const);
  const many = [{}, ...start.flatMap(([n, q]) => [q.min, q.max].flatMap((v) => (v === undefined ? [] : [{ [n]: v }])))] as Record<string, number>[];
  const moves = new Set([program.t, ...program.states.map((s) => s.slot), ...program.vars.filter((v) => v.moves).map((v) => v.slot)]);
  return (src) => {
    const c = tryCompile(src, new Scope(program.scope), "", []);
    if (!c || [...c.deps].some((d) => moves.has(d))) return NaN;
    const all = many.map((set) => {
      for (const [n, q] of start) sim.set(n, set[n] ?? q.value);
      void sim.duration;
      return [c.f(sim.e), Math.max(0, ...[...c.deps].map((d) => Math.abs(sim.e[d])).filter(Number.isFinite))];
    });
    return all.every(([v, big]) => Math.abs(v - all[0][0]) <= 1e-9 * Math.max(1e-9, big, Math.abs(v))) ? (Math.abs(all[0][0]) < 1e-9 ? 0 : all[0][0]) : NaN;
  };
}
/** Which of the three numbers of its place is the height, for a node that is in no group. */
const upOf = (n: SceneNode): 1 | 2 | undefined => (n.on !== undefined || n.repeat ? undefined : n.in === undefined ? 1 : n.in === TURNED ? 2 : undefined);

/** The top of a slab whose place and thickness are formulas. */
const topOf = (raw: Raw, up: number, same: Same): number | undefined => {
  const [at, size] = [(raw.at as unknown[] | undefined)?.[up] ?? 0, (raw.size as unknown[] | undefined)?.[up]];
  if (size === undefined || (typeof at === "number" && typeof size === "number")) return undefined;
  const v = same(`(${at}) + (${size})/2`);
  return Number.isFinite(v) ? v : undefined;
};

/** The lowest height of flat axes that begin at 0: a path that is drawn in them starts and ends on that line. */
function baseOf(doc: StemDoc): number | undefined {
  const all = Object.values(doc.nodes).filter((n) => n.type === "axes");
  const [raw] = all as unknown as Raw[];
  if (all.length !== 1 || upOf(all[0]) !== 1 || raw.rot !== undefined || raw.z !== undefined || !Array.isArray(raw.y) || Number(raw.y[0]) !== 0) return undefined;
  return numbers([(raw.at as unknown[] | undefined)?.[1] ?? 0])?.[0];
}

/**
 * Heights at which a level line or slab is drawn, under any name. It is the ground of a body that starts on it, goes up, and
 * comes down through it for good. So it is told from what happens there, and not from what the author called it.
 */
function drawnLevels(doc: StemDoc, same: Same): number[] {
  const out = new Set<number>();
  for (const n of Object.values(doc.nodes)) {
    const raw = n as unknown as Raw;
    const up = upOf(n);
    if (!up || raw.rot !== undefined) continue;
    const ends = n.type === "line" && Array.isArray(raw.points) && raw.points.length >= 2 ? raw.points as unknown[] : n.type === ("ground" as string) ? [raw.from, raw.to] : undefined;
    const ys = ends?.map((q) => Number(Array.isArray(q) ? (q[up] ?? 0) : NaN));
    const wide = ends && new Set(ends.map((q) => String(Array.isArray(q) ? q[0] : q))).size > 1;
    if (ys && wide && ys.every((y) => y === ys[0])) out.add(ys[0]);
    const [at, size] = [numbers([(raw.at as unknown[] | undefined)?.[up] ?? 0], same), numbers([(raw.size as unknown[] | undefined)?.[up]], same)];
    if (n.type === "box") out.add(topOf(raw, up, same) ?? (at && size ? at[0] + size[0] / 2 : NaN));
  }
  return [...out].filter(Number.isFinite);
}

/** The heights of all that the scene calls its ground. */
function namedLevels(doc: StemDoc, same: Same): number[] {
  return Object.entries(doc.nodes).flatMap(([id, n]) => {
    const raw = n as unknown as Raw;
    const up = upOf(n);
    const label = raw.label as Text | undefined;
    if (!up || raw.rot !== undefined || raw.show !== undefined || !(n.type === ("ground" as string) || NAME.test(id) || (label && NAME.test(pick(label))))) return [];
    if (n.type === "line" && Array.isArray(raw.points) && raw.points.length === 2) {
      const [a, b] = (raw.points as unknown[]).map((q) => Number(Array.isArray(q) ? (q[up] ?? 0) : NaN));
      return a === b ? [a] : [];
    }
    const [at, size] = [numbers([(raw.at as unknown[] | undefined)?.[up] ?? 0], same), numbers([(raw.size as unknown[] | undefined)?.[up]], same)];
    if (n.type === ("ground" as string)) {
      const [a, b] = [raw.from, raw.to].map((q) => Number(Array.isArray(q) ? (q[up] ?? 0) : NaN));
      return a === b ? [a] : [];
    }
    const top = n.type === "box" ? topOf(raw, up, same) ?? (at && size ? at[0] + size[0] / 2 : undefined) : undefined;
    return top === undefined ? [] : [top];
  });
}

const dimensionOf = (unit: string) => {
  const { d } = parseUnit(unit)!;
  return (src?: string) => {
    const u = src && parseUnit(src);
    return !!u && sameDim(d, u.d);
  };
};
export const isSpeed = dimensionOf("m/s");
export const isForce = dimensionOf("N");

type PathInfo = { coords: Fn[]; up: number; vars: Program["vars"] };
const groundOf = new WeakMap<Program, { level: number; paths: PathInfo[] }>();

function evalAt(program: Program, e: Env, vars: Program["vars"], f: Fn, t: number): number {
  e[program.t] = t;
  for (const v of vars) e[v.slot] = v.f(e);
  return f(e);
}

/** When a parametric or analytical trajectory height `yFn(t)` first crosses `level` going down. */
function curveLand(sim: Sim, e: Env, yFn: Fn, vars: Program["vars"], level: number): number {
  const { p } = sim;
  const T = sim.written || 1;
  const yAt = (t: number) => evalAt(p, e, vars, yFn, t);
  const y0 = yAt(0);
  if (!Number.isFinite(y0)) return Infinity;
  let top = y0;
  let lo = 0;
  let hi = NaN;
  for (let k = 1; k <= STEPS; k++) {
    const t = (T * k) / STEPS;
    const y = yAt(t);
    if (!Number.isFinite(y)) return Infinity;
    if (y > top) top = y;
    if (y < level) {
      hi = t;
      break;
    }
    lo = t;
  }
  if (Number.isNaN(hi)) {
    const yEnd = yAt(T);
    const yPrev = yAt(T * 0.9);
    if (yEnd < yPrev || yEnd < top) {
      let span = T;
      for (let k = 0; k < 5; k++) {
        lo = span;
        span *= 2;
        const y = yAt(span);
        if (!Number.isFinite(y)) return Infinity;
        if (y > top) top = y;
        if (y < level) {
          hi = span;
          break;
        }
      }
    }
  }
  if (Number.isNaN(hi)) return Infinity;
  if (lo === 0 && y0 <= level + 1e-9) {
    let probe = hi;
    for (let k = 0; k < 20; k++) {
      probe *= 0.5;
      const y = yAt(probe);
      if (y > level) {
        lo = probe;
        if (y > top) top = y;
        break;
      }
    }
    if (lo === 0) return Infinity;
  }
  const reach = top - level;
  if (!(reach > 1e-9) || y0 < level - 0.02 * reach) return Infinity;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) * 0.5;
    if (yAt(mid) < level) hi = mid;
    else lo = mid;
  }
  return lo;
}

/**
 * When a scene has a ground and a landed body, an analytical speed series of `t` (inline or var-defined,
 * such as `hypot(vx0, vy0 - g*t)`) that has no moving body node of its own still belongs to a ballistic
 * flight that hits the ground. Match it to a parabolic scene curve or detect constant-gravity ballistic
 * speed `v(t)^2 = A*t^2 + B*t + C`, and return a cached landing time function of the current parameters.
 */
export function speedStop(program: Program, f: Fn, deps: ReadonlySet<number>, unit?: string): ((sim: Sim) => number) | undefined {
  const ground = groundOf.get(program);
  if (!ground || !program.land?.length || !unit || !isSpeed(unit)) return undefined;
  const parsed = parseUnit(unit);
  if (!parsed) return undefined;
  const unitFactor = parsed.f;
  const states = new Set(program.states.map((s) => s.slot));
  const movingVars = new Map(program.vars.filter((v) => v.moves).map((v) => [v.slot, v]));
  const all = new Set<number>();
  const walk = (from: Iterable<number>) => {
    for (const d of from) if (!all.has(d)) {
      all.add(d);
      const v = movingVars.get(d);
      if (v) walk(v.deps);
    }
  };
  walk(deps);
  if (!all.has(program.t) || [...all].some((d) => states.has(d))) return undefined;
  const needVars = program.vars.filter((v) => v.moves && all.has(v.slot));
  const sim = new Sim(program, 2);
  void sim.written;
  const e = copyEnv(sim.e);
  const cache = (compute: (s: Sim, buf: Env) => number): ((s: Sim) => number) => {
    let lastKey = "";
    let lastAt = Infinity;
    return (s) => {
      void s.written;
      const key = program.params.map((p) => s.e[p.slot]).join();
      if (key === lastKey) return lastAt;
      lastKey = key;
      lastAt = compute(s, copyEnv(s.e));
      return lastAt;
    };
  };
  // 1. Match to a scene trajectory (parabolic line curve or analytical falling body)
  const matched: PathInfo[] = [];
  for (const path of ground.paths) {
    const tLand = curveLand(sim, e, path.coords[path.up], path.vars, ground.level);
    if (!Number.isFinite(tLand) || !(tLand > 0)) continue;
    const Tcheck = Math.min(tLand, sim.written || tLand);
    const dt = Tcheck * 1e-5;
    if (!(dt > 0)) continue;
    let ok = true;
    for (const frac of [0.17, 0.43, 0.79]) {
      const t = frac * Tcheck;
      const a = path.coords.map((fn) => evalAt(program, e, path.vars, fn, t - dt));
      const b = path.coords.map((fn) => evalAt(program, e, path.vars, fn, t + dt));
      const spd = Math.hypot(...b.map((v, i) => (v - a[i]) / (2 * dt)));
      const got = evalAt(program, e, needVars, f, t) * unitFactor;
      if (!Number.isFinite(spd + got) || Math.abs(got - spd) > 1e-5 * Math.max(1, spd)) {
        ok = false;
        break;
      }
    }
    if (ok) matched.push(path);
  }
  if (matched.length === 1) {
    const path = matched[0];
    return cache((s, buf) => curveLand(s, buf, path.coords[path.up], path.vars, ground.level));
  }
  // 2. General constant-gravity ballistic speed: v(t)^2 = vh^2 + (vy0 - g*t)^2 = A*t^2 + B*t + C
  const ballistic = (s: Sim, buf: Env): number => {
    const T = s.written || 1;
    const h = Math.max(0.05, T / 5);
    const v0 = evalAt(program, buf, needVars, f, 0);
    const v1 = evalAt(program, buf, needVars, f, h);
    const v2 = evalAt(program, buf, needVars, f, 2 * h);
    if (!Number.isFinite(v0 + v1 + v2) || v0 < -1e-9 || v1 < -1e-9 || v2 < -1e-9) return Infinity;
    const [q0, q1, q2] = [v0 * v0, v1 * v1, v2 * v2];
    const C = q0;
    const A = (q2 - 2 * q1 + q0) / (2 * h * h);
    const B = (q1 - q0 - A * h * h) / h;
    if (!(A > 1e-6) || !(B < -1e-6 * Math.sqrt(A * Math.max(C, 1e-12)))) return Infinity;
    if (C - (B * B) / (4 * A) < -1e-5 * Math.max(1, C)) return Infinity;
    const tApex = -B / (2 * A);
    const checks = [0.37 * T, 0.71 * T, 0.93 * T, ...(tApex > 0 && tApex <= 2 * T ? [tApex] : [])];
    for (const t of checks) {
      const vt = evalAt(program, buf, needVars, f, t);
      if (!Number.isFinite(vt) || vt < -1e-9 || Math.abs(vt * vt - (A * t * t + B * t + C)) > 1e-5 * Math.max(1, vt * vt, C)) return Infinity;
    }
    const g = Math.sqrt(A) * unitFactor;
    const vy0 = (-B / (2 * Math.sqrt(A))) * unitFactor;
    const buf0 = copyEnv(s.e);
    s.fill(buf0, 0, program.vars, true);
    const h0s = program.land!.map((l) => l.height(buf0) - l.level);
    const h0 = h0s.every((v) => Number.isFinite(v) && v >= -1e-4) && Math.max(...h0s) - Math.min(...h0s) <= 1e-4 * Math.max(1, Math.max(...h0s))
      ? Math.max(0, h0s[0])
      : 0;
    return (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * h0)) / g;
  };
  return Number.isFinite(ballistic(sim, e)) ? cache(ballistic) : undefined;
}

/**
 * A speed written out in terms of time need not read either coordinate. Match it to the
 * derivative of the path at several moments in flight. Time alone is shared by every
 * body and by the clock, so a match to more than one path is left alone.
 */
function speedsOf(sim: Sim, paths: { at: unknown[]; h: string }[], first: Map<string, number>, candidates: number[]): Map<number, string | undefined> {
  const found = new Map<number, string | undefined>();
  if (!candidates.length) return found;
  for (const { at, h } of paths) {
    const coords = at.map((src) => tryCompile(src, new Scope(sim.p.scope), "", [])?.f);
    if (coords.some((f) => !f)) continue;
    const T = sim.duration * first.get(h)! / STEPS;
    const dt = T * 1e-5;
    const position = (t: number) => {
      sim.at(t);
      return coords.map((f) => f!(sim.e));
    };
    let possible = candidates;
    for (const fraction of [0.17, 0.43, 0.79]) {
      const t = fraction * T;
      const a = position(t - dt), b = position(t + dt);
      const speed = Math.hypot(...b.map((v, i) => (v - a[i]) / (2 * dt)));
      sim.at(t);
      possible = possible.filter((slot) => Number.isFinite(speed) && Math.abs(sim.e[slot] - speed) <= 1e-6 * speed);
      if (!possible.length) break;
    }
    for (const slot of possible) found.set(slot, found.has(slot) && found.get(slot) !== h ? undefined : h);
  }
  return found;
}

/** The document in which a body lies where it has landed, or the same one when nothing goes through its ground. */
export function landed(doc: StemDoc, program: Program): StemDoc {
  if (!doc.time || program.fields.length || [...program.runs.values()].some((r) => r.slow) || program.states.some((s) => s.live && Number(doc.states?.[s.name]?.rate) !== 0)) return doc;
  const moves = new Set([program.t, ...program.states.map((s) => s.slot), ...program.vars.filter((v) => v.moves).map((v) => v.slot)]);
  /** Each height that changes, with the formulas of the place it belongs to */
  const heights = new Map<string, { f: Fn; places: Set<string> }>();
  const placed = Object.values(doc.nodes).flatMap((n) => {
    const at = (n as unknown as Raw).at;
    const up = upOf(n);
    return up && FALLS.has(n.type) && Array.isArray(at) && at.length >= 2 ? [{ n, at: at as unknown[], up }] : [];
  });
  for (const { at, up } of placed) {
    if (typeof at[up] !== "string") continue;
    const was = heights.get(at[up] as string);
    const c = was ? undefined : tryCompile(at[up], new Scope(program.scope), "", []);
    if (!was && !(c && [...c.deps].some((d) => moves.has(d)))) continue;
    const row = was ?? { f: c!.f, places: new Set<string>() };
    for (const v of at) row.places.add(String(v));
    heights.set(at[up] as string, row);
  }
  if (!heights.size) return doc;
  const same = sameAlways(program);
  const names = namedLevels(doc, same);
  const named = names.length && names.every((y) => Math.abs(y - names[0]) < 1e-9) ? names[0] : undefined;
  const base = baseOf(doc);
  const drawn = names.length ? [] : drawnLevels(doc, same);
  if (named === undefined && base === undefined && !drawn.length) return doc;
  const sim = new Sim(program, 2);
  const rows = Array.from({ length: STEPS + 1 }, (_, k) => {
    sim.at((sim.duration * k) / STEPS);
    return [...heights.values()].map((h) => h.f(sim.e));
  });
  // Without a name it is the level line that a body takes off from
  const level = named ?? drawn.find((d) => [...heights.keys()].some((_, i) => {
    const ys = rows.map((r) => r[i]);
    const top = Math.max(...ys);
    return Math.abs(ys[0] - d) <= 0.02 * (top - d) && ys.indexOf(top) > 0 && ys[STEPS] < d - 0.05 * (top - d);
  })) ?? base;
  if (level === undefined) return doc;
  const through = [...heights.keys()].filter((_, i) => {
    const ys = rows.map((r) => r[i]);
    const first = ys.findIndex((y, k) => k > 0 && y < level);
    const reach = Math.max(...ys) - level;
    // It starts on the ground or above it, goes far below it, and is there at the end
    return ys.every(Number.isFinite) && ys[0] >= level - 0.02 * reach && reach > 0 && first > 0 && ys.slice(first).every((y) => y < level) && ys[STEPS] < level - 0.05 * reach
      // Without a ground by name, only what keeps falling
      && (named !== undefined || ys.slice(first).every((y, k) => k === 0 || y < ys[first + k - 1] || y === ys[STEPS]));
  });
  if (!through.length) return doc;
  const { scope, vars, states } = program;
  const made = new Map(vars.map((v) => [v.slot, v]));
  const rates = new Map(states.map((s) => [s.slot, s]));
  const closure = (from: Iterable<number>, had = new Set<number>()): Set<number> => {
    for (const d of from) if (moves.has(d) && !had.has(d)) {
      had.add(d);
      closure(made.get(d)?.deps ?? rates.get(d)?.deps ?? [], had);
    }
    return had;
  };
  const depsOf = (src: unknown): number[] => [...(tryCompile(src, new Scope(scope), "", [])?.deps ?? [])].filter((d) => moves.has(d));
  const written = new Set(program.events.flatMap((v) => v.set.map((s) => s.slot)));
  const scale = Math.max(...rows.flat().filter(Number.isFinite).map((y) => y - level));
  const first = new Map(through.map((h) => [h, rows.findIndex((r) => r[[...heights.keys()].indexOf(h)] < level)]));
  const analytical = (deps: number[]) => {
    const all = closure(deps);
    return all.has(program.t) && !states.some((s) => all.has(s.slot));
  };
  const unitOf = (name: string) => varOf(doc.vars?.[name] ?? 0).unit;
  const candidates = vars.filter((v) => v.moves && isSpeed(unitOf(v.name)) && analytical([v.slot]));
  const speeds = speedsOf(sim, placed.flatMap(({ at, up, n }) => {
    const h = String(at[up]);
    return n.type !== "trail" && first.has(h) && analytical(at.flatMap(depsOf)) ? [{ at, h }] : [];
  }), first, candidates.map((v) => v.slot));
  let k = 0;
  const fresh = (word: string): string => {
    let name: string;
    do name = `${word}${++k}`;
    while (scope.has(name));
    return name;
  };
  /** Another formula of the model, which only this file knows */
  const add = (word: string, f: Fn, deps: Set<number>, ast: Ast): { name: string; slot: number } => {
    const name = fresh(word);
    const slot = scope.add(name);
    vars.push({ name, slot, f, deps, ast, moves: true });
    return { name, slot };
  };
  const all: Landing[] = [];
  const marks = new Map<string, { mark: string; spots: Map<string, string> }>();
  const taken = new Set<number>();
  // The last one that comes down stops what moves it. One that lands before and shares that, is only held in its place
  for (const h of [...through].sort((a, b) => first.get(b)! - first.get(a)!)) {
    const places = [...heights.get(h)!.places];
    const direct = [...new Set(places.flatMap(depsOf))];
    const family = new Set([...closure(direct)].filter((d) => rates.has(d)));
    // What only follows from it, such as the distance to the top, belongs to it
    for (const s of states) {
      const own = closure([s.slot]);
      own.delete(s.slot);
      const from = [...own].filter((d) => rates.has(d));
      if (!written.has(s.slot) && from.length && !own.has(program.t) && from.every((d) => family.has(d))) family.add(s.slot);
    }
    const held = new Set(direct.filter((d) => made.has(d) && closure([d]).has(program.t)));
    for (const [slot, height] of speeds) if (height === h) held.add(slot);
    const rest = new Set([...family, ...held]);
    // Something else that shares its motion and does not lie on the ground, such as the plane it fell from, flies on
    const shares = [...rest].some((d) => taken.has(d)) || placed.some(({ n, at, up }) => n.type !== "trail" && at[up] !== h && !through.includes(at[up] as string) && at.some((v) => [...closure(depsOf(v))].some((d) => rest.has(d)))
      && !(heights.has(at[up] as string) ? rows.every((r) => Math.abs(r[[...heights.keys()].indexOf(at[up] as string)] - level) <= 0.02 * scale) : Math.abs(same(at[up]) - level) <= 0.05 * scale));
    for (const d of rest) taken.add(d);
    const mark = add("landed", (e) => e[mark.slot], new Set([program.t]), { k: "num", v: 0 } as unknown as Ast);
    const spots = new Map<string, string>();
    const still = new Set(shares ? [] : held);
    for (const src of places) {
      const c = tryCompile(src, new Scope(scope), "", []);
      if (!c || !(shares ? depsOf(src).length : c.deps.has(program.t))) continue;
      const spot = add("spot", c.f, c.deps, c.ast);
      spots.set(src, spot.name);
      still.add(spot.slot);
    }
    marks.set(h, { mark: mark.name, spots });
    const own = new Set(shares ? [] : rest);
    // A formula after the ones it reads: what moves in it moves only with this body
    for (const v of shares ? [] : vars) {
      const from = [...v.deps].filter((d) => moves.has(d));
      if (from.length && from.every((d) => own.has(d))) own.add(v.slot);
    }
    all.push({ height: heights.get(h)!.f, level, states: shares ? [] : [...family], held: still, own, mark: mark.slot, hides: Object.values(doc.nodes).some((n) => typeof n.show === "string" && n.show.includes(h)) });
  }
  program.land = all;
  // Keep analytical trajectory paths (falling bodies and parabolic line curves) for plot speed series
  const paths: PathInfo[] = [];
  const pathVarsOf = (deps: Iterable<number>): Program["vars"] => {
    const seen = closure(deps);
    return vars.filter((v) => v.moves && seen.has(v.slot));
  };
  for (const { at, up, n } of placed) {
    const h = String(at[up]);
    if (n.type === "trail" || !first.has(h) || !analytical(at.flatMap(depsOf))) continue;
    const compiled = at.map((src) => tryCompile(src, new Scope(scope, true), "", []));
    if (compiled.every(Boolean)) paths.push({ coords: compiled.map((c) => c!.f), up, vars: pathVarsOf(compiled.flatMap((c) => [...c!.deps])) });
  }
  for (const n of Object.values(doc.nodes)) {
    if (n.type !== "line") continue;
    const up = upOf(n);
    const curve = (n as unknown as Raw).curve as { at?: unknown; over?: Record<string, unknown[]> } | undefined;
    if (!up || !curve || !Array.isArray(curve.at) || curve.at.length < 2 || !curve.over) continue;
    const entries = Object.entries(curve.over);
    if (entries.length !== 1 || !Array.isArray(entries[0][1]) || entries[0][1].length < 2) continue;
    const [paramName, span] = entries[0];
    const startC = tryCompile(span[0], new Scope(scope, true), "", []);
    if (!startC) continue;
    sim.at(0);
    if (Math.abs(startC.f(sim.e)) > 1e-9) continue;
    const sub = new Scope(scope, true);
    sub.slots.set(paramName, program.t);
    const compiled = curve.at.map((src) => tryCompile(src, sub, "", []));
    if (!compiled.every(Boolean)) continue;
    const cDeps = compiled.flatMap((c) => [...c!.deps]);
    if (!analytical([...compiled[up]!.deps]) || !analytical(cDeps)) continue;
    paths.push({ coords: compiled.map((c) => c!.f), up, vars: pathVarsOf(cDeps) });
  }
  groundOf.set(program, { level, paths });
  // Only the page drops the force with its arrow. The solver keeps its original
  // formulas, including when a setting changes after the landing.
  program.vars = vars.map((v): Program["vars"][number] => {
    const body = all.find((l) => l.own.has(v.slot));
    if (!body || !isForce(unitOf(v.name))) return v;
    return { ...v, f: (e) => e[body.mark] ? NaN : v.f(e) };
  });
  const nodes = Object.fromEntries(Object.entries(doc.nodes).map(([id, n]) => {
    const up = upOf(n);
    const raw = (n as unknown as Raw).at;
    // The path of a body is the path of its place
    const at = n.type === "trail" && typeof raw === "string" && doc.nodes[raw] && up === upOf(doc.nodes[raw]) ? (doc.nodes[raw] as unknown as Raw).at : raw;
    const m = up && Array.isArray(at) ? marks.get(at[up] as string) : undefined;
    if (!m) return [id, n];
    // A force and a path end at the landing
    const gone = n.type === "arrow" || n.type === "trail";
    const now = (at as unknown[]).map((v, i) => {
      const src = m.spots.get(String(v)) ?? v;
      return i === up && gone ? `${m.mark} > 0 ? none : (${src})` : src;
    });
    wrote.set(now, raw);
    return [id, { ...n, at: now } as SceneNode];
  }));
  return alikeOf(doc, { ...doc, nodes });
}
