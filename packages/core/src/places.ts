/**
 * One fixed place for every name. The whole run is looked at ahead, at a few moments (`Crowd`, from dodge.ts), and each
 * name gets the place beside its part that is best over all of them: on a side, or next to its arrow, with which it then
 * turns. Where nothing near is free it stands further off, with a thin line to its part. So no name changes sides while
 * time runs. stem.ts looks ahead and keeps the places until the setting, the camera or the size of the picture changes.
 */
import { boxOf, type Box, type Crowd, type Named } from "./dodge.ts";
import { crossing } from "./math.ts";

/** Where a name stands, in pixels from the point that it names, or from its arrow */
export type Place = {
  side: string; dx: number; dy: number;
  /** Which of its other points it took */ spot?: number;
  /** Beside its arrow: how far along that, and ahead of it (0), to its left (-1) or to its right (1) */ way?: readonly [number, number];
  /** The widest it gets, so that running numbers do not push it about */ wide: number;
  /** A line leads to its part */ lead?: boolean;
};
export type Places = ReadonlyMap<string, Place>;

const SIDES = ["right", "left", "top", "bottom", "top-right", "top-left", "bottom-right", "bottom-left"];
const ROUND = ["right", "bottom-right", "bottom", "bottom-left", "left", "top-left", "top", "top-right"];
/** The line from a name to its part: how wide, and how much it is seen */
export const NAME_LEAD = 1.1;
export const LEAD_SEEN = 0.75;
/** How far off a name may stand with a line, from its part to its nearest edge */
const FAR = [22, 36, 54, 78];
const WAYS = Array.from({ length: 12 }, (_, k) => [Math.cos((k * Math.PI) / 6), Math.sin((k * Math.PI) / 6)] as const);
/** Past the tip of an arrow, and beside its shaft */
const AHEAD = 6;
const BESIDE = 7;
/** Between the end of a line and what it leads to */
const SHORT = 4;
/** A shorter line says nothing, as the name stands right there */
const LEAST = 11;
/** One bad moment counts no more than so many heights of the letters. Most of the run decides */
const WORST = 10;
/** Label-on-label overlaps and leader crossings are much worse and must not be diluted away by one peak frame */
const WORST_WORD = 60;
/** What it costs to leave a place that it already has, in heights of the letters */
const KEEPS = 2.5;
/** Air between a name and the edge of the picture */
const AIR = 7;
/** Minimum edge air even for author-placed fixed labels */
const EDGE_AIR = 4;
/** Extra breathing room along the interior divider in side-by-side comparisons */
const CELL_AIR = 9;

/** How far a point is from a box */
const gap = (b: Box, x: number, y: number): number => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
const shared = (a: Box, x0: number, y0: number, x1: number, y1: number, pad: number, padX = pad): number =>
  Math.max(0, Math.min(a[2], x1 + padX) - Math.max(a[0], x0 - padX)) * Math.max(0, Math.min(a[3], y1 + pad) - Math.max(a[1], y0 - pad));

/** The box of a name at its place, before it slides along the edge of the picture. */
export function placed(p: Place, n: Pick<Named, "x" | "y" | "wide" | "high" | "shaft" | "spots">, out: Box): Box {
  if (p.way && n.shaft) {
    const [ax, ay, bx, by] = n.shaft;
    const long = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = long > 0.5 ? [(bx - ax) / long, (by - ay) / long] : [1, 0];
    const [along, turn] = p.way;
    const [nx, ny] = turn ? [-uy * turn, ux * turn] : [ux, uy];
    const [hw, hh] = [p.wide / 2, n.high * 0.4];
    // Ahead the line of the arrow runs into the middle of the words. Beside it none of their corners may touch it
    const away = turn ? hw * Math.abs(nx) + hh * Math.abs(ny) + BESIDE : Math.min(hw / Math.max(Math.abs(nx), 1e-6), hh / Math.max(Math.abs(ny), 1e-6)) + AHEAD;
    const [x, y] = [ax + (bx - ax) * along + nx * away, ay + (by - ay) * along + ny * away];
    return boxOf("center", x, y, n.wide, n.high, out);
  }
  const at = p.spot === undefined ? undefined : n.spots?.[p.spot];
  return boxOf(p.side, (at ? at[0] : n.x) + p.dx, (at ? at[1] : n.y) + p.dy, n.wide, n.high, out);
}

/** How far a name slides to be whole in the picture while what it names is there. */
export function slid(b: Box, x: number, y: number, w: number, h: number, air = AIR, left = 0, top = 0): [number, number] {
  const pad = Math.max(0, air);
  const nearX = x >= left - 24 && x <= left + w + 24;
  const nearY = y >= top - 24 && y <= top + h + 24;
  const ox = nearX ? 0 : Math.min(Math.max(x, left), left + w) - x;
  const oy = nearY ? 0 : Math.min(Math.max(y, top), top + h) - y;
  const bw = b[2] - b[0];
  const bh = b[3] - b[1];
  const dx = bw + 2 * pad < w
    ? Math.max(0, left + pad - b[0] - ox) - Math.max(0, b[2] + ox - left - w + pad)
    : nearX ? left + w / 2 - (b[0] + b[2]) / 2 : 0;
  const dy = bh + 2 * pad < h
    ? Math.max(0, top + pad - b[1] - oy) - Math.max(0, b[3] + oy - top - h + pad)
    : nearY ? top + h / 2 - (b[1] + b[3]) / 2 : 0;
  return [dx, dy];
}

/** The line from a name to its part, or nothing when they are close. `body` is the part, when the point lies in it. */
export function leadOf(b: Box, x: number, y: number, body?: ArrayLike<number> | null): Box | undefined {
  // From the middle of the nearest edge of the words, without the air above and below them
  const [cx, cy] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const tall = (b[3] - b[1]) * 0.3;
  const sx = x > b[2] ? b[2] + 2 : x < b[0] ? b[0] - 2 : Math.min(Math.max(x, Math.min(cx, b[0] + 12)), Math.max(cx, b[2] - 12));
  const sy = x > b[2] || x < b[0] ? cy : y > cy ? cy + tall + 3 : cy - tall - 3;
  let end = 1;
  const long = Math.hypot(x - sx, y - sy);
  if (body) {
    const inside = crossing(body[0], body[1], body[2], body[3], sx, sy, x, y);
    end = 1 - inside / Math.max(long, 1);
  } else end = 1 - SHORT / Math.max(long, 1);
  return long * end < LEAST ? undefined : [sx, sy, sx + (x - sx) * end, sy + (y - sy) * end];
}

/** Where the line of a name ends: at its point, or on its arrow, which that point only stands beside. */
export const aimOf = (x: number, y: number, shaft?: ArrayLike<number>): [number, number] => {
  if (!shaft) return [x, y];
  const [dx, dy] = [shaft[2] - shaft[0], shaft[3] - shaft[1]];
  const s = Math.min(1, Math.max(0, ((x - shaft[0]) * dx + (y - shaft[1]) * dy) / Math.max(1e-6, dx * dx + dy * dy)));
  // On the shaft, and not on the last point of the head
  const q = Math.min(s, 0.9);
  return [shaft[0] + dx * q, shaft[1] + dy * q];
};
/** The part that a name stands for, when its point lies in it */
const bodyOf = (c: Crowd, n: Named, x: number, y: number): Float64Array | null => {
  for (let i = 0; i < c.bodies.n; i++) {
    const j = i * 4;
    const q = c.bodies.at;
    if (c.bodies.node[i] === n.node && x >= q[j] - 1 && y >= q[j + 1] - 1 && x <= q[j + 2] + 1 && y <= q[j + 3] + 1) return q.subarray(j, j + 4);
  }
  return null;
};

type Seen = { n: Named; c: Crowd; k: number; weight: number };
type Put = { boxes: (Box | undefined)[]; leads: (Box | undefined)[] };

/** How badly a name stands at one moment, split into word/leader collisions and scene obstacles. */
function bad(s: Seen, p: Place, b: Box, lead: Box | undefined, others: Iterable<Put>, most: number, slideDist = 0): { word: number; other: number } {
  const { n, c, k } = s;
  const { w, h } = c;
  const [cw, ch] = c.halves ?? [w, h];
  const second = n.key.startsWith("pin:");
  const left = second ? w - cw : 0;
  const top = second ? h - ch : 0;
  const right = left + cw;
  const bottom = top + ch;
  let word = 0;
  let other = 3 * slideDist;
  const leadHit = (box: Box, l: Box): number => {
    const hit = crossing(box[0] - 4, box[1] - 2, box[2] + 4, box[3] + 2, l[0], l[1], l[2], l[3]);
    return hit > 0 ? hit * 10 + 40 : 0;
  };
  const wordHit = (t: Box): number => {
    const ov = shared(b, t[0], t[1], t[2], t[3], 3, 7);
    if (ov <= 0) return 0;
    return ov * 4 + (shared(b, t[0], t[1], t[2], t[3], 1, 2) > 0 ? n.high * 12 : 0);
  };
  for (const q of c.handles) other += shared(b, q.x - (q.r ?? 13), q.y - (q.r ?? 13), q.x + (q.r ?? 13), q.y + (q.r ?? 13), 6) * 4;
  for (const t of c.words) {
    word += wordHit(t);
    if (lead) word += leadHit(t, lead);
  }
  for (const o of others) {
    const t = o.boxes[k];
    if (t) {
      word += wordHit(t);
      if (lead) word += leadHit(t, lead);
    }
    const q = o.leads[k];
    if (q) {
      word += leadHit(b, q);
      if (lead && cross(lead, q[0], q[1], q[2], q[3])) word += 35;
    }
  }
  if (word + other >= most) return { word, other };
  const padL = left > 0 ? CELL_AIR : EDGE_AIR;
  const padR = right < w ? CELL_AIR : EDGE_AIR;
  const padT = top > 0 ? CELL_AIR : EDGE_AIR;
  const padB = bottom < h ? CELL_AIR : EDGE_AIR;
  other += 8 * (Math.max(0, left + padL - b[0]) + Math.max(0, b[2] - (right - padR)) + Math.max(0, top + padT - b[1]) + Math.max(0, b[3] - (bottom - padB)));
  for (const t of c.numbers) {
    const ov = shared(b, t[0], t[1], t[2], t[3], 2, 3);
    if (ov > 0) other += ov * 1.8 + (shared(b, t[0], t[1], t[2], t[3], 0) > 0 ? 12 : 0);
    if (lead && crossing(t[0] - 2, t[1] - 1, t[2] + 2, t[3] + 1, lead[0], lead[1], lead[2], lead[3]) > 0) other += 18;
  }
  const home = n.anchored && !p.dx && !p.dy && p.side === n.first && !p.way;
  for (let i = 0; i < c.rods.n; i++) {
    // Even an anchored label should move clear of arrows cutting across it
    if (home && !c.rods.arrow[i]) continue;
    const j = i * 4;
    const q = c.rods.at;
    const r = c.rods.half[i] + (n.shaft && c.rods.node[i] === n.node ? 1 : 3);
    other += crossing(b[0] - 2 - r, b[1] + 2 - r, b[2] + 2 + r, b[3] - 2 + r, q[j], q[j + 1], q[j + 2], q[j + 3]) * 2.5;
    if (lead && c.rods.node[i] !== n.node) other += cross(lead, q[j], q[j + 1], q[j + 2], q[j + 3]) ? 14 : 0;
  }
  if (home) {
    const { at, weight } = c.lines;
    for (let i = 0; i < c.lines.n && word + other < most; i++) {
      if (weight[i] < 0.85) continue;
      const j = i * 4;
      other += weight[i] * 0.6 * crossing(b[0] - 2, b[1] + 1, b[2] + 2, b[3] - 1, at[j], at[j + 1], at[j + 2], at[j + 3]);
    }
    return { word, other };
  }
  if (word + other >= most) return { word, other };
  for (let i = 0; i < c.bodies.n; i++) {
    const j = i * 4;
    const q = c.bodies.at;
    if (c.bodies.node[i] === n.node) {
      // Half on its own part and half beside it is hard to read
      if (n.first !== "center") other += shared(b, q[j], q[j + 1], q[j + 2], q[j + 3], 0) * 0.5;
      continue;
    }
    // The corners of the box around a ball are empty
    const in_ = c.bodies.round[i] ? (q[j + 2] - q[j]) * 0.1 : 0;
    other += shared(b, q[j] + in_, q[j + 1] + in_, q[j + 2] - in_, q[j + 3] - in_, 3) * 2.5;
    if (lead) other += crossing(q[j], q[j + 1], q[j + 2], q[j + 3], lead[0], lead[1], lead[2], lead[3]);
  }
  for (let i = 0; i < c.dots.n; i++) {
    const [x, y, r] = [c.dots.at[i * 3], c.dots.at[i * 3 + 1], c.dots.at[i * 3 + 2]];
    if (c.dots.node[i] !== n.node) other += shared(b, x - r, y - r, x + r, y + r, 1) * 1.5;
  }
  if (word + other >= most) return { word, other };
  // Next to another tip a name would be read as the name of that one
  if (n.shaft && !lead) {
    const near = gap(b, n.shaft[2], n.shaft[3]);
    let strange = 0;
    for (let i = 0; i < c.tips.n; i++) {
      const [x, y] = [c.tips.at[i * 2], c.tips.at[i * 2 + 1]];
      if (c.tips.node[i] !== n.node && Math.hypot(x - n.shaft[2], y - n.shaft[3]) >= 4) strange = Math.max(strange, near + 3 - gap(b, x, y));
    }
    other += strange * 0.8;
  }
  const { at, weight, node: lineNode } = c.lines;
  // A curve label anchored right where another curve or axis crosses is ambiguous (e.g. at the origin)
  if (n.spots?.length) {
    const pt = p.spot === undefined ? undefined : n.spots[p.spot];
    const [ax, ay] = pt ?? [n.x, n.y];
    for (let i = 0; i < c.lines.n; i++) {
      if (lineNode[i] === n.node || weight[i] < 0.45) continue;
      const j = i * 4;
      if (crossing(ax - 7, ay - 7, ax + 7, ay + 7, at[j], at[j + 1], at[j + 2], at[j + 3]) > 0) {
        other += n.high * 2.5;
        break;
      }
    }
  }
  let leadCross = 0;
  const maxLeadCross = n.high * 4;
  for (let i = 0; i < c.lines.n && word + other < most; i++) {
    const j = i * 4;
    other += weight[i] * crossing(b[0] - 2, b[1] + 1, b[2] + 2, b[3] - 1, at[j], at[j + 1], at[j + 2], at[j + 3]);
    if (lead && leadCross < maxLeadCross && lineNode[i] !== n.node && weight[i] >= 0.6 && cross(lead, at[j], at[j + 1], at[j + 2], at[j + 3])) {
      const add = Math.min(16, maxLeadCross - leadCross);
      leadCross += add;
      other += add;
    }
  }
  return { word, other };
}
const cross = (l: Box, ax: number, ay: number, bx: number, by: number): boolean => {
  const side = (px: number, py: number, qx: number, qy: number, x: number, y: number) => (qx - px) * (y - py) - (qy - py) * (x - px);
  return side(l[0], l[1], l[2], l[3], ax, ay) * side(l[0], l[1], l[2], l[3], bx, by) < 0 && side(ax, ay, bx, by, l[0], l[1]) * side(ax, ay, bx, by, l[2], l[3]) < 0;
};

/** The places that a name can take, each with what it costs to choose it, the cheapest first. */
function choices(all: readonly Seen[], wide: number): { p: Place; cost: number }[] {
  const { n } = all[0];
  const { high } = n;
  const out: { p: Place; cost: number }[] = [];
  const add = (p: Omit<Place, "wide">, cost: number) => out.push({ p: { ...p, wide }, cost });
  // What the author chose stays unless it is clearly bad
  const moved = n.fixed ? high * (n.anchored ? 3 : 1) : 0;
  const turned = (s: string) => {
    const d = Math.abs(ROUND.indexOf(s) - ROUND.indexOf(n.first));
    return ROUND.includes(n.first) ? Math.min(d, 8 - d) : 1;
  };
  const sides = (spot: number | undefined, more: number) => {
    for (const s of SIDES) if (spot !== undefined || s !== n.first) add({ side: s, dx: 0, dy: 0, spot }, more + moved + high * (0.1 + 0.05 * turned(s)));
  };
  if (n.shaft && !n.fixed) {
    // An arrow turns, so the side that it has at one moment says little. Its name goes round with it
    const [ax, ay, bx, by] = n.shaft;
    const long = Math.max(1, (bx - ax) ** 2 + (by - ay) ** 2);
    const at = Math.min(1, Math.max(0, ((n.x - ax) * (bx - ax) + (n.y - ay) * (by - ay)) / long));
    if (at > 0.85) add({ side: "center", dx: 0, dy: 0, way: [1, 0] }, 0);
    for (const [q, more] of at > 0.85 ? [[0.8, 0.3], [0.5, 0.5]] : [[at, 0]]) for (const turn of [-1, 1]) add({ side: "center", dx: 0, dy: 0, way: [q, turn] }, high * more);
    sides(undefined, high * 0.3);
    add({ side: n.first, dx: 0, dy: 0 }, high * 0.3);
  } else {
    add({ side: n.first, dx: 0, dy: 0 }, 0);
    if (n.first !== "center" || !n.spots?.length) sides(undefined, 0);
  }
  const spotCost = n.spots?.length ? high * 0.1 : high * 0.5;
  n.spots?.forEach((q, k) => {
    if (n.fixed) return;
    if (n.first === "center") add({ side: "center", dx: 0, dy: 0, spot: k }, spotCost);
    else sides(k, spotCost);
  });
  // Further off, with a line. Scale radii when labels are shrunk (as in side-by-side comparisons) so they stay inside their half-cell
  const farScale = Math.min(1, Math.max(0.65, high / 18));
  const farBase = n.spots?.length ? high * 1.4 : high * 0.7;
  for (const r of FAR) {
    const rr = r * farScale;
    for (const [cx, cy] of WAYS) {
      const side = Math.abs(cx) < 0.3 ? (cy < 0 ? "top" : "bottom") : Math.abs(cy) < 0.3 ? (cx < 0 ? "left" : "right") : `${cy < 0 ? "top" : "bottom"}-${cx < 0 ? "left" : "right"}`;
      add({ side, dx: cx * rr, dy: cy * rr, lead: true }, moved + farBase + rr * 0.16);
    }
  }
  return out.sort((a, b) => a.cost - b.cost);
}

/** Whether an arrow points the other way along the same line, and has not gone round */
const turnsBack = (a: Box, b: Box): boolean => {
  const [ax, ay, bx, by] = [a[2] - a[0], a[3] - a[1], b[2] - b[0], b[3] - b[1]];
  return ax * bx + ay * by < 0 && Math.abs(ax * by - ay * bx) < 0.2 * Math.hypot(ax, ay) * Math.hypot(bx, by);
};
/** A place as a word, to find it again after a setting has moved */
const same = (a: Place, b: Place): boolean => a.side === b.side && a.spot === b.spot && !a.way === !b.way && (!a.way || (Math.abs(a.way[0] - b.way![0]) < 0.1 && a.way[1] === b.way![1])) && Math.hypot(a.dx - b.dx, a.dy - b.dy) < 1;

/** Chooses the places for a run that is known at some moments, and stops now and then so that a page can go on. */
export function* choosePlaces(moments: readonly { crowd: Crowd; weight: number }[], was?: Places): Generator<void, Places> {
  const names = new Map<string, Seen[]>();
  moments.forEach(({ crowd, weight }, k) => {
    for (const n of crowd.names) {
      if (!(n.wide > 0 && n.high > 0)) continue;
      const all = names.get(n.key);
      if (all) all.push({ n, c: crowd, k, weight });
      else names.set(n.key, [{ n, c: crowd, k, weight }]);
    }
  });
  // Names that an author has placed first, then those of arrows and parts, and those of mere lines at the end
  const rank = (q: readonly Seen[]) => (q[0].n.late ? 3 : q[0].n.fixed ? 0 : q[0].n.shaft ? 2 : 1);
  const order = [...names.entries()].sort((a, b) => rank(a[1]) - rank(b[1]));
  const puts = new Map<string, Put>();
  const out = new Map<string, Place>();
  const box: Box = [0, 0, 0, 0];
  const stand = (s: Seen, p: Place): [Box, Box | undefined, number] => {
    const b = placed(p, s.n, box);
    const at = p.spot === undefined ? undefined : s.n.spots?.[p.spot];
    const [x, y] = at ?? [s.n.x, s.n.y];
    const [w, h] = s.c.halves ?? [s.c.w, s.c.h];
    const second = s.n.key.startsWith("pin:");
    const [dx, dy] = slid(b, x, y, w, h, s.n.fixed && !s.n.shaft ? EDGE_AIR : AIR, second ? s.c.w - w : 0, second ? s.c.h - h : 0);
    b[0] += dx;
    b[2] += dx;
    b[1] += dy;
    b[3] += dy;
    return [b, p.lead ? leadOf(b, ...aimOf(x, y, s.n.shaft), bodyOf(s.c, s.n, x, y)) : undefined, Math.abs(dx) + Math.abs(dy)];
  };
  // The second time every name knows where all the others stand
  for (const round of [0, 1]) for (const [key, all] of order) {
    const { high } = all[0].n;
    const wide = Math.max(...all.map((s) => s.n.wide));
    const last = out.get(key) ?? was?.get(key);
    const others = [...puts].filter(([k]) => k !== key).map(([, q]) => q);
    const total = all.reduce((a, s) => a + s.weight, 0);
    const list = choices(all, wide);
    const own = last && list.findIndex((q) => same(q.p, last));
    if (last && own! >= 0) {
      const [q] = list.splice(own!, 1);
      list.unshift({ ...q, cost: q.cost - high * (round ? 0.1 : KEEPS) });
    }
    let [best, least] = [list[0].p, Infinity];
    for (let i = 0; i < list.length; i++) {
      const { p, cost } = list[i];
      // The rest costs more by itself already
      if (i && cost >= least) break;
      if (i % 8 === 7) yield;
      let v = cost;
      let peakWord = 0;
      let from: Box | undefined;
      for (const s of all) {
        if (v + peakWord * 0.6 >= least) break;
        // The point on a curve may not be there. The name then stands at the middle of what there is
        if (p.spot !== undefined && !s.n.spots?.[p.spot]) v += (high * 3 * s.weight) / total;
        const [b, lead, slideDist] = stand(s, p);
        const cap = Math.min(high * (WORST + WORST_WORD), ((least - v) * total) / s.weight);
        const { word, other } = bad(s, p, b, lead, others, cap, slideDist);
        const wCap = Math.min(high * WORST_WORD, word);
        if (wCap > peakWord) peakWord = wCap;
        v += ((Math.min(high * WORST, other) + wCap) * s.weight) / total;
        // An arrow that turns back takes its name to its other end
        if (p.way && s.n.shaft) {
          if (from && turnsBack(from, s.n.shaft)) v += (high * 2) / Math.max(1, all.length / 4);
          from = s.n.shaft;
        }
      }
      v += peakWord * 0.6;
      if (v < least) [best, least] = [p, v];
    }
    const put: Put = { boxes: [], leads: [] };
    for (const s of all) {
      const [b, lead] = stand(s, best);
      put.boxes[s.k] = [...b];
      put.leads[s.k] = lead;
    }
    puts.set(key, put);
    out.set(key, best);
    yield;
  }
  return out;
}
