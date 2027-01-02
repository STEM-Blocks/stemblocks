/**
 * A setting that is held fast, to compare another one with. It has the same model at the same time t,
 * and shows only what differs: pale in the scene, dashed in the charts, and as a difference beside a value.
 * Nothing here runs while nothing is pinned.
 */
import type { Block } from "./block.ts";
import type { Env } from "./expr.ts";
import { boxOf as projected } from "./frame.ts";
import { project, type Camera } from "./camera.ts";
import type { Frame } from "./frame.ts";
import { apply, mix, type V3 } from "./math.ts";
import { Sim } from "./model.ts";
import { markerOf, samplePlot, type CPlot, type Curves } from "./plot.ts";
import { Reach } from "./reach.ts";
import { compileScene, SceneRunner, type Item, type LineItem, type MeshItem, type SceneOptions, type SceneProgram } from "./scene.ts";
import { showIn, type ShownUnits } from "./shown.ts";
import { plain } from "./text.ts";
import type { Text } from "./types.ts";

/** What is pinned, for the interface. */
export type Pinned = {
  /** Every parameter with its pinned value */
  params: Readonly<Record<string, number>>;
  label?: Text;
  /** Who pinned it. A pin of the reader stays when the story is closed */
  by: "reader" | "document";
  /** Whether the document wants it in the scene. By default the scene decides: see `crowded` */
  scene?: boolean;
  /** Whether the document wants two pictures. By default `settle` decides */
  beside?: boolean;
};
type Sampled = Omit<Curves, "now">;

/** How much of its colour a pinned part keeps */
const PALE = 0.44;
const PALE_LINE = 0.5;
/** Dots that flow or drift are at other places all the time, and tell nothing twice */
const DOTS = 10;
/** From so many small copies on they are a crowd, and no part of its own */
const FEW = 5;
/** Changed parts that can still be told apart, in a space and in a flat drawing */
const DEEP = 16;
const FLAT = 90;
/** From so many changed solid parts on, two settings in one place are a tangle */
const MANY = 4;

/**
 * The nodes of a scene keep values for each point until a setting changes. Two settings in turn would
 * throw them away in every frame, so the pinned one has nodes of its own, made once for a block.
 */
const twins = new WeakMap<Block, SceneProgram>();
const twinOf = (b: Block): SceneProgram => {
  let s = twins.get(b);
  if (!s) twins.set(b, (s = compileScene(b.program)));
  return s;
};

export class Pin {
  readonly of: Pinned;
  /** Too much would be drawn twice, so only charts and values show the pin */
  crowded = false;
  /** It has a picture of its own beside the live one: see `settle` */
  separated = false;
  settled = false;
  /** How far both settings reach over the run, when they have two pictures */
  reach: Reach | null = null;
  private readonly block: Block;
  private model: Sim | null = null;
  private runner: SceneRunner | null = null;
  private when = NaN;
  private scratch: Env | null = null;
  private readonly kept = new Map<CPlot, { key: string; curves: Sampled }>();
  private readonly units: { now: ShownUnits };
  private readonly listeners = new Set<() => void>();
  constructor(block: Block, of: Pinned, units: { now: ShownUnits } = { now: {} }) {
    this.block = block;
    this.units = units;
    this.of = of;
  }
  /** Calls f when `settled`, `separated` or `crowded` changes. */
  onSettle(f: () => void): () => void {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  }
  private notify(): void {
    for (const f of this.listeners) f();
  }
  /** Moments of the active compare beat, so a still or partial beat is not sized for hidden steps of the run. */
  private times(duration: number, full: readonly number[]): number[] {
    if (!duration) return [0];
    if (this.of.by === "document") {
      const beat = this.block.doc.story?.find((b) => {
        const p = b.pin;
        if (!p || p.beside !== this.of.beside || p.scene !== this.of.scene || p.label !== this.of.label) return false;
        return !p.set || Object.entries(p.set).every(([n, v]) => typeof v !== "number" || this.of.params[n] === v);
      });
      if (beat && (beat.at !== undefined || beat.until !== undefined)) {
        const from = Math.max(0, Math.min(duration, beat.at ?? 0));
        const to = Math.max(from, Math.min(duration, beat.until ?? duration));
        if (Math.abs(to - from) < 1e-6) return [from];
        return [from, from + (to - from) / 3, from + (2 * (to - from)) / 3, to];
      }
    }
    return full.map((k) => k * duration);
  }
  /** Solutions are shared between models, so the setting that was just on the screen is not solved again. */
  get sim(): Sim {
    if (!this.model) {
      const s = this.of.scene === false ? null : twinOf(this.block);
      this.model = new Sim(this.block.program, typeof requestAnimationFrame === "undefined" ? 0 : 1);
      showIn(this.model.e, this.units);
      for (const n in this.of.params) this.model.set(n, this.of.params[n]);
      if (s) this.runner = new SceneRunner(s, this.model);
    }
    return this.model;
  }
  /** The pinned model at the same time. A run that is shorter waits at its end. */
  at(t: number): Env {
    const { sim } = this;
    const to = Math.min(t, sim.duration);
    if (to !== this.when || sim.live || sim.known < Infinity) sim.at(to);
    this.when = to;
    return sim.e;
  }
  /** Whether these are the pinned settings, so that there is nothing to compare. */
  same(params: Readonly<Record<string, number>>): boolean {
    return Object.keys(this.of.params).every((n) => this.of.params[n] === params[n]);
  }

  // ---------------------------------------------------------------- scene

  /** Everything of the pinned scene, for a picture of its own. */
  whole(t: number, o: SceneOptions): Item[] {
    this.at(t);
    return this.runner?.items(o) ?? [];
  }
  /**
   * Whether the pinned setting gets a picture of its own beside the live one. The document can say so. If it says
   * nothing, two pictures come when at two or more of four moments of the run one place cannot hold both: at least MANY solid parts
   * larger than a bead are changed and cover each other on the screen, curves meet again and again, or numbers in the scene differ. `params` are the settings of the beat.
   * It is settled once for a pin, so a picture never splits while it plays. What a reader pins stays in one picture,
   * because it would split under the hand.
   */
  settle(t: number, params: Readonly<Record<string, number>>, options: SceneOptions, cam: Camera): void {
    // Coarse shapes for every painter, so that all of them come to the same answer
    const o = { ...options, coarse: true };
    const { of, sim, runner } = this;
    if (this.settled || !runner) return;
    if (of.beside !== undefined || of.scene !== undefined || of.by === "reader" || this.block.scene.loupes.size || sim.live || this.same(params)) {
      this.settled = true;
      this.separated = !!of.beside;
      if (!this.separated || sim.live || sim.known < Infinity) {
        this.notify();
        return;
      }
      const reach = new Reach();
      for (const values of [params, of.params]) {
        for (const n in of.params) sim.set(n, values[n] ?? of.params[n]);
        for (const moment of this.times(sim.duration, [0, 0.25, 0.5, 0.75, 1])) {
          sim.at(moment);
          reach.add(runner.items(o), sim.e);
        }
      }
      for (const n in of.params) sim.set(n, of.params[n]);
      this.reach = reach;
      this.when = NaN;
      this.at(t);
      this.notify();
      return;
    }
    // While a run is worked out in pieces there is nothing to compare yet
    if (sim.known < Infinity) return;
    this.settled = true;
    const reach = new Reach();
    const words: Map<string, string>[][] = [];
    const shots = (values: Readonly<Record<string, number>>) => {
      for (const n in of.params) sim.set(n, values[n] ?? of.params[n]);
      const { duration } = sim;
      const said: Map<string, string>[] = [];
      words.push(said);
      return this.times(duration, [0.25, 0.5, 0.75, 1]).map((moment) => {
        sim.at(moment);
        reach.add(runner.items(o), sim.e);
        const items = runner.items(o);
        said.push(new Map(items.flatMap((i) => (i.t === "label" && i.alpha > 0.3 ? [[i.key, plain(i.text, i.values ?? sim.e)] as const] : []))));
        // The next moment writes into the same buffers
        return items.map((i) => (i.t === "mesh" ? { ...i, m: i.m.slice(), c: i.c.slice() } : i));
      });
    };
    const now = shots(params);
    const then = shots(of.params);
    this.at(t);
    const clash = then.filter((all, k) => {
      const live = now[k] ?? now[now.length - 1];
      const out = this.changed(all, live, o).out;
      const solids = out.filter((i): i is MeshItem => i.t === "mesh" && !i.mark && !i.turn?.drawn);
      // Only one setting has its words in the scene when they lie over each other
      const [mine, other] = [words[0][k] ?? words[0].at(-1)!, words[1][k]];
      if ([...other].filter(([key, s]) => mine.has(key) && mine.get(key) !== s).length >= NUMBERS) return true;
      if (tangled(out, all, live, cam, this.block.scene)) return true;
      // Charges, drops and other beads can lie on each other without hiding anything
      if (solids.reduce((n, i) => n + beads(i, o.width).filter((c) => !c).length, 0) < MANY) return false;
      const ids = new Set(solids.map((i) => i.node));
      const a = projected(solids, cam);
      const b = projected(live.filter((i) => i.t === "mesh" && ids.has(i.node)), cam);
      return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    });
    this.separated = clash.length >= Math.min(2, then.length);
    if (this.separated) this.reach = reach;
    this.when = NaN;
    this.at(t);
    this.notify();
  }
  private changed(all: readonly Item[], live: readonly Item[], o: SceneOptions): { out: Item[]; parts: { solid: number; drawn: number } } {
    this.drifts ??= this.wander(o);
    const near = o.width * 2e-3;
    const at = new Map<string, Item[]>();
    for (const it of live) if (it.t !== "label" && it.t !== "loupe") {
      const l = at.get(it.t + it.node);
      if (l) l.push(it);
      else at.set(it.t + it.node, [it]);
    }
    const next = new Map<string, number>();
    const { drifts } = this;
    const out: Item[] = [];
    // On the way from 3D to 2D both looks are there. Each is counted by itself, as when it is alone
    const parts = { solid: 0, drawn: 0 };
    const paths = new Set<string>();
    for (const it of all) {
      if (it.t === "label" || it.t === "loupe") continue;
      const key = it.t + it.node;
      const k = next.get(key) ?? 0;
      next.set(key, k + 1);
      const was = at.get(key)?.[k];
      const alone = drifts.has(it.node) ? beads(it, o.width) : null;
      if (it.t === "line" && alone?.[0]) continue;
      const pale = it.t === "line" ? paleLine(it, was as LineItem | undefined, near, o.theme.dark) : paleMesh(it, was as MeshItem | undefined, near, alone);
      if (!pale) continue;
      if (pale.t === "mesh" && pale.geo.round === "sphere" && pale.n > DOTS) continue;
      // A path that fades with age is drawn in bands, and is one path all the same
      const path = pale.t === "line" && this.block.scene.byId.get(it.node)?.type === "trail";
      const n = pale.t === "mesh" ? pale.n : +!(path && paths.has(it.node));
      if (path) paths.add(it.node);
      if (!pale.turn?.drawn) parts.solid += n;
      if (!pale.turn || pale.turn.drawn) parts.drawn += n;
      out.push(pale);
    }
    return { out, parts };
  }

  /** What of the pinned scene is not where the live one is, pale. */
  items(t: number, live: readonly Item[], o: SceneOptions): Item[] {
    this.at(t);
    if (!this.runner || this.crowded) return [];
    const { out, parts } = this.changed(this.runner.items(o), live, o);
    if (this.of.scene === true) return out;
    const flat = o.flat ?? 0;
    const full = { solid: parts.solid > DEEP, drawn: parts.drawn > FLAT };
    // Only a view that stands still settles it. Until then a look with too many parts does not come in
    if (flat > 0 && flat < 1) return out.filter((i) => i.t !== "label" && i.t !== "loupe" && (i.turn ? !full[i.turn.drawn ? "drawn" : "solid"] : !full.solid || !full.drawn));
    if (flat ? full.drawn : full.solid) {
      this.crowded = true;
      this.notify();
      return [];
    }
    return out;
  }

  private drifts: Set<string> | null = null;
  /**
   * Nodes with small copies that move on by themselves: ions, beads of a current, drops. A second one beside each
   * tells nothing. Copies that stand still, as in a strobe picture, do tell something. Looked up once for a pin.
   */
  private wander(o: SceneOptions): Set<string> {
    const { sim } = this;
    const t = this.when;
    const { live } = sim;
    const places = () => {
      const out = new Map<string, number[]>();
      for (const it of this.runner!.items(o)) {
        if (it.t === "label" || it.t === "loupe") continue;
        const l = out.get(it.node) ?? [];
        // A copy that is large in one picture and small in the other keeps its place in the row
        for (const c of beads(it, o.width)) l.push(...(c ?? [0, 0, 0]));
        out.set(it.node, l);
      }
      return out;
    };
    // Flows that go on by themselves stand still for a model that nobody plays, unless it works them out from the time
    sim.live = null;
    const end = Math.min(sim.duration, sim.known);
    const [a, b] = [t, t + end * 0.03 > end ? t - end * 0.03 : t + end * 0.03].map((u) => {
      sim.at(Math.max(0, u));
      return places();
    });
    sim.live = live;
    sim.at(t);
    const out = new Set<string>();
    for (const [node, p] of a) {
      const q = b.get(node);
      if (p.length < FEW * 3) continue;
      let moved = 0;
      for (let k = 0; k < p.length; k += 3) moved += +(!q || q.length <= k || Math.hypot(p[k] - q[k], p[k + 1] - q[k + 1], p[k + 2] - q[k + 2]) > o.width * 2e-4);
      if (moved >= FEW) out.add(node);
    }
    return out;
  }

  // ---------------------------------------------------------------- charts

  /** The pinned curves of a chart. `now` are those of the live model, when it has the same settings. */
  curves(c: CPlot, t: number, now?: Sampled): Sampled {
    const e = this.at(t);
    const key = c.lively ? c.deps.map((d) => e[d]).join() : "";
    const old = this.kept.get(c);
    if (old && old.key === key) return old.curves;
    const curves = now ?? samplePlot(c, this.sim, this.room());
    this.when = NaN;
    this.kept.set(c, { key, curves });
    return curves;
  }
  /** Where the pinned model is on its curves. */
  marker(c: CPlot, t: number): Curves["now"] {
    this.at(t);
    const m = markerOf(c, this.sim, this.room());
    this.when = NaN;
    return m;
  }
  private room(): Env {
    if (this.scratch?.length !== this.sim.e.length) this.scratch = new Float64Array(this.sim.e.length);
    return this.scratch!;
  }
}

/** So many numbers written in the scene that are others in the other setting would be missing in one picture */
const NUMBERS = 3;
/** The picture as a grid of so many cells each way, to see what covers what */
const CELLS = 60;
/** The cells that a copy of a solid covers. Its outline is taken without its hollows. */
function cells(it: MeshItem, cam: Camera, into: Set<number>): void {
  const { c } = it.geo;
  const step = Math.max(1, Math.floor(c.length / 3 / 200)) * 3;
  for (let k = 0; k < it.n; k++) {
    if (it.c[k * 4 + 3] < 0.05) continue;
    const m = it.m.subarray(k * 16, k * 16 + 16);
    const p: [number, number][] = [];
    for (let i = 0; i < c.length; i += step) {
      const q = project(cam, ...apply(m as never, c[i], c[i + 1], c[i + 2]));
      p.push([q[0] * CELLS, q[1] * CELLS]);
    }
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (all: [number, number][]) => {
      const h: [number, number][] = [];
      for (const q of all) {
        while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop();
        h.push(q);
      }
      return h;
    };
    const [low, high] = [half(p), half([...p].reverse()).reverse()];
    const at = (h: [number, number][], x: number) => {
      const i = h.findIndex((q) => q[0] >= x);
      if (i <= 0) return h[Math.max(0, i)][1];
      return h[i - 1][1] + ((h[i][1] - h[i - 1][1]) * (x - h[i - 1][0])) / (h[i][0] - h[i - 1][0] || 1);
    };
    const [x0, x1] = [Math.max(0, Math.ceil(p[0][0] - 0.5)), Math.min(CELLS - 1, Math.floor(p[p.length - 1][0] - 0.5))];
    for (let x = x0; x <= x1; x++) {
      const [a, b] = [at(low, x + 0.5), at(high, x + 0.5)];
      for (let y = Math.max(0, Math.ceil(a - 0.5)); y <= Math.min(CELLS - 1, b - 0.5); y++) into.add(y * CELLS + x);
    }
  }
}
/** A part is made anew when its shape, its size or the number of its copies is another. One that only moved or turned can be told from itself. */
function anew(it: MeshItem, was: MeshItem | undefined): boolean {
  if (!was || was.n !== it.n) return true;
  const s = (x: MeshItem) => boxOf(x.geo.c)?.[1].map((v, i) => v * Math.hypot(x.m[i * 4], x.m[i * 4 + 1], x.m[i * 4 + 2])) ?? [x.geo.r * size(x.m, 0)];
  const [a, b] = [s(it), s(was)];
  const big = Math.max(...a, ...b);
  return a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]) > 0.05 * big);
}
/** Share of the smaller one that is covered, and how much of the picture it takes */
const [COVERED, LARGE] = [0.5, 0.015];
/** So many changed lines and arrows in one place are a tangle */
const LINES = 7;
const FEWEST = 3;
/** Curves of both settings that meet this often, as two ovals do, cannot be followed in one place. Two throws part once */
const MEETS = 6;
/** The picture as a grid of so many cells each way, to see where thin lines meet */
const FINE = 90;
/** How often the lines of one setting run into those of the other. */
function meetings(a: readonly LineItem[], b: readonly LineItem[], cam: Camera): number {
  const on = new Set<number>();
  const walk = (it: LineItem, see: (cell: number) => void) => {
    let last: ArrayLike<number> | undefined;
    for (let i = 0; i < it.p.length; i += 3) {
      const q = project(cam, it.p[i], it.p[i + 1], it.p[i + 2]);
      const [x, y] = last ? [last[0], last[1]] : [q[0], q[1]];
      const n = Math.min(4 * FINE, Math.ceil(Math.hypot(q[0] - x, q[1] - y) * FINE) + 1);
      for (let k = 1; k <= n; k++) {
        const [u, v] = [x + ((q[0] - x) * k) / n, y + ((q[1] - y) * k) / n].map((w) => Math.floor(w * FINE));
        if (u >= 0 && u < FINE && v >= 0 && v < FINE) see(v * FINE + u);
      }
      last = [q[0], q[1]];
    }
  };
  for (const it of b) walk(it, (c) => on.add(c));
  const close = (c: number) => [-2, -1, 0, 1, 2].some((v) => [-2, -1, 0, 1, 2].some((u) => on.has(c + v * FINE + u)));
  const met = new Set<number>();
  let n = 0;
  for (const it of a) {
    let was = false;
    walk(it, (c) => {
      const now = on.has(c);
      // A path that goes round comes to the same place again, which is no new one
      if (now && !was && !met.has(c)) n++;
      if (now) [was] = [true, met.add(c)];
      // Two that run beside each other, as throws from one place do, have not parted yet
      else if (was && !close(c)) was = false;
    });
  }
  return n;
}
/** Whether both settings in one place could not be read: solids of another shape that cover each other, or a bundle of lines and arrows. */
function tangled(out: readonly Item[], all: readonly Item[], live: readonly Item[], cam: Camera, scene: SceneProgram): boolean {
  const ids = new Set(out.map((i) => i.node));
  const solid = (from: readonly Item[]) => new Map(from.filter((i): i is MeshItem => i.t === "mesh" && !i.arrow && !i.mark && !i.turn?.drawn && ids.has(i.node)).map((i) => [i.node, i]));
  const [then, now] = [solid(all), solid(live)];
  const [a, b] = [new Set<number>(), new Set<number>()];
  for (const [id, it] of then) if (anew(it, now.get(id))) {
    cells(it, cam, a);
    if (now.has(id)) cells(now.get(id)!, cam, b);
  }
  const lines = out.filter((i) => (i.t === "line" ? scene.byId.get(i.node)?.type === "line" : i.t === "mesh" && !!i.arrow));
  // An arrow is a shaft and a tip
  const n = lines.reduce((m, i) => m + (i.t === "mesh" ? i.n / 2 : 1), 0);
  // One or two parts of another size can still be told from themselves
  const count = (m: Map<string, MeshItem>) => [...m.values()].reduce((k, i) => k + i.n, 0);
  // The edges of a solid belong to it, and are no curves
  const bodies = new Set(all.flatMap((i) => (i.t === "mesh" ? [i.node] : [])));
  const thin = (from: readonly Item[]) => from.filter((i): i is LineItem => i.t === "line" && ids.has(i.node) && !bodies.has(i.node) && i.c[3] > 0.05);
  if (meetings(thin(out), thin(live), cam) >= MEETS) return true;
  const least = Math.max(count(then), count(now)) + n < FEWEST ? 0 : Math.min(a.size, b.size);
  const both = [...a].filter((v) => b.has(v)).length;
  if (least > LARGE * CELLS * CELLS && both > COVERED * least) return true;
  if (n < LINES) return false;
  const on = new Set(lines.map((i) => i.node));
  const p = projected(lines, cam), q = projected(live.filter((i) => on.has(i.node)), cam);
  const cross = Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1]));
  return cross > COVERED * Math.min((p[2] - p[0]) * (p[3] - p[1]), (q[2] - q[0]) * (q[3] - q[1]));
}

/** The middle of a part, and its size along each of its own axes. A shape may be drawn far from its own origin. */
function boxOf(p: ArrayLike<number>): [V3, V3] | null {
  if (!p.length || p.length > 6000) return null;
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let k = 0; k < p.length; k++) {
    const i = k % 3;
    if (p[k] < lo[i]) lo[i] = p[k];
    if (p[k] > hi[i]) hi[i] = p[k];
  }
  return [lo.map((v, i) => (v + hi[i]) / 2) as V3, lo.map((v, i) => hi[i] - v) as V3];
}
/** Where the copies are that are no larger than a bead, in a picture of this width. Others stay empty. */
function beads(it: LineItem | MeshItem, width: number): (V3 | null)[] {
  const box = boxOf(it.t === "line" ? it.p : it.geo.c);
  if (!box) return [];
  const [c, s] = box;
  const most = width * 0.07;
  if (it.t === "line") return [Math.hypot(...s) < most ? c : null];
  return Array.from({ length: it.n }, (_, k) => {
    const m = it.m.subarray(k * 16, k * 16 + 16);
    const wide = Math.hypot(...s.map((v, i) => v * Math.hypot(m[i * 4], m[i * 4 + 1], m[i * 4 + 2])));
    return wide < most ? apply(m as never, ...c) : null;
  });
}
const apart = (a: ArrayLike<number>, b: ArrayLike<number>, near: number): boolean => {
  if (a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > near) return true;
  return false;
};
/** The pieces of a dense path lie over each other, so a path that is see-through adds up to a strong one. It gets a pale colour instead. */
function paleLine(it: LineItem, was: LineItem | undefined, near: number, dark: boolean): LineItem | null {
  if (it.c[3] < 0.05 * (it.turn?.by ?? 1) || (was && !apart(it.p, was.p, near))) return null;
  return { ...it, c: [...([0, 1, 2] as const).map((i) => mix(dark ? 0.01 : 1, it.c[i], PALE_LINE)), it.c[3]] as LineItem["c"], ...(it.col && { col: it.col.map((v) => mix(dark ? 0.01 : 1, v, PALE_LINE)) }), pale: true };
}
/** The copies that are at another place, or have another shape. One that only has another colour stays out: it would hide the live one. */
function paleMesh(it: MeshItem, was: MeshItem | undefined, near: number, alone: readonly unknown[] | null): MeshItem | null {
  const own = !was || (it.geo !== was.geo && apart(it.geo.c, was.geo.c, near / size(it.m, 0)));
  // What fades between the two looks is as faint as it is by itself, times this
  const by = it.turn?.by ?? 1;
  const moved: number[] = [];
  for (let k = 0; k < it.n; k++) {
    if (it.c[k * 4 + 3] < 0.02 * by || alone?.[k]) continue;
    let far = own || k >= was!.n || was!.c[k * 4 + 3] < 0.02 * (was!.turn?.by ?? 1);
    for (let i = 0; i < 15 && !far; i++) far = Math.abs(it.m[k * 16 + i] - was!.m[k * 16 + i]) * (i < 12 ? it.geo.r : 1) > near;
    if (far) moved.push(k);
  }
  const n = moved.length;
  if (!n) return null;
  const [m, c, b] = [new Float32Array(n * 16), new Float32Array(n * 4), new Float32Array(n)];
  moved.forEach((k, i) => {
    m.set(it.m.subarray(k * 16, k * 16 + 16), i * 16);
    c.set(it.c.subarray(k * 4, k * 4 + 4), i * 4);
    // Water and glass are faint to begin with
    c[i * 4 + 3] = it.glass ? Math.max(PALE * 0.6 * by, c[i * 4 + 3] * PALE) : c[i * 4 + 3] * PALE;
    b[i] = it.b[k];
  });
  return { ...it, n, m, c, b, glass: false, pale: true };
}
const size = (m: ArrayLike<number>, o: number) => Math.max(Math.hypot(m[o], m[o + 1], m[o + 2]), Math.hypot(m[o + 4], m[o + 5], m[o + 6]), Math.hypot(m[o + 8], m[o + 9], m[o + 10])) || 1;

/** The axes of a chart that holds the curves of both settings. */
export function wide(a: Sampled, b: Sampled): Sampled {
  const both = (p: readonly [number, number], q: readonly [number, number]): [number, number] => [Math.min(p[0], q[0]), Math.max(p[1], q[1])];
  return { ...a, x: both(a.x, b.x), y: both(a.y, b.y), y2: a.y2 && b.y2 ? both(a.y2, b.y2) : a.y2 };
}
/** Whether a pinned curve runs along the live one, so that it need not be drawn. */
export function alike(a: Sampled, b: Sampled, i: number): boolean {
  if (a === b) return true;
  const near = (lim: readonly [number, number]) => Math.abs(lim[1] - lim[0]) * 1e-3;
  return !apart(solid(a.xss[i]), solid(b.xss[i]), near(a.x)) && !apart(solid(a.ys[i]), solid(b.ys[i]), near(a.y));
}
/** A gap is at the same place in both, or it is a difference */
const solid = (v: Float64Array) => (v.every(Number.isFinite) ? v : v.map((x) => (Number.isFinite(x) ? x : 1e300)));

const joined = new WeakMap<Frame, WeakMap<Frame, Frame>>();
/** The picture that holds two others. The same object for the same two. */
export function around(a: Frame, b: Frame): Frame {
  if (a === b) return a;
  let m = joined.get(a);
  if (!m) joined.set(a, (m = new WeakMap()));
  let f = m.get(b);
  if (f) return f;
  const d = Math.hypot(...a.center.map((v, i) => v - b.center[i]));
  const [big, small] = a.width >= b.width ? [a, b] : [b, a];
  if (2 * d + small.width <= big.width * 1.02) f = big;
  else {
    const width = d + (a.width + b.width) / 2;
    const k = d ? (width / 2 - big.width / 2) / d : 0;
    f = { center: big.center.map((v, i) => v + (small.center[i] - v) * k) as V3, width, span: Math.max(a.span, b.span) };
  }
  m.set(b, f);
  return f;
}
