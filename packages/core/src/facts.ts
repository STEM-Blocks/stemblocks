/**
 * What is really in the picture of a story beat, in short lines. An assistant reads words better than pictures, and
 * does not compare the two by itself. So all of this is measured from what is drawn, never from the document: a row of
 * arrows that is short at one end only, a part that other parts cover, a solid that never appears.
 */
import { ownerOf } from "./parts.ts";
import { project, type Camera } from "./camera.ts";
import { cover, flatten } from "./flat.ts";
import { each } from "./frame.ts";
import { scaleOf } from "./measure.ts";
import { momentsOf } from "./proof.ts";
import type { Item, LabelItem, MeshItem } from "./scene.ts";
import { UNFOCUSED, type Stem } from "./stem.ts";
import { beatSpan, inLocale } from "./block.ts";
import { plain } from "./text.ts";
import type { V3 } from "./math.ts";

/** The most lines for one beat. */
const MOST = 8;
/** Moments of a beat that are looked at. */
const LOOKS = 9;
/** Pixels across the small picture in which it is counted what can be seen. */
const WIDE = 480;
/** Less than this share of the width of the picture does nobody see as a motion, and less than the second hardly anybody. */
const STILL = 0.003;
const FAINT = 0.03;
/** Parts with less opacity than this are lost on the page. */
const PALE = 0.15;
/** A row needs this many copies to have a shape. */
const ROW = 4;

type Ends = [lo: V3, hi: V3];
/** One copy of a part: where it is in space and in the picture, and how it looks. */
type Piece = { box: Ends; /** In shares of the width of the picture, y upwards */ at: Ends; arrow?: { from: V3; to: V3; a: number[]; b: number[] }; alpha: number; colour: string; items: readonly Item[] };
type Part = { id: string; kind: "arrow" | "line" | "body"; mark: boolean; /** Every point lies in one plane */ sheet: boolean; glass: boolean; pieces: Piece[] };
type Look = { t: number; parts: Map<string, Part>; words: { node: string; s: string }[] };
type Seen = { all: number; free: number; /** What lies in front, with its pixels */ by: Map<string, number> };

const num = (v: number, size = Math.abs(v)) => {
  const digits = Math.max(0, 1 - Math.floor(Math.log10(size || 1)));
  return String(+v.toFixed(Math.min(digits, 6)));
};
const share = (v: number) => `${v < 0.1 ? +(v * 100).toFixed(1) : Math.round(v * 100)} %`;
const list = (all: readonly string[], most = 5) => (all.length > most ? `${all.slice(0, most).join(", ")} and ${all.length - most} more` : all.join(", "));
const middle = ([a, b]: Ends): V3 => a.map((v, i) => (v + b[i]) / 2) as V3;
const size = ([a, b]: Ends): V3 => a.map((v, i) => b[i] - v) as V3;
const far = (a: ArrayLike<number>, b: ArrayLike<number>, n = a.length) => Math.hypot(...Array.from({ length: n }, (_, i) => a[i] - b[i]));

/** One copy of a shape that is drawn many times. */
const only = (it: MeshItem, k: number): MeshItem => ({ ...it, n: 1, m: it.m.slice(k * 16, k * 16 + 16), c: it.c.slice(k * 4, k * 4 + 4), b: it.b.slice(k, k + 1) });
const flatAt = (cam: Camera, p: ArrayLike<number>): number[] => {
  const q = project(cam, p[0], p[1], p[2]);
  return [q[0], (1 - q[1]) / cam.aspect];
};
function pieceOf(items: readonly Item[], cam: Camera, alpha: number, colour: string): Piece | undefined {
  const pts: V3[] = [];
  for (const it of items) each(it, (x, y, z) => pts.push([x, y, z]));
  if (!pts.length) return undefined;
  const box: Ends = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  const at: Ends = [[Infinity, Infinity, 0], [-Infinity, -Infinity, 0]];
  const grow = (b: Ends, p: ArrayLike<number>, n: number) => {
    for (let i = 0; i < n; i++) [b[0][i], b[1][i]] = [Math.min(b[0][i], p[i]), Math.max(b[1][i], p[i])];
  };
  for (const p of pts) grow(box, p, 3), grow(at, flatAt(cam, p), 2);
  const first = items[0];
  let arrow: Piece["arrow"];
  if (first.t === "mesh" && first.arrow) {
    // The shaft, or a head alone, lies along the second axis of its own space
    const d = [4, 5, 6].map((i) => first.m[i]), L = Math.hypot(...d) || 1, o = [12, 13, 14].map((i) => first.m[i]);
    const along = pts.map((p) => p.reduce((s, v, i) => s + ((v - o[i]) * d[i]) / L, 0));
    const end = (q: number) => o.map((v, i) => v + (d[i] / L) * q) as V3;
    const [from, to] = [end(Math.min(...along)), end(Math.max(...along))];
    arrow = { from, to, a: flatAt(cam, from), b: flatAt(cam, to) };
  }
  return { box, at, arrow, alpha, colour, items };
}

/** Whether all points of some shapes lie in one plane. */
function inPlane(items: readonly Item[]): boolean {
  const pts: V3[] = [];
  for (const it of items) each(it, (x, y, z) => pts.push([x, y, z]));
  const from = (a: V3, b: V3) => a.map((v, i) => v - b[i]) as V3;
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const best = (f: (p: V3) => number) => pts.reduce((m, p) => (f(p) > f(m) ? p : m), pts[0]);
  if (pts.length < 3) return true;
  const a = pts[0], b = best((p) => far(p, a)), L = far(a, b);
  if (!L) return true;
  const off = (p: V3) => Math.hypot(...cross(from(b, a), from(p, a))) / L;
  const c = best(off), W = off(c);
  if (W < L * 1e-3) return true;
  const n = cross(from(b, a), from(c, a)), N = Math.hypot(...n);
  return pts.every((p) => Math.abs(from(p, a).reduce((s, v, i) => s + v * n[i], 0)) / N < L * 0.005);
}

/** All parts of a moment. What a scene gives is copied, because the next moment uses the same buffers. */
function partsOf(items: readonly Item[], cam: Camera, fade: (id: string) => number): Map<string, Part> {
  const own = new Map<string, Item[]>();
  for (const it of items) if (it.t === "mesh" || it.t === "line") own.set(it.node, [...(own.get(it.node) ?? []), it]);
  const out = new Map<string, Part>();
  for (const [id, all] of own) {
    const meshes = all.filter((i): i is MeshItem => i.t === "mesh" && i.n > 0);
    const arrow = meshes.some((m) => m.arrow);
    const pieces: Piece[] = [];
    const add = (group: Item[], c: ArrayLike<number>, a: number) => {
      const p = a * fade(id) > 0.02 ? pieceOf(group, cam, a, Array.from({ length: 3 }, (_, i) => Math.round(c[i] * 20)).join()) : undefined;
      if (p) pieces.push(p);
    };
    if (meshes.length) {
      // A shaft and its head are one arrow, and the pieces of one apparatus one part
      const n = meshes[0].n;
      const groups = meshes.every((m) => m.n === n) ? Array.from({ length: n }, (_, k) => meshes.map((m) => only(m, k))) : meshes.flatMap((m) => Array.from({ length: m.n }, (_, k) => [only(m, k)]));
      for (const g of groups) add(g, g[0].c, Math.max(...g.map((m) => m.c[3])));
    } else for (const l of all) if (l.t === "line") add([{ ...l, p: l.p.slice() }], l.c, l.c[3]);
    if (!pieces.length) continue;
    out.set(id, { id, kind: arrow ? "arrow" : meshes.length ? "body" : "line", mark: !arrow && meshes.length > 0 && meshes.every((m) => m.mark), glass: meshes.length > 0 && meshes.every((m) => m.glass), sheet: meshes.length > 0 && inPlane(meshes), pieces });
  }
  return out;
}

/** How much of each copy can be seen, in the order of its pieces. */
function seenOf(parts: Map<string, Part>, cam: Camera, s: Stem): Map<string, Seen[]> {
  const [w, h] = [WIDE, Math.max(1, Math.round(WIDE / cam.aspect))];
  const near = new Float64Array(w * h);
  const who: (string | undefined)[] = [];
  const shapes = [...parts.values()].map((p) => ({ p, flat: p.pieces.map((q) => flatten(q.items, cam, w, h, { theme: s.theme })) }));
  for (const { p, flat } of shapes) for (const f of flat.flat()) if (f.k !== "line" && !f.glass && f.alpha >= 0.985) cover(f, w, h, 1, (i, iw) => {
    if (iw > near[i]) (near[i] = iw), (who[i] = p.id);
  });
  return new Map(shapes.map(({ p, flat }) => [p.id, flat.map((fs): Seen => {
    const all = new Set<number>(), free = new Set<number>(), by = new Map<string, number>();
    for (const f of fs) cover(f, w, h, 1, (i, iw) => {
      all.add(i);
      if (who[i] === p.id || iw >= near[i] * (1 - 1e-7) || f.shines) free.add(i);
    });
    // A line along the edge of what covers it is still seen as that edge
    const rim = (i: number) => p.kind === "line" && [-2, 2, -2 * w, 2 * w].some((d) => who[i + d] !== who[i]);
    for (const i of all) if (!free.has(i) && rim(i)) free.add(i);
    for (const i of all) if (!free.has(i) && who[i]) by.set(who[i]!, (by.get(who[i]!) ?? 0) + 1);
    return { all: all.size, free: free.size, by };
  })]));
}

// ------------------------------------------------------------------ rows of copies

const WAYS = [["left", "right"], ["bottom", "top"], ["back", "front"]] as const;
/** What the sizes along a row do, from its first end to its last. */
function shapeOfRow(v: readonly number[], [low, high]: readonly [string, string]): string {
  const top = Math.max(...v), bottom = Math.min(...v), n = v.length;
  const near = (a: number, b: number) => Math.abs(a - b) <= 0.04 * top;
  if (near(top, bottom)) return "all alike";
  const [a, z] = [v[0], v[n - 1]];
  const even = v.every((x, i) => near(x, v[n - 1 - i]));
  const steps = v.slice(1).map((x, i) => x - v[i]);
  const up = steps.every((d) => d >= -0.01 * top), down = steps.every((d) => d <= 0.01 * top);
  if (even) return near(a, bottom) ? "smallest at both ends, largest in the middle, the same on both sides" : near(a, top) ? "largest at both ends, smallest in the middle, the same on both sides" : "the same on both sides of the middle";
  // A row that grows and then stays is told apart from one that grows all the way
  const flat = (at: readonly number[]) => at.filter((x) => near(x, at[0])).length;
  if (up) return flat([...v].reverse()) >= Math.max(3, n * 0.25) ? `small at the ${low} end ONLY, and full size up to the ${high} end: the two sides are not alike` : `growing all the way from ${low} to ${high}`;
  if (down) return flat(v) >= Math.max(3, n * 0.25) ? `small at the ${high} end ONLY, and full size from the ${low} end on: the two sides are not alike` : `shrinking all the way from ${low} to ${high}`;
  return near(a, z) ? "the two ends alike, the sides not" : `up and down, the two sides not alike`;
}
function rowOf(p: Part, unit: string, per: number): string | undefined {
  const n = p.pieces.length;
  if (n < ROW || p.mark) return undefined;
  const from = p.pieces.map((q) => q.arrow?.from ?? middle(q.box));
  const wide = [0, 1, 2].map((i) => Math.max(...from.map((v) => v[i])) - Math.min(...from.map((v) => v[i])));
  const axis = wide.indexOf(Math.max(...wide));
  // Copies over a surface or along a bend have no first and last one
  if (!wide[axis] || wide.some((v, i) => i !== axis && v > 0.12 * wide[axis])) return undefined;
  const order = [...from.keys()].sort((a, b) => from[a][axis] - from[b][axis]);
  const size3 = p.pieces.map((q) => size(q.box));
  let v: number[], what: string;
  if (p.kind === "arrow") {
    const ways = p.pieces.map((q) => q.arrow!.to.map((x, i) => x - q.arrow!.from[i]));
    const main = ways.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
    // An arrow that points back counts below 0
    v = ways.map((w) => Math.hypot(...w) * (w.reduce((s, x, i) => s + x * main[i], 0) < 0 ? -1 : 1));
    what = "arrow lengths";
  } else {
    const change = [0, 1, 2].map((i) => Math.max(...size3.map((q) => q[i])) - Math.min(...size3.map((q) => q[i])));
    const k = change.indexOf(Math.max(...change));
    if (!(change[k] > 0.04 * Math.max(...size3.map((q) => q[k])))) return undefined;
    v = size3.map((q) => q[k]);
    what = ["widths", "heights", "depths"][k];
  }
  v = order.map((i) => v[i] * per);
  const top = Math.max(...v.map(Math.abs));
  const some = n <= 12 ? v : Array.from({ length: 9 }, (_, i) => v[Math.round((i * (n - 1)) / 8)]);
  const back = v.filter((x) => x < 0).length;
  return `${p.id}: ${n} ${p.kind === "arrow" ? "arrows" : "copies"} from ${WAYS[axis][0]} to ${WAYS[axis][1]}, ${what} ${some.map((x) => num(x, top)).join(", ")}${unit}: ${back ? `${back} of them point the other way` : shapeOfRow(v, WAYS[axis])}`;
}

// ------------------------------------------------------------------ motion

const around = (p: Part, of: "box" | "at"): Ends => p.pieces.reduce<Ends>(([a, b], q) => [a.map((v, i) => Math.min(v, q[of][0][i])) as V3, b.map((v, i) => Math.max(v, q[of][1][i])) as V3], [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]);
const wayOf = (d: ArrayLike<number>) => (Math.abs(d[0]) > 2 * Math.abs(d[1]) ? (d[0] > 0 ? "to the right" : "to the left") : Math.abs(d[1]) > 2 * Math.abs(d[0]) ? (d[1] > 0 ? "up" : "down") : `${d[1] > 0 ? "up" : "down"} and to the ${d[0] > 0 ? "right" : "left"}`);
/** The same shape all the time, only turned. */
function turnsOnly(parts: readonly Part[]): boolean {
  const first = parts[0].pieces[0].items[0];
  if (parts[0].pieces.length !== 1 || first.t !== "mesh" || first.geo.round === "sphere") return false;
  const norms = (m: ArrayLike<number>) => [0, 4, 8].map((i) => Math.hypot(m[i], m[i + 1], m[i + 2]));
  const was = norms(first.m);
  let turned = false;
  for (const p of parts) {
    const it = p.pieces[0].items[0];
    if (it.t !== "mesh" || it.geo !== first.geo || norms(it.m).some((v, i) => Math.abs(v - was[i]) > 1e-3 * was[i])) return false;
    turned ||= [0, 1, 2, 4, 5, 6, 8, 9, 10].some((i) => Math.abs(it.m[i] - first.m[i]) > 1e-3 * Math.max(...was));
  }
  return turned;
}
type Motion = { id: string; /** Share of the width of the picture */ much: number; line: string };
/** How a part moves and changes its size over the looks at one beat. */
function motionOf(id: string, looks: readonly Look[], unit: string, per: number): Motion | undefined {
  const parts = looks.map((l) => l.parts.get(id));
  if (parts.some((p) => !p || p.pieces.length !== parts[0]!.pieces.length)) return undefined;
  const at = parts.map((p) => around(p!, "at")), box = parts.map((p) => around(p!, "box"));
  const mid = at.map(middle), dim = at.map(size);
  const gone = mid.map((m) => far(m, mid[0], 2));
  const grown = dim.map((d) => far(d, dim[0], 2));
  const rigid = turnsOnly(parts.map((p) => p!));
  const last = looks.length - 1;
  const best = (v: readonly number[]) => v.indexOf(Math.max(...v));
  const [g, k] = [best(gone), best(grown)];
  // What grows from a fixed foot moves its middle by half of that
  const grows = grown[k] > 1.5 * gone[g];
  const much = Math.max(gone[g], grown[k]);
  if (much < STILL) return { id, much, line: "" };
  const faint = much < FAINT ? ", hardly to be seen" : "";
  const much3 = (v: number) => `${num(v * per)}${unit}`;
  const d = (i: number) => [0, 1].map((a) => (grows ? dim[i][a] - dim[0][a] : mid[i][a] - mid[0][a]));
  const moves = grows ? grown : gone;
  const first = moves.findIndex((v) => v > 0.2 * much), peak = grows ? k : g;
  const back = moves[last] < 0.25 * moves[peak];
  const turns = d(first).some((v, a) => Math.abs(v) > 0.15 * much && v * d(peak)[a] < 0 && Math.abs(d(peak)[a]) > 0.15 * much);
  const world = grows ? Math.max(...box.map((b) => far(size(b), size(box[0])))) : Math.max(...box.map((b) => far(middle(b), middle(box[0]))));
  if (grows) {
    if (rigid) return { id, much, line: `${id} turns or tilts, and its outline changes by at most ${share(much)} of the picture${faint ? ": hardly to be seen" : ""}` };
    const sum = d(first)[0] + d(first)[1];
    const whole = dim.map((v) => Math.hypot(v[0], v[1]));
    const most = whole[0] >= Math.max(...whole) - 0.05 * much ? "starts at its largest and " : whole[0] <= Math.min(...whole) + 0.05 * much ? "starts at its smallest and " : "";
    return { id, much, line: `${id} ${most}${sum > 0 ? "grows" : "shrinks"}${back || turns ? " at first, and then changes back" : ""}, by at most ${much3(world)} (${share(much)} of the picture${faint})` };
  }
  // Where it stands at the start among all the places of the run
  const up = mid.map((m) => m[1]), [lo, hi] = [Math.min(...up), Math.max(...up)];
  const start = hi - lo > 0.6 * much ? (up[0] > hi - 0.1 * (hi - lo) ? "starts at its highest place and " : up[0] < lo + 0.1 * (hi - lo) ? "starts at its lowest place and " : "") : "";
  return { id, much, line: `${id} ${start}moves ${wayOf(d(first))}${back || turns ? " first, and then comes back" : ""}, by at most ${much3(world)} (${share(much)} of the picture${faint})` };
}

// ------------------------------------------------------------------ one beat

/** From when to when a beat runs, as on the page. */
export function spanOf(s: Stem, id: string): [number, number] {
  return beatSpan(s.beats.find((x) => x.id === id)!, s.block.doc.time ? s.duration : 0);
}

/** A fact from this weight on is mostly a fault. */
export const GRAVE = 80;
/** The facts of a beat to which `s` has been brought, after its question. The most important ones come first. */
export function factsOf(s: Stem, id: string | undefined, [from, to]: readonly [number, number]): { weight: number; line: string }[] {
  const said = s.block.say.find((b) => b.beat.id === id);
  const fade = (n: string) => (!s.snap.focus.length || s.block.scene.byId.get(n)?.chain.some((c) => s.snap.focus.includes(c.id)) ? 1 : UNFOCUSED);
  const scale = scaleOf(s.block.doc);
  const [unit, per] = scale ? [` ${scale.unit}`, scale.per] : ["", 1];
  const times = to > from ? momentsOf(to - from, LOOKS).map((t) => from + t) : [from];
  const pales: Map<string, Part>[] = [];
  let cam!: Camera;
  const looks = times.map((t): Look => {
    s.seek(t);
    s.sim.at(t);
    const items = s.items(true);
    cam = s.camera();
    const words = items.filter((i): i is LabelItem => i.t === "label" && i.alpha > 0.3).map((l) => ({ node: l.node, s: plain(l.text, l.values ?? s.env, s.locale).trim() })).filter((w) => w.s);
    const parts = partsOf(items, cam, fade);
    if (s.pinned) pales.push(partsOf(s.comparison(items, cam, true), cam, () => 1));
    return { t, parts, words };
  });
  const [a, z] = [looks[0], looks[looks.length - 1]];
  const ids = [...new Set(looks.flatMap((l) => [...l.parts.keys()]))];
  const when = (t: number) => (s.block.doc.time ? ` at t = ${+t.toPrecision(3)}` : "");
  const named = new Set(said ? inLocale(said.words, s.locale).flatMap((p) => (p.t === "ref" ? [p.to] : [])) : []);
  const out: [weight: number, line: string][] = [];
  const say = (weight: number, line: string) => out.push([weight, line]);

  // Named, and not there
  const shown = new Set([...ids, ...looks.flatMap((l) => l.words.map((w) => w.node))]);
  const there = (n: string) => [...shown].some((x) => x === n || ownerOf(x) === n || s.block.scene.byId.get(x)?.chain.some((c) => c.id === n));
  const missing = [...named].filter((n) => s.block.flat.nodes[n] && !there(n));
  if (missing.length) say(100, `The words point at ${list(missing)}, which is not drawn at any moment of this beat`);

  // Covered, or too faint. One moment is enough, since a reader may stop there
  const looked = (looks.length > 2 ? [looks[looks.length >> 1], z, a] : looks).map((l) => ({ l, seen: seenOf(l.parts, cam, s) }));
  const behind: string[] = [];
  for (const n of ids) {
    const at = looked.flatMap(({ l, seen }) => {
      const p = l.parts.get(n);
      if (!p || p.mark) return [];
      const drawn = seen.get(n)!.filter((q) => q.all > 0);
      const lost = drawn.filter((q) => q.free < 0.25 * q.all);
      const by = new Map<string, number>();
      for (const q of lost) for (const [who, k] of q.by) by.set(who, (by.get(who) ?? 0) + k);
      const front = [...by].sort((x, y) => y[1] - x[1])[0]?.[0];
      return drawn.length ? [{ p, t: l.t, all: drawn.length, lost: front && front !== n ? lost.length : 0, front }] : [];
    });
    const hit = at.filter((q) => q.lost >= 0.2 * q.all && q.lost > 0);
    // Something that is covered only in passing comes out again by itself
    if (!hit.length || hit.length < at.length / 2) continue;
    const { p, t, all, lost, front } = hit[0];
    // Lines on a part that it does not show, and what the words point at, are faults. A bolt at the back is none
    if (named.has(n)) say(90, `${n}, which the words point at, is ${lost < all ? `partly hidden (${lost} of ${all} copies)` : "hidden"} behind ${front}${when(t)}`);
    else if (p.kind === "line" && at.some((q) => q.all >= 3)) say(85, `${n}: ${lost} of ${all} lines are hidden behind ${front}${when(t)}, so ${front} does not show them`);
    else behind.push(`${n}${lost < all ? ` (${lost} of ${all})` : ""} behind ${front}`);
  }
  if (behind.length) say(46, `Hidden: ${list(behind, 4)}`);
  const faint = ids.filter((n) => looks.every((l) => l.parts.get(n)?.pieces.every((p) => p.alpha < PALE) ?? true));
  if (faint.length) say(70, `Nearly invisible, with an opacity below ${PALE * 100} %: ${list(faint)}`);
  const tiny = ids.filter((n) => !faint.includes(n) && looks.every((l) => { const p = l.parts.get(n); return !p || far(size(around(p, "at")), [0, 0], 2) < 0.012; }));
  if (tiny.length) say(65, `Only a dot, less than 1.2 % of the picture wide: ${list(tiny)}`);

  // Rows of copies, at the end, where the idea is to be seen
  for (const p of z.parts.values()) {
    const row = rowOf(p, unit, per);
    if (row) say(row.includes("ONLY") || row.includes("other way") ? 80 : 60, `${row}${to > from ? ` (${when(z.t).trim()})` : ""}`);
    const colours = new Map<string, number>();
    for (const q of p.pieces) colours.set(q.colour, (colours.get(q.colour) ?? 0) + 1);
    if (p.pieces.length >= ROW && colours.size > 1 && colours.size < 4) say(45, `${p.id}: ${[...colours.values()].sort((x, y) => x - y).join(" and ")} of ${p.pieces.length} copies differ in colour${when(z.t)}`);
  }

  // In space a sheet and lines are no solid
  const bodies = ids.flatMap((n) => looks.map((l) => l.parts.get(n)).filter((p): p is Part => p?.kind === "body" && !p.mark));
  const sheets = [...new Set(bodies.filter((p) => p.sheet).map((p) => p.id))];
  const solid = new Set(bodies.filter((p) => !p.sheet).map((p) => p.id));
  if (s.deep > 0.5 && sheets.length && !solid.size) say(88, `No solid body is drawn at any moment of this beat: ${list(sheets)} ${sheets.length > 1 ? "are flat sheets" : "is a flat sheet"} without thickness, and the rest are lines and words`);

  // What comes and goes
  const count = (l: Look, n: string) => l.parts.get(n)?.pieces.length ?? 0;
  const changed = ids.filter((n) => count(a, n) !== count(z, n));
  const come = changed.filter((n) => count(z, n) > count(a, n)).map((n) => (count(z, n) > 1 ? `${n} (${count(a, n)} to ${count(z, n)} copies)` : n));
  const go = changed.filter((n) => count(z, n) < count(a, n)).map((n) => (count(a, n) > 1 ? `${n} (${count(a, n)} to ${count(z, n)} copies)` : n));
  if (come.length || go.length) say(62, [come.length && `Appears by the end: ${list(come)}`, go.length && `Gone by the end: ${list(go)}`].filter(Boolean).join(". "));
  const passing = ids.filter((n) => !count(a, n) && !count(z, n));
  if (passing.length) say(50, `There only in between, not at the start and not at the end: ${list(passing)}`);

  const look = (l: Look, n: string) => l.parts.get(n)?.pieces.map((p) => `${p.colour}/${Math.round(p.alpha * 10)}`).join(" ");
  const recoloured = ids.filter((n) => !changed.includes(n) && look(a, n) !== look(z, n));
  if (recoloured.length) say(58, `Changes its colour or opacity: ${list(recoloured)}`);

  // Motion
  const all = looks.length > 1 ? ids.flatMap((n) => motionOf(n, looks, unit, per) ?? []) : [];
  const moving = all.filter((m) => m.line).sort((x, y) => +named.has(y.id) - +named.has(x.id) || y.much - x.much);
  if (looks.length === 1) say(40, `A still picture${when(a.t)}: nothing moves in this beat`);
  else if (!moving.length && !changed.length && !recoloured.length) say(86, "Nothing in the scene moves or changes from the start to the end of this beat");
  else {
    if (moving.length) say(moving.every((m) => m.much < FAINT) ? 84 : 68, moving.slice(0, 4).map((m) => m.line).join("; "));
    if (looks.length > 1 && !changed.length && !passing.length) say(s.deep > 0.5 && sheets.length && !solid.size ? 87 : 38, "No part is added: at the end the picture has the same parts as at the start, and what moved leaves nothing behind");
  }
  const calm = all.filter((m) => !m.line && named.has(m.id)).map((m) => m.id);
  if (calm.length && moving.length) say(48, `Named in the words, and does not move or change: ${list(calm)}`);

  // The pale case
  if (s.pinned) {
    let most = 0, pairs = 0;
    pales.forEach((pale, i) => {
      for (const [n, p] of pale) {
        const live = looks[i].parts.get(n);
        if (!live) continue;
        pairs++;
        const [x, y] = [around(p, "at"), around(live, "at")];
        most = Math.max(most, far(middle(x), middle(y), 2), far(size(x), size(y), 2));
      }
    });
    if (!pales.some((p) => p.size)) say(82, "The pale case of `pin` draws nothing in the scene. It can differ only in the charts and the numbers");
    else if (pairs && most < FAINT) say(82, `The pale case and the live one almost cover each other: they are at most ${share(most)} of the picture apart`);
  }

  // Words in the picture
  const text = (l: Look) => [...new Set(l.words.map((w) => w.s))];
  const end = text(z), lost = text(a).filter((w) => !end.includes(w) && !/^[\d\s.,−-]+$/.test(w));
  const real = end.filter((w) => !/^[\d\s.,−-]+$/.test(w));
  if (real.length || lost.length) say(55, [real.length && `Words in the picture at the end: ${list(real.map((w) => `"${w}"`), 7)}`, lost.length && `no longer there: ${list(lost.map((w) => `"${w}"`), 4)}`].filter(Boolean).join("; "));
  else say(44, "No words stand in the picture");
  return out.sort((x, y) => y[0] - x[0]).slice(0, MOST).map(([weight, line]) => ({ weight, line }));
}
