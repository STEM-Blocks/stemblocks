/**
 * Arrows that start inside a body, such as a weight at the middle of a ball. A short one would be buried
 * in it, so it starts at the surface, in its own direction and with its true length: the way a free-body
 * diagram is drawn. The longer it is beside its body, the nearer it stays to its place, and a long one
 * does not move at all. Arrows that others are added to keep their exact place, and so does one that a
 * hand drags by its end. In a flat drawing all of them stand on top of the body.
 */
import { copyEnv, type Env, type Fn } from "./expr.ts";
import type { Geo } from "./geo.ts";
import { apply, clamp, cross, dot, invert, len, sub, turn, unit, type M4, type V3 } from "./math.ts";
import type { Sim } from "./model.ts";
import { matrixOf } from "./place.ts";
import type { Item, LabelItem, MeshItem } from "./scene.ts";
import type { CNode } from "./vocab.ts";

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
/** Runs through the faces that a ray meets, with how far each is. */
function meets(g: Geo, p: V3, d: V3, f: (far: number) => void): void {
  const at = (i: number): V3 => [g.c[i * 3], g.c[i * 3 + 1], g.c[i * 3 + 2]];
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
    if (x >= -1e-9 && y >= -1e-9 && x + y <= 1 + 1e-9) f(dot(v, q) / det);
  }
}
/** Whether a point is in the solid part of a shape: a ray from it leaves through an odd number of faces. */
function within(g: Geo, p: V3): boolean {
  let odd = false;
  // Not along an axis, where it would run through edges
  meets(g, p, [0.5377, 0.2113, 0.8162], (far) => {
    if (far > 0) odd = !odd;
  });
  return odd;
}
/** Faces of a shape that are looked at one by one for the way out. A finer one counts as its box. */
const FACES = 800;
/** So many copies are a crowd or a pattern, and no body that a force acts on. */
const CROWD = 20;
/** An arrow that starts this near to the middle, as a share of the way to the side, belongs to the body. One that comes out of a wall starts further out. */
const MIDDLE = 0.6;
const smooth = (v: number, a: number, b: number) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};

export type Body = {
  node: string;
  /** How far it reaches from the point, towards a side */ out: (way: V3) => number;
  /** How much the point belongs to it, from 0 to 1. It fades towards the side, so that nothing leaps */ near: number;
  /** Half of its smallest size */ thin: number;
};
/** The solid bodies that have a point near their middle. `eye` is the direction in which the depth does not count. */
export function bodiesAt(items: readonly Item[], at: V3, self: string, arrows: ReadonlySet<string>, eye?: V3, flat = +!!eye): Body[] {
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
      const sizes = half.map((h, i) => h * Math.hypot(m[o + i * 4], m[o + i * 4 + 1], m[o + i * 4 + 2]));
      const faces = it.geo.i.length / 3 <= FACES;
      found.push({
        node: it.node,
        near: Math.min(smooth(it.c[k * 4 + 3], 0.5, 0.8), ...p.map((v, i) => Math.max(1 - smooth(Math.abs(v), 0.7 * MIDDLE, MIDDLE), most && deep[i] === most ? flat : 0))),
        // On paper the depth of a plate does not count
        thin: Math.min(...sizes.map((h, i) => (most && deep[i] === most ? h + flat * Math.max(...sizes) : h))),
        out: (way) => {
          const d = turn(back, ...way).map((v, i) => v / half[i]) as V3;
          if (round) {
            const [a, b, c] = [dot(d, d), dot(p, d), dot(p, p) - 1];
            return (Math.sqrt(Math.max(0, b * b - a * c)) - b) / a;
          }
          // Its true skin, and the box around it where that is too fine to look at
          let far = 0;
          if (faces) meets(it.geo, apply(back, ...at), turn(back, ...way), (q) => (far = Math.max(far, q)));
          return far || Math.min(...d.map((v, i) => (Math.abs(v) < 1e-9 ? Infinity : (Math.sign(v) - p[i]) / v)));
        },
      });
    }
  }
  return found;
}

/** Where an arrow is: the point that stands on its place, and the way from there to its other end. */
export type Span = { at: V3; way: V3 };
/** So much of an arrow may be in its body before it steps out, and from the second share on it starts at the surface. */
const SOME = 0.22;
const MUCH = 0.42;
/** Along a rod this many times as long as it is thick, the surface is too far away: the arrow would leave its place. */
const SLIM = 3;
/** How far an arrow steps out of the bodies that it starts in. */
export function stepOf(bodies: readonly Body[], way: V3): number {
  const L = len(way);
  if (!(L > 1e-12)) return 0;
  let step = 0;
  for (const b of bodies) {
    const out = b.out(unit(way));
    step = Math.max(step, out * b.near * smooth(out / L, SOME, MUCH) * (1 - smooth(out / b.thin, SLIM, SLIM + 2)));
  }
  return step;
}

/**
 * Brings arrows out of the bodies that they start in: to the surface, and in a flat drawing to the
 * front. Of two along one line the later one becomes a core on the other. `eye` is the direction to the reader, `spans` gives the copies of an arrow in their order, or
 * nothing when it keeps its place. Writes to `steps` how far each one went.
 */
export function onBodies(items: Item[], arrows: ReadonlySet<string>, flat: number, eye: V3, spans: (id: string) => readonly Span[], steps: Map<string, V3>, width = 0, dark = false): void {
  steps.clear();
  if (!arrows.size) return;
  const meshNodes = new Set<string>();
  for (const it of items) if (it.t === "mesh") meshNodes.add(it.node);
  const hasLines = width > 0 && items.some((i) => i.t === "line" && !meshNodes.has(i.node) && i.c[3] > 0.12 && !i.pale);
  const lifts = new Map<string, number>();
  const moves = new Map<string, V3[]>();
  const sleeves = new Map<string, number[]>();
  const sizes: { node: string; L: number; wide: number }[] = [];
  for (const it of items) {
    // The shaft comes first: its axis is the y axis of its matrix
    if (it.t !== "mesh" || !arrows.has(it.node) || lifts.has(it.node)) continue;
    lifts.set(it.node, 0);
    if (it.n > CROWD) continue;
    const thick = Math.hypot(it.m[0], it.m[1], it.m[2]) / 2;
    const all = spans(it.node);
    if (all.length === it.n) {
      const by = all.map(({ at, way }) => {
        const step = stepOf(bodiesAt(items, at, it.node, arrows, flat ? eye : undefined, flat), way);
        return step ? (unit(way).map((v) => v * step) as V3) : ([0, 0, 0] as V3);
      });
      if (by.some((v) => v[0] || v[1] || v[2])) {
        moves.set(it.node, by);
        steps.set(it.node, by[0]);
      }
      if (flat < 1) {
        const around = all.map(({ at, way }, k) => sleeve((rodAround(items, add(at, by[k]), way, it.node, arrows) * ROOM) / thick));
        if (around.some((v) => v > 1)) sleeves.set(it.node, around.map((v) => 1 + Math.max(0, v - 1) * (1 - flat)));
      }
    }
    if (!flat) continue;
    let lift = 0;
    let size = { node: it.node, L: 0, wide: 0 };
    for (let k = 0; k < it.n; k++) {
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
  const lines = alongOne(items, arrows, flat, eye, moves, lifts);
  const said = new Map<string, number>();
  // Coplanar trails/curves in the scene: keep arrows ahead of them, and in 2D case arrows that overlap a line
  const lineFore = hasLines ? (0.008 + 0.007 * flat) * width : 0;
  const casings: Item[] = [];
  const nearLine = (tail: V3, tip: V3, node: string, rad: number): boolean => {
    if (!hasLines || !(flat > 0.01)) return false;
    const d = sub(tip, tail);
    const dd = dot(d, eye);
    const p0 = d[0] - eye[0] * dd, p1 = d[1] - eye[1] * dd, p2 = d[2] - eye[2] * dd;
    const pLen = Math.hypot(p0, p1, p2);
    const L2 = dot(d, d);
    if (!(L2 > 1e-12) || !(pLen > 1e-12)) return false;
    const tol = Math.max(rad * 2.5, width * 0.012);
    const tol2 = tol * tol;
    for (const it of items) {
      if (it.t !== "line" || it.node === node || meshNodes.has(it.node) || it.pale || it.c[3] < 0.35 || it.width < 1.4) continue;
      const p = it.p;
      const step = it.pieces ? 6 : 3;
      const lim = p.length - 5;
      for (let k = 0; k < lim; k += step) {
        const ax = p[k], ay = p[k + 1], az = p[k + 2];
        const bx = p[k + 3], by = p[k + 4], bz = p[k + 5];
        // Only case arrows running roughly along a line (e.g. a trail or curve), not crossing a perpendicular floor
        const sx = bx - ax, sy = by - ay, sz = bz - az;
        const sd = sx * eye[0] + sy * eye[1] + sz * eye[2];
        const q0 = sx - eye[0] * sd, q1 = sy - eye[1] * sd, q2 = sz - eye[2] * sd;
        const qLen = Math.hypot(q0, q1, q2);
        if (!(qLen > 1e-12) || Math.abs(p0 * q0 + p1 * q1 + p2 * q2) < 0.65 * pLen * qLen) continue;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
        const rx = mx - tail[0], ry = my - tail[1], rz = mz - tail[2];
        // Ignore lines far in depth from the arrow
        const dz = rx * eye[0] + ry * eye[1] + rz * eye[2];
        if (Math.abs(dz) > tol * 2) continue;
        const s = clamp((rx * d[0] + ry * d[1] + rz * d[2]) / L2, 0, 1);
        const ex = rx - d[0] * s - eye[0] * dz;
        const ey = ry - d[1] * s - eye[1] * dz;
        const ez = rz - d[2] * s - eye[2] * dz;
        if (ex * ex + ey * ey + ez * ez <= tol2) return true;
      }
    }
    return false;
  };
  const cased = new Set<string>();
  const bg = dark ? 0.01 : 0.96;
  items.forEach((it, i) => {
    if (it.t !== "mesh" && it.t !== "label") return;
    const by = moves.get(it.node);
    const lift = it.t === "mesh" ? (lifts.get(it.node) ?? 0) * flat : 0;
    const wide = sleeves.get(it.node);
    const line = it.t === "mesh" ? lines.get(it.node) : undefined;
    const isArrow = it.t === "mesh" && arrows.has(it.node) && it.n <= CROWD && !it.pale && !it.glass;
    const fore = isArrow && lineFore ? Math.max(line?.fore ?? 0, lineFore) : (line?.fore ?? 0);
    if (!by && !lift && !wide && !line && !fore) return;
    if (it.t === "mesh") {
      const thick = line ? Array.from({ length: it.n }, (_, k) => (wide?.[k] ?? 1) * line.thick) : wide;
      const up = by || lift || thick ? raised(it, by, eye.map((v) => v * lift) as V3, thick) : it;
      items[i] = fore ? { ...up, fore } : up;
      // In 2D, give an arrow that lies over a trail or curve a crisp page-coloured casing behind its shaft
      if (isArrow && flat > 0.01 && up.n === 1 && up.c[3] > 0.5 && !(line && line.thick < 0.99) && !cased.has(it.node)) {
        const { m } = up;
        const { mid, half } = boxOf(up.geo);
        const tail = apply(Float64Array.from(m.subarray(0, 16)) as M4, mid[0], mid[1] - half[1], mid[2]);
        const tip = apply(Float64Array.from(m.subarray(0, 16)) as M4, mid[0], mid[1] + half[1], mid[2]);
        const rad = half[0] * Math.hypot(m[0], m[1], m[2]);
        if (nearLine(tail, tip, it.node, rad)) {
          cased.add(it.node);
          const z = fore * 0.5;
          const a = add(tail, eye.map((v) => v * z) as V3);
          const b = add(tip, eye.map((v) => v * z) as V3);
          const px = Math.max(4.5, ((2 * rad) / width) * 700 + 3.5);
          casings.push({ t: "line", node: it.node, p: Float32Array.from([...a, ...b]), c: [bg, bg, bg, flat * 0.9 * up.c[3]], width: px, dash: false });
        }
      }
    }
    else if (by) {
      const k = said.get(it.node) ?? 0;
      said.set(it.node, k + 1);
      items[i] = beside(it, by[Math.min(k, by.length - 1)]);
    }
  });
  for (const c of casings) items.push(c);
}
/** So many balls are a crowd, in which nobody looks at two of them. */
const BALLS = 40;
/**
 * Two balls at the same depth that overlap, such as two runs of one throw at the start. In space they run
 * into each other, but on paper that is a straight cut through both. So one of them is whole and stands
 * before the other: the later one, and a solid one before a pale one. It comes bit by bit as they meet.
 */
export function wholeBalls(items: Item[], flat: number, eye: V3): void {
  if (!flat) return;
  const balls: { i: number; at: V3; r: number; solid: boolean; back: number }[] = [];
  items.forEach((it, i) => {
    if (it.t !== "mesh" || it.n !== 1 || it.glass || it.cut || it.pale || it.arrow || it.geo.round !== "sphere") return;
    const { m } = it;
    const [a, b, c] = [0, 4, 8].map((k) => Math.hypot(m[k], m[k + 1], m[k + 2]));
    if (Math.max(a, b, c) > Math.min(a, b, c) * 1.02) return;
    balls.push({ i, at: [m[12], m[13], m[14]], r: a * it.geo.r, solid: it.c[3] > 0.985, back: 0 });
  });
  if (balls.length < 2 || balls.length > BALLS) return;
  balls.sort((a, b) => +a.solid - +b.solid || a.i - b.i);
  for (let k = balls.length - 2; k >= 0; k--) {
    const a = balls[k];
    for (const b of balls.slice(k + 1)) {
      const off = sub(b.at, a.at);
      const deep = dot(off, eye);
      const near = 1 - smooth(Math.abs(deep) / Math.min(a.r, b.r), 0.1, 0.4);
      const far = Math.sqrt(Math.max(0, dot(off, off) - deep * deep));
      // One inside the other stays hidden there
      const out = smooth((far + b.r - a.r) / b.r, -0.3, -0.05);
      if (far >= a.r + b.r || !near || !out) continue;
      const edge = Math.max(0, far - b.r);
      a.back = Math.max(a.back, near * out * (Math.sqrt(Math.max(0, a.r * a.r - edge * edge)) * 1.02 + b.back));
    }
    if (a.back) items[a.i] = { ...(items[a.i] as MeshItem), fore: -a.back * flat };
  }
}
/** Of two arrows along one line the later one is this many times as thick, and the other one grows by this. */
const CORE = 0.5;
const SHELL = 1.3;
/**
 * Two arrows along one line, such as a vector that has only one component, and that component. One would
 * cover the other, so the later one becomes a thin core that is seen on the first one. It comes bit by
 * bit as the two turn towards each other, and it does not matter which one is longer.
 */
function alongOne(items: readonly Item[], arrows: ReadonlySet<string>, flat: number, eye: V3, moves: ReadonlyMap<string, readonly V3[]>, lifts: ReadonlyMap<string, number>): Map<string, { thick: number; fore: number }> {
  const out = new Map<string, { thick: number; fore: number }>();
  const all = new Map<string, { tail: V3; tip: V3; r: number; lift: number }>();
  for (const it of items) {
    if (it.t !== "mesh" || it.n !== 1 || !arrows.has(it.node) || it.c[3] < 0.1) continue;
    const { m } = it;
    const { mid, half } = boxOf(it.geo);
    const end = (s: number) => apply(Float64Array.from(m.subarray(0, 16)) as M4, mid[0], mid[1] + s * half[1], mid[2]);
    const r = half[0] * Math.hypot(m[0], m[1], m[2]);
    const was = all.get(it.node);
    const by = moves.get(it.node)?.[0] ?? [0, 0, 0];
    // The shaft comes first and the head at its end after it
    if (was) all.set(it.node, { ...was, tip: add(end(1), by), r: Math.max(was.r, r) });
    else all.set(it.node, { tail: add(end(-1), by), tip: add(end(1), by), r, lift: (lifts.get(it.node) ?? 0) * flat });
  }
  if (all.size < 2 || all.size > CROWD) return out;
  const of = (id: string) => out.get(id) ?? { thick: 1, fore: 0 };
  // On paper the depth does not count
  const seen = (v: V3): V3 => { const d = dot(v, eye) * flat; return v.map((x, i) => x - d * eye[i]) as V3; };
  const list = [...all];
  list.forEach(([a, A], i) => {
    let shell = 1;
    for (const [b, B] of list.slice(i + 1)) {
      const d = seen(sub(A.tip, A.tail));
      const L = len(d);
      const [p, q] = [seen(sub(B.tail, A.tail)), seen(sub(B.tip, A.tail))];
      const M = len(sub(q, p));
      if (!(L > 1e-9) || !(M > 1e-9)) continue;
      const u = unit(d);
      const [s, t] = [dot(p, u), dot(q, u)];
      const off = Math.max(len(p.map((x, k) => x - s * u[k]) as V3), len(q.map((x, k) => x - t * u[k]) as V3));
      const share = (Math.min(L, Math.max(s, t)) - Math.max(0, Math.min(s, t))) / Math.min(L, M);
      const k = (1 - smooth(off / Math.max(A.r, B.r), 0.4, 1.4)) * smooth(share, 0.2, 0.5);
      if (!k) continue;
      shell = Math.max(shell, 1 + (SHELL - 1) * k);
      const was = of(b);
      out.set(b, { thick: was.thick * (1 - (1 - CORE) * k), fore: Math.max(was.fore, of(a).fore + k * (A.r * SHELL + B.r) + Math.max(0, A.lift - B.lift)) });
    }
    if (shell > 1) out.set(a, { ...of(a), thick: of(a).thick * shell });
  });
  return out;
}
/** An arrow along a rod is a sleeve around it, this many times as thick. One that would have to grow too much stays as it is. */
const ROOM = 1.2;
const sleeve = (f: number) => 1 + Math.max(0, f - 1) * (1 - smooth(f, 2, 2.5));
/** The radius of a rod that an arrow lies in, lengthwise. 0 when there is none. */
function rodAround(items: readonly Item[], at: V3, way: V3, self: string, arrows: ReadonlySet<string>): number {
  let most = 0;
  const mid = at.map((v, i) => v + way[i] / 2) as V3;
  for (const it of items) {
    if (it.t !== "mesh" || it.node === self || it.glass || it.cut || !it.geo.solid || it.n > CROWD || arrows.has(it.node)) continue;
    for (let k = 0; k < it.n; k++) {
      const m = it.m.subarray(k * 16, k * 16 + 16);
      const { mid: c, half } = boxOf(it.geo);
      const sizes = half.map((h, i) => h * Math.hypot(m[i * 4], m[i * 4 + 1], m[i * 4 + 2]));
      const long = sizes.indexOf(Math.max(...sizes));
      const r = Math.max(...sizes.filter((_, i) => i !== long));
      if (sizes[long] < 2 * SLIM * r) continue;
      const axis = unit([m[long * 4], m[long * 4 + 1], m[long * 4 + 2]]);
      const along = smooth(Math.abs(dot(unit(way), axis)), 0.985, 0.998);
      if (!along) continue;
      const p = apply(invert(Float64Array.from(m) as M4), ...mid).map((v, i) => Math.abs((v - c[i]) / half[i]));
      const inside = Math.min(...p.map((v, i) => (i === long ? 1 - smooth(v, 0.9, 1) : 1 - smooth(v, 0.3, 0.8))));
      most = Math.max(most, r * along * inside * smooth(it.c[k * 4 + 3], 0.5, 0.8));
    }
  }
  return most;
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
function raised(it: MeshItem, by: readonly V3[] | undefined, lift: V3, wide?: readonly number[]): MeshItem {
  const m = it.m.slice(0, it.n * 16);
  for (let k = 0; k < it.n; k++) {
    for (let i = 0; i < 3; i++) m[k * 16 + 12 + i] += lift[i] + (by?.[k]?.[i] ?? 0);
    const f = wide?.[k] ?? 1;
    if (f !== 1) for (const i of [0, 1, 2, 8, 9, 10]) m[k * 16 + i] *= f;
  }
  return { ...it, m };
}
/** The name of an arrow goes with it. */
const beside = (l: LabelItem, by: V3): LabelItem => ({ ...l, at: add(l.at, by), free: l.free && { ...l.free, from: add(l.free.from, by), to: add(l.free.to, by) }, shaft: l.shaft && { from: add(l.shaft.from, by), to: add(l.shaft.to, by) } });

const ends = (n: CNode, e: Env): Span => {
  const m = matrixOf(n, e);
  const k = n.p.len ? (n.p.len as Fn)(e) : 1;
  const d = turn(m, ...((n.p.vec as Fn[]).map((f) => f(e) * k) as V3));
  return { at: [m[12], m[13], m[14]], way: n.raw.head ? (d.map((v) => -v) as V3) : d };
};
/**
 * Arrows that must stay exactly where they are: another arrow or a line starts or ends at their free
 * end, as in a sum of vectors, or a mark is drawn from them, or a hand drags them by it. The others at
 * the same point stay with them. Whether two ends are the same point is tried with settings that nobody
 * would pick, so a chance meeting during a run does not count.
 */
export function fixedArrows(nodes: readonly CNode[], sim: Sim): Set<string> {
  const { p } = sim;
  const fixed = new Set<string>();
  const arrows = nodes.filter((n) => n.type === "arrow");
  for (const n of nodes) {
    if ((n.raw.drag as { tip?: unknown } | undefined)?.tip) fixed.add(n.id);
    if (!n.vocab) continue;
    const { of, forces } = n.raw as { of?: unknown; forces?: unknown };
    for (const q of [of, forces, (n.p.forceNodes as CNode[] | undefined)?.map((x) => x.id)].flat()) if (typeof q === "string" && n.all.get(q)?.type === "arrow") fixed.add(q);
  }
  const single = arrows.filter((n) => !n.chain.some((c) => c.loops.length));
  if (single.length < 1) return fixed;
  try {
    const e = copyEnv(sim.e);
    e.lists = new Map(sim.e.lists);
    e.flat = 0;
    e.work = 4e6;
    let odd = 0.137;
    const next = () => (odd = (odd * 1.618034 + 0.271828) % 1);
    for (const q of p.params) {
      const { min, max, value, options } = p.doc.params![q.name];
      e[q.slot] = options ? value : min !== undefined && max !== undefined ? min + (max - min) * (0.3 + 0.5 * next()) : value * (0.8 + 0.4 * next());
    }
    e[p.t] = sim.duration * 0.3719;
    for (const s of p.states) e[s.slot] = (e[s.slot] || 1) * (0.7 + 0.6 * next()) + 0.1 * next();
    for (const v of p.vars) e[v.slot] = v.f(e);
    const spans = new Map(single.map((n) => [n, ends(n, e)]));
    const points: { of: CNode; at: V3 }[] = [];
    for (const [n, { at, way }] of spans) points.push({ of: n, at }, { of: n, at: add(at, way) });
    for (const n of nodes) {
      const { points: way, from, to } = n.p as { points?: unknown; from?: unknown; to?: unknown };
      if (n.type === "arrow" || n.chain.some((c) => c.loops.length)) continue;
      const own = [...(Array.isArray(way) ? way : []), from, to].filter((f): f is Fn[] => Array.isArray(f) && f.length === 3 && f.every((x) => typeof x === "function"));
      if (!own.length) continue;
      const m = matrixOf(n, e);
      for (const f of own) points.push({ of: n, at: apply(m, f[0](e), f[1](e), f[2](e)) });
    }
    const same = (a: V3, b: V3, size: number) => len(sub(a, b)) < 1e-6 * size;
    const tied: V3[] = [];
    for (const [n, { at, way }] of spans) {
      const size = len(way);
      if (size > 1e-9 && points.some((q) => q.of !== n && same(q.at, add(at, way), size))) {
        fixed.add(n.id);
        tied.push(at);
      }
    }
    for (const [n, { at, way }] of spans) if (tied.some((q) => same(q, at, len(way) || 1))) fixed.add(n.id);
  } catch {
    // What these settings cannot show is not drawn from the arrow either
  }
  return fixed;
}
