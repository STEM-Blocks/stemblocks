/**
 * Bodies that come down to the ground of a scene and, in the formulas, go on below it. Nothing says that they stop there,
 * as the author only drew a line or a slab and called it the ground. Here their height becomes `none` below it, for them
 * and for all that stands at their place: arrows, names and paths. `hold.ts` then ends the run at the landing.
 */
import { Scope } from "./expr.ts";
import { Sim, tryCompile, type Program } from "./model.ts";
import { alikeOf, TURNED } from "./parts.ts";
import { pick } from "./text.ts";
import type { SceneNode, StemDoc, Text } from "./types.ts";

const NAME = /^(the |level )?(ground|floor|turf|grass|lawn|field|tanah|lantai|rumput)\b/i;
/** Kinds that fall, and paths of what falls */
const FALLS = new Set(["sphere", "box", "cylinder", "trail"]);
const STEPS = 90;

type Raw = Record<string, unknown>;
const numbers = (q: unknown): number[] | undefined => (Array.isArray(q) && q.every((v) => Number.isFinite(Number(v)) && v !== "") ? q.map(Number) : undefined);
/** Which of the three numbers of its place is the height, for a node that is in no group. */
const upOf = (n: SceneNode): 1 | 2 | undefined => (n.on !== undefined || n.repeat ? undefined : n.in === undefined ? 1 : n.in === TURNED ? 2 : undefined);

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
function drawnLevels(doc: StemDoc): number[] {
  const out = new Set<number>();
  for (const n of Object.values(doc.nodes)) {
    const raw = n as unknown as Raw;
    const up = upOf(n);
    if (!up || raw.rot !== undefined) continue;
    const ends = n.type === "line" && Array.isArray(raw.points) && raw.points.length >= 2 ? raw.points as unknown[] : n.type === ("ground" as string) ? [raw.from, raw.to] : undefined;
    const ys = ends?.map((q) => Number(Array.isArray(q) ? (q[up] ?? 0) : NaN));
    const wide = ends && new Set(ends.map((q) => String(Array.isArray(q) ? q[0] : q))).size > 1;
    if (ys && wide && ys.every((y) => y === ys[0])) out.add(ys[0]);
    const [at, size] = [numbers([(raw.at as unknown[] | undefined)?.[up] ?? 0]), numbers([(raw.size as unknown[] | undefined)?.[up]])];
    if (n.type === "box" && at && size) out.add(at[0] + size[0] / 2);
  }
  return [...out].filter(Number.isFinite);
}

/** The heights of all that the scene calls its ground. */
function namedLevels(doc: StemDoc): number[] {
  return Object.entries(doc.nodes).flatMap(([id, n]) => {
    const raw = n as unknown as Raw;
    const up = upOf(n);
    const label = raw.label as Text | undefined;
    if (!up || raw.rot !== undefined || raw.show !== undefined || !(n.type === ("ground" as string) || NAME.test(id) || (label && NAME.test(pick(label))))) return [];
    if (n.type === "line" && Array.isArray(raw.points) && raw.points.length === 2) {
      const [a, b] = (raw.points as unknown[]).map((q) => Number(Array.isArray(q) ? (q[up] ?? 0) : NaN));
      return a === b ? [a] : [];
    }
    const [at, size] = [numbers([(raw.at as unknown[] | undefined)?.[up] ?? 0]), numbers([(raw.size as unknown[] | undefined)?.[up]])];
    if (n.type === ("ground" as string)) {
      const [a, b] = [raw.from, raw.to].map((q) => Number(Array.isArray(q) ? (q[up] ?? 0) : NaN));
      return a === b ? [a] : [];
    }
    return n.type === "box" && at && size ? [at[0] + size[0] / 2] : [];
  });
}

/** The document in which what has landed is gone, or the same one when nothing goes through its ground. */
export function landed(doc: StemDoc, program: Program): StemDoc {
  if (!doc.time || program.fields.length || [...program.runs.values()].some((r) => r.slow) || program.states.some((s) => s.live)) return doc;
  const names = namedLevels(doc);
  const named = names.length === 1 && Number.isFinite(names[0]) ? names[0] : undefined;
  const base = baseOf(doc);
  const drawn = names.length ? [] : drawnLevels(doc);
  if (named === undefined && base === undefined && !drawn.length) return doc;
  const moves = new Set([program.t, ...program.states.map((s) => s.slot), ...program.vars.filter((v) => v.moves).map((v) => v.slot)]);
  const heights = new Map<string, (e: Sim["e"]) => number>();
  for (const n of Object.values(doc.nodes)) {
    const [up, at] = [upOf(n), (n as unknown as Raw).at];
    if (!up || !FALLS.has(n.type) || !Array.isArray(at) || typeof at[up] !== "string" || heights.has(at[up])) continue;
    const c = tryCompile(at[up], new Scope(program.scope), "", []);
    if (c && [...c.deps].some((d) => moves.has(d))) heights.set(at[up], c.f);
  }
  if (!heights.size) return doc;
  const sim = new Sim(program, 2);
  const rows = Array.from({ length: STEPS + 1 }, (_, k) => {
    sim.at((sim.duration * k) / STEPS);
    return [...heights.values()].map((f) => f(sim.e));
  });
  // Without a name it is the level line that a body takes off from
  const level = named ?? drawn.find((d) => [...heights.keys()].some((_, i) => {
    const ys = rows.map((r) => r[i]);
    const top = Math.max(...ys);
    return Math.abs(ys[0] - d) <= 0.02 * (top - d) && ys.indexOf(top) > 0 && ys[STEPS] < d - 0.05 * (top - d);
  })) ?? base;
  if (level === undefined) return doc;
  // It starts on the ground or above it, goes far below it, and is there at the end
  // It is gone only a hair below the ground, so that an event at the landing has been and its values are there when the run ends.
  // A body whose own `show` watches its height goes at the ground itself, and its arrows with it
  const own = Object.values(doc.nodes).some((n) => typeof n.show === "string" && [...heights.keys()].some((h) => (n.show as string).includes(h)));
  const hair = own ? 0 : Math.max(...rows.flat().filter(Number.isFinite).map((y) => y - level)) * 1e-6;
  const through = new Set([...heights.keys()].filter((_, i) => {
    const ys = rows.map((r) => r[i]);
    const first = ys.findIndex((y, k) => k > 0 && y < level);
    const reach = Math.max(...ys) - level;
    return ys.every(Number.isFinite) && ys[0] >= level - 0.02 * reach && reach > 0 && first > 0 && ys.slice(first).every((y) => y < level) && ys[STEPS] < level - 0.05 * reach
      // Without a ground by name, only what keeps falling
      && (named !== undefined || ys.slice(first).every((y, k) => k === 0 || y < ys[first + k - 1]));
  }));
  if (!through.size) return doc;
  const nodes = Object.fromEntries(Object.entries(doc.nodes).map(([id, n]) => {
    const [up, at] = [upOf(n), (n as unknown as Raw).at];
    if (!up || !Array.isArray(at) || !through.has(at[up] as string)) return [id, n];
    return [id, { ...n, at: at.map((v, i) => (i === up ? `(${v}) < ${level - hair} ? none : (${v})` : v)) } as SceneNode];
  }));
  return alikeOf(doc, { ...doc, nodes });
}
