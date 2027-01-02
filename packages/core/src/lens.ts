/**
 * How long arrows are. A force of 100 N and its torque of 30 N m share no scale, so each unit has its own: one that leaves
 * the longest arrow a third of the scene. It is measured once, at the opening setting, so arrows still grow with what they show.
 * Only arrows without `len` get it, and only where one unit as one length of the scene cannot be read.
 */
import { each } from "./frame.ts";
import { unitsOf } from "./legend.ts";
import { light } from "./look.ts";
import { Sim, type Program } from "./model.ts";
import { SceneRunner, type SceneProgram } from "./scene.ts";
import { parseUnit } from "./units.ts";
import type { StemDoc } from "./types.ts";

export type Arrow = { id: string; unit: string; /** As the document says it. Undefined without one */ len: unknown; /** The largest length in the scene, over all the settings and moments */ most: number };
const TIMES = [0, 0.1, 0.25, 0.45, 0.7, 0.999];

/** Whether a unit measures something that the scene has no length for. */
const foreign = (unit: string | undefined): unit is string => {
  const u = unit ? parseUnit(unit) : null;
  return !!u && u.d.some((v) => v !== 0) && !u.d.every((v, i) => v === METRE[i]);
};
const METRE = parseUnit("m")!.d;

/** The arrows of a scene with a unit of their own, and how far the rest of the scene reaches. */
export function arrowsOf(doc: StemDoc, program: Program, scene: SceneProgram, settings: readonly Readonly<Record<string, number>>[]): { size: number; arrows: Arrow[] } {
  const unit = unitsOf(doc, program.scope);
  const arrows = scene.nodes.flatMap((n): Arrow[] => {
    if (n.type !== "arrow" || n.chain.some((c) => c.loops.length) || !Array.isArray(n.raw.vec)) return [];
    const of = (n.raw.vec as unknown[]).map(String).filter((s) => +s !== 0);
    const u = of.length ? unit(of.length === 1 ? of[0] : `hypot(${of.join(", ")})`, n) : undefined;
    return foreign(u) ? [{ id: n.id, unit: u, len: n.raw.len, most: 0 }] : [];
  });
  if (!arrows.length) return { size: 0, arrows };
  const sim = new Sim(program, 2);
  const run = new SceneRunner(scene, sim);
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const s of settings) {
    for (const n in s) sim.set(n, s[n]);
    for (const t of sim.duration ? TIMES : [0]) {
      sim.at(t * sim.duration);
      for (const it of run.items({ theme: light, coarse: true, width: 1, flat: 0 })) if (it.t !== "mesh" || !it.arrow) each(it, (x, y, z) => [x, y, z].forEach((v, i) => {
        if (v < lo[i]) lo[i] = v;
        if (v > hi[i]) hi[i] = v;
      }));
      for (const { id, d } of run.vectors()) {
        const a = arrows.find((q) => q.id === id);
        if (a) a.most = Math.max(a.most, Math.hypot(...d) || 0);
      }
    }
  }
  const size = Math.max(...lo.map((v, i) => hi[i] - v));
  return { size: Number.isFinite(size) ? size : 0, arrows };
}

/** The settings at which a block opens and that its story shows. The ends of the sliders may go further. */
export function toldOf(doc: StemDoc): Record<string, number>[] {
  const numbers = (x: Record<string, unknown> | undefined) => Object.fromEntries(Object.entries(x ?? {}).filter((q): q is [string, number] => typeof q[1] === "number"));
  let now: Record<string, number> = Object.fromEntries(Object.entries(doc.params ?? {}).map(([n, p]) => [n, p.value]));
  const all = [now];
  for (const beat of doc.story ?? []) {
    now = { ...now, ...numbers(beat.set) };
    all.push(now);
    for (const x of [beat.ask?.set, beat.pin?.set]) if (x) all.push({ ...now, ...numbers(x) });
  }
  return [...new Map(all.map((s) => [JSON.stringify(s), s])).values()];
}

/** The part of the scene that the longest arrow of a unit takes. */
export const GOOD = 0.33;
export const figures2 = (v: number): number => +v.toPrecision(2);

/** The length of one unit for each arrow that the document gives none. */
export function lensOf(doc: StemDoc, program: Program, scene: SceneProgram): Map<string, number> | undefined {
  if (!scene.nodes.some((n) => n.type === "arrow" && n.raw.len === undefined) || program.fields.length || [...program.runs.values()].some((r) => r.slow)) return undefined;
  const { size, arrows } = arrowsOf(doc, program, scene, [{}]);
  if (!(size > 0)) return undefined;
  const out = new Map<string, number>();
  for (const unit of new Set(arrows.map((a) => a.unit))) {
    const same = arrows.filter((a) => a.unit === unit);
    const bare = same.filter((a) => a.len === undefined);
    const most = Math.max(...bare.map((a) => a.most));
    if (!bare.length || !(most > 0) || (most > 0.08 * size && most < size)) continue;
    // Arrows of one unit that are drawn side by side are compared
    const told = same.find((a) => typeof a.len === "number")?.len as number | undefined;
    for (const a of bare) out.set(a.id, told ?? figures2((GOOD * size) / most));
  }
  return out.size ? out : undefined;
}
