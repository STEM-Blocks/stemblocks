/**
 * Where a run is over before its time: the ball has landed or is gone, and nothing in the picture moves any more, while
 * the model flies on below the ground. The page then holds at that moment. Time in the model itself goes on, so that laws
 * and events stay as they are. Only a body that leaves by itself ends a run: a scene that merely stands still, while a
 * chart goes on, has not ended.
 */
import type { Env } from "./expr.ts";
import { landings, Sim, varOf, type Program } from "./model.ts";
import { SceneRunner, type Item, type SceneProgram } from "./scene.ts";
import { light } from "./look.ts";
import { TURNED } from "./parts.ts";
import type { StemDoc } from "./types.ts";
import type { CNode } from "./vocab.ts";

/** Parts that stand for no thing */
const NO_BODY = new Set(["arrow", "label", "line", "trail", "dimension", "angle", "group", "field", "surface", "axes"]);
const WORD = /[A-Za-z_]\w*/g;
/** Whether it is in a group. That which turns a scene with z up does not count */
const grouped = (n: CNode): boolean => !!n.parent && n.parent.id !== TURNED;
const STEPS = 48;
/** This much of a run may be left after its end: a picture or two */
const TAIL = 0.03;
/** More settings than these are worked out again */
const KEPT = 40;

/** All names behind a formula, through the variables. */
function behind(doc: StemDoc, src: unknown, had = new Set<string>()): Set<string> {
  for (const w of String(src).match(WORD) ?? []) if (!had.has(w)) {
    had.add(w);
    if (doc.vars?.[w] !== undefined) behind(doc, varOf(doc.vars[w]).expr, had);
  }
  return had;
}
const form = (items: readonly Item[]): string =>
  items.map((i) => (i.t === "line" ? `${i.node}${[...i.p].map((v) => v.toPrecision(5)).join()}` : i.t === "mesh" ? `${i.node}${i.n}${[...i.m.subarray(0, i.n * 16), ...i.c.subarray(0, i.n * 4)].map((v) => v.toPrecision(4)).join()}` : "")).join("|");

/** Whether a body of this document can leave at a place that it comes to. */
function leaves(doc: StemDoc, scene: SceneProgram): boolean {
  const moving = new Set(Object.keys(doc.states ?? {}));
  return [...scene.byId.values()].some((n) => {
    if (NO_BODY.has(n.type) || n.loops.length || grouped(n) || !Array.isArray(n.raw.at)) return false;
    const place = new Set((n.raw.at as unknown[]).flatMap((x) => [...behind(doc, x)]));
    if (place.has("none")) return true;
    return n.raw.show !== undefined && (String(n.raw.show).match(WORD) ?? []).some((w) => place.has(w) && (moving.has(w) || doc.vars?.[w] !== undefined));
  });
}

/** Whether the height of a body is stopped by its own formula, as in `max(y, 0)`. Such a body lies on the ground while the model flies on. */
const stopped = (doc: StemDoc, n: CNode): boolean => {
  if (NO_BODY.has(n.type) || n.loops.length || !n.moves || !Array.isArray(n.raw.at)) return false;
  return (n.raw.at as unknown[]).some((x) => [...behind(doc, x)].some((w) => w === "max" || w === "min" || w === "clamp" || w === "if") || /\?/.test(String(x)) || [...behind(doc, x)].some((w) => doc.vars?.[w] !== undefined && String(varOf(doc.vars[w]).expr).includes("?")));
};
/** From when on a body lies where it has landed: it took off, rose, came down to the height it left, and stays there. */
function landing(ps: readonly (readonly [number, number, number] | undefined)[]): number | undefined {
  const end = ps[ps.length - 1];
  if (!end || !ps[0]) return undefined;
  const size = Math.max(...ps.map((p) => (p ? Math.hypot(...p.map((v, i) => v - end[i])) : 0)));
  const near = (p: typeof end | undefined): boolean => !!p && Math.hypot(...p.map((v, i) => v - end[i])) <= 1e-5 * size;
  let k = ps.length - 1;
  while (k > 0 && near(ps[k - 1])) k--;
  const top = Math.max(...ps.map((p) => p![1]));
  return size > 0 && k > 1 && k < ps.length - 2 && top - end[1] > 0.02 * size && Math.abs(ps[0][1] - end[1]) <= 0.02 * (top - end[1]) ? k : undefined;
}

/** The moment at which the run of these settings is over, or Infinity when it lasts as long as it is written. */
export function holdOf(doc: StemDoc, program: Program, scene: SceneProgram): ((e: Env) => number) | undefined {
  if (!doc.time || program.fields.length || [...program.runs.values()].some((r) => r.slow) || program.states.some((s) => s.live) ) return undefined;
  const fallen = [...scene.byId.values()].filter((n) => stopped(doc, n)).map((n) => n.id);
  // What only follows a plan of its author, such as a piece that is carried over, does not fall
  if (!fallen.some((id) => (scene.byId.get(id)!.raw.at as unknown[]).some((x) => [...behind(doc, x)].some((w) => doc.states?.[w] !== undefined)))) fallen.length = 0;
  const left = !!program.land || leaves(doc, scene);
  if (!left && !fallen.length) return undefined;
  const bodies = [...scene.byId.values()].filter((n) => !NO_BODY.has(n.type) && !grouped(n) && !n.loops.length && n.moves);
  const moving = new Set([...scene.byId.values()].filter((n) => n.moves && n.type !== "label"));
  const known = new Map<string, number>();
  let sim: Sim | undefined;
  let run: SceneRunner;
  return (e) => {
    const key = program.params.map((p) => e[p.slot]).join();
    const was = known.get(key);
    if (was !== undefined) return was;
    if (!sim) {
      sim = new Sim(program, 2);
      sim.whole = true;
      sim.rest = true;
      run = new SceneRunner(scene, sim);
      run.only = moving;
    }
    for (const { name, slot } of program.params) sim.set(name, e[slot]);
    const T = sim.duration;
    const items = (t: number) => (sim!.at(t), run.items({ theme: light, coarse: true, width: 1, flat: 1 }));
    const drawn = (all: readonly Item[]) => new Set(all.filter((i) => i.t === "mesh" && i.n > 0 && i.c[3] > 0.02).map((i) => i.node));
    let hold = Infinity;
    const last = items(T * 0.9999);
    const end = form(last);
    const there = drawn(last);
    const first = drawn(items(0));
    const gone = (program.land && landings(sim, program.land).some((l) => l.at < T * (1 - TAIL))) || bodies.some((n) => first.has(n.id) && !there.has(n.id));
    if (gone && form(items(T * (1 - TAIL))) === end) {
      let [lo, hi] = [0, T * (1 - TAIL)];
      for (let k = STEPS - 1; k > 0; k--) {
        const t = (T * k) / STEPS;
        if (t >= hi) continue;
        if (form(items(t)) !== end) {
          lo = t;
          break;
        }
        hi = t;
      }
      for (let k = 0; k < 20; k++) {
        const mid = (lo + hi) / 2;
        if (form(items(mid)) === end) hi = mid;
        else lo = mid;
      }
      // Just before the last change, so that what goes with it is still there
      if (lo > 0) hold = lo;
    }
    // Bodies that lie where they landed, by a formula of their own. The run is over when the last of them is down
    if (hold === Infinity && fallen.length) {
      const movers = [...scene.byId.values()].filter((n) => !NO_BODY.has(n.type) && n.moves).map((n) => n.id);
      const spots = (t: number) => {
        const at = new Map<string, [number, number, number]>();
        for (const i of items(t)) if (i.t === "mesh" && i.n > 0 && !at.has(i.node)) at.set(i.node, [i.m[12], i.m[13], i.m[14]]);
        return at;
      };
      const all = Array.from({ length: STEPS + 1 }, (_, k) => spots((T * k) / STEPS));
      // Each has landed, or has long stood still, as the mark of a landing does
      const ends = movers.map((id) => {
        const ps = all.map((m) => m.get(id));
        if (ps.every(Boolean)) {
          const k = landing(ps);
          if (k !== undefined) return { k, fell: true };
        }
        let k = ps.length - 1;
        while (k > 0 && String(ps[k - 1]) === String(ps[k])) k--;
        return { k, fell: false };
      });
      const k = Math.max(...ends.map((q) => q.k));
      if (ends.some((q) => q.fell) && k < STEPS - 1 && k > 0) {
        const last = spots(T);
        const down = (t: number) => {
          const now = spots(t);
          return movers.every((id) => String(now.get(id)) === String(last.get(id)));
        };
        let [lo, hi] = [(T * (k - 1)) / STEPS, (T * k) / STEPS];
        for (let j = 0; j < 20; j++) {
          const mid = (lo + hi) / 2;
          if (down(mid)) hi = mid;
          else lo = mid;
        }
        if (hi < T * (1 - TAIL)) hold = hi;
      }
    }
    if (known.size > KEPT) known.delete(known.keys().next().value!);
    known.set(key, hold);
    return hold;
  };
}
