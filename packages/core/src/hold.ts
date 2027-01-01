/**
 * Where a run is over before its time: the ball has landed and is gone, and nothing in the picture moves any more, while
 * the model flies on below the ground. The page then holds at that moment. Time in the model itself goes on, so that laws
 * and events stay as they are. Only a body that leaves by itself ends a run: a scene that merely stands still, while a
 * chart goes on, has not ended.
 */
import type { Env } from "./expr.ts";
import { Sim, varOf, type Program } from "./model.ts";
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

/** The moment at which the run of these settings is over, or Infinity when it lasts as long as it is written. */
export function holdOf(doc: StemDoc, program: Program, scene: SceneProgram): ((e: Env) => number) | undefined {
  if (!doc.time || program.fields.length || [...program.runs.values()].some((r) => r.slow) || program.states.some((s) => s.live) || !leaves(doc, scene)) return undefined;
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
    const left = drawn(last);
    const first = drawn(items(0));
    const gone = bodies.some((n) => first.has(n.id) && !left.has(n.id));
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
    if (known.size > KEPT) known.delete(known.keys().next().value!);
    known.set(key, hold);
    return hold;
  };
}
