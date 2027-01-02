/**
 * Names of arrows step aside. An arrow turns and grows, so no fixed side suits its name for long. By
 * itself it stands past the tip. Where it would cover other words or lie on a line, and another side
 * is clearly free, it goes there, and stays until that side gets worse. This is for one moment that is known alone.
 * A block that can look ahead gives `places`, chosen for its whole run in places.ts, and then no name changes sides.
 */
import { unseen } from "./behind.ts";
import { project, type Camera } from "./camera.ts";
import type { Env } from "./expr.ts";
import type { Geo } from "./geo.ts";
import { wordAt } from "./loupe.ts";
import { crossing, mix, type V3 } from "./math.ts";
import { aimOf, leadOf, placed, slid, type Places } from "./places.ts";
import type { Item, LabelItem } from "./scene.ts";
import { shownBy, type ShownUnits } from "./shown.ts";
import { labelExtent, plain, valuesOf, type Part } from "./text.ts";

/** Whether a label is a tick number on an axis (marked by axes.ts). */
export const isAxisNumber = (l: { key: string }): boolean => l.key.includes(":tick:");

export type Box = [number, number, number, number];
/** The side of each name, and the one it would have had when it was chosen */
export type Memory = Map<string, { side: string; first: string; /** How far it stepped away from a rod, in pixels */ step?: readonly [number, number]; /** Which of its other places it took */ spot?: number; /** There was no room, so it is not drawn */ gone?: boolean; /** How often it has moved since things were at rest */ moves?: number; /** Places that it had to leave since then. Something comes by there, and will again */ worn?: Record<string, number>; /** When it came there, and since when it stands badly, in ms */ since?: number; bad?: number; /** Where its part was, in pixels */ x?: number; y?: number }>;
/** A round drag handle on the screen, in pixels */
export type HandleSpot = { x: number; y: number; r?: number };
export type Room = { env: Env; /** Size of the picture in pixels */ w: number; h: number; /** Of a letter, in pixels */ letter?: number; locale?: string; memory?: Memory; handles?: readonly HandleSpot[]; /** How much is left of a part beside those in focus */ fade?: (node: string) => number; /** The page that shows this while it moves. What is covered is then looked up a few times a second */ live?: object; /** The time of that page in ms, for a test that runs faster than it */ now?: number;
  /** The places that were chosen for the whole run, and those before them while the names go from there */ places?: { now: Places; was?: Places; /** How far they have come, 0 to 1 */ part: number };
  /** Only tells what stands where, and leaves the names alone: for places.ts, which looks at many moments before it places a name */ survey?: (crowd: Crowd) => void };
/** One moment in pixels: the names with what they belong to, and all that they should not lie on. */
export type Crowd = {
  w: number; h: number; /** The height of a line of words */ row: number; /** The room of each of two pictures */ halves?: readonly [number, number];
  names: readonly Named[]; /** Words that never move */ words: readonly Box[]; numbers: readonly Box[];
  lines: { n: number; at: Float64Array; weight: Float64Array; node: readonly string[] };
  rods: { n: number; at: Float64Array; half: Float64Array; arrow: Uint8Array; node: readonly string[] };
  bodies: { n: number; at: Float64Array; round: Uint8Array; node: readonly string[] };
  dots: { n: number; at: Float64Array; node: readonly string[] };
  tips: { n: number; at: Float64Array; node: readonly string[] };
  handles: readonly HandleSpot[];
};
export type Named = {
  key: string; node: string; x: number; y: number; wide: number; high: number; first: string; /** The author chose its side */ fixed: boolean; /** It gives way first */ late: boolean; /** Words that were put on a part on purpose */ anchored: boolean;
  /** The arrow that it names, from its tail to its tip */ shaft?: Box; spots?: readonly (readonly [number, number] | null)[];
};

/** What is covered, for each page that moves, and when it was looked up */
const glances = new WeakMap<object, { at: number; lost: Set<string> }>();
const GLANCE = 150;
const LETTER = 8.4;
/** How badly a name may stand while things move, in heights of its letters */
const BEARS = 6;
/** The same once everything is at rest. Then nothing hops any more, so a name leaves a line that runs through it */
const RESTS = 1;
/** While something moves, a name leaves a bad place only after this time, and a new place not before that one, in ms */
const PASSES = 500;
const STAYS = 1500;
const HANDLE_R = 13;
const CLEAR = 4;
/** Horizontal and vertical breathing room between two labels (accounts for 4 px text casing). */
const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 2;
/** Between words and the skin of a rod beside them */
const BREATH = 3;
const HANDLE_CLEAR = 6;
/** Air between a name and the edge of the picture */
const AIR = 7;
const ALL_SIDES = ["top", "bottom", "right", "left", "top-right", "top-left", "bottom-right", "bottom-left"] as const;
const MIDDLE = ["center"] as const;
const NEXT: Record<string, readonly string[]> = {
  right: ["top", "bottom", "top-right", "bottom-right", "left", "top-left", "bottom-left"],
  left: ["top", "bottom", "top-left", "bottom-left", "right", "top-right", "bottom-right"],
  top: ["right", "left", "top-right", "top-left", "bottom", "bottom-right", "bottom-left"],
  bottom: ["right", "left", "bottom-right", "bottom-left", "top", "top-right", "top-left"],
  "top-right": ["top", "right", "top-left", "bottom-right", "left", "bottom", "bottom-left"],
  "top-left": ["top", "left", "top-right", "bottom-left", "right", "bottom", "bottom-right"],
  "bottom-right": ["bottom", "right", "bottom-left", "top-right", "left", "top", "top-left"],
  "bottom-left": ["bottom", "left", "bottom-right", "top-left", "right", "top", "top-right"],
  center: ALL_SIDES,
};
/** Where a name can step to when it is crowded on every side: ways round it, each with the side that is nearest, and how far. */
const ROUND = ["right", "bottom-right", "bottom", "bottom-left", "left", "top-left", "top", "top-right"] as const;
const WAYS: readonly (readonly [string, number, number])[] = Array.from({ length: 16 }, (_, k) => [ROUND[Math.round(k / 2) % 8], Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);
/** How many eighths of a turn lie between two sides */
const turns = (a: string, b: string): number => {
  const d = Math.abs((ROUND as readonly string[]).indexOf(a) - (ROUND as readonly string[]).indexOf(b));
  return Math.min(d, 8 - d);
};
const STEPS = [18, 25, 32, 40] as const;
const FAR = [25, 32, 40, 50, 60] as const;
/** Pieces of lines that are looked at. A longer line is taken in larger steps */
const MOST = 480;
const segs = new Float64Array(MOST * 4);
/** How much each is seen: words may stand on a faint grid */
const segWeight = new Float64Array(MOST);
const segNodes: string[] = Array.from({ length: MOST }, () => "");
/** Centerlines of solid rods, shafts and cones */
const MOST_MESH_SEGS = 256;
const meshSegs = new Float64Array(MOST_MESH_SEGS * 4);
/** Half as thick as each looks from here */
const meshSegHalf = new Float64Array(MOST_MESH_SEGS);
/** Whether it is part of an arrow */
const meshSegArrow = new Uint8Array(MOST_MESH_SEGS);
/** The tips of arrows on the screen */
const MOST_TIPS = 32;
const tips = new Float64Array(MOST_TIPS * 2);
const tipNodes: string[] = Array.from({ length: MOST_TIPS }, () => "");
const meshSegNodes: string[] = Array.from({ length: MOST_MESH_SEGS }, () => "");
/** Screen-space boxes of compact solid bodies (balls, blocks): [x0, y0, x1, y1] */
const MOST_SOLIDS = 128;
const solids = new Float64Array(MOST_SOLIDS * 4);
const solidRound = new Uint8Array(MOST_SOLIDS);
const solidNodes: string[] = Array.from({ length: MOST_SOLIDS }, () => "");
/** Screen-space small dots (point markers): [cx, cy, r] */
const MOST_DOTS = 64;
const dots = new Float64Array(MOST_DOTS * 3);
const dotNodes: string[] = Array.from({ length: MOST_DOTS }, () => "");

/** Local bounding box [x0, y0, z0, x1, y1, z1] of a geometry, worked out once. */
const geoBounds = new WeakMap<Geo, Float64Array>();
function boundsOf(g: Geo): Float64Array {
  let b = geoBounds.get(g);
  if (b) return b;
  const { c } = g;
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < c.length; i += 3) {
    const [x, y, z] = [c[i], c[i + 1], c[i + 2]];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  b = Float64Array.of(x0, y0, z0, x1, y1, z1);
  geoBounds.set(g, b);
  return b;
}

/** Original place, side and opacity of each cached label, restored before every frame's pass. */
const origins = new WeakMap<LabelItem, { at: V3; side: string; alpha: number; size?: number; tone: LabelItem["tone"] }>();

/** Area of overlap between two boxes, with optional padding around b. */
const coverPad = (a: Box, bx0: number, by0: number, bx1: number, by1: number, pad = 0) =>
  Math.max(0, Math.min(a[2], bx1 + pad) - Math.max(a[0], bx0 - pad)) * Math.max(0, Math.min(a[3], by1 + pad) - Math.max(a[1], by0 - pad));

/** Overlap score between a box and a circle [cx, cy, r] with optional padding. */
function circleCover(a: Box, cx: number, cy: number, r: number, pad = 0): number {
  const R = r + pad;
  const nx = Math.max(a[0], Math.min(cx, a[2]));
  const ny = Math.max(a[1], Math.min(cy, a[3]));
  const d = Math.hypot(cx - nx, cy - ny);
  if (d >= R) return 0;
  // Approximate penetration area using the overlapping bounding box scaled by radial depth
  const bx = Math.max(0, Math.min(a[2], cx + R) - Math.max(a[0], cx - R));
  const by = Math.max(0, Math.min(a[3], cy + R) - Math.max(a[1], cy - R));
  return Math.max(bx * by * ((R - d) / R), (R - d) * Math.min(a[2] - a[0], a[3] - a[1]) * 0.5);
}

export function boxOf(side: string, x: number, y: number, wide: number, high: number, out: Box): Box {
  const left =
    side === "left" ? x - wide - 9
    : side === "right" ? x + 9
    : side === "top-left" || side === "bottom-left" ? x - wide - 7
    : side === "top-right" || side === "bottom-right" ? x + 7
    : x - wide / 2;
  const top =
    side === "top" ? y - high - 6
    : side === "bottom" ? y + 7
    : side === "top-left" || side === "top-right" ? y - high - 5
    : side === "bottom-left" || side === "bottom-right" ? y + 6
    : y - high / 2;
  out[0] = left;
  out[1] = top;
  out[2] = left + wide;
  out[3] = top + high;
  return out;
}
const cover = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/**
 * The line of a measure is broken where its words stand, just as wide as they are from here. Where the
 * line is too short for them it stays whole, and they stand beside it. When an arrow or solid crosses
 * the middle of the line, the gap slides along the line or steps beside it.
 */
function open(
  l: LabelItem, s: NonNullable<LabelItem["split"]>, at: (p: ArrayLike<number>) => [number, number, number],
  half: number, up: number, cell: readonly [number, number, number, number],
  hit: (x0: number, y0: number, x1: number, y1: number, node: string) => number,
): void {
  const [cL, cT, cR, cB] = cell;
  const [a, b, c] = [at(s.from), at(s.to), at(s.aside)];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  // How far the box of the words reaches along the line
  const reach = long > 1e-6 ? Math.min((half * long) / Math.max(Math.abs(dx), 1e-9), (up * long) / Math.max(Math.abs(dy), 1e-9)) / long : 1;
  const flat = Math.abs(dx) > Math.abs(dy);
  const [baseAx, baseAy] = [c[0] - (a[0] + b[0]) / 2, c[1] - (a[1] + b[1]) / 2];
  const asideShift = (flip: boolean): { side: string; px: number; py: number; at3: V3 } => {
    const [ax, ay] = flip ? [-baseAx, -baseAy] : [baseAx, baseAy];
    const side = flat ? (ay > 0 ? "bottom" : "top") : ax < 0 ? "left" : "right";
    const px = (a[0] + b[0]) / 2 + ax;
    const py = (a[1] + b[1]) / 2 + ay;
    const at3 = flip ? (s.aside.map((v, i) => 2 * s.middle[i] - v) as V3) : s.aside;
    return { side, px, py, at3 };
  };
  const asideBox = (side: string, px: number, py: number): Box => {
    const left = side === "left" ? px - half * 2 - 9 : side === "right" ? px + 9 : px - half;
    const top = side === "top" ? py - up * 2 - 6 : side === "bottom" ? py + 7 : py - up;
    return [left, top, left + half * 2, top + up * 2];
  };
  const putAside = (t: number, flip: boolean) => {
    const q = asideShift(flip);
    const ox = (t - 0.5) * dx;
    const oy = (t - 0.5) * dy;
    const bx = asideBox(q.side, q.px + ox, q.py + oy);
    const at3 = [0, 1, 2].map((i) => mix(s.from[i], s.to[i], t) + (q.at3[i] - s.middle[i])) as V3;
    return { side: q.side, at3, bx };
  };
  const edgePen = (x0: number, y0: number, x1: number, y1: number): number =>
    8 * (Math.max(0, cL + 4 - x0) + Math.max(0, x1 - (cR - 4)) + Math.max(0, cT + 4 - y0) + Math.max(0, y1 - (cB - 4)));

  let beside = reach > 0.4;
  let cutT = 0.5;
  let chosenSide = "center";
  let chosenAt: V3 = s.middle;

  if (beside) {
    const out = flat ? (baseAy > 0 ? c[1] + 5 + up * 2 > cB : c[1] - 5 - up * 2 < cT) : baseAx < 0 ? c[0] - 8 - half * 2 < cL : c[0] + 8 + half * 2 > cR;
    const init = putAside(0.5, out);
    chosenSide = init.side;
    chosenAt = init.at3;
    let bestScore = hit(init.bx[0], init.bx[1], init.bx[2], init.bx[3], l.node) + edgePen(init.bx[0], init.bx[1], init.bx[2], init.bx[3]);
    if (bestScore > 0) {
      for (const flip of [out, !out]) {
        for (const t of [0.5, 0.25, 0.75, 0.1, 0.9, 0, 1, -0.25, 1.25]) {
          const cand = putAside(t, flip);
          const [x0, y0, x1, y1] = cand.bx;
          const sc = hit(x0, y0, x1, y1, l.node) + edgePen(x0, y0, x1, y1) + Math.abs(t - 0.5) * 4 + (flip !== out ? 1 : 0);
          if (sc < bestScore - 1e-3) {
            bestScore = sc;
            chosenSide = cand.side;
            chosenAt = cand.at3;
          }
        }
      }
    }
  } else {
    const midX = a[0] + dx * 0.5;
    const midY = a[1] + dy * 0.5;
    const midHit = hit(midX - half, midY - up, midX + half, midY + up, l.node) + edgePen(midX - half, midY - up, midX + half, midY + up);
    if (midHit > 0) {
      let bestScore = midHit;
      // Try sliding along the dimension line while keeping the gap cleanly inside the ends
      const onLine = [0.28, 0.72, 0.22, 0.78, 0.35, 0.65];
      if (reach < 0.35) onLine.push(reach + 0.04, 1 - reach - 0.04);
      for (const t of onLine) {
        if (t - reach < 0.03 || t + reach > 0.97) continue;
        const cx = a[0] + dx * t;
        const cy = a[1] + dy * t;
        if (cx - half < cL + 4 || cx + half > cR - 4 || cy - up < cT + 4 || cy + up > cB - 4) continue;
        const sc = hit(cx - half, cy - up, cx + half, cy + up, l.node) + Math.abs(t - 0.5) * 4;
        if (sc < bestScore - 1e-3) {
          bestScore = sc;
          beside = false;
          cutT = t;
          chosenSide = "center";
          chosenAt = [0, 1, 2].map((i) => mix(s.from[i], s.to[i], t)) as V3;
        }
      }
      // Also try placing beside the line (unbroken) if on-line positions are still hit
      if (bestScore > 2) {
        for (const flip of [false, true]) {
          for (const t of [0.5, 0.25, 0.75, 0.1, 0.9, 0, 1, -0.25, 1.25]) {
            const cand = putAside(t, flip);
            const [x0, y0, x1, y1] = cand.bx;
            if (x0 < cL + 4 || x1 > cR - 4 || y0 < cT + 4 || y1 > cB - 4) continue;
            const sc = hit(x0, y0, x1, y1, l.node) + 3 + Math.abs(t - 0.5) * 4 + (flip ? 1 : 0);
            if (sc < bestScore - 1e-3) {
              bestScore = sc;
              beside = true;
              chosenSide = cand.side;
              chosenAt = cand.at3;
            }
          }
        }
      }
    }
  }
  l.side = chosenSide;
  l.at = chosenAt;
  const cut = beside ? 0 : reach;
  for (let i = 0; i < 3; i++) {
    const [f, t] = [s.from[i], s.to[i]];
    for (const p of s.first) p[3 + i] = mix(f, t, beside ? 0.5 : cutT - cut);
    for (const p of s.second) p[i] = mix(f, t, beside ? 0.5 : cutT + cut);
  }
}

/** How many letters wide words are. In a name of one or two letters an M is not as narrow as an l */
const span = (s: string): number => {
  let n = 0;
  for (const c of s) n += /[MWmw]/.test(c) ? 1.5 : 1;
  return n;
};
/** Letters in words whose values may run. They are only read again when a value has changed. */
const lengths = new WeakMap<readonly Part[], { live: ReturnType<typeof valuesOf>; was: Float64Array; n: number; units?: ShownUnits }>();
function letters(l: LabelItem, env: Env, locale?: string): number {
  let q = lengths.get(l.text);
  const e = l.values ?? env;
  if (!q) {
    const live = valuesOf(l.text);
    lengths.set(l.text, (q = { live, was: new Float64Array(live.length).fill(NaN), n: live.length ? 0 : span(plain(l.text, e, locale)) }));
  }
  // Another unit makes the words longer or shorter
  const units = q.live.length ? shownBy(e) : undefined;
  let same = units === q.units;
  q.units = units;
  for (let i = 0; i < q.live.length; i++) {
    const v = q.live[i].f(e);
    if (v !== q.was[i]) {
      q.was[i] = v;
      same = false;
    }
  }
  if (!same || (q.live.length && !q.n)) q.n = span(plain(l.text, e, locale));
  return q.n;
}

/** The copies of the parts that are drawn more than twice, as boxes on the screen */
function copiesOf(items: readonly Item[], at: (p: ArrayLike<number>) => [number, number, number]): Box[] {
  const count = new Map<string, number>();
  for (const i of items) if (i.t === "mesh" && !i.arrow && !i.mark) count.set(i.node, (count.get(i.node) ?? 0) + i.n);
  const out: Box[] = [];
  for (const i of items) {
    if (i.t !== "mesh" || i.arrow || i.mark || !(count.get(i.node)! > 2)) continue;
    const g = boundsOf(i.geo);
    for (let k = 0; k < i.n && out.length < 400; k++) {
      if (i.c[k * 4 + 3] < 0.15) continue;
      const q = i.m.subarray(k * 16, k * 16 + 16);
      const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let c = 0; c < 8; c++) {
        const [x, y, z] = [g[c & 1 ? 3 : 0], g[c & 2 ? 4 : 1], g[c & 4 ? 5 : 2]];
        const s = at([q[0] * x + q[4] * y + q[8] * z + q[12], q[1] * x + q[5] * y + q[9] * z + q[13], q[2] * x + q[6] * y + q[10] * z + q[14]]);
        b[0] = Math.min(b[0], s[0]);
        b[1] = Math.min(b[1], s[1]);
        b[2] = Math.max(b[2], s[0]);
        b[3] = Math.max(b[3], s[1]);
      }
      if (b[2] - b[0] > 6 && b[3] - b[1] > 6) out.push(b);
    }
  }
  return out;
}

/** So much of its size a number keeps at least, when it has to go inside its part */
const SMALLEST = 0.62;
/**
 * Numbers that an author put at the copies of a part, one at each. Where they would lie on other copies, all of them go
 * into the middle of their own, a little smaller, and those that do not fit there are not drawn. Which copy is their own
 * follows from the way that leads from every number to a part. They never step aside, as the next place is another part.
 */
function inCopies(items: readonly Item[], at: (p: ArrayLike<number>) => [number, number, number], back: (dx: number, dy: number, from: V3) => V3, wide: (l: LabelItem) => number, tall: (l: LabelItem) => number): Set<LabelItem> {
  const out = new Set<LabelItem>();
  const rows = new Map<string, LabelItem[]>();
  for (const l of items) if (l.t === "label" && l.alpha >= 0.2 && l.node && !l.inside && !l.split && !l.spots && !l.free && !l.shaft && !isAxisNumber(l) && (!l.autoSide || l.autoSide === "center")) {
    // The second of two pictures has its own numbers and parts
    const of = `${l.key.startsWith("pin:") ? "pin:" : ""}${l.node}`;
    const q = rows.get(of);
    if (q) q.push(l);
    else rows.set(of, [l]);
  }
  const both: Record<number, Box[]> = {};
  for (const all of rows.values()) {
    const { node } = all[0];
    const pale = all[0].key.startsWith("pin:");
    if (all.length < 3 || all.some((l) => l.side !== "center")) continue;
    const parts = (both[+pale] ??= copiesOf(items.filter((i) => i.t === "mesh" && !!i.pale === pale), at));
    if (parts.length < 3 || items.some((i) => i.t === "mesh" && i.node === node)) continue;
    const places = all.map((l) => at(l.at));
    const middle = (b: Box) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    // The way to its part is the same for all of them. The one that the most of them share counts, and of those the shortest
    const own = (dx: number, dy: number) => places.map((p) => parts.find((b) => Math.abs(middle(b)[0] - p[0] - dx) < 3 && Math.abs(middle(b)[1] - p[1] - dy) < 3));
    let best: (Box | undefined)[] = [];
    let [most, short] = [0, Infinity];
    for (const p of [places[0], places[all.length - 1]]) for (const b of parts) {
      const [dx, dy] = [middle(b)[0] - p[0], middle(b)[1] - p[1]];
      const far = Math.hypot(dx, dy);
      if (far > 1.6 * Math.max(b[2] - b[0], b[3] - b[1])) continue;
      const found = own(dx, dy);
      const n = found.filter(Boolean).length;
      if (n > most || (n === most && far < short)) [best, most, short] = [found, n, far];
    }
    if (most < all.length * 0.9) continue;
    const boxes = all.map((l, i) => boxOf(l.side, places[i][0], places[i][1], wide(l), tall(l), [0, 0, 0, 0]));
    const bad = boxes.some((b, i) => parts.some((q) => q !== best[i] && coverPad(b, q[0], q[1], q[2], q[3], 0) > 0.15 * (b[2] - b[0]) * (b[3] - b[1])) || boxes.some((q, j) => j > i && coverPad(b, q[0], q[1], q[2], q[3], 0) > 0.1 * (b[2] - b[0]) * (b[3] - b[1])));
    for (const l of all) out.add(l);
    if (!bad) continue;
    // One size for all, that of the widest
    const k = Math.min(1, ...all.flatMap((l, i) => (best[i] ? [(best[i]![2] - best[i]![0]) / wide(l), (1.25 * (best[i]![3] - best[i]![1])) / tall(l)] : [])));
    all.forEach((l, i) => {
      const b = best[i];
      if (!b || k < SMALLEST) return void (l.alpha = 0);
      const [x, y] = middle(b);
      const s = back(x - places[i][0], y - places[i][1], l.at);
      l.at = s;
      l.size = (l.size ?? 1) * k;
      l.tone = "ink";
    });
  }
  return out;
}

/**
 * Names that an author put beside the rows of a list, by one node and one side. Each belongs to its row, so none steps
 * aside. Where the rows are closer than the letters are high, all of them are written smaller.
 */
function besideRows(items: readonly Item[], at: (p: ArrayLike<number>) => [number, number, number], tall: (l: LabelItem) => number, out: Set<LabelItem>): void {
  const rows = new Map<string, LabelItem[]>();
  for (const l of items) if (l.t === "label" && l.alpha >= 0.2 && !l.autoSide && (l.side === "left" || l.side === "right") && !l.inside && !l.split && !l.spots && !l.free && !l.shaft && !isAxisNumber(l)) {
    const of = `${l.key.startsWith("pin:") ? "pin:" : ""}${l.node}`;
    const q = rows.get(of);
    if (q) q.push(l);
    else rows.set(of, [l]);
  }
  for (const all of rows.values()) {
    if (all.length < 2) continue;
    const ys = all.map((l) => at(l.at)).sort((a, b) => a[1] - b[1]);
    const gap = Math.min(...ys.slice(1).map((q, i) => q[1] - ys[i][1]));
    // Not one below the other
    if (ys.some((q) => Math.abs(q[0] - ys[0][0]) > 3) || gap < 1) continue;
    const k = Math.min(1, gap / (0.85 * Math.max(...all.map(tall))));
    if (k < SMALLEST) continue;
    for (const l of all) {
      if (k < 1) l.size = (l.size ?? 1) * k;
      out.add(l);
    }
  }
}

/** Chooses the sides of names so they stand clear of arrows, solids, handles and each other. Works with flat buffers because it runs every frame. */
export function arrange(items: readonly Item[], cam: Camera, o: Room): void {
  let labelCount = 0;
  let points = 0;
  for (const i of items) {
    if (i.t === "line") {
      if (i.c[3] > 0.12) points += i.p.length / 3;
    } else if (i.t === "label") {
      if (i.inside) {
        i.at = wordAt(i, cam);
      } else if (!i.split) {
        const s = origins.get(i);
        if (s) {
          i.at = s.at;
          i.side = s.side;
          i.alpha = s.alpha;
          i.size = s.size;
          i.tone = s.tone;
          i.step = i.lead = i.steady = undefined;
        } else origins.set(i, { at: [i.at[0], i.at[1], i.at[2]], side: i.side, alpha: i.alpha, size: i.size, tone: i.tone });
      }
      labelCount++;
    }
  }
  if (!labelCount) return;
  // The name of what stands wholly behind other solids goes with it
  const was = o.live && glances.get(o.live);
  const time = o.live ? (o.now ?? performance.now()) : 0;
  const lost = was && time - was.at < GLANCE ? was.lost : unseen(items, cam, o.fade);
  if (o.live && lost !== was?.lost) glances.set(o.live, { at: time, lost });
  if (lost.size) for (const l of items) if (l.t === "label" && lost.has(l.node)) l.alpha = 0;
  const { env, w, h, letter = LETTER, memory, handles } = o;
  // Where names stood beside a second picture says nothing about one that has all the room
  const two = items.some((i) => i.t === "label" && i.key.startsWith("case:"));
  if (memory && two !== memory.has("case:")) {
    memory.clear();
    if (two) memory.set("case:", { side: "", first: "" });
  }
  const row = letter * 2.2;
  const m = cam.vp;
  // The last point that was projected
  let px = 0;
  let py = 0;
  let deep = 0;
  const see = (x: number, y: number, z: number) => {
    deep = m[3] * x + m[7] * y + m[11] * z + m[15] || 1e-9;
    px = (0.5 + (m[0] * x + m[4] * y + m[8] * z + m[12]) / deep / 2) * w;
    py = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / deep / 2) * h;
  };
  const wide = (l: LabelItem) => {
    const ext = l.text.some((p) => p.t === "tex") ? labelExtent(l.text, l.values ?? env, o.locale).chars : letters(l, env, o.locale);
    return Math.max(14, ext * letter + 2) * (l.size ?? 1);
  };
  const tall = (l: LabelItem) => row * (l.text.some((p) => p.t === "tex") ? labelExtent(l.text, l.values ?? env, o.locale).rows : 1) * (l.size ?? 1);
  const at = (p: ArrayLike<number>): [number, number, number] => {
    const q = project(cam, p[0], p[1], p[2]);
    return [q[0] * w, q[1] * h, q[2]];
  };

  // Collect line segments (for free arrow labels and tick avoidance)
  let n = 0;
  const jump = Math.max(1, Math.ceil(points / (MOST * 0.8)));
  for (const l of items) {
    if (l.t !== "line" || !(l.c[3] > 0.12)) continue;
    const { p } = l;
    const last = p.length / 3 - 1;
    see(p[0], p[1], p[2]);
    let [ax, ay, az] = [px, py, deep];
    for (let k = Math.min(jump, last); k > 0; k = k === last ? 0 : Math.min(last, k + jump)) {
      see(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
      if (n < MOST && az > 0 && deep > 0) {
        segWeight[n] = Math.min(1, l.c[3] / 0.6);
        segNodes[n] = l.node;
        const i = n++ * 4;
        segs[i] = ax;
        segs[i + 1] = ay;
        segs[i + 2] = px;
        segs[i + 3] = py;
      }
      ax = px;
      ay = py;
      az = deep;
    }
  }

  // Collect solid bodies (balls, blocks), small dots (point markers), and solid shafts (arrows, rods, cones) from MeshItems
  let nm = 0;
  let ns = 0;
  /** Bodies that fill much of the picture. Names need not leave them, but may lie on them */
  const large: Box[] = [];
  let nt = 0;
  let nd = 0;
  const [cr0, cr1, cr2] = cam.right;
  const [cu0, cu1, cu2] = cam.up;
  const maxBodyW = w * 0.55;
  const maxBodyH = h * 0.55;
  for (const it of items) {
    if (it.t !== "mesh" || it.glass || (it.pale && !two) || !it.geo.solid || it.n > 64) continue;
    const gb = boundsOf(it.geo);
    const cx = (gb[0] + gb[3]) * 0.5;
    const cy = (gb[1] + gb[4]) * 0.5;
    const cz = (gb[2] + gb[5]) * 0.5;
    const hx = (gb[3] - gb[0]) * 0.5;
    const hy = (gb[4] - gb[1]) * 0.5;
    const hz = (gb[5] - gb[2]) * 0.5;
    const mat = it.m;
    const col = it.c;
    for (let k = 0; k < it.n; k++) {
      if (col[k * 4 + 3] < 0.45) continue;
      const off = k * 16;
      const m0 = mat[off], m1 = mat[off + 1], m2 = mat[off + 2];
      const m4 = mat[off + 4], m5 = mat[off + 5], m6 = mat[off + 6];
      const m8 = mat[off + 8], m9 = mat[off + 9], m10 = mat[off + 10];
      const wx = m0 * cx + m4 * cy + m8 * cz + mat[off + 12];
      const wy = m1 * cx + m5 * cy + m9 * cz + mat[off + 13];
      const wz = m2 * cx + m6 * cy + m10 * cz + mat[off + 14];
      const ax0 = m0 * hx, ax1 = m1 * hx, ax2 = m2 * hx;
      const ay0 = m4 * hy, ay1 = m5 * hy, ay2 = m6 * hy;
      const az0 = m8 * hz, az1 = m9 * hz, az2 = m10 * hz;
      const lx = Math.hypot(ax0, ax1, ax2);
      const ly = Math.hypot(ay0, ay1, ay2);
      const lz = Math.hypot(az0, az1, az2);
      if (it.geo.round === "sphere") {
        see(wx, wy, wz);
        if (deep <= 0) continue;
        const [sx, sy] = [px, py];
        const R = Math.max(lx, ly, lz);
        see(wx + cr0 * R, wy + cr1 * R, wz + cr2 * R);
        const sr = Math.hypot(px - sx, py - sy);
        if (sr >= 6 && sr * 2 < maxBodyW && sr * 2 < maxBodyH && ns < MOST_SOLIDS) {
          const j = ns * 4;
          solids[j] = sx - sr;
          solids[j + 1] = sy - sr;
          solids[j + 2] = sx + sr;
          solids[j + 3] = sy + sr;
          solidRound[ns] = 1;
          solidNodes[ns] = it.node;
          ns++;
        } else if (sr >= 2.2 && sr < 6 && nd < MOST_DOTS) {
          const j = nd * 3;
          dots[j] = sx;
          dots[j + 1] = sy;
          dots[j + 2] = sr;
          dotNodes[nd] = it.node;
          nd++;
        }
        continue;
      }
      // Slender rod, shaft or arrowhead cone: record centerline as a mesh segment
      const maxL = Math.max(lx, ly, lz);
      const isCone = gb[1] >= -1e-4 && gb[4] > 0.9;
      const thinY = ly === maxL && (ly > 2.2 * Math.max(lx, lz) || isCone);
      const thinX = lx === maxL && lx > 2.2 * Math.max(ly, lz);
      const thinZ = lz === maxL && lz > 2.2 * Math.max(lx, ly);
      if (thinY || thinX || thinZ) {
        if (nm < MOST_MESH_SEGS) {
          const dx = thinY ? ay0 : thinX ? ax0 : az0;
          const dy = thinY ? ay1 : thinX ? ax1 : az1;
          const dz = thinY ? ay2 : thinX ? ax2 : az2;
          see(wx - dx, wy - dy, wz - dz);
          const [x0, y0, d0] = [px, py, deep];
          see(wx + dx, wy + dy, wz + dz);
          if (d0 > 0 && deep > 0) {
            const [x1, y1] = [px, py];
            const half = thinY ? Math.min(lx, lz) : thinX ? Math.min(ly, lz) : Math.min(lx, ly);
            see(wx, wy, wz);
            const [mx, my] = [px, py];
            see(wx + cr0 * half, wy + cr1 * half, wz + cr2 * half);
            const wide = Math.hypot(px - mx, py - my);
            // The head of an arrow ends in a point, so its first half is thicker than the second
            for (let q = 0; q < (isCone ? 2 : 1) && nm < MOST_MESH_SEGS; q++) {
              const [s, e] = isCone ? [q / 2, (q + 1) / 2] : [0, 1];
              const j = nm * 4;
              meshSegs[j] = x0 + (x1 - x0) * s;
              meshSegs[j + 1] = y0 + (y1 - y0) * s;
              meshSegs[j + 2] = x0 + (x1 - x0) * e;
              meshSegs[j + 3] = y0 + (y1 - y0) * e;
              meshSegHalf[nm] = wide * (isCone ? 0.85 - 0.5 * q : 1);
              meshSegNodes[nm] = it.node;
              meshSegArrow[nm] = it.arrow ? 1 : 0;
              nm++;
            }
            if (it.arrow && isCone && nt < MOST_TIPS) {
              tips[nt * 2] = x1;
              tips[nt * 2 + 1] = y1;
              tipNodes[nt++] = it.node;
            }
          }
        }
        continue;
      }
      // Compact solid body (box, prism, thick cylinder): project 8 corners
      if (ns >= MOST_SOLIDS) continue;
      let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
      let ok = true;
      for (let s0 = -1; s0 <= 1; s0 += 2) {
        for (let s1 = -1; s1 <= 1; s1 += 2) {
          for (let s2 = -1; s2 <= 1; s2 += 2) {
            see(wx + s0 * ax0 + s1 * ay0 + s2 * az0, wy + s0 * ax1 + s1 * ay1 + s2 * az1, wz + s0 * ax2 + s1 * ay2 + s2 * az2);
            if (deep <= 0) { ok = false; break; }
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
          if (!ok) break;
        }
        if (!ok) break;
      }
      if (!ok) continue;
      const [bw, bh] = [maxX - minX, maxY - minY];
      if (bw >= 6 && bh >= 6 && bw < maxBodyW && bh < maxBodyH) {
        const j = ns * 4;
        solids[j] = minX;
        solids[j + 1] = minY;
        solids[j + 2] = maxX;
        solids[j + 3] = maxY;
        solidRound[ns] = 0;
        solidNodes[ns] = it.node;
        ns++;
      } else if (bw >= 12 && bh >= 12) large.push([minX, minY, maxX, maxY]);
    }
  }

  const cellW = two && cam.across ? w / 2 : w;
  const cellH = two && cam.across === false ? h / 2 : h;
  const isEmpty = (l: LabelItem): boolean => !l.text.length || !plain(l.text, l.values ?? env, o.locale).trim();

  // Place dimension labels now that shafts, solids and lines are known, so they dodge arrows, plates and each other
  const dimBoxes: Box[] = [];
  for (const l of items) if (l.t === "label" && l.alpha >= 0.2 && l.key.startsWith("case:") && !isEmpty(l)) {
    const q = at(l.at);
    if (q[2] > 0) dimBoxes.push(boxOf(l.side, q[0], q[1], wide(l), tall(l), [0, 0, 0, 0]));
  }
  const dimHit = (x0: number, y0: number, x1: number, y1: number, node: string): number => {
    let p = 0;
    const bx: Box = [x0, y0, x1, y1];
    for (const q of dimBoxes) {
      const ov = coverPad(bx, q[0], q[1], q[2], q[3], 3);
      if (ov > 0) p += ov * 25 + (cover(bx, q) > 0 ? 400 : 0);
    }
    for (let i = 0; i < nm; i++) {
      if (meshSegNodes[i] === node) continue;
      const j = i * 4;
      const r = meshSegHalf[i] + BREATH;
      p += crossing(x0 - r, y0 - r, x1 + r, y1 + r, meshSegs[j], meshSegs[j + 1], meshSegs[j + 2], meshSegs[j + 3]) * (meshSegArrow[i] ? 3 : 2);
    }
    for (let i = 0; i < ns; i++) {
      if (solidNodes[i] === node) continue;
      const j = i * 4;
      p += coverPad(bx, solids[j], solids[j + 1], solids[j + 2], solids[j + 3], 2) * 2;
    }
    for (const q of large) p += coverPad(bx, q[0], q[1], q[2], q[3], 2) * 2;
    for (let i = 0; i < n; i++) {
      if (segNodes[i] === node || segWeight[i] < 0.45) continue;
      const j = i * 4;
      p += segWeight[i] * crossing(x0 - 1, y0 - 1, x1 + 1, y1 + 1, segs[j], segs[j + 1], segs[j + 2], segs[j + 3]) * 1.2;
    }
    return p;
  };
  const splits = items
    .filter((i): i is LabelItem => i.t === "label" && !!i.split && i.alpha >= 0.2 && !isEmpty(i))
    .map((l) => {
      const a = at(l.split!.from), b = at(l.split!.to);
      return { l, long: Math.hypot(b[0] - a[0], b[1] - a[1]) };
    })
    .sort((a, b) => b.long - a.long);
  for (const { l } of splits) {
    const second = l.key.startsWith("pin:");
    const cL = second ? w - cellW : 0;
    const cT = second ? h - cellH : 0;
    open(l, l.split!, at, wide(l) / 2 + 5, tall(l) * 0.5 + 1, [cL, cT, cL + cellW, cT + cellH], dimHit);
    const q = at(l.at);
    if (q[2] > 0) dimBoxes.push(boxOf(l.side, q[0], q[1], wide(l), tall(l), [0, 0, 0, 0]));
  }

  // Partition labels into: fixed (inside/split/own-solid-centered), fixed-side names, free arrow names, and axis tick numbers
  const taken: Box[] = [];
  const ticks: { l: LabelItem; box: Box; other?: { at: V3; box: Box } }[] = [];
  const fixedNames: { l: LabelItem; x: number; y: number; deep: number; fixedSide: boolean }[] = [];
  const freeNames: { l: LabelItem; x: number; y: number; deep: number; fixedSide: boolean }[] = [];
  const hCount = handles?.length ?? 0;

  // Track which nodes own a compact solid body (so centered labels inside vertices/gates stay put)
  const ownSolid = (node: string): boolean => {
    for (let i = 0; i < ns; i++) if (solidNodes[i] === node) return true;
    return false;
  };
  /** Whether a name lies wholly on one body, as the letter on a cart. Its author put it there, so it stays */
  const onBody = (l: LabelItem, x: number, y: number): boolean => {
    const b = boxOf("center", x, y, wide(l), tall(l), [0, 0, 0, 0]);
    for (let j = 0; j < ns * 4; j += 4) if (b[0] >= solids[j] && b[1] >= solids[j + 1] && b[2] <= solids[j + 2] && b[3] <= solids[j + 3]) return true;
    return large.some((q) => b[0] >= q[0] && b[1] >= q[1] && b[2] <= q[2] && b[3] <= q[3]);
  };
  // A short mark at the centre of a tile belongs to that tile, even before
  // enough copies have appeared to recognise a whole row.
  const centred = (l: LabelItem, x: number, y: number): boolean => {
    if (l.side !== "center" || l.spots || l.free || l.shaft) return false;
    const width = wide(l), height = tall(l);
    if (width > 3 * height) return false;
    let fit = 0;
    for (let j = 0; j < ns * 4; j += 4) {
      if (Math.abs(solids[j] + solids[j + 2] - 2 * x) > 4 || Math.abs(solids[j + 1] + solids[j + 3] - 2 * y) > 4) continue;
      fit = Math.max(fit, Math.min((solids[j + 2] - solids[j]) / width, (solids[j + 3] - solids[j + 1]) / height));
    }
    if (!fit) return false;
    if (fit < SMALLEST) l.alpha = 0;
    else if (fit < 1) l.size = (l.size ?? 1) * fit;
    return true;
  };

  // Screen-space pixel scale along cam.right and cam.up for exact world-space shifting of l.at
  const rxClip = (m[0] * cr0 + m[4] * cr1 + m[8] * cr2) * 0.5 * w;
  const uyClip = -(m[1] * cu0 + m[5] * cu1 + m[9] * cu2) * 0.5 * h;
  /** The place in the scene that is so many pixels from another one */
  const shifted = (dx: number, dy: number, q: V3): V3 => {
    const d = at(q)[2];
    const [du, dv] = [rxClip ? (dx * d) / rxClip : 0, uyClip ? (dy * d) / uyClip : 0];
    return [q[0] + du * cr0 + dv * cu0, q[1] + du * cr1 + dv * cu1, q[2] + du * cr2 + dv * cu2];
  };

  const counted = inCopies(items, at, shifted, wide, tall);
  besideRows(items, at, tall, counted);
  /** Parts that are only drawn as lines. Their names have the most room, and go first when there is none */
  const thin = new Set<string>();
  for (const i of items) if (i.t === "line") thin.add(i.node);
  for (const i of items) if (i.t === "mesh") thin.delete(i.node);
  for (const l of items) {
    if (l.t !== "label" || l.alpha < 0.2) continue;
    if (isEmpty(l)) {
      l.alpha = 0;
      l.lead = undefined;
      continue;
    }
    see(l.at[0], l.at[1], l.at[2]);
    if (!(deep > 0)) continue;
    const [x, y, d] = [px, py, deep];
    if ((x < 0 || x > w || y < 0 || y > h) && ownSolid(l.node)) {
      let visible = false;
      for (let i = 0; i < ns; i++) {
        const j = i * 4;
        if (solidNodes[i] === l.node && solids[j] <= w && solids[j + 2] >= 0 && solids[j + 1] <= h && solids[j + 3] >= 0) visible = true;
      }
      if (!visible) {
        l.alpha = 0;
        continue;
      }
    }
    const marked = counted.has(l) || (!l.inside && !l.split && !isAxisNumber(l) && centred(l, x, y));
    if (marked) {
      if (!l.alpha) continue;
      taken.push(boxOf(l.side, x, y, wide(l), tall(l), [0, 0, 0, 0]));
      continue;
    }
    if (isAxisNumber(l)) {
      const own = boxOf(l.side, x, y, wide(l), tall(l), [0, 0, 0, 0]);
      const q = l.spots?.[0];
      if (q) see(q[0], q[1], q[2]);
      ticks.push({ l, box: own, other: q && deep > 0 ? { at: q, box: boxOf(l.side, px, py, wide(l), tall(l), [0, 0, 0, 0]) } : undefined });
      continue;
    }
    // The name of a case stands over its picture, and the names in the picture step aside
    if (l.inside || l.split || l.key.startsWith("case:") || (l.side === "center" && !l.spots && ownSolid(l.node))) {
      const b = boxOf(l.side, x, y, wide(l), tall(l), [0, 0, 0, 0]);
      if (l.key.startsWith("case:") || l.split) {
        const second = l.key === "case:1" || l.key.startsWith("pin:");
        const [dx, dy] = slid(b, x, y, cellW, cellH, 4, second ? w - cellW : 0, second ? h - cellH : 0);
        if (dx || dy) {
          l.at = shifted(dx, dy, l.at);
          b[0] += dx;
          b[2] += dx;
          b[1] += dy;
          b[3] += dy;
        }
      }
      taken.push(b);
      continue;
    }
    const shaft = l.free ?? l.shaft;
    if (shaft) {
      const [a, b] = [at(shaft.from), at(shaft.to)];
      if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) > w || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) > h) {
        l.alpha = 0;
        continue;
      }
      if (l.free && n < MOST && a[2] > 0 && b[2] > 0) {
        segNodes[n] = l.node;
        segWeight[n] = 1;
        const i = n++ * 4;
        segs[i] = a[0];
        segs[i + 1] = a[1];
        segs[i + 2] = b[0];
        segs[i + 3] = b[1];
      }
    }
    if (l.free) {
      l.side = l.free.side;
      freeNames.push({ l, x, y, deep: d, fixedSide: false });
    } else {
      fixedNames.push({ l, x, y, deep: d, fixedSide: !l.autoSide || (l.side === "center" && !l.spots && onBody(l, x, y)) });
    }
  }
  if (o.survey) {
    const inPixels = (q: V3): readonly [number, number] => {
      const p = at(q);
      return [p[0], p[1]];
    };
    const weakOnes = new Set(fixedNames.filter((q) => !q.fixedSide && thin.has(q.l.node)).map((q) => q.l));
    o.survey({
      w, h, row,
      halves: two && cam.offset ? (cam.across ? [w / 2, h] : [w, h / 2]) : undefined,
      names: [...fixedNames, ...freeNames].map(({ l, x, y, fixedSide }) => {
        const own = l.free ?? l.shaft;
        return {
          key: l.key, node: l.node, x, y, wide: wide(l), high: tall(l), first: l.free?.side ?? l.autoSide ?? l.side, fixed: fixedSide, late: weakOnes.has(l),
          anchored: fixedSide && (!!own || l.side === "center"), shaft: own && [...inPixels(own.from), ...inPixels(own.to)] as Box,
          spots: l.spots?.map((q) => {
            const p = at(q);
            return p[2] > 0 && p[0] >= 0 && p[0] <= w && p[1] >= 0 && p[1] <= h ? [p[0], p[1]] as const : null;
          }),
        };
      }),
      words: taken.slice(), numbers: ticks.map((q) => q.box),
      lines: { n, at: segs.slice(0, n * 4), weight: segWeight.slice(0, n), node: segNodes.slice(0, n) },
      rods: { n: nm, at: meshSegs.slice(0, nm * 4), half: meshSegHalf.slice(0, nm), arrow: meshSegArrow.slice(0, nm), node: meshSegNodes.slice(0, nm) },
      bodies: { n: ns, at: solids.slice(0, ns * 4), round: solidRound.slice(0, ns), node: solidNodes.slice(0, ns) },
      dots: { n: nd, at: dots.slice(0, nd * 3), node: dotNodes.slice(0, nd) },
      tips: { n: nt, at: tips.slice(0, nt * 2), node: tipNodes.slice(0, nt) },
      handles: handles ?? [],
    });
    return;
  }
  // Nothing movable or obstructing (e.g. a scene of plain authored labels only)
  if (!fixedNames.length && !freeNames.length && !hCount && !ns && !nm && !ticks.length) return;
  // Place authored/point labels first so free arrow labels step aside from them
  const weak = (q: { l: LabelItem; fixedSide: boolean }) => !q.fixedSide && thin.has(q.l.node);
  const names = [...fixedNames.filter((q) => !weak(q)), ...freeNames, ...fixedNames.filter(weak)];
  /** Curves that have a name. Where two of them meet, a name could be that of either */
  const named = new Set(fixedNames.filter((q) => q.l.spots?.length).map((q) => q.l.node));

  const box: Box = [0, 0, 0, 0];
  const { places } = o;
  if (places) {
    // Names of what a step is about stay. Another one that lies on them goes
    const weight = (q: { l: LabelItem }) => +((o.fade?.(q.l.node) ?? 1) < 0.99);
    names.sort((a, b) => weight(a) - weight(b));
    const end = (key: string, at: Places, n: Parameters<typeof placed>[1], fixed: boolean): { box: Box; x: number; y: number; lead?: boolean; side: string } | undefined => {
      const p = at.get(key);
      const q = p?.spot === undefined ? null : n.spots?.[p.spot];
      if (!p) return;
      const b = placed(p, n, [0, 0, 0, 0]);
      const [x, y] = q ?? [n.x, n.y];
      const second = key.startsWith("pin:");
      const [dx, dy] = slid(b, x, y, cellW, cellH, fixed && !n.shaft ? 4 : AIR, second ? w - cellW : 0, second ? h - cellH : 0);
      return { box: [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy], x, y, lead: p.lead, side: p.way ? "center" : p.side };
    };
    for (let k = 0; k < names.length; k++) {
      const { l, x, y, fixedSide } = names[k];
      const own = l.free ?? l.shaft;
      const shaft = own && ([...at(own.from).slice(0, 2), ...at(own.to).slice(0, 2)] as Box);
      const n = { x, y, wide: wide(l), high: tall(l), shaft, spots: l.spots?.map((q) => {
        const p = at(q);
        return p[2] > 0 && p[0] >= 0 && p[0] <= w && p[1] >= 0 && p[1] <= h ? ([p[0], p[1]] as const) : null;
      }) };
      const to = end(l.key, places.now, n, fixedSide);
      if (!to) continue;
      names.splice(k--, 1);
      const from = places.was && places.part < 1 ? end(l.key, places.was, n, fixedSide) : undefined;
      const b = to.box;
      if (from) for (let i = 0; i < 4; i++) b[i] = mix(from.box[i], b[i], places.part);
      let over = 0;
      for (const t of taken) over = Math.max(over, cover(b, t) / Math.max(1, Math.min(n.wide * n.high, (t[2] - t[0]) * (t[3] - t[1]))));
      const last = memory?.get(l.key);
      const gone = over > (last?.gone ? 0.05 : 0.15);
      memory?.set(l.key, { side: to.side, first: l.free?.side ?? l.autoSide ?? l.side, ...(gone && { gone }) });
      l.steady = true;
      l.side = to.side;
      // From the place on that side which has its box there
      boxOf(to.side, 0, 0, n.wide, n.high, box);
      l.at = shifted(b[0] - box[0] - x, b[1] - box[1] - y, l.at);
      if (gone) {
        l.alpha = 0;
        continue;
      }
      if (to.lead || from?.lead) {
        let body: Float64Array | null = null;
        for (let i = 0; i < ns; i++) if (solidNodes[i] === l.node && to.x >= solids[i * 4] - 1 && to.y >= solids[i * 4 + 1] - 1 && to.x <= solids[i * 4 + 2] + 1 && to.y <= solids[i * 4 + 3] + 1) body = solids.subarray(i * 4, i * 4 + 4);
        l.lead = leadOf(b, ...aimOf(to.x, to.y, shaft), body);
      }
      taken.push(b);
    }
  }
  for (const name of names) {
    const { l, fixedSide } = name;
    let { x, y, deep: d } = name;
    const long = wide(l);
    const high = tall(l);

    const handlePenalty = (b: Box): number => {
      if (!hCount) return 0;
      let p = 0;
      for (let i = 0; i < hCount; i++) {
        const hItem = handles![i];
        const hr = hItem.r ?? HANDLE_R;
        p += coverPad(b, hItem.x - hr, hItem.y - hr, hItem.x + hr, hItem.y + hr, HANDLE_CLEAR) * 4;
      }
      return p;
    };

    // Words that an author put on a machine stand there on purpose. They only leave a handle or other words
    const own = l.free ?? l.shaft;
    const anchored = fixedSide && (!!own || l.side === "center");
    let moved = false;
    const solidPenalty = (b: Box): number => {
      // Once it leaves its place it does not go onto another part
      if (anchored && !moved) return 0;
      let p = 0;
      for (let i = 0; i < ns; i++) {
        if (solidNodes[i] === l.node) continue;
        const j = i * 4;
        if (solidRound[i]) {
          const cx = (solids[j] + solids[j + 2]) * 0.5;
          const cy = (solids[j + 1] + solids[j + 3]) * 0.5;
          const r = (solids[j + 2] - solids[j]) * 0.5;
          p += circleCover(b, cx, cy, r, 3) * 2.5;
        } else {
          p += coverPad(b, solids[j], solids[j + 1], solids[j + 2], solids[j + 3], 3) * 2.5;
        }
      }
      return p;
    };

    /** How much of the smaller of two overlapping labels is covered, from 0 to 1 */
    const wordsOver = (b: Box): number => {
      let p = 0;
      for (const t of taken) p = Math.max(p, cover(b, t) / Math.max(1, Math.min(long * high, (t[2] - t[0]) * (t[3] - t[1]))));
      return p;
    };

    const labelPenalty = (b: Box): number => {
      let p = 0;
      for (const t of taken) {
        const ox = Math.max(0, Math.min(b[2], t[2] + LABEL_PAD_X) - Math.max(b[0], t[0] - LABEL_PAD_X));
        const oy = Math.max(0, Math.min(b[3], t[3] + LABEL_PAD_Y) - Math.max(b[1], t[1] - LABEL_PAD_Y));
        if (ox > 0 && oy > 0) p += ox * oy * (own ? 5 : 4) + (cover(b, t) > 0 ? high * 8 : 0);
      }
      return p;
    };

    const rodPenalty = (b: Box): number => {
      if (anchored && !own) return 0;
      let p = 0;
      for (let i = 0; i < nm; i++) {
        if (anchored && !meshSegArrow[i]) continue;
        const j = i * 4;
        // Up to the skin of the rod, and not only to its middle. Keep clear of an arrow's own cone too
        const r = own && meshSegNodes[i] === l.node ? meshSegHalf[i] + 1 : meshSegHalf[i] + BREATH;
        p += crossing(b[0] - 3 - r, b[1] + 1 - r, b[2] + 3 + r, b[3] - 1 + r, meshSegs[j], meshSegs[j + 1], meshSegs[j + 2], meshSegs[j + 3]) * 2.5;
      }
      return p;
    };

    // Next to the tip of another arrow a name would be read as the name of that one
    const mine = own && nt > 1 ? at(own.to) : null;
    const strangePenalty = (b: Box): number => {
      if (!mine) return 0;
      const away = (x: number, y: number) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
      const near = away(mine[0], mine[1]);
      let p = 0;
      for (let i = 0; i < nt; i++) {
        // Two tips at one place have their names on two sides of it
        if (tipNodes[i] === l.node || Math.hypot(tips[i * 2] - mine[0], tips[i * 2 + 1] - mine[1]) < 4) continue;
        p = Math.max(p, near + 3 - away(tips[i * 2], tips[i * 2 + 1]));
      }
      return p * 0.8;
    };

    const hardCost = (b: Box): number => handlePenalty(b) + solidPenalty(b) + labelPenalty(b);

    /** How far it slides to be whole inside the picture, as long as what it names is there. So it moves along the edge and does not hop */
    const air = fixedSide && !own ? 4 : AIR;
    const pin = l.key.startsWith("pin:");
    const left = pin ? w - cellW : 0;
    const top = pin ? h - cellH : 0;
    let slideX = 0;
    let slideY = 0;
    const slide = (b: Box) => {
      [slideX, slideY] = slid(b, x, y, cellW, cellH, air, left, top);
    };
    /** How long the lines are that run through a box, up to `most` */
    const drawnOver = (x0: number, y0: number, x1: number, y1: number, most: number): number => {
      let c = 0;
      for (let i = 0; i < n * 4 && c < most; i += 4) c += segWeight[i / 4] * crossing(x0, y0, x1, y1, segs[i], segs[i + 1], segs[i + 2], segs[i + 3]);
      return c;
    };
    /** Whether another curve with a name comes by there */
    const meets = (x: number, y: number): boolean => {
      for (let i = 0; i < n; i++) if (segNodes[i] !== l.node && named.has(segNodes[i]) && crossing(x - 7, y - 7, x + 7, y + 7, segs[i * 4], segs[i * 4 + 1], segs[i * 4 + 2], segs[i * 4 + 3]) > 0) return true;
      return false;
    };
    /** How badly the words stand there. */
    const cost = (side: string, cx: number, cy: number, most: number): number => {
      boxOf(side, cx, cy, long, high, box);
      // It is judged where it would end up, and a side where it need not slide is better
      slide(box);
      const sx = slideX, sy = slideY;
      box[0] += sx;
      box[2] += sx;
      box[1] += sy;
      box[3] += sy;
      const padL = left > 0 ? 8 : 2;
      const padR = left + cellW < w ? 8 : 2;
      const padT = top > 0 ? 8 : 2;
      const padB = top + cellH < h ? 8 : 2;
      let c = 3 * (Math.abs(sx) + Math.abs(sy)) + 8 * (Math.max(0, left + padL - box[0]) + Math.max(0, box[2] - (left + cellW - padR)) + Math.max(0, top + padT - box[1]) + Math.max(0, box[3] - (top + cellH - padB)));
      c += hardCost(box);
      if (c >= most) return c;
      for (const tk of ticks) c += coverPad(box, tk.box[0], tk.box[1], tk.box[2], tk.box[3], 2) * 1.8;
      if (c >= most) return c;
      const [x0, y0, x1, y1] = [box[0] - 3, box[1] - 1, box[2] + 3, box[3] + 1];
      if (own) c += strangePenalty(box);
      if (l.spots?.length && named.size > 1 && meets(cx, cy)) c += high;
      c += rodPenalty(box);
      if (anchored) return c;
      return c + drawnOver(x0, y0, x1, y1, most - c);
    };

    const first: string = l.free?.side ?? l.autoSide ?? l.side;
    const last = memory?.get(l.key);
    // An arrow that turns has another first side every eighth of a turn. Its name goes along only when it has to
    const was = last && (last.first === first || (o.live && own && last.first !== "center" && turns(last.side, first) <= 2)) ? last : undefined;
    let side = was?.side ?? first;
    const placeOf = (s: string, k?: number) => `${s}${k ?? ""}`;
    const worn = (s: string, k?: number) => (o.live ? high * BEARS * (last?.worn?.[placeOf(s, k)] ?? 0) : 0);
    let c = cost(side, x, y, Infinity);
    const threshold = fixedSide && !own ? 0.5 : high * 0.3;
    // While something moves, a name that is there already bears more: a line that passes disturbs less than a name that hops
    const bears = was && (was.step || labelPenalty(box) < high) ? Math.max(threshold, high * (o.live ? BEARS * (1 + Math.min(4, was.moves ?? 0) / 2) : RESTS)) : threshold;
    // Something that only passes is gone again before the name would be read in another place. Where other words pass over the
    // name of a thing that stands still, it is not drawn for that time. Two names that move have to find places beside each other
    let bad: number | undefined;
    const [x00, y00] = [x, y];
    const still = last?.x !== undefined && Math.hypot(last.x - x, last.y! - y) < 0.5;
    const waits = (v: number): boolean => {
      if (!o.live || !was || v <= bears || (!still && (was.gone || wordsOver(box) > 0.12))) return false;
      bad = was.bad ?? time;
      return time - bad < PASSES || time - (was.since ?? -Infinity) < STAYS;
    };
    // A step is a part of its place
    const stood = was?.gone && !still ? undefined : was?.step;
    let stays = false;
    if (stood) {
      const v = cost(side, x + stood[0], y + stood[1], Infinity);
      if ((v <= bears && labelPenalty(box) < high) || waits(v)) {
        c = v;
        stays = true;
      }
    }

    const holds = stays || (!stood && waits(c));
    if (c > bears && !holds) {
      const order = side === first ? NEXT[first] : [first, ...NEXT[first]];
      moved = true;
      for (const s of order) {
        // Clearly better, or so much better that it does not matter how full it is everywhere
        const limit = fixedSide ? c * 0.5 : Math.max(c * 0.35, c - high * 4);
        const dCost = cost(s, x, y, limit) + worn(s);
        if (dCost < limit) [side, c] = [s, dCost];
      }
      moved = false;
    }

    // The name of a curve goes along it to where there is room
    let spot: number | undefined;
    if (l.spots?.length && !fixedSide && !own) {
      const [x0, y0, d0] = [x, y, d];
      const kept = was?.spot;
      const go = (k: number, limit: number): boolean => {
        const q = l.spots![k];
        see(q[0], q[1], q[2]);
        if (!(deep > 0) || px < 0 || px > w || py < 0 || py > h) return false;
        const [qx, qy, qd] = [px, py, deep];
        let found = false;
        for (const s of first === "center" ? MIDDLE : ALL_SIDES) {
          const v = cost(s, qx, qy, limit) + (k === kept && s === was?.side ? 0 : worn(s, k));
          if (v < limit) [limit, c, side, spot, x, y, d, found] = [v, v, s, k, qx, qy, qd, true];
        }
        return found;
      };
      // The place it had is kept while it is good, so that the name of a moving curve does not hop
      if (kept !== undefined && kept < l.spots.length) go(kept, Math.max(bears, c * 0.8));
      if (c > bears && !holds) {
        for (let k = 0; k < l.spots.length && c > threshold * 0.3; k++) go(k, c * 0.6);
      }
      if (spot !== undefined) l.at = [...l.spots[spot]];
      else [x, y, d] = [x0, y0, d0];
    }

    // If the best standard side still overlaps a handle, filled body, or another label, push clear of it
    boxOf(side, x, y, long, high, box);
    let bestDx = 0;
    let bestDy = 0;
    let stepped = false;
    const step = was?.step;
    // The name of a point among curves goes to free paper nearby
    const among = !anchored && spot === undefined && drawnOver(box[0] - 3, box[1] - 1, box[2] + 3, box[3] + 1, Infinity) > 3;
    const crowded = among || rodPenalty(box) > 1 || (!!own && strangePenalty(box) > high * 0.3);
    // A step that still helps stays, so that a name beside something that moves does not hop
    const hardHit = handlePenalty(box) > 0 || solidPenalty(box) > high * 0.5 || labelPenalty(box) > 0;
    if (stays) {
      [bestDx, bestDy] = stood!;
      stepped = true;
    } else if (was && ((!was.gone && c <= bears) || holds)) {
      // It stands well enough where it is
    } else if (crowded && step && cost(side, x + step[0], y + step[1], c) < c * 0.35) {
      [bestDx, bestDy] = step;
      stepped = true;
    } else if (crowded || hardHit) {
      let bestScore = c;
      let bestSide = side;
      const hitWord = labelPenalty(box) > 0;
      const maxDist = (hitWord ? 4 : 3) * high;
      const maxEdge = (hitWord ? 3 : 2) * high;
      const tryPush = (candSide: string, dx: number, dy: number) => {
        const dist = Math.hypot(dx, dy);
        if (dist > maxDist) return;
        // A wide name can slide along a line while its edge stays near the anchor.
        boxOf(candSide, x + dx, y + dy, long, high, box);
        if (Math.hypot(Math.max(0, box[0] - x, x - box[2]), Math.max(0, box[1] - y, y - box[3])) > maxEdge) return;
        moved = true;
        const sc = cost(candSide, x + dx, y + dy, bestScore) + dist * 0.22;
        moved = false;
        if (sc < bestScore) {
          bestScore = sc;
          bestSide = candSide;
          bestDx = dx;
          bestDy = dy;
        }
      };

      if (crowded) for (const r of among ? FAR : STEPS) for (const [s, ax, ay] of WAYS) {
        // From the middle of the words on that side to where their middle should be
        boxOf(s, x, y, long, high, box);
        tryPush(s, x + ax * (r + Math.max(0, long / 2 - 8)) - (box[0] + box[2]) / 2, y + ay * r - (box[1] + box[3]) / 2);
      }
      boxOf(side, x, y, long, high, box);

      // Helper: push box outside an obstacle rectangle [ox0, oy0, ox1, oy1] with margin
      const pushAround = (ox0: number, oy0: number, ox1: number, oy1: number, margin: number, round = false) => {
        const padX0 = ox0 - margin;
        const padY0 = oy0 - margin;
        const padX1 = ox1 + margin;
        const padY1 = oy1 + margin;
        // Try nudging along the current side first so a diagonal side stays near its anchor
        if (side.includes("-")) {
          const [dxL, dxR] = [padX0 + 7 - x, padX1 - 7 - x];
          const [dyT, dyB] = [padY0 + 5 - y, padY1 - 6 - y];
          tryPush(side, 0, side.startsWith("top") ? dyT : dyB);
          tryPush(side, side.endsWith("left") ? dxL : dxR, 0);
        }
        // Cardinal pushes using natural side offsets (left: right = x - 9, right: left = x + 9, top: bottom = y - 6, bottom: top = y + 7)
        tryPush("left", padX0 + 9 - x, 0);
        tryPush("right", padX1 - 9 - x, 0);
        tryPush("top", 0, padY0 + 6 - y);
        tryPush("bottom", 0, padY1 - 7 - y);
        // Also keep x aligned with obstacle center for vertical stacking (one above the other)
        const midX = (ox0 + ox1) * 0.5;
        if (side.includes("-")) {
          const sx = side.endsWith("right") ? midX - long * 0.5 - 7 - x : midX + long * 0.5 + 7 - x;
          tryPush(side, sx, side.startsWith("top") ? padY0 + 5 - y : padY1 - 6 - y);
        }
        tryPush("top", midX - x, padY0 + 6 - y);
        tryPush("bottom", midX - x, padY1 - 7 - y);
        // Diagonal corners around the obstacle keep labels closer to their anchor when cardinal sides are blocked
        tryPush("top-right", padX1 - 7 - x, padY0 + 5 - y);
        tryPush("top-left", padX0 + 7 - x, padY0 + 5 - y);
        tryPush("bottom-right", padX1 - 7 - x, padY1 - 6 - y);
        tryPush("bottom-left", padX0 + 7 - x, padY1 - 6 - y);
        if (round) {
          const r = (ox1 - ox0) * 0.5 + margin;
          const cx = (ox0 + ox1) * 0.5;
          const cy = (oy0 + oy1) * 0.5;
          const diag = r * Math.SQRT1_2;
          tryPush("top-right", cx + diag - 7 - x, cy - diag + 5 - y);
          tryPush("top-left", cx - diag + 7 - x, cy - diag + 5 - y);
          tryPush("bottom-right", cx + diag - 7 - x, cy + diag - 6 - y);
          tryPush("bottom-left", cx - diag + 7 - x, cy + diag - 6 - y);
        }
      };

      // Push around any overlapping handle
      for (let i = 0; i < hCount; i++) {
        const hItem = handles![i];
        const hr = hItem.r ?? HANDLE_R;
        if (coverPad(box, hItem.x - hr, hItem.y - hr, hItem.x + hr, hItem.y + hr, HANDLE_CLEAR) > 0) {
          pushAround(hItem.x - hr, hItem.y - hr, hItem.x + hr, hItem.y + hr, HANDLE_CLEAR, true);
          // Also try vertical stacking on the preferred side (above/below handle) when horizontal is taken
          for (const t of taken) {
            if (coverPad(boxOf("left", hItem.x - hr - HANDLE_CLEAR + 9, y, long, high, [0, 0, 0, 0]), t[0], t[1], t[2], t[3], 2) > 0) {
              tryPush("left", hItem.x - hr - HANDLE_CLEAR + 9 - x, t[1] - 4 - high * 0.5 - y);
              tryPush("left", hItem.x - hr - HANDLE_CLEAR + 9 - x, t[3] + 4 + high * 0.5 - y);
            }
            if (coverPad(boxOf("right", hItem.x + hr + HANDLE_CLEAR - 9, y, long, high, [0, 0, 0, 0]), t[0], t[1], t[2], t[3], 2) > 0) {
              tryPush("right", hItem.x + hr + HANDLE_CLEAR - 9 - x, t[1] - 4 - high * 0.5 - y);
              tryPush("right", hItem.x + hr + HANDLE_CLEAR - 9 - x, t[3] + 4 + high * 0.5 - y);
            }
          }
        }
      }
      // Push around any overlapping solid body
      for (let i = 0; i < (anchored ? 0 : ns); i++) {
        if (solidNodes[i] === l.node) continue;
        const j = i * 4;
        if (coverPad(box, solids[j], solids[j + 1], solids[j + 2], solids[j + 3], CLEAR) > 0) {
          pushAround(solids[j], solids[j + 1], solids[j + 2], solids[j + 3], CLEAR, solidRound[i] === 1);
        }
      }
      // Push around any overlapping or grazing placed label (stack one above the other)
      for (const t of taken) {
        if (coverPad(box, t[0], t[1], t[2], t[3], LABEL_PAD_X) > 0) {
          pushAround(t[0], t[1], t[2], t[3], LABEL_PAD_X + 1, false);
        }
      }

      if (bestScore < c * (hardHit || rodPenalty(box) > 1 ? 0.92 : 0.75) && bestScore < c - 1.5) {
        side = bestSide;
        stepped = bestDx !== 0 || bestDy !== 0;
      } else bestDx = bestDy = 0;
    }
    boxOf(side, x + bestDx, y + bestDy, long, high, box);
    slide(box);
    if (stepped) l.step = [bestDx, bestDy];
    const kept: [number, number] = [bestDx, bestDy];
    bestDx += slideX;
    bestDy += slideY;
    if (bestDx !== 0 || bestDy !== 0) {
      const du = rxClip ? (bestDx * d) / rxClip : 0;
      const dv = uyClip ? (bestDy * d) / uyClip : 0;
      l.at = [l.at[0] + du * cr0 + dv * cu0, l.at[1] + du * cr1 + dv * cu1, l.at[2] + du * cr2 + dv * cu2];
    }

    const end = boxOf(side, x + bestDx, y + bestDy, long, high, [0, 0, 0, 0]);
    // Words on words cannot be read. What is placed later is the less important one. It comes back when there is clearly room
    const over = wordsOver(end);
    const gone = over > (was?.gone ? 0.02 : 0.12);
    const went = !!last && (last.side !== side || last.spot !== spot || !last.step !== !stepped || (!!last.step && Math.hypot(last.step[0] - kept[0], last.step[1] - kept[1]) > 4));
    memory?.set(l.key, { side, first, spot, ...(stepped && { step: kept }), ...(gone && { gone }), ...(o.live && { x: x00, y: y00, since: went || !last ? time : last.since, bad: went ? undefined : bad, moves: (last?.moves ?? 0) + +went, worn: went && last ? { ...last.worn, [placeOf(last.side, last.spot)]: (last.worn?.[placeOf(last.side, last.spot)] ?? 0) + 1 } : last?.worn }) });
    l.side = side;
    if (gone) l.alpha = 0;
    else taken.push(end);
  }

  // Axis tick numbers go to the other side of their axis where a name, a handle, a dot, a line, an arrow or an earlier number covers
  // them, and are not drawn when that is full too
  const keptTicks: Box[] = [];
  const full = (b: Box, node: string, room = 2): boolean => {
    for (const t of taken) if (coverPad(b, t[0], t[1], t[2], t[3], room) > 0) return true;
    for (let i = 0; i < hCount; i++) {
      const hItem = handles![i];
      const hr = hItem.r ?? HANDLE_R;
      if (coverPad(b, hItem.x - hr, hItem.y - hr, hItem.x + hr, hItem.y + hr, 2) > 0) return true;
    }
    for (let i = 0; i < ns; i++) {
      if (solidNodes[i] === node) continue;
      const j = i * 4;
      if (solidRound[i]) {
        const cx = (solids[j] + solids[j + 2]) * 0.5;
        const cy = (solids[j + 1] + solids[j + 3]) * 0.5;
        const r = (solids[j + 2] - solids[j]) * 0.5;
        if (circleCover(b, cx, cy, r, room + 1) > 0) return true;
      } else if (coverPad(b, solids[j], solids[j + 1], solids[j + 2], solids[j + 3], room) > 0) return true;
    }
    for (let i = 0; i < nd; i++) {
      if (dotNodes[i] === node) continue;
      const j = i * 3;
      if (circleCover(b, dots[j], dots[j + 1], dots[j + 2], room + 1.5) > 0) return true;
    }
    for (const prev of keptTicks) if (coverPad(b, prev[0], prev[1], prev[2], prev[3], 1) > 0) return true;
    return false;
  };
  const struck = (b: Box, node: string): boolean => {
    const thin = (b[3] - b[1]) * 0.15;
    for (let i = 0; i < nm; i++) {
      if (meshSegNodes[i] === node) continue;
      const [j, r] = [i * 4, meshSegHalf[i] * 0.6];
      if ((meshSegArrow[i] || r > 1.5) && crossing(b[0] + 3 - r, b[1] + thin - r, b[2] - 3 + r, b[3] - thin + r, meshSegs[j], meshSegs[j + 1], meshSegs[j + 2], meshSegs[j + 3]) > 2) return true;
    }
    for (let i = 0; i < n; i++) {
      if (segNodes[i] === node || segWeight[i] < 0.7) continue;
      const j = i * 4;
      if (crossing(b[0] + 2, b[1] + thin, b[2] - 2, b[3] - thin, segs[j], segs[j + 1], segs[j + 2], segs[j + 3]) > 3) return true;
    }
    return false;
  };
  for (const tk of ticks) {
    const blocked = full(tk.box, tk.l.node) || struck(tk.box, tk.l.node);
    if (tk.other && blocked && !full(tk.other.box, tk.l.node, 7) && !struck(tk.other.box, tk.l.node)) {
      tk.l.at = [...tk.other.at];
      keptTicks.push(tk.other.box);
    } else if (blocked) tk.l.alpha = 0;
    else keptTicks.push(tk.box);
  }
}
