/**
 * Where the camera stands when the author does not say. The scene is measured over the whole
 * run, words included, and each view gets the picture that holds all of it.
 */
import { onlyFlat } from "./apart.ts";
import type { Block } from "./block.ts";
import { cameraOf, poseOf, project, type Camera, type Pose } from "./camera.ts";
import { finish, type Env } from "./expr.ts";
import { FACES, facePose, isFace } from "./facing.ts";
import { aspectOf, USUAL } from "./layout.ts";
import { light } from "./look.ts";
import { wordAt } from "./loupe.ts";
import type { V3 } from "./math.ts";
import { Sim } from "./model.ts";
import { compileScene, SceneRunner, type Item, type LabelItem } from "./scene.ts";
import { labelExtent, pick, plain } from "./text.ts";
import type { Face, Mode, StemDoc } from "./types.ts";

/** `span` is the share of the width that the scene takes up, from whichever side it is seen. `base` is the height that the scene stands on, for shadows without a `view.ground`. What hangs or flies has none. */
export type Frame = { center: V3; width: number; span: number; /** Height occupied, as a fraction of the frame, including labels. */ rise?: number; base?: number; /** All the parts that are seen in it during the run */ parts?: ReadonlySet<string> };
export type Box = [x0: number, y0: number, x1: number, y1: number];
const MODES: readonly Mode[] = ["2d", "iso", "3d"];
/** Words keep their size while a picture gets narrower, so a phone has a frame of its own: width, one letter, one line, in pixels. */
export const PAGE = [720, 8.4, 20] as const;
export const PHONE = [360, 7.4, 17] as const;

/** The parts of a scene that are its ground. They may run out of the picture. */
export const floorsOf = (scene: Block["scene"]): string[] =>
  scene.nodes.filter((n) => ["ground", "box", "plate", "line"].includes(n.type) && /\b(ground|floor|table)\b/i.test(`${n.id} ${n.type} ${pick(n.raw.about ?? "").split(/[.,:;]/)[0]}`)).map((n) => n.id);
/** How far a ground may reach past the rest, as a share of the width of the rest. */
const PAST = 0.25;
/** The picture may get this much wider to show a ground whole. */
const WHOLE = 1.25;

/** Goes through points that together reach as far as what is drawn. */
export function each(it: Item, f: (x: number, y: number, z: number) => void): void {
  if (it.t === "line") {
    const step = Math.max(1, Math.floor(it.p.length / 3 / 40)) * 3;
    for (let i = 0; i < it.p.length; i += step) f(it.p[i], it.p[i + 1], it.p[i + 2]);
    // A spike between those would be lost
    if (step > 3) for (const i of tips(it.p)) f(it.p[i], it.p[i + 1], it.p[i + 2]);
  }
  if (it.t === "loupe") {
    // Round it is from every side
    if (!it.below) for (let i = 0; i < 24; i++) {
      const [a, b] = [Math.cos((i / 24) * Math.PI * 2) * it.size, Math.sin((i / 24) * Math.PI * 2) * it.size];
      const [x, y, z] = it.at;
      f(x + a, y + b, z);
      f(x, y + a, z + b);
      f(x + b, y, z + a);
    }
    return;
  }
  if (it.t !== "mesh") return;
  const { c } = it.geo;
  const { m } = it;
  // A few of its own points are enough
  const step = Math.max(1, Math.floor(c.length / 3 / Math.max(8, 600 / it.n))) * 3;
  for (let k = 0; k < it.n; k++) {
    if (it.c[k * 4 + 3] < 0.1) continue;
    const o = k * 16;
    for (let i = 0; i < c.length; i += step) {
      const [a, d, e] = [c[i], c[i + 1], c[i + 2]];
      f(m[o] * a + m[o + 4] * d + m[o + 8] * e + m[o + 12], m[o + 1] * a + m[o + 5] * d + m[o + 9] * e + m[o + 13], m[o + 2] * a + m[o + 6] * d + m[o + 10] * e + m[o + 14]);
    }
  }
}
/** Where a line ends, and where it reaches furthest along each axis. */
function tips(p: ArrayLike<number>): number[] {
  const at = [0, 1, 2, 0, 1, 2];
  for (let i = 3; i < p.length; i++) {
    const k = i % 3;
    if (p[i] < p[at[k]]) at[k] = i;
    if (p[i] > p[at[k + 3]]) at[k + 3] = i;
  }
  return [p.length - 3, ...at.map((i) => i - (i % 3))];
}
const empty = (): Box => [Infinity, Infinity, -Infinity, -Infinity];
/** The part of the picture that the items take up. */
export function boxOf(items: readonly Item[], cam: Camera): Box {
  const b = empty();
  for (const it of items) each(it, (x, y, z) => grow(b, project(cam, x, y, z)));
  return b;
}
const grow = (b: Box, p: ArrayLike<number>) => {
  b[0] = Math.min(b[0], p[0]);
  b[1] = Math.min(b[1], p[1]);
  b[2] = Math.max(b[2], p[0]);
  b[3] = Math.max(b[3], p[1]);
};

/**
 * Of all the points of a run only those matter that reach furthest in a direction the picture has
 * a border in. With perspective a border leans, so each one is tried at three slants.
 */
class Hull {
  readonly lo: V3 = [Infinity, Infinity, Infinity];
  readonly hi: V3 = [-Infinity, -Infinity, -Infinity];
  readonly points: Float64Array;
  private readonly dirs: Float64Array;
  private readonly best: Float64Array;
  private last: readonly Item[] = [];
  private readonly since: Float64Array;
  private readonly start: Float64Array;
  constructor(cams: readonly Camera[]) {
    const dirs: number[] = [];
    for (const c of cams) {
      const slant = c.width / 2 / c.dist;
      for (const [axis, tilt] of [[c.right, slant], [c.up, slant / c.aspect]] as const)
        for (const s of [1, -1]) for (const k of tilt < 0.02 ? [0] : [0, 0.5, 1]) dirs.push(...axis.map((v, i) => s * v + k * tilt * c.dir[i]));
    }
    this.dirs = Float64Array.from(dirs);
    this.best = new Float64Array(dirs.length / 3).fill(-Infinity);
    this.points = new Float64Array(dirs.length).fill(NaN);
    this.since = new Float64Array(this.best.length);
    this.start = new Float64Array(this.best.length);
  }
  /** The moments of the run at which something that moves reached furthest. */
  peaks(): Set<number> {
    const { best, since, start, lo, hi } = this;
    const much = Math.hypot(...lo.map((v, i) => hi[i] - v)) * 0.01;
    return new Set([...since].filter((_, i) => best[i] > start[i] + much));
  }
  add(items: readonly Item[], moment = 0): void {
    const { dirs, best, points, lo, hi, since } = this;
    const first = !this.last.length;
    const n = best.length;
    const see = (x: number, y: number, z: number) => {
      if (x < lo[0]) lo[0] = x;
      if (y < lo[1]) lo[1] = y;
      if (z < lo[2]) lo[2] = z;
      if (x > hi[0]) hi[0] = x;
      if (y > hi[1]) hi[1] = y;
      if (z > hi[2]) hi[2] = z;
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        const v = dirs[k] * x + dirs[k + 1] * y + dirs[k + 2] * z;
        if (v > best[i]) {
          best[i] = v;
          since[i] = moment;
          points[k] = x;
          points[k + 1] = y;
          points[k + 2] = z;
        }
      }
    };
    // Most of a machine stands still, and what has not moved cannot reach further
    items.forEach((it, i) => same(it, this.last[i]) || each(it, see));
    this.last = items;
    if (first) this.start.set(best);
  }
}
function same(a: Item, b: Item | undefined): boolean {
  if (a.t !== "mesh" || b?.t !== "mesh" || a.geo !== b.geo || a.n !== b.n) return false;
  for (let i = 0; i < a.n * 16; i++) if (a.m[i] !== b.m[i]) return false;
  for (let i = 3; i < a.n * 4; i += 4) if (a.c[i] >= 0.1 && b.c[i] < 0.1) return false;
  return true;
}

/** The place words take up in the picture. */
export function wordBox(l: LabelItem, cam: Camera, e: Env, small = false): { s: string; box: Box } {
  const env = l.values ?? e;
  const s = plain(l.text, env);
  return { s, box: place(l, labelExtent(l.text, env), cam, small) };
}
function place(l: LabelItem, ext: { chars: number; rows: number }, cam: Camera, small: boolean): Box {
  const [wide, letter, row] = small ? PHONE : PAGE;
  const [x, y] = project(cam, ...wordAt(l, cam));
  const size = l.size ?? 1;
  const [w, h] = [(ext.chars * letter * size + 8) / wide, (row * ext.rows * size * cam.aspect) / wide];
  const left = l.side.endsWith("left") ? x - w : l.side.endsWith("right") ? x : x - w / 2;
  const top = l.side.startsWith("top") ? y - h * 1.3 : l.side.startsWith("bottom") ? y + h * 0.3 : y - h / 2;
  return [left, top, left + w, top + h];
}

const known = new WeakMap<Block, Map<string, Record<string, Frame>>>();
/**
 * The frames of a block, whole or taken apart. A setting can change the scene as a whole (a wall
 * instead of two supports, a longer rod), so each combination of settings has its own.
 */
export function framesOf(b: Block, apart = false, params: Readonly<Record<string, number>> = {}, small = false): Record<Mode, Frame> {
  return finish(frameSteps(b, apart, params, small));
}
export function* frameSteps(b: Block, apart = false, params: Readonly<Record<string, number>> = {}, small = false): Generator<void, Record<Mode, Frame>> {
  return yield* steps(b, apart, params, small, MODES);
}
/** The same for a look from the front, the top and the side. Only measured when somebody looks from there. */
export const sidesOf = (b: Block, apart = false, params: Readonly<Record<string, number>> = {}, small = false): Record<Face, Frame> => finish(sideSteps(b, apart, params, small));
export const sideSteps = (b: Block, apart = false, params: Readonly<Record<string, number>> = {}, small = false): Generator<void, Record<Face, Frame>> => steps(b, apart, params, small, FACES);
function* steps<K extends Mode | Face>(b: Block, apart: boolean, params: Readonly<Record<string, number>>, small: boolean, looks: readonly K[]): Generator<void, Record<K, Frame>> {
  const boom = apart && b.scene.explodes;
  const picks = Object.entries(b.doc.params ?? {}).map(([n, p]) => [n, params[n] ?? p.value] as const);
  const key = `${looks[0]}|${boom}|${small}|${picks.map((p) => p[1]).join()}`;
  let map = known.get(b);
  if (!map) known.set(b, (map = new Map()));
  let f = map.get(key);
  if (!f) {
    if (map.size > 30) map.delete(map.keys().next().value!);
    map.set(key, (f = yield* measure(b, boom, picks, small, looks)));
  }
  return f as Record<K, Frame>;
}
/** A picture stays as it is, so that sizes can be compared, until the scene has shrunk to this share of it. */
export const KEEP = 0.6;
/** While a hand moves a control it stays longer: what gets smaller must look smaller, or the control seems to do nothing. */
export const KEEP_MOVED = 0.4;
/** Whether a new frame still lies inside the old one, and is not lost in it. */
export const holds = (was: Frame, now: Frame, keep = KEEP): boolean =>
  now.width * 0.96 + 2 * Math.hypot(...now.center.map((v, i) => v - was.center[i])) <= was.width && now.width > was.width * keep;
/** When a picture has to change after all, it is by this much or by a power of it. So a part that grew looks larger than before, or the rest smaller. */
const STEP = 1.4;
/** A scene that needs only a little more room gets only that, which hardly shows. Otherwise the picture would go back and forth while a slider moves */
const LITTLE = 1.15;
/** A picture that is wider than it has to be by less than this is left as it is */
export const HARDLY = 1.2;
/** The next picture for a control that moved: in the same place where the scene still fits there, and wider or narrower by whole steps. */
export function stepped(was: Frame, now: Frame, aspect: number): Frame {
  const d = Math.hypot(...now.center.map((v, i) => v - was.center[i]));
  const fit = (need: number, center: V3, off: number): Frame => {
    const k = need / was.width;
    const width = was.width * (k > 1 && k <= LITTLE ? LITTLE : STEP ** Math.ceil(Math.log(k) / Math.log(STEP) - 1e-6));
    // What it takes up of a picture that is larger than it needs
    return { ...now, center, width, span: Math.min(1, (now.span * now.width + 2 * off) / width), ...(now.rise !== undefined && { rise: Math.min(1, (now.rise * now.width + 2 * off * aspect) / width) }) };
  };
  const here = fit(now.width * 0.96 + 2 * d, was.center, d);
  // In a corner of a picture that is much too large it would be lost
  return here.width > now.width * STEP * 1.1 ? fit(now.width, now.center, 0) : here;
}
/** Whether two frames show the same thing. A beat that changes to another scene has no scale in common with the one before. */
export const alike = (was: Frame, now: Frame): boolean =>
  !was.parts || !now.parts || [...now.parts].filter((n) => was.parts!.has(n)).length * 2 >= now.parts.size;
// Uneven, so that a part that turns is not always met on the same side
export const MOMENTS = [0, 0.1, 0.22, 0.33, 0.47, 0.6, 0.71, 0.86, 0.999];
const SMALL = 14;
const BETWEEN = [0.03, 0.065, 0.14, 0.18, 0.26, 0.295, 0.37, 0.42, 0.51, 0.555, 0.64, 0.675, 0.755, 0.805, 0.905, 0.95];
function* measure(b: Block, apart: boolean, picks: readonly (readonly [string, number])[], small: boolean, from: readonly (Mode | Face)[]): Generator<void, Record<string, Frame>> {
  // What the author framed by hand was framed for the view of the author
  const view = isFace(from[0]) ? { ...b.doc.view, center: undefined, width: undefined } : (b.doc.view ?? {});
  const own = { center: view.center as V3, width: view.width!, span: 1 };
  if (view.center && view.width) return Object.fromEntries(from.map((m) => [m, own]));
  const sim = new Sim(b.program, 2);
  for (const [n, v] of picks) sim.set(n, v);
  yield* sim.prepare();
  if (b.scene.arranger) yield* b.scene.arranger.prepare(sim.e, small);
  const run = new SceneRunner(b.scene, sim);
  const aspect = aspectOf(b.doc, small);
  const poses = from.map((m) => (isFace(m) ? facePose(view, m) : poseOf(view, m)));
  /** What the flat view shows can be another picture than the rest */
  const looks = b.scene.twofold && from[0] === "2d" ? [0, 1] : [0];
  let hulls: Hull[] = [];
  /** What stands on the ground, and the ground by itself. Only a flat drawing cuts the ground off */
  const floors = new Set((from as readonly string[]).includes("2d") ? floorsOf(b.scene) : []);
  const under = floorsOf(b.scene);
  /** A slab that somebody drew catches the shadows by itself. A floor that nobody sees would show them beside it, in the air */
  const slab = under.some((id) => b.scene.byId.get(id)?.type !== "line");
  /** Between axes of a space nothing stands on a floor, and a shadow there looks like one more part */
  const space = b.scene.nodes.some((n) => n.type === "axes" && (n.raw.z !== undefined || (Array.isArray(n.raw.names) && n.raw.names.length > 2)));
  let bare: Hull | undefined;
  /** The lowest solid at each moment, lowest and highest of them. Only what stays as low all the time stands on something */
  let lows = [Infinity, -Infinity];
  /** How far the highest hanging solid is above it. Its shadow on a floor that nobody drew would look like a stray mark */
  let above = 0;
  let words: { l: LabelItem; ext: { chars: number; rows: number } }[][] = [];
  let widths = looks.map(() => 6);
  const parts = new Set<string>();
  const start = () => {
    hulls = looks.map(() => new Hull(poses.map((p) => cameraOf(p, aspect))));
    words = looks.map(() => []);
    bare = floors.size ? new Hull(poses.map((p) => cameraOf(p, aspect))) : undefined;
    lows = [Infinity, -Infinity];
    above = 0;
  };
  const look = (s: number) => {
    sim.at(sim.duration * s);
    for (const flat of looks) {
      const items = run.items({ theme: light, coarse: true, width: widths[flat], small, explode: +apart, flat });
      hulls[flat].add(items, s);
      for (const it of items) if (it.t !== "label") parts.add(it.node);
      if (flat === 0) {
        let low = Infinity;
        const lowest = new Map<string, number>();
        for (const it of items) if (it.t === "mesh" && !it.arrow && !it.mark && !it.glass && !it.pale && it.geo.solid && it.n > 0) each(it, (_, y) => {
          if (y < low) low = y;
          if (y < (lowest.get(it.node) ?? Infinity)) lowest.set(it.node, y);
        });
        above = Math.max(above, ...[...lowest.values()].map((y) => y - low));
        lows = [Math.min(lows[0], low), Math.max(lows[1], low)];
      }
      if (flat === looks.length - 1) bare?.add(items.filter((i) => !floors.has(i.node) && i.t !== "label"), s);
      for (const l of items) if (l.t === "label" && l.alpha > 0.3 && !l.inside?.of.below) {
        const env = l.values ?? sim.e;
        const s = plain(l.text, env);
        if (s.trim()) words[flat].push({ l, ext: labelExtent(l.text, env) });
      }
    }
  };
  const fit = (first: Pose, flat: boolean): Frame => {
    const cut = fitted(first, flat, true);
    if (!flat || !bare) return cut;
    // One that is only a little longer than its place is shown whole: an end that is cut off looks like a fault
    const whole = fitted(first, flat, false);
    return whole.width <= cut.width * WHOLE ? whole : cut;
  };
  const fitted = (first: Pose, flat: boolean, trim: boolean): Frame => {
    const look = flat ? hulls.length - 1 : 0;
    const { lo, hi, points: all } = hulls[look];
    if (!Number.isFinite(lo[0])) return NOWHERE;
    // A long ground would make everything on it small
    const points = all.slice();
    if (trim && flat && bare && bare.hi[0] - bare.lo[0] > 0) {
      const past = (bare.hi[0] - bare.lo[0]) * PAST;
      for (let i = 0; i < points.length; i += 3) points[i] = Math.min(bare.hi[0] + past, Math.max(bare.lo[0] - past, points[i]));
    }
    const pose = { ...first, center: view.center ? ([...view.center] as V3) : (lo.map((v, i) => (v + hi[i]) / 2) as V3), width: view.width ?? Math.hypot(...lo.map((v, i) => hi[i] - v)) };
    let box!: Box;
    for (let k = 0; k < 7; k++) {
      const cam = cameraOf(pose, aspect);
      box = empty();
      for (let i = 0; i < points.length; i += 3) grow(box, project(cam, points[i], points[i + 1], points[i + 2]));
      for (const { l, ext } of words[look]) {
        const w = place(l, ext, cam, small);
        grow(box, w);
        grow(box, [w[2], w[3]]);
      }
      const h = pose.width / aspect;
      if (!view.center) {
        const [dx, dy] = [((box[0] + box[2]) / 2 - 0.5) * pose.width, (0.5 - (box[1] + box[3]) / 2) * h];
        pose.center = pose.center.map((v, i) => v + cam.right[i] * dx + cam.up[i] * dy) as V3;
        if (!view.width) pose.width *= Math.max(box[2] - box[0], box[3] - box[1]) / 0.95;
      } else pose.width *= (Math.max(box[2] - 0.5, 0.5 - box[0], box[3] - 0.5, 0.5 - box[1]) * 2) / 0.95;
    }
    const across = 2 * Math.max(box[2] - 0.5, 0.5 - box[0]);
    const rise = 2 * Math.max(box[3] - 0.5, 0.5 - box[1]);
    const round = 2 * Math.hypot(...[0, 2].map((i) => Math.max(hi[i] - pose.center[i], pose.center[i] - lo[i])));
    return { center: pose.center, width: pose.width, rise, span: Math.min(1, flat ? across : Math.max(across, round / pose.width)), ...(!flat && Number.isFinite(lows[1]) && lows[1] - lows[0] < 0.01 * pose.width && !slab && !space && above < 0.18 * pose.width && { base: lows[0] }) };
  };
  start();
  look(0);
  yield;
  // Arrows and gaps that have no size of their own follow the width of the picture
  if (Number.isFinite(hulls[0].lo[0])) {
    const rough = looks.map((k) => fit(poses[k ? 0 : 2], !!k).width);
    if (rough.some((r, k) => Math.abs(r / widths[k] - 1) > 0.3)) {
      widths = rough;
      start();
      look(0);
    }
  }
  // What is as large on every screen makes a small scene wider, and then it grows with the picture
  if (b.scene.nodes.some((n) => n.vocab?.screen?.(n))) for (let k = 0; k < 4; k++) {
    const now = looks.map((k) => fit(poses[k ? 0 : 2], !!k).width);
    if (now.every((w, k) => Math.abs(w / widths[k] - 1) < 0.02)) break;
    widths = now;
    start();
    look(0);
  }
  // A small scene is drawn at once, so its quick turns are not missed either
  const grid = b.scene.nodes.length > SMALL ? MOMENTS : [...MOMENTS, ...BETWEEN].sort((a, b) => a - b);
  if (sim.duration && !apart) for (const t of grid.slice(1)) {
    yield;
    look(t);
  }
  // What turns or flies may have reached further just before or after the moments that were looked at
  if (sim.duration && !apart) {
    const near = new Set<number>();
    for (const h of hulls) for (const t of h.peaks()) {
      const i = grid.indexOf(t);
      for (const o of [grid[i - 1], grid[i + 1]]) if (o !== undefined) near.add((t + o) / 2);
    }
    for (const t of near) {
      yield;
      look(t);
    }
  }
  return Object.fromEntries(from.map((m, i) => [m, { ...fit(poses[i], m === "2d"), parts }]));
}
/** The tallest and the lowest picture that a scene gets by itself. */
const SHAPES = [1.4, 3.2] as const;
/** The opening picture is the one that is seen most. It fills at least this share of the height, also where the end of a slider then gets smaller. */
const FILLS = 0.7;
/** More ends of sliders than this are not looked at. */
const ENDS = 16;
/** Whether the shape of the picture may follow the scene: a flat drawing that nobody framed, quick to work out. */
export const shapes = (doc: StemDoc): boolean => {
  const { aspect, phone, center, width } = doc.view ?? {};
  return [aspect, phone, center, width].every((v) => v === undefined) && onlyFlat(doc) && !doc.fields;
};
/**
 * The shape that suits a flat scene. A graph that is wide and low gets a low picture, so that no half
 * of it is empty. The ends of the sliders are looked at too: where one of them needs the usual shape, the
 * picture goes only as far from it as that end allows. Only the opening picture
 * goes before that: it always fills most of its height, and such an end then gets smaller.
 */
export const shapeOf = (b: Pick<Block, "doc" | "program">): number => shapesOf(b).own;
/** The same, and the shape of the drawing alone when the page opens. */
export function shapesOf(b: Pick<Block, "doc" | "program">): { own: number; opening: number } {
  const { program, doc } = b;
  const scene = compileScene(program);
  const wraps = Object.values(doc.nodes).some((n) => n.type === "group" && (n.wrap === true || (n.layout === "grid" && n.columns === undefined)));
  if (scene.issues.some((i) => i.level === "error") || (scene.arranger && wraps) || scene.nodes.some((n) => n.vocab?.screen?.(n))) return { own: USUAL, opening: USUAL };
  const sim = new Sim(program, 2);
  const run = new SceneRunner(scene, sim);
  const pose = poseOf(doc.view, "2d");
  const flat = scene.twofold ? 1 : 0;
  /** Width over height of what is drawn, words included */
  const shape = (moments: readonly number[]): number => {
    finish(sim.prepare());
    if (scene.arranger) finish(scene.arranger.prepare(sim.e, false));
    const items: Item[] = [];
    const wordExts: { l: LabelItem; ext: { chars: number; rows: number } }[] = [];
    let width = 6;
    const look = () => {
      const all = run.items({ theme: light, coarse: true, width, flat });
      for (const l of all) if (l.t === "label" && l.alpha > 0.3) {
        const env = l.values ?? sim.e;
        if (plain(l.text, env).trim()) wordExts.push({ l, ext: labelExtent(l.text, env) });
      }
      return all.map((l) => (l.t === "mesh" ? { ...l, m: l.m.slice(), c: l.c.slice() } : l));
    };
    const fit = () => {
      let cam = cameraOf({ ...pose, center: [0, 0, 0], width: 100 }, 1);
      let [w, h] = [0, 0];
      let box = boxOf(items, cam);
      for (let k = 0; k < 6 && Number.isFinite(box[0]); k++) {
        [w, h] = [(box[2] - box[0]) * cam.width, (box[3] - box[1]) * cam.width];
        const center = cam.right.map((v, i) => cam.center[i] + (v * ((box[0] + box[2]) / 2 - 0.5) - cam.up[i] * ((box[1] + box[3]) / 2 - 0.5)) * cam.width) as V3;
        // As wide as the usual picture would be, since words keep their size on the page
        const usual = cameraOf({ ...pose, center, width: Math.max(w, h * USUAL, 1e-9) / 0.95 }, 1);
        box = boxOf(items, usual);
        for (const { l, ext } of wordExts) {
          const q = place(l, ext, usual, false);
          grow(box, q);
          grow(box, [q[2], q[3]]);
        }
        cam = usual;
      }
      if (Number.isFinite(box[0])) [w, h] = [(box[2] - box[0]) * cam.width, (box[3] - box[1]) * cam.width];
      return Number.isFinite(box[0]) ? { width: cam.width, shape: h > 0 ? w / h : SHAPES[1] } : undefined;
    };
    for (const t of moments) {
      sim.at(sim.duration * t);
      items.push(...look());
      // Arrows without a size of their own follow the width of the picture
      if (t === 0) {
        width = fit()?.width ?? width;
        wordExts.length = 0;
        items.splice(0, Infinity, ...look());
      }
      if (!sim.duration) break;
    }
    return fit()?.shape ?? USUAL;
  };
  const within = (s: number) => Math.min(SHAPES[1], Math.max(scene.arranger ? USUAL : SHAPES[0], s));
  const opening = shape(MOMENTS);
  let best = within(opening);
  const ends = Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden).flatMap(([n, p]) => (p.options ? p.options.map((o) => o.value) : [p.min, p.max]).flatMap((v) => (v === undefined || v === p.value ? [] : [[n, v, p.value] as const])));
  for (const [n, v, back] of ends.slice(0, ENDS)) {
    if (Math.abs(best / USUAL - 1) < 0.08) break;
    sim.set(n, v);
    const s = shape(MOMENTS.filter((_, i) => i % 2 === 0));
    best = best > USUAL ? Math.max(USUAL, Math.min(best, s)) : Math.min(USUAL, Math.max(best, s));
    sim.set(n, back);
  }
  if (opening * FILLS > best) best = Math.min(SHAPES[1], opening * FILLS);
  return { own: Math.abs(best / USUAL - 1) < 0.08 ? USUAL : Math.round(best * 100) / 100, opening };
}
const NOWHERE: Frame = { center: [0, 0, 0], width: 6, span: 1 };
