/**
 * Arrows that start inside a body, such as a weight at the middle of a ball. In a flat drawing the
 * whole arrow stands on top of its body, from the point where the force acts. It keeps its place and
 * its length, so arrows can be compared and added. In 3D the body hides what is inside it, and there
 * the checker says when nothing of an arrow comes out (`fitcheck.ts`).
 */
import type { Geo } from "./geo.ts";
import { apply, cross, dot, invert, len, sub, turn, unit, type M4, type V3 } from "./math.ts";
import type { Item, MeshItem } from "./scene.ts";

type Box = { mid: V3; half: V3 };
const boxes = new WeakMap<Geo, Box>();
function boxOf(g: Geo): Box {
  let b = boxes.get(g);
  if (!b) {
    const lo: V3 = [Infinity, Infinity, Infinity];
    const hi: V3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < g.c.length; i++) {
      if (g.c[i] < lo[i % 3]) lo[i % 3] = g.c[i];
      if (g.c[i] > hi[i % 3]) hi[i % 3] = g.c[i];
    }
    boxes.set(g, (b = { mid: lo.map((v, i) => (v + hi[i]) / 2) as V3, half: lo.map((v, i) => Math.max((hi[i] - v) / 2, 1e-9)) as V3 }));
  }
  return b;
}
/** Whether a point is in the solid part of a shape: a ray from it leaves through an odd number of faces. */
function within(g: Geo, p: V3): boolean {
  // Not along an axis, where it would run through edges
  const d: V3 = [0.5377, 0.2113, 0.8162];
  const at = (i: number): V3 => [g.c[i * 3], g.c[i * 3 + 1], g.c[i * 3 + 2]];
  let odd = false;
  for (let k = 0; k < g.i.length; k += 3) {
    const a = at(g.i[k]);
    const [u, v] = [sub(at(g.i[k + 1]), a), sub(at(g.i[k + 2]), a)];
    const n = cross(d, v);
    const det = dot(u, n);
    if (Math.abs(det) < 1e-15) continue;
    const s = sub(p, a);
    const x = dot(s, n) / det;
    const q = cross(s, u);
    const y = dot(d, q) / det;
    if (x >= 0 && y >= 0 && x + y <= 1 && dot(v, q) / det > 0) odd = !odd;
  }
  return odd;
}
/** So many copies are a crowd or a pattern, and no body that a force acts on. */
const CROWD = 20;
/** An arrow that starts this near to the middle, as a share of the way to the side, belongs to the body. One that comes out of a wall starts further out. */
const MIDDLE = 0.6;

export type Body = { node: string; /** How far it reaches from the point, towards a side */ out: (way: V3) => number };
/** The solid bodies that have a point near their middle. `eye` is the direction in which the depth does not count. */
export function bodiesAt(items: readonly Item[], at: V3, self: string, arrows: ReadonlySet<string>, eye?: V3): Body[] {
  const found: Body[] = [];
  for (const it of items) {
    if (it.t !== "mesh" || it.node === self || it.glass || it.cut || !it.geo.solid || it.n > CROWD || arrows.has(it.node)) continue;
    for (let k = 0; k < it.n; k++) {
      if (it.c[k * 4 + 3] < 0.5) continue;
      const o = k * 16;
      const { m } = it;
      const size = it.geo.r * Math.max(...[0, 4, 8].map((i) => Math.hypot(m[o + i], m[o + i + 1], m[o + i + 2])));
      if (!(Math.hypot(m[o + 12] - at[0], m[o + 13] - at[1], m[o + 14] - at[2]) < size)) continue;
      const back = invert(Float64Array.from(m.subarray(o, o + 16)) as M4);
      const { mid, half } = boxOf(it.geo);
      const p = apply(back, ...at).map((v, i) => (v - mid[i]) / half[i]) as V3;
      const deep = eye ? turn(back, ...eye).map((v, i) => Math.abs(v / half[i])) : [0, 0, 0];
      const most = Math.max(...deep);
      if (!p.every((v, i) => Math.abs(v) <= (most && deep[i] === most ? 1 : MIDDLE))) continue;
      const round = it.geo.round === "sphere";
      // A ring or a pipe has nothing in its middle
      if (!round && !within(it.geo, apply(back, ...at))) continue;
      found.push({
        node: it.node,
        out: (way) => {
          const d = turn(back, ...way).map((v, i) => v / half[i]) as V3;
          if (round) {
            const [a, b, c] = [dot(d, d), dot(p, d), dot(p, p) - 1];
            return (Math.sqrt(Math.max(0, b * b - a * c)) - b) / a;
          }
          return Math.min(...d.map((v, i) => (Math.abs(v) < 1e-9 ? Infinity : (Math.sign(v) - p[i]) / v)));
        },
      });
    }
  }
  return found;
}

/** Brings the arrows of a flat drawing in front of the body that they start in. `eye` is the direction to the reader. */
export function onBodies(items: Item[], arrows: ReadonlySet<string>, flat: number, eye: V3): void {
  if (!flat || !arrows.size) return;
  const lifts = new Map<string, number>();
  const sizes: { node: string; L: number; wide: number }[] = [];
  for (const it of items) {
    // The shaft comes first: its axis is the y axis of its matrix
    if (it.t !== "mesh" || !arrows.has(it.node) || lifts.has(it.node)) continue;
    let lift = 0;
    let size = { node: it.node, L: 0, wide: 0 };
    for (let k = 0; k < Math.min(it.n, CROWD); k++) {
      const { m } = it;
      const o = k * 16;
      const way: V3 = [m[o + 4], m[o + 5], m[o + 6]];
      const L = len(way);
      // One that points at the reader is only a dot
      if (Math.abs(dot(unit(way), eye)) > 0.95) continue;
      const tail: V3 = [m[o + 12] - way[0] * 0.499, m[o + 13] - way[1] * 0.499, m[o + 14] - way[2] * 0.499];
      const wide = Math.hypot(m[o], m[o + 1], m[o + 2]) * 3;
      // The end that leans away has to come out too
      for (const b of bodiesAt(items, tail, it.node, arrows, eye)) lift = Math.max(lift, b.out(eye) + wide + Math.max(0, -dot(way, eye)));
      if (L > size.L) size = { node: it.node, L, wide };
    }
    lifts.set(it.node, lift);
    if (lift) sizes.push(size);
  }
  // A short one stands before a long one, or it could be lost under its shaft
  let over = 0;
  for (const { node, wide } of sizes.sort((a, b) => b.L - a.L)) {
    lifts.set(node, lifts.get(node)! + over);
    over += wide;
  }
  items.forEach((it, i) => {
    const lift = it.t === "mesh" ? lifts.get(it.node) : undefined;
    if (lift) items[i] = raised(it as MeshItem, eye.map((v) => v * lift * flat) as V3);
  });
}
function raised(it: MeshItem, by: V3): MeshItem {
  const m = it.m.slice(0, it.n * 16);
  for (let k = 0; k < it.n; k++) for (let i = 0; i < 3; i++) m[k * 16 + 12 + i] += by[i];
  return { ...it, m };
}
