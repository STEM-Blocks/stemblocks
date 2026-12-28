/**
 * Fields: values at every point of a line that change with time. A temperature in a wall, the
 * shape of a string, a quantum wave. Formulas give the start, the material and the ends; the
 * solving is done here on flat arrays, once for a run, so that playing it only reads.
 */
import { finish, spend, type Env, type Fn } from "./expr.ts";
import type { Field } from "./types.ts";

export type End = { kind: "value" | "slope" | "open"; f: Fn } | { kind: "to"; f: Fn; by: Fn };
export type FieldProgram = {
  name: string;
  kind: Field["kind"];
  /** Slot of the running variable */
  at: number;
  span: [Fn, Fn];
  n: number;
  c: Fn;
  v?: Fn;
  /** The source changes with time and is read at every step */
  busy: boolean;
  damp?: Fn;
  start: Fn[];
  ends: [End, End];
  /** Slots that shape it: it is solved again only when one of them changes */
  deps: Set<number>;
};
/** A solved field: rows of values, evenly spaced in time. */
export type Solved = {
  data: Float32Array[]; rows: number; n: number; from: number; per: number; every: number;
  /** A quantum wave is kept as seen from a frame that turns with it, so little changes from row to row */
  turn?: number;
  /** The run was too long to be solved as finely as asked */
  rough?: boolean;
  /** The run was so long that it was not solved at all: its values are not numbers */
  lost?: boolean;
};

/** What each kind can be asked for, as in `T(x)` or `psi_re(x)`. */
export const READS: Record<Field["kind"], { end: string; about: string; get: (s: Solved, row: number, x: number) => number }[]> = {
  heat: [
    { end: "", about: "the value", get: (s, r, x) => value(s, 0, r, x) },
    { end: "_x", about: "its slope", get: (s, r, x) => slope(s, 0, r, x) },
  ],
  wave: [
    { end: "", about: "the value", get: (s, r, x) => value(s, 0, r, x) },
    { end: "_x", about: "its slope", get: (s, r, x) => slope(s, 0, r, x) },
    { end: "_t", about: "its rate", get: (s, r, x) => value(s, 1, r, x) },
  ],
  quantum: [
    { end: "_re", about: "the real part", get: (s, r, x) => value(s, 0, r, x) * Math.cos(s.turn! * r) + value(s, 1, r, x) * Math.sin(s.turn! * r) },
    { end: "_im", about: "the imaginary part", get: (s, r, x) => value(s, 1, r, x) * Math.cos(s.turn! * r) - value(s, 0, r, x) * Math.sin(s.turn! * r) },
    { end: "_p", about: "the chance per length to find it there", get: (s, r, x) => value(s, 0, r, x) ** 2 + value(s, 1, r, x) ** 2 },
  ],
};

/** Smooth between the points (Catmull-Rom), straight between the rows. */
function value(s: Solved, part: number, row: number, x: number): number {
  const d = s.data[part];
  const { n } = s;
  const q = (x - s.from) * s.per;
  if (!(q >= -1e-9 && q <= n - 1 + 1e-9)) return q === q ? 0 : NaN;
  const j = Math.min(n - 2, Math.max(0, q | 0));
  const f = q - j;
  const [i0, i3] = [j > 0 ? j - 1 : 0, j < n - 2 ? j + 2 : n - 1];
  const a = -0.5 * f + f * f - 0.5 * f * f * f;
  const b = 1 - 2.5 * f * f + 1.5 * f * f * f;
  const c = 0.5 * f + 2 * f * f - 1.5 * f * f * f;
  const e = -0.5 * f * f + 0.5 * f * f * f;
  const r = Math.min(s.rows - 2, row | 0);
  const [w, o] = [row - r, r * n];
  const p = o + n;
  return (1 - w) * (a * d[o + i0] + b * d[o + j] + c * d[o + j + 1] + e * d[o + i3]) + w * (a * d[p + i0] + b * d[p + j] + c * d[p + j + 1] + e * d[p + i3]);
}
function slope(s: Solved, part: number, row: number, x: number): number {
  const h = 0.5 / s.per;
  const [lo, hi] = [Math.max(s.from, x - h), Math.min(s.from + (s.n - 1) / s.per, x + h)];
  return hi > lo ? (value(s, part, row, hi) - value(s, part, row, lo)) / (hi - lo) : NaN;
}

const ROWS = 360;
/** The most work for one field: points times steps. More would keep a reader waiting. */
const WORK = 2.4e7;
/** With fewer points than this a wave has no shape left. */
const FEWEST = 24;

/** `to(t)` puts a moment into the environment, for ends and sources that change. */
export function solveField(p: FieldProgram, e: Env, T: number, to: (t: number) => void, n = p.n): Solved {
  return finish(fieldSteps(p, e, T, to, n));
}

export function* fieldSteps(p: FieldProgram, e: Env, T: number, to: (t: number) => void, n = p.n): Generator<void, Solved> {
  to(0);
  const [x0, x1] = [p.span[0](e), p.span[1](e)];
  const dx = (x1 - x0) / (n - 1);
  const over = (f: Fn, half = 0, out?: Float64Array) => {
    const o = out ?? new Float64Array(n);
    for (let j = 0; j < n; j++) {
      e[p.at] = Math.min(x1, x0 + dx * (j + half));
      o[j] = f(e);
    }
    return o;
  };
  if (p.kind === "wave") {
    // A wave may not cross more than one cell in a step, or the result explodes. A run that is too
    // long for that gets fewer points, never longer steps
    const top = over(p.c).reduce((a, b) => Math.max(a, Math.abs(b)), 0);
    const work = (n * T * top) / (0.96 * dx);
    const few = Math.max(FEWEST, Math.floor(n * Math.sqrt(WORK / work)) - 1);
    if (work > WORK) return n > FEWEST ? { ...(yield* fieldSteps(p, e, T, to, few)), rough: true } : { data: [0, 1].map(() => new Float32Array(2 * n).fill(NaN)), rows: 2, n, from: x0, per: 1 / dx, every: T, lost: true };
  }
  const go = { heat, wave, quantum }[p.kind];
  return yield* go({ p, e, T, n, dx, x0, over, to });
}
type Job = { p: FieldProgram; e: Env; T: number; n: number; dx: number; x0: number; over: (f: Fn, half?: number, out?: Float64Array) => Float64Array; to: (t: number) => void };

/** Splits the run into steps of at most dt, and keeps some of them. */
function plan(j: Job, dt: number, parts: number, bound = false) {
  const need = Math.max(ROWS, Math.ceil(j.T / dt) || ROWS);
  const wish = bound ? need : Math.min(need, Math.ceil(WORK / j.n));
  const skip = Math.max(1, Math.floor(wish / ROWS));
  const steps = Math.ceil(wish / skip) * skip;
  spend(j.e, Math.ceil(steps * j.n / 4));
  const rows = steps / skip + 1;
  const s: Solved = { data: Array.from({ length: parts }, () => new Float32Array(rows * j.n)), rows, n: j.n, from: j.x0, per: 1 / j.dx, every: (skip * j.T) / steps, rough: wish < need };
  return { s, steps, skip, dt: j.T / steps };
}

function* heat(job: Job): Generator<void, Solved> {
  const { p, e, n, dx, over, to } = job;
  const u = over(p.start[0]);
  const d = over(p.c, 0.5);
  const q = p.v ? over(p.v) : new Float64Array(n);
  const { s, steps, skip, dt } = plan(job, job.T / ROWS, 1);
  // One matrix for the whole run: half a step forwards on one side, half a step back on the other
  const lo = new Float64Array(n);
  const mid = new Float64Array(n);
  const up = new Float64Array(n);
  const k = dt / 2 / dx / dx;
  for (let j = 0; j < n; j++) {
    lo[j] = j ? -k * d[j - 1] : 0;
    up[j] = j < n - 1 ? -k * d[j] : 0;
    mid[j] = 1 - lo[j] - up[j];
  }
  const eL = p.ends[0];
  const eR = p.ends[1];
  const kL = eL.kind;
  const kR = eR.kind;
  const flowL = d[0];
  const flowR = d[n - 2];
  const byL = eL.kind === "to" ? eL.by(e) : 0;
  const byR = eR.kind === "to" ? eR.by(e) : 0;
  if (kL === "value") { lo[0] = 0; mid[0] = 1; up[0] = 0; }
  else {
    lo[0] *= 2;
    up[0] *= 2;
    mid[0] = 1 - lo[0] - up[0] + 2 * k * dx * flowL * byL;
  }
  if (kR === "value") { lo[n - 1] = 0; mid[n - 1] = 1; up[n - 1] = 0; }
  else {
    lo[n - 1] *= 2;
    up[n - 1] *= 2;
    mid[n - 1] = 1 - lo[n - 1] - up[n - 1] + 2 * k * dx * flowR * byR;
  }
  const inv = new Float64Array(n);
  for (let j = 0; j < n; j++) inv[j] = 1 / (mid[j] - (j ? lo[j] * up[j - 1] * inv[j - 1] : 0));
  const r = new Float64Array(n);
  const kdxL = 2 * k * dx * flowL;
  const kdxR = 2 * k * dx * flowR;
  const halfDt = dt * 0.5;
  let giveL = 0;
  let giveR = 0;
  /** One solve: from u, with the share w of the old state on the right */
  const step = (w: number) => {
    const qScale = halfDt * (1 + w);
    if (w) {
      r[0] = u[0] - w * ((mid[0] - 1) * u[0] + up[0] * u[1]) + qScale * q[0];
      for (let j = 1; j < n - 1; j++) {
        r[j] = u[j] - w * (lo[j] * u[j - 1] + (mid[j] - 1) * u[j] + up[j] * u[j + 1]) + qScale * q[j];
      }
      r[n - 1] = u[n - 1] - w * (lo[n - 1] * u[n - 2] + (mid[n - 1] - 1) * u[n - 1]) + qScale * q[n - 1];
    } else {
      for (let j = 0; j < n; j++) r[j] = u[j] + qScale * q[j];
    }
    if (kL === "value") r[0] = giveL;
    else if (kL === "to") r[0] += (1 + w) * kdxL * byL * giveL;
    else if (kL === "slope") r[0] -= (1 + w) * kdxL * giveL;
    if (kR === "value") r[n - 1] = giveR;
    else if (kR === "to") r[n - 1] += (1 + w) * kdxR * byR * giveR;
    else if (kR === "slope") r[n - 1] += (1 + w) * kdxR * giveR;
    for (let j = 1; j < n; j++) r[j] -= lo[j] * inv[j - 1] * r[j - 1];
    u[n - 1] = r[n - 1] * inv[n - 1];
    for (let j = n - 2; j >= 0; j--) u[j] = (r[j] - up[j] * u[j + 1]) * inv[j];
  };
  s.data[0].set(u);
  for (let i = 1; i <= steps; i++) {
    if (!(i & 63)) yield;
    to((i - 0.5) * dt);
    if (p.busy) over(p.v!, 0, q);
    // A sudden start rings with the exact method, so the first steps are two plain ones each
    if (i <= 2) {
      giveL = eL.f(e);
      giveR = eR.f(e);
      step(0);
      to(i * dt);
      giveL = eL.f(e);
      giveR = eR.f(e);
      step(0);
    } else {
      giveL = kL === "value" ? 0 : eL.f(e);
      giveR = kR === "value" ? 0 : eR.f(e);
      to(i * dt);
      if (kL === "value") giveL = eL.f(e);
      if (kR === "value") giveR = eR.f(e);
      step(1);
    }
    if (i % skip === 0) s.data[0].set(u, (i / skip) * n);
  }
  return s;
}

function* wave(job: Job): Generator<void, Solved> {
  const { p, e, n, dx, over, to } = job;
  const c = over(p.c);
  const top = c.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const { s, steps, skip, dt } = plan(job, (0.96 * dx) / (top || 1), 2, true);
  let u: Float64Array = over(p.start[0]);
  const v = p.start[1] ? over(p.start[1]) : new Float64Array(n);
  const q = p.v ? over(p.v) : new Float64Array(n);
  const b = p.damp ? over(p.damp) : new Float64Array(n);
  const g = c.map((x) => ((x * dt) / dx) ** 2);
  let old: Float64Array = new Float64Array(n);
  let next: Float64Array = new Float64Array(n);
  const eL = p.ends[0];
  const eR = p.ends[1];
  const kL = eL.kind;
  const kR = eR.kind;
  const byL = eL.kind === "to" ? eL.by(e) : 0;
  const byR = eR.kind === "to" ? eR.by(e) : 0;
  const dt2 = dt * dt;
  const halfDt = dt * 0.5;
  const inv2Dt = 0.5 / dt;
  const openL = (Math.abs(c[0]) * dt - dx) / (Math.abs(c[0]) * dt + dx);
  const openR = (Math.abs(c[n - 1]) * dt - dx) / (Math.abs(c[n - 1]) * dt + dx);
  const last = n - 1;
  // The step before the first one, from the speed at the start
  {
    const outL = kL === "slope" ? -eL.f(e) : kL === "to" ? byL * (eL.f(e) - u[0]) : 0;
    old[0] = u[0] - dt * v[0] + 0.5 * (g[0] * 2 * (u[1] - u[0] + dx * outL) + dt2 * q[0]);
    for (let j = 1; j < last; j++) {
      old[j] = u[j] - dt * v[j] + 0.5 * (g[j] * (u[j - 1] - 2 * u[j] + u[j + 1]) + dt2 * q[j]);
    }
    const outR = kR === "slope" ? eR.f(e) : kR === "to" ? byR * (eR.f(e) - u[last]) : 0;
    old[last] = u[last] - dt * v[last] + 0.5 * (g[last] * 2 * (u[last - 1] - u[last] + dx * outR) + dt2 * q[last]);
  }
  if (kL === "value") u[0] = old[0] = eL.f(e);
  if (kR === "value") u[last] = old[last] = eR.f(e);
  // One step past the end, because the speed is measured across two steps
  for (let i = 1; i <= steps + 1; i++) {
    if (!(i & 63)) yield;
    to((i - 1) * dt);
    if (p.busy) over(p.v!, 0, q);
    for (let j = 1; j < last; j++) {
      const h = b[j] * halfDt;
      next[j] = (2 * u[j] - (1 - h) * old[j] + g[j] * (u[j - 1] - 2 * u[j] + u[j + 1]) + dt2 * q[j]) / (1 + h);
    }
    if (kL === "open") {
      next[0] = u[1] + openL * (next[1] - u[0]);
    } else if (kL !== "value") {
      const h = b[0] * halfDt;
      const outL = kL === "slope" ? -eL.f(e) : kL === "to" ? byL * (eL.f(e) - u[0]) : 0;
      next[0] = (2 * u[0] - (1 - h) * old[0] + g[0] * 2 * (u[1] - u[0] + dx * outL) + dt2 * q[0]) / (1 + h);
    }
    if (kR === "open") {
      next[last] = u[last - 1] + openR * (next[last - 1] - u[last]);
    } else if (kR !== "value") {
      const h = b[last] * halfDt;
      const outR = kR === "slope" ? eR.f(e) : kR === "to" ? byR * (eR.f(e) - u[last]) : 0;
      next[last] = (2 * u[last] - (1 - h) * old[last] + g[last] * 2 * (u[last - 1] - u[last] + dx * outR) + dt2 * q[last]) / (1 + h);
    }
    to(i * dt);
    if (kL === "value") next[0] = eL.f(e);
    if (kR === "value") next[last] = eR.f(e);
    if ((i - 1) % skip === 0) {
      const row = ((i - 1) / skip) * n;
      s.data[0].set(u, row);
      const d1 = s.data[1];
      for (let j = 0; j < n; j++) d1[row + j] = (next[j] - old[j]) * inv2Dt;
    }
    const tmp = old;
    old = u;
    u = next;
    next = tmp;
  }
  return s;
}

/**
 * Crank-Nicolson keeps the total chance at exactly 1. The second derivative is the compact one of
 * fourth order (Numerov), so a dozen points for each wavelength are enough. The walls are hard.
 */
function* quantum(job: Job): Generator<void, Solved> {
  const { p, e, n, dx, x0, over } = job;
  const c = over(p.c)[0];
  const v = new Float64Array(n);
  // The mean over each cell, so that the edge of a barrier may lie between two points
  if (p.v) for (let j = 0; j < n; j++) for (let q = 0; q < 8; q++) {
    e[p.at] = x0 + dx * Math.min(n - 1, Math.max(0, j + (q - 3.5) / 8));
    v[j] += p.v(e) / 8;
  }
  const [re, im] = [over(p.start[0]), p.start[1] ? over(p.start[1]) : new Float64Array(n)];
  re[0] = im[0] = re[n - 1] = im[n - 1] = 0;
  // Its energy says how fast it turns, and with it how short a step has to be
  const w = c / 2 / dx / dx;
  let [sum, all, mean] = [0, 0, 0];
  for (let j = 1; j < n - 1; j++) {
    const a = v[j] * re[j] - w * (re[j - 1] - 2 * re[j] + re[j + 1]);
    const b = v[j] * im[j] - w * (im[j - 1] - 2 * im[j] + im[j + 1]);
    sum += a * a + b * b;
    all += re[j] ** 2 + im[j] ** 2;
    mean += re[j] * a + im[j] * b;
  }
  const E = Math.sqrt(sum / (all || 1)) || 1;
  const { s, steps, skip, dt } = plan(job, Math.sqrt(0.1 / (job.T * E ** 3)), 2);
  // (M + iA) y = 2 M psi, then the new psi is y - psi. The factors stay the same for the whole run
  const h = dt / 2;
  const m = 1 / 12;
  const oi = v.map((q) => h * (q * m - w));
  const [ir, ii] = [new Float64Array(n), new Float64Array(n)];
  for (let j = 1; j < n - 1; j++) {
    let gr = 10 * m;
    let gi = h * (2 * w + 10 * m * v[j]);
    if (j > 1) {
      const pr = m * m - oi[j - 1] * oi[j];
      const pi = m * (oi[j - 1] + oi[j]);
      gr -= pr * ir[j - 1] - pi * ii[j - 1];
      gi -= pr * ii[j - 1] + pi * ir[j - 1];
    }
    const q = gr * gr + gi * gi;
    ir[j] = gr / q;
    ii[j] = -gi / q;
  }
  const [yr, yi] = [new Float64Array(n), new Float64Array(n)];
  s.turn = (mean / (all || 1)) * s.every;
  s.data[0].set(re);
  s.data[1].set(im);
  for (let i = 1; i <= steps; i++) {
    if (!(i % 32)) yield;
    for (let j = 1; j < n - 1; j++) {
      const r = 2 * m * (re[j - 1] + 10 * re[j] + re[j + 1]) - (m * yr[j - 1] - oi[j - 1] * yi[j - 1]);
      const q = 2 * m * (im[j - 1] + 10 * im[j] + im[j + 1]) - (m * yi[j - 1] + oi[j - 1] * yr[j - 1]);
      yr[j] = r * ir[j] - q * ii[j];
      yi[j] = r * ii[j] + q * ir[j];
    }
    let xr = 0;
    let xi = 0;
    for (let j = n - 2; j > 0; j--) {
      const ar = m * xr - oi[j + 1] * xi;
      const ai = m * xi + oi[j + 1] * xr;
      xr = yr[j] - (ar * ir[j] - ai * ii[j]);
      xi = yi[j] - (ar * ii[j] + ai * ir[j]);
      re[j] = xr - re[j];
      im[j] = xi - im[j];
    }
    if (i % skip === 0) {
      const row = (i / skip) * n;
      const [co, si] = [Math.cos(s.turn * (i / skip)), Math.sin(s.turn * (i / skip))];
      for (let j = 0; j < n; j++) {
        s.data[0][row + j] = re[j] * co - im[j] * si;
        s.data[1][row + j] = im[j] * co + re[j] * si;
      }
    }
  }
  return s;
}
