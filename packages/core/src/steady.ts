/**
 * Axes that stay. A chart without a range of its own gets one that holds its curves over the whole story and at the ends of
 * the controls, so that a curve is seen to rise when a slider moves, and two steps can be compared. `frame.ts` does the
 * same for the scene.
 */
import type { Block } from "./block.ts";
import { finish } from "./expr.ts";
import { bounded, endsOf, quick } from "./frame.ts";
import { Sim } from "./model.ts";
import { samplePlot, type CPlot, type Curves } from "./plot.ts";

type Range = readonly [number, number];
type Sampled = Omit<Curves, "now">;
type Ranges = Pick<Sampled, "x" | "y" | "y2">;

/** The curves of the opening get at least this share of the height: one over it */
const ROOM = 1.5;
/** A setting whose curves need this many times the opening range gets one of its own */
const FAR = 6;
/** Curves that take up less than this share come closer, but still look smaller */
const SMALLEST = { x: 0.35, y: 0.12 } as const;
/** How much of the difference in size is still seen then */
const SEEN = 0.35;
/** Samples of a curve that only its range is wanted of */
const FEW = 60;

const known = new WeakMap<Block, Map<string, Map<CPlot, Ranges>>>();
/** What each chart reaches with these settings. `homeSteps` calls it while their run is at hand. */
export function rangesAt(b: Block, params: Readonly<Record<string, number>>): Map<CPlot, Ranges> {
  let m = known.get(b);
  if (!m) known.set(b, (m = new Map()));
  const key = JSON.stringify(params);
  let out = m.get(key);
  if (out) return out;
  m.set(key, (out = new Map()));
  // A chart that solves the model again for each of its points would take too long
  const plots = b.plots.filter((p) => !p.solve);
  if (!plots.length) return out;
  const sim = new Sim(b.program, 2);
  // The axis of a chart over time goes as far as its run is played
  sim.whole = !plots.some((p) => p.kind === "time");
  try {
    for (const n in params) sim.set(n, params[n]);
    finish(bounded(sim.prepare()));
    // Points that go along stand where they end, and not at the zero that some of them start from
    sim.at(sim.duration);
    const scratch = new Float64Array(sim.e.length);
    for (const p of plots) {
      const { x, y, y2 } = samplePlot(p, sim, scratch, FEW);
      out.set(p, { x, y, y2 });
    }
  } catch {
    // A setting that cannot be worked out gives no range
  }
  return out;
}

const homes = new WeakMap<CPlot, Map<string, Ranges>>();
/** The axes that hold all of it. */
function homeOf(b: Block, p: CPlot, hands?: readonly string[]): Ranges | undefined {
  let m = homes.get(p);
  if (!m) homes.set(p, (m = new Map()));
  const key = hands?.join() ?? "*";
  const made = m.get(key);
  if (made || p.solve) return made;
  const { told, ends } = endsOf(b.doc, hands);
  const all = (quick(b) ? [...told, ...ends] : told.slice(0, 1)).flatMap((s) => rangesAt(b, s).get(p) ?? []);
  if (!all.length) return undefined;
  const of = (get: (r: Ranges) => Range | undefined, log: boolean): [number, number] | undefined => {
    const rs = all.map(get).filter((r): r is Range => !!r);
    return rs.length ? joint(rs, log) : undefined;
  };
  const home: Ranges = { x: of((r) => r.x, p.log.x)!, y: of((r) => r.y, p.log.y)!, y2: of((r) => r.y2, !!p.right?.log) };
  m.set(key, home);
  return home;
}
const scaled = (log: boolean): [(v: number) => number, (v: number) => number] => (log ? [Math.log10, (v) => 10 ** v] : [(v) => v, (v) => v]);
function joint(all: readonly Range[], log: boolean): [number, number] {
  const [to, from] = scaled(log);
  const rs = all.map(([a, b]): [number, number] => [to(a), to(b)]).filter((r) => r.every(Number.isFinite));
  if (!rs.length) return [...all[0]];
  const [[a, b]] = rs;
  const size = b - a;
  let [lo, hi] = [a, b];
  for (const [c, d] of rs) if (Math.max(hi, d) - Math.min(lo, c) <= FAR * size || d - c <= size) [lo, hi] = [Math.min(lo, c), Math.max(hi, d)];
  // Too much room for the opening: as much of it as there can be, on both sides alike
  const k = Math.min(1, ((ROOM - 1) * size) / (hi - lo - size || 1));
  return k < 1 ? [from(a - (a - lo) * k), from(b + (hi - b) * k)] : [from(lo), from(hi)];
}
/** The axis for one range: the home where it fits and is not lost in it. It follows from the range alone. */
function held(own: Range, home: Range | undefined, log: boolean, least: number): [number, number] {
  if (!home) return [...own];
  const [to, from] = scaled(log);
  const [a, b, lo, hi] = [to(home[0]), to(home[1]), to(own[0]), to(own[1])];
  if (![a, b, lo, hi].every(Number.isFinite) || !(b > a)) return [...own];
  const small = (hi - lo) / (least * (b - a));
  // A zero line keeps its place, and the rest comes closer to it. Without one the middle of the curves does
  const mid = a <= 0 && b >= 0 && !log ? 0 : Math.min(b, Math.max(a, (lo + hi) / 2));
  const k = small < 1 ? small ** (1 - SEEN) : 1;
  const slack = 0.02 * (b - a) * k;
  const [c, d] = [mid - (mid - a) * k, mid + (b - mid) * k];
  return [lo < c - slack || k < 1 && lo < c ? from(lo) : k < 1 ? from(c) : home[0], hi > d + slack || k < 1 && hi > d ? from(hi) : k < 1 ? from(d) : home[1]];
}
/** The axes of a chart as they are shown. A range that the document wrote stays. */
export function steadied(b: Block, p: CPlot, c: Sampled, across = true, hands?: readonly string[]): Sampled {
  const home = homeOf(b, p, hands);
  if (!home) return c;
  return {
    ...c,
    x: across && !p.polar ? held(c.x, home.x, p.log.x, SMALLEST.x) : c.x,
    y: p.range ? c.y : held(c.y, home.y, p.log.y, SMALLEST.y),
    y2: !c.y2 || p.right?.range ? c.y2 : held(c.y2, home.y2, !!p.right?.log, SMALLEST.y),
  };
}
