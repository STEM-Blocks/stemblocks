/**
 * When something happens in a run that nobody has looked at yet: from when a part is there or moves, until when, and
 * whether a value changes at all. A lesson that is written out takes the moments of its steps from here, so that each
 * step shows its own piece of the run and not the whole film once more.
 */
import { compileBlock, compiled } from "./block.ts";
import { light } from "./look.ts";
import { Sim } from "./model.ts";
import { SceneRunner, type Item } from "./scene.ts";
import type { StemDoc } from "./types.ts";

type Settings = Record<string, unknown>;
/** Moments of a run that are looked at */
const STEPS = 100;
/** A scene that is slower than this, in milliseconds, is not watched */
const PATIENCE = 2500;
/** So many turns back of a state make a swing */
const SWINGS = 4;

export type Span = { /** From when a part is there or moves. 0 when it does so from the start */ from: number; to: number };
type Track = { times: number[]; /** What each part looked like, moment by moment */ looks: Map<string, string[]>; values: Map<string, number[]> };

const formOf = (i: Item): string =>
  i.t === "line" ? `${i.c[3].toFixed(2)}:${i.p.length}:${i.p.length < 400 ? [...i.p].map((v) => v.toPrecision(4)).join() : i.p.reduce((a, v, k) => a + v * (1 + (k % 7)), 0).toPrecision(5)}`
  : i.t === "mesh" ? `${i.n}:${[...i.m.subarray(0, i.n * 16), ...i.c.subarray(0, i.n * 4)].map((v) => v.toPrecision(4)).join()}:${i.geo.c.length < 400 ? i.geo.c.reduce((a, v, k) => a + v * (1 + (k % 7)), 0).toPrecision(5) : ""}`
  : "";

const meshVisible = (i: Extract<Item, { t: "mesh" }>): boolean => {
  for (let k = 0; k < i.n; k++) if (i.c[k * 4 + 3] > 0.02) return true;
  return false;
};

export class Timing {
  private readonly block?: Extract<ReturnType<typeof compileBlock>, { program: unknown }>;
  private readonly tracks = new Map<string, Track | undefined>();
  private sim?: Sim;
  private readonly start: Settings;
  private left = PATIENCE;
  /** `doc` needs no story. Nothing is known about one that does not compile yet */
  constructor(doc: StemDoc) {
    this.start = Object.fromEntries(Object.entries(doc.params ?? {}).map(([n, p]) => [n, p.value]));
    try {
      const b = compileBlock(doc);
      if (compiled(b)) this.block = b;
      else {
        // Slips in checks, equations, plots, story or unrelated label nodes do not affect how the scene moves in time
        const { checks: _, story: _s, learn: _l, cases: _c, equations: _e, readouts: _r, plots: _p, ...core } = doc as unknown as Record<string, unknown>;
        const base = { ...core, stem: 1, id: doc.id || "t", title: doc.title || "t", about: doc.about || "" } as unknown as StemDoc;
        let slim = compileBlock(base);
        if (!compiled(slim) && base.nodes) {
          const bad = new Set(slim.issues.filter((i) => i.level === "error").map((i) => /^nodes\.([^.]+)/.exec(i.path)?.[1]).filter((x): x is string => !!x));
          if (bad.size && bad.size < Object.keys(base.nodes).length) {
            const nodes = Object.fromEntries(Object.entries(base.nodes).filter(([k]) => !bad.has(k)));
            slim = compileBlock({ ...base, nodes });
          }
        }
        if (compiled(slim)) this.block = slim;
      }
    } catch {
      // Without an answer the lesson keeps the times that its author gave
    }
  }
  /** Whether anything can be looked up */
  get known(): boolean {
    return !!this.block;
  }
  private at(set: Settings): Sim | undefined {
    if (!this.block) return undefined;
    this.sim ??= new Sim(this.block.program);
    for (const [n, v] of Object.entries({ ...this.start, ...set })) if (typeof v === "number") this.sim.set(n, v);
    return this.sim;
  }
  /** Length of the run with these settings. */
  lasts(set: Settings = {}): number | undefined {
    try {
      const end = this.at(set)?.duration ?? NaN;
      return Number.isFinite(end) && end > 0 ? upTo(end) : undefined;
    } catch {
      return undefined;
    }
  }
  private track(set: Settings): Track | undefined {
    const key = JSON.stringify(set);
    if (!this.tracks.has(key)) this.tracks.set(key, this.watch(set));
    return this.tracks.get(key);
  }
  private watch(set: Settings): Track | undefined {
    const end = this.lasts(set);
    if (end === undefined || this.left <= 0) return undefined;
    const since = performance.now();
    try {
      const sim = this.at(set)!;
      const { scene, program } = this.block!;
      const run = new SceneRunner(scene, sim);
      const names = [...program.params, ...program.vars, ...program.states];
      const out: Track = { times: [], looks: new Map(), values: new Map(names.map((n) => [n.name, []])) };
      for (let k = 0; k <= STEPS; k++) {
        const t = +((end * k) / STEPS).toPrecision(6);
        const e = sim.at(t);
        out.times.push(t);
        for (const n of names) out.values.get(n.name)!.push(e[n.slot]);
        for (const i of run.items({ theme: light, coarse: true, width: 10 })) {
          // A part that is faded out is not there yet
          if (i.t === "label" ? !(i.alpha > 0.02) : i.t === "line" ? !(i.c[3] > 0.02) : i.t === "mesh" && !meshVisible(i)) continue;
          const own = scene.byId.get(i.node);
          for (const id of new Set([i.node, ...(own?.chain ?? []).map((n) => n.id)])) {
            const seen = out.looks.get(id) ?? out.looks.set(id, []).get(id)!;
            seen[k] = `${seen[k] ?? ""}|${formOf(i)}`;
          }
        }
        if (performance.now() - since > this.left) return undefined;
      }
      return out;
    } catch {
      return undefined;
    } finally {
      this.left -= performance.now() - since;
    }
  }
  /** When one of these parts is there first, or moves first, and when the last of them stops. Nothing when all of them only stand there. */
  parts(ids: readonly string[], set: Settings): Span | undefined {
    const track = this.track(set);
    if (!track) return undefined;
    const all = ids.flatMap((id) => {
      const seen = track.looks.get(id);
      return seen ? [span(track.times, (k) => seen[k] ?? "")] : [];
    }).filter((s) => s !== undefined);
    return all.length ? { from: Math.min(...all.map((s) => s.from)), to: Math.max(...all.map((s) => s.to)) } : undefined;
  }
  /** Earliest moment at which any of these parts is visible. 0 when at least one is there from the start, undefined when none appear. */
  appears(ids: readonly string[], set: Settings): number | undefined {
    const track = this.track(set);
    if (!track || !ids.length) return undefined;
    let first = Infinity;
    for (const id of ids) {
      const seen = track.looks.get(id);
      if (!seen) continue;
      const k = seen.findIndex((s) => !!s);
      if (k === 0) return 0;
      if (k > 0) first = Math.min(first, roundest(track.times[k - 1], track.times[k]));
    }
    return Number.isFinite(first) ? first : undefined;
  }
  /** The same for named values. */
  values(names: readonly string[], set: Settings): Span | undefined {
    const track = this.track(set);
    if (!track) return undefined;
    const all = names.flatMap((n) => {
      const v = track.values.get(n);
      const size = v?.reduce((m, x) => (Number.isFinite(x) ? Math.max(m, Math.abs(x)) : m), 0) ?? 0;
      return v ? [span(track.times, (k) => (v[k] / (size || 1)).toFixed(4))] : [];
    }).filter((s) => s !== undefined);
    return all.length ? { from: Math.min(...all.map((s) => s.from)), to: Math.max(...all.map((s) => s.to)) } : undefined;
  }
  /** Whether a value is there and never changes during the run. */
  constant(name: string, set: Settings): boolean {
    const v = this.track(set)?.values.get(name);
    return !!v && Number.isFinite(v[0]) && v.every((x) => Math.abs(x - v[0]) <= 1e-9 * Math.max(1, Math.abs(v[0])));
  }
  /** Whether the model goes to and fro, so that its run has no end that one could speak of. */
  swings(set: Settings): boolean {
    const track = this.track(set);
    return !!track && (this.block?.program.states ?? []).some(({ name }) => {
      const v = track.values.get(name)!;
      // A turn counts when it goes back by a good part of the whole way
      const least = 0.05 * (Math.max(...v) - Math.min(...v));
      let [turns, way, far] = [0, 0, v[0]];
      for (const x of v) {
        if (way * (x - far) >= 0 && way) far = x;
        else if (Math.abs(x - far) > least) {
          if (way) turns++;
          way = Math.sign(x - far);
          far = x;
        }
      }
      return turns >= SWINGS;
    });
  }
  /** When the scene begins to move, if it does so before `to`. A moment of rest comes with it, so that the start is seen. */
  starts(set: Settings, to: number): number | undefined {
    const track = this.track(set);
    // Not worked out in time: from the start on, which shows all of it
    if (!track) return this.lasts(set) === undefined ? undefined : 0;
    const k = track.times.findIndex((t, i) => i > 0 && t <= to * (1 + 1e-9) && [...track.looks.values()].some((seen) => (seen[i] ?? "") !== (seen[i - 1] ?? "")));
    return k < 0 ? undefined : track.times[k - 1];
  }
  /** What a name is at a moment. Nothing when that cannot be worked out. */
  value(name: string, set: Settings, t: number): number | undefined {
    try {
      const sim = this.at(set);
      const slot = sim && [...sim.p.params, ...sim.p.vars, ...sim.p.states].find((n) => n.name === name)?.slot;
      return slot === undefined ? undefined : sim!.at(t)[slot];
    } catch {
      return undefined;
    }
  }
}
/** The first and the last change of something that is written down at each moment. */
function span(times: readonly number[], look: (k: number) => string): Span | undefined {
  let [from, to] = [-1, -1];
  for (let k = 1; k < times.length; k++) if (look(k) !== look(k - 1)) {
    if (from < 0) from = k - 1;
    to = k;
  }
  if (from < 0) return undefined;
  // What is gone at the end has landed or left. By then, and not just before, its last values are written down
  const gone = !look(times.length - 1);
  // What goes away later is there from the start, and that is what one speaks of
  return { from: look(0) && !look(times.length - 1) ? 0 : roundest(times[from], times[from + 1]), to: gone && times[to + 1] !== undefined ? roundest(times[to], times[to + 1]) : roundest(times[to - 1], times[to]) };
}
/** Six figures, and never before the end: a landing would not have been yet. */
function upTo(v: number): number {
  const r = +v.toPrecision(6);
  return r >= v ? r : +(r + 10 ** (Math.floor(Math.log10(v)) - 5)).toPrecision(6);
}
/** The shortest number between two moments: "4" and not 3.96 */
function roundest(a: number, b: number): number {
  if (a <= 0) return 0;
  for (let d = 0; d < 6; d++) {
    const v = Math.ceil(a * 10 ** d - 1e-9) / 10 ** d;
    if (v <= b) return v;
  }
  return a;
}
