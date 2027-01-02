/**
 * What lies behind a name. On a dark page names are pale with a dark edge. Over a light map or a
 * white plate that is hard to read, so there a name takes the ink and the edge of a light page.
 */
import { project, ray, type Camera } from "./camera.ts";
import { gone } from "./cut.ts";
import type { Geo } from "./geo.ts";
import { light, type Theme } from "./look.ts";
import { apply, dot, invert, sub, turn, type V3 } from "./math.ts";
import type { Item, LabelItem, LineItem, MeshItem } from "./scene.ts";
import { themeOf } from "./style.ts";
import type { StemDoc } from "./types.ts";

/** How bright the ground of a dark page is */
const PAGE = 0.01;
/** From here on a ground counts as light, and it stays light until it is a little darker */
const [ON, OFF] = [0.36, 0.3];
/** The edge of a name over something light */
export const PALE_EDGE = "#fbfbf9";
const bright = (c: ArrayLike<number>, k = 0) => 0.2126 * c[k] + 0.7152 * c[k + 1] + 0.0722 * c[k + 2];

/** How bright the picture is at a point, from 0 to 1. Lines are too thin to count. */
export function brightAt(items: readonly Item[], cam: Camera, x: number, y: number, page = PAGE): number {
  const { from, dir } = ray(cam, x, y);
  const met: { t: number; v: number; a: number }[] = [];
  for (const it of items) {
    if (it.t !== "mesh" || it.glass) continue;
    for (let k = 0; k < it.n; k++) {
      const a = it.c[k * 4 + 3];
      if (a < 0.02) continue;
      const m = Float64Array.from(it.m.subarray(k * 16, k * 16 + 16));
      const oc = sub(from, [m[12], m[13], m[14]]);
      const R = it.geo.r * Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])) + it.b[k];
      const b = dot(oc, dir);
      if (b * b - dot(oc, oc) + R * R < 0) continue;
      const inv = invert(m);
      const { cut } = it;
      const hit = first(it.geo, apply(inv, ...from), turn(inv, ...dir), cut ? (t) => !gone(cut, [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t]) : undefined);
      // Metal shows its dark surroundings
      if (hit) met.push({ t: hit.t, v: bright(it.c, k * 4) * hit.v * (1 - 0.45 * it.look.metal), a });
    }
  }
  return met.sort((p, q) => q.t - p.t).reduce((v, q) => v + (q.v - v) * Math.min(1, q.a), page);
}

/** So many triangles share one box, which is looked at first */
const PACK = 48;
const boxes = new WeakMap<Geo, Float64Array>();
function packs(g: Geo): Float64Array {
  let b = boxes.get(g);
  if (b) return b;
  const { c, i } = g;
  const n = Math.ceil(i.length / 3 / PACK);
  b = new Float64Array(n * 6);
  for (let k = 0; k < n; k++) {
    b.fill(Infinity, k * 6, k * 6 + 3).fill(-Infinity, k * 6 + 3, k * 6 + 6);
    for (let q = k * PACK * 3; q < Math.min(i.length, (k + 1) * PACK * 3); q++) for (let a = 0; a < 3; a++) {
      const v = c[i[q] * 3 + a];
      if (v < b[k * 6 + a]) b[k * 6 + a] = v;
      if (v > b[k * 6 + 3 + a]) b[k * 6 + 3 + a] = v;
    }
  }
  boxes.set(g, b);
  return b;
}
function misses(b: Float64Array, k: number, o: V3, d: V3): boolean {
  let [t0, t1] = [0, Infinity];
  for (let a = 0; a < 3; a++) {
    const [p, q] = [(b[k + a] - o[a]) / d[a], (b[k + 3 + a] - o[a]) / d[a]];
    // Along a side of the box there is no number for it, and the other two decide
    if (p !== p || q !== q) continue;
    t0 = Math.max(t0, Math.min(p, q));
    t1 = Math.min(t1, Math.max(p, q));
  }
  return t0 > t1 * (1 + 1e-9) + 1e-9;
}

/** The nearest triangle on a ray, and how bright its own colour is there. With `any` the first one that is met. */
function first(g: Geo, o: V3, d: V3, ok?: (t: number) => boolean, any = false): { t: number; v: number } | null {
  let [t, v] = [Infinity, 1];
  const { c, i, col } = g;
  const around = i.length > PACK * 3 ? packs(g) : undefined;
  for (let k = 0; k < i.length; k += 3) {
    if (around && k % (PACK * 3) === 0 && misses(around, (k / PACK / 3) * 6, o, d)) {
      k += PACK * 3 - 3;
      continue;
    }
    const a = i[k] * 3, b = i[k + 1] * 3, e = i[k + 2] * 3;
    const ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2];
    const vx = c[e] - c[a], vy = c[e + 1] - c[a + 1], vz = c[e + 2] - c[a + 2];
    const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx;
    const det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-14) continue;
    const tx = o[0] - c[a], ty = o[1] - c[a + 1], tz = o[2] - c[a + 2];
    const s = (tx * px + ty * py + tz * pz) / det;
    if (s < 0 || s > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux;
    const w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (w < 0 || s + w > 1) continue;
    const at = (vx * qx + vy * qy + vz * qz) / det;
    if (at <= 0 || at >= t || (ok && !ok(at))) continue;
    t = at;
    if (any) break;
    if (col) v = bright(col, a) * (1 - s - w) + bright(col, b) * s + bright(col, e) * w;
  }
  return t < Infinity ? { t, v } : null;
}

const GAP: Record<string, readonly [number, number]> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1], center: [0, 0] };
/** Whether a name stands over something light. `w` and `h` are the size of the picture, `wide` how long the name is, in pixels. */
export function overLight(items: readonly Item[], cam: Camera, l: LabelItem, w: number, h: number, wide: number, was = false): boolean {
  const p = project(cam, ...l.at);
  if (p[2] <= 0) return false;
  const [gx, gy] = GAP[l.side] ?? GAP.right;
  const v = brightAt(items, cam, p[0] + (gx * (9 + wide / 2)) / w, p[1] + (gy * 16) / h);
  return v > (was ? OFF : ON);
}

/** The theme for the names that stand over something light. */
export const dayOf = (doc: StemDoc): Theme => themeOf(doc, light);

/** So many places of a part are looked at, to know whether anything of it can be seen */
const PLACES = 18;
/** From here on a part hides what is behind it */
const DENSE = 0.6;
/** A part that has faded more than this, beside those in focus, hides nothing */
const WHOLE = 0.9;
/** So much of it may look out from behind them */
const RIM = 0.25;
/**
 * The parts with a name of which nothing can be seen, because other solids stand in front of them. Their names would stand
 * on a thing that they do not name. What is inside water or glass is seen, and so is an arrow, which shows through a body.
 */
export function unseen(items: readonly Item[], cam: Camera, fade?: (node: string) => number): Set<string> {
  const out = new Set<string>();
  /** Where the names stand */
  const names = new Map<string, V3[]>();
  for (const l of items) if (l.t === "label" && l.node && !l.key.startsWith("pin:") && l.alpha > 0.05 && !l.inside && !l.split) names.set(l.node, [...(names.get(l.node) ?? []), l.at]);
  if (!names.size) return out;
  const walls: { node: string; geo: Geo; cut: MeshItem["cut"]; m: Float64Array; at: V3; R: number; inv?: ReturnType<typeof invert> }[] = [];
  const own = new Map<string, (LineItem | MeshItem)[]>();
  const clear = new Set<string>();
  for (const it of items) {
    if (it.t === "label" || it.t === "loupe") continue;
    if (names.has(it.node)) {
      if ((it.t === "mesh" && (it.arrow || it.mark)) || (it.t === "line" && (it.over || it.behind))) clear.add(it.node);
      const l = own.get(it.node);
      if (l) l.push(it);
      else own.set(it.node, [it]);
    }
    if (it.t !== "mesh" || it.glass || it.pale || it.arrow || it.mark || (fade?.(it.node) ?? 1) < WHOLE) continue;
    for (let k = 0; k < it.n; k++) {
      if (it.c[k * 4 + 3] < DENSE) continue;
      const m = Float64Array.from(it.m.subarray(k * 16, k * 16 + 16));
      walls.push({ node: it.node, geo: it.geo, cut: it.cut, m, at: [m[12], m[13], m[14]], R: it.geo.r * Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])) + it.b[k] });
    }
  }
  if (!walls.length) return out;
  const hidden = (p: V3, node: string): boolean => {
    const q = project(cam, ...p);
    const { from, dir } = ray(cam, q[0], q[1]);
    const far = dot(sub(p, from), dir) - cam.width * 2e-3;
    return walls.some((s) => {
      if (s.node === node) return false;
      const oc = sub(from, s.at);
      const b = dot(oc, dir);
      if (b * b - dot(oc, oc) + s.R * s.R < 0 || -b - s.R > far) return false;
      const inv = (s.inv ??= invert(s.m as never));
      const { cut } = s;
      const hit = first(s.geo, apply(inv, ...from), turn(inv, ...dir), (t) => t < far && (!cut || !gone(cut, [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t])), true);
      return !!hit;
    });
  };
  for (const [node, its] of own) {
    if (clear.has(node) || !names.get(node)!.every((p) => hidden(p, node))) continue;
    let met = 0, seen = 0;
    const many = Math.max(1, Math.ceil(PLACES / its.length));
    for (const it of its) {
      if (seen > PLACES * RIM * 2) break;
      if (it.t === "line") {
        const last = it.p.length / 3 - 1;
        if (it.c[3] < 0.05 || last < 1) continue;
        for (let i = 0; i <= many; i++) {
          // Between its corners too: a long line has two of them
          const s = (last * i) / many, k = Math.min(last - 1, Math.floor(s));
          met++;
          seen += +!hidden([0, 1, 2].map((a) => it.p[k * 3 + a] + (it.p[k * 3 + 3 + a] - it.p[k * 3 + a]) * (s - k)) as V3, node);
        }
        continue;
      }
      const c = it.geo.c, n = c.length / 3;
      const copies = Math.min(it.n, many);
      for (let i = 0; i < copies; i++) {
        const o = Math.floor((i * it.n) / copies) * 16;
        if (it.c[o / 4 + 3] < 0.05) continue;
        const each = Math.max(1, Math.ceil(many / copies));
        for (let j = 0; j < each; j++) {
          const v = Math.floor(((j + 0.5) * n) / each) * 3;
          met++;
          seen += +!hidden(apply(it.m.subarray(o, o + 16) as never, c[v], c[v + 1], c[v + 2]), node);
        }
      }
    }
    // An edge of it may just show
    if (met && seen <= met * RIM) out.add(node);
  }
  return out;
}
