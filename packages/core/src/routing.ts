/**
 * Shared routing and layout helpers for circuits, logic, and signal flows.
 * Kept separate from `circuit.ts` and `signal.ts` so layout, arrangement, and the core scene
 * do not pull the full circuit/signal drawing vocabularies into bundles that do not use them.
 */
import { clamp, dot, len, sub, unit, type V3 } from "./math.ts";
import type { SceneNode, StemDoc } from "./types.ts";

type P2 = [number, number];
type Raw = { type?: unknown; dir?: unknown; kind?: unknown; top?: unknown; inputs?: unknown; size?: unknown };

// ------------------------------------------------------------------ circuit parts & routing

export const PARTS = new Set(["wire", "resistor", "capacitor", "inductor", "source", "switch", "lamp", "ground"]);

/** The way through points with right angles: along x first, then y, then z. */
export function route(points: readonly V3[]): V3[] {
  const out: V3[] = [];
  const add = (q: V3) => {
    const [a, b] = [out.at(-2), out.at(-1)];
    if (b && len(sub(q, b)) < 1e-9) return;
    // A point on a straight piece is not a corner
    if (a && b && dot(unit(sub(b, a)), unit(sub(q, b))) > 1 - 1e-9) out.pop();
    out.push(q);
  };
  points.forEach((q, k) => {
    if (k) for (const i of [0, 1]) {
      const b = out.at(-1)!;
      add(b.map((v, j) => (j <= i ? q[j] : v)) as V3);
    }
    add(q);
  });
  return out;
}

/**
 * Places for parts with two ends, as the wires between them say. The first source stands on the left.
 * From its plus end the circuit runs along the top, and what leads back to its minus end stands between
 * top and bottom. One plain loop goes round a rectangle. `loose` are parts that no wire reaches.
 */
export function circuitPlaces(parts: Record<string, SceneNode>, links: readonly { from: string; to: string }[], size?: readonly number[]): { spots: Record<string, { from: V3; to: V3 }>; loose: string[] } {
  const net = new Map<string, string>();
  const find = (q: string): string => (net.has(q) ? find(net.get(q)!) : q);
  const touched = new Set(links.flatMap((l) => [l.from, l.to]));
  for (const l of links) if (find(l.from) !== find(l.to)) net.set(find(l.from), find(l.to));
  const ids = Object.keys(parts);
  const loose = ids.filter((id) => !touched.has(`${id}.from`) && !touched.has(`${id}.to`));
  const ends = (id: string): [string, string] => [find(`${id}.from`), find(`${id}.to`)];
  const left = new Set(ids.filter((id) => parts[id].type !== "ground" && !loose.includes(id)));
  const ring = ringOf([...left], parts, ends);
  if (ring) {
    const [first, ...rest] = ring;
    const top = Math.ceil((rest.length - 1) / 2);
    const [w, h] = size ?? [Math.max(1, top) * 1.6 + 0.8, clamp(top + 1, 1.9, 2.6)];
    const long = Math.min((w / Math.max(1, top)) * 0.62, h * 0.55);
    const spots: Record<string, { from: V3; to: V3 }> = {};
    const put = ([id, turned]: Ringed, x: number, y: number, dx: number, dy: number) => {
      const s = (turned ? -1 : 1) * long / 2;
      spots[id] = { from: [x - dx * s, y - dy * s, 0], to: [x + dx * s, y + dy * s, 0] };
    };
    put(first, -w / 2, 0, 0, 1);
    // Clockwise: the top, the right side, and back along the bottom
    rest.slice(0, top).forEach((q, k) => put(q, w * ((k + 0.5) / top - 0.5), h / 2, 1, 0));
    if (rest.length) put(rest[top], w / 2, 0, 0, -1);
    const low = rest.slice(top + 1);
    low.forEach((q, k) => put(q, w * (0.5 - (k + 0.5) / low.length), -h / 2, -1, 0));
    earth(spots, () => [-w / 2, (low.length ? -h : -long) / 2 - long * 0.35], long);
    return { spots, loose };
  }
  /** Earth hangs below the net that it belongs to */
  function earth(spots: Record<string, { from: V3; to: V3 }>, at: (net: string) => [number, number], long: number) {
    for (const id of ids) if (parts[id].type === "ground" && !loose.includes(id)) {
      const [x, y] = at(ends(id)[0]);
      spots[id] = { from: [x, y, 0], to: [x, y - long * 0.12, 0] };
    }
  }
  // In units of the length of one part
  const [step, beside, lift] = [1.7, 1.35, 0.95];
  type Part = { id: string; x: number; y?: number; up: boolean };
  const lay: Part[] = [];
  const where = new Map<string, { x: number; low: boolean }>();
  let edge = 0;
  while (left.size) {
    const head = [...left].find((id) => parts[id].type === "source") ?? [...left][0];
    left.delete(head);
    const [minus, plus] = ends(head);
    lay.push({ id: head, x: edge, up: true });
    where.set(minus, { x: edge, low: true });
    // The other nets in the order in which the current meets them
    const nets = [plus];
    for (let k = 0; k < nets.length; k++) for (const id of left) {
      const [a, b] = ends(id);
      const next = a === nets[k] ? b : b === nets[k] ? a : undefined;
      if (next !== undefined && next !== minus && !nets.includes(next)) nets.push(next);
    }
    /** Where each net starts and ends along the top, and how many parts lie above each stretch */
    const span: [number, number][] = [];
    const high: number[] = [];
    nets.forEach((n, k) => {
      const x = k ? span[k - 1][1] + step : edge;
      const down = [...left].filter((id) => ends(id).includes(n) && ends(id).includes(minus));
      down.forEach((id, i) => {
        left.delete(id);
        lay.push({ id, x: x + (k ? i : i + 1) * beside, up: ends(id)[0] === minus });
      });
      span.push([x, x + Math.max(0, down.length - (k ? 1 : 0)) * beside]);
      where.set(n, { x, low: false });
    });
    const across = [...left].map((id) => ({ id, at: ends(id).map((n) => nets.indexOf(n)) as [number, number] })).filter((q) => q.at[0] >= 0 && q.at[1] >= 0)
      .sort((a, b) => Math.abs(a.at[0] - a.at[1]) - Math.abs(b.at[0] - b.at[1]));
    for (const { id, at } of across) {
      left.delete(id);
      const [a, b] = [Math.min(...at), Math.max(...at)];
      const gaps = Array.from({ length: Math.max(1, b - a) }, (_, i) => a + i);
      const y = Math.max(0, ...gaps.map((g) => high[g] ?? 0));
      for (const g of gaps) high[g] = y + 1;
      lay.push({ id, x: a === b ? span[a][1] + 0.5 : (span[a][1] + span[b][0]) / 2, y, up: at[0] <= at[1] });
    }
    edge = Math.max(edge, ...span.map((q) => q[1])) + step;
  }
  const wide = edge - step || 1;
  const [w, h] = size ?? [wide, clamp(wide / 2.2, 1.6, 3)];
  const k = w / wide;
  const long = Math.min(k, h * 0.66);
  const spots: Record<string, { from: V3; to: V3 }> = {};
  for (const { id, x, y, up } of lay) {
    const [cx, s] = [(x - wide / 2) * k, (up ? 1 : -1) * long / 2];
    const cy = y === undefined ? 0 : h / 2 + y * lift * long;
    spots[id] = y === undefined ? { from: [cx, -s, 0], to: [cx, s, 0] } : { from: [cx - s, cy, 0], to: [cx + s, cy, 0] };
  }
  earth(spots, (net) => {
    const q = where.get(net) ?? { x: 0, low: true };
    return [(q.x - wide / 2) * k - (q.low ? 0 : long * 0.6), -h / 2 - long * 0.2];
  }, long);
  return { spots, loose };
}
/** A part of a loop, and whether the way round enters it at `to`. */
type Ringed = [id: string, turned: boolean];
/** The parts in the order of one plain loop from the first source on, or nothing when the circuit has branches. */
function ringOf(ids: readonly string[], parts: Record<string, SceneNode>, ends: (id: string) => [string, string]): Ringed[] | undefined {
  const at = new Map<string, string[]>();
  for (const id of ids) for (const n of ends(id)) at.set(n, [...(at.get(n) ?? []), id]);
  if (ids.length < 2 || [...at.values()].some((q) => q.length !== 2 || q[0] === q[1])) return undefined;
  const first = ids.find((id) => parts[id].type === "source") ?? ids[0];
  const out: Ringed[] = [[first, false]];
  for (let net = ends(first)[1]; ; ) {
    const id = at.get(net)!.find((q) => q !== out.at(-1)![0])!;
    if (id === first) return out.length === ids.length ? out : undefined;
    const [a, b] = ends(id);
    out.push([id, b === net]);
    net = b === net ? a : b;
  }
}

// ------------------------------------------------------------------ signal parts & flow layout

/** Parts between two ends, like a resistor */
export const TWO = new Set(["diode", "led", "ammeter", "voltmeter"]);
/** Parts with a place and ports. Half of the body and the default size are for the layout and for the wires. */
export const HALF: Record<string, P2> = Object.assign(Object.create(null), {
  transistor: [0.36, 0.38], opamp: [0.4, 0.44], transformer: [0.36, 0.42], gate: [0.42, 0.34],
  transfer: [0.66, 0.42], sum: [0.2, 0.2], takeoff: [0, 0], terminal: [0.05, 0.05],
} satisfies Record<string, P2>);
export const CHIPS: ReadonlySet<string> = new Set(Object.keys(HALF));
/** Lines that find their own way */
export const LINKS: ReadonlySet<string> = new Set(["wire", "signal"]);
/** The size of a part that does not say it */
export const SIZE = 1.5;

const TURN: Record<string, readonly [P2, P2]> = { right: [[1, 0], [0, 1]], left: [[-1, 0], [0, 1]], up: [[0, 1], [-1, 0]], down: [[0, -1], [1, 0]] };
/** Its own two axes. A part that looks to the left is mirrored, so what was on top stays there. */
export const axes = (raw: Raw) => TURN[raw.dir as string] ?? TURN.right;
export const spun = (raw: Raw, [a, b]: P2): P2 => {
  const [x, y] = axes(raw);
  return [x[0] * a + y[0] * b, x[1] * a + y[1] * b];
};
export const inputsOf = (raw: Raw) => (raw.kind === "not" || raw.kind === "buffer" ? 1 : clamp(Math.round(Number(raw.inputs ?? 2)) || 2, 2, 4));
export const inputAt = (k: number, n: number) => (n === 1 ? 0 : 0.18 * (n > 2 ? 1.25 : 1) * (1 - (2 * k) / (n - 1)));
/** The names of the ports of a part, each with its place for a size of 1 and the way out of the part. */
export function portsOf(type: string, raw: Raw): Record<string, [P2, P2]> {
  const [l, r, u, d]: P2[] = [[-1, 0], [1, 0], [0, 1], [0, -1]];
  switch (type) {
    case "transistor": {
      const kind = (raw.kind as string) ?? "npn";
      const [gate, high, low] = kind.endsWith("mos") ? ["gate", "drain", "source"] : ["base", "collector", "emitter"];
      // Current runs downwards in all four, so the two p kinds stand on their head
      const p = kind[0] === "p";
      return { [gate]: [[-0.5, 0], l], [high]: [[0.2, p ? -0.5 : 0.5], p ? d : u], [low]: [[0.2, p ? 0.5 : -0.5], p ? u : d] };
    }
    case "opamp": {
      const y = raw.top === "plus" ? -0.22 : 0.22;
      return { minus: [[-0.5, y], l], plus: [[-0.5, -y], l], out: [[0.5, 0], r] };
    }
    case "transformer": return { p1: [[-0.5, 0.4], l], p2: [[-0.5, -0.4], l], s1: [[0.5, 0.4], r], s2: [[0.5, -0.4], r] };
    case "gate": {
      const n = inputsOf(raw);
      return { ...Object.fromEntries(Array.from({ length: n }, (_, k) => ["abcd"[k], [[-0.48, inputAt(k, n)], l]])), out: [[0.52, 0], r] } as Record<string, [P2, P2]>;
    }
    case "transfer": case "sum": case "takeoff": case "terminal": {
      const [a, b] = HALF[type];
      return { in: [[-a, 0], l], out: [[a, 0], r], top: [[0, b], u], bottom: [[0, -b], d] };
    }
  }
  return {};
}
export function chipPort(type: string, raw: Raw, size: number, port: string): { at: V3; out: V3 } | null {
  const all = portsOf(type, raw);
  if (!Object.hasOwn(all, port)) return null;
  const [at, out] = all[port];
  return { at: [...spun(raw, [at[0] * size, at[1] * size]), 0], out: [...spun(raw, out), 0] };
}
/** Half of the width and height that the body of a part takes up. */
export function chipHalf(type: string, raw: Raw, size: number): P2 {
  const [a, b] = HALF[type];
  return raw.dir === "up" || raw.dir === "down" ? [b * size, a * size] : [a * size, b * size];
}

export type Spot = { at: V3; dir?: string; side?: string };
/** Parts of any kind that have been measured: half of the width and height, the height of a port, and the size that the gaps go by. */
export type Real = { half: (id: string) => P2; port: (id: string, name: string) => number; unit: number };
/**
 * Places parts by what they are connected to. The signal runs from left to right. What only leads back
 * goes below the main line, or above it when it ends in a port on top, and looks to the left.
 */
export function flowPlaces(parts: Record<string, Raw>, links: readonly { from: string; to: string }[], size?: readonly number[], real?: Real): Record<string, Spot> {
  const ids = Object.keys(parts);
  const cut = (s: string): [string, string] => [s.split(".")[0], s.split(".")[1] ?? ""];
  const all = links.map((l) => ({ a: cut(l.from), b: cut(l.to), back: false })).filter((l) => l.a[0] in parts && l.b[0] in parts && l.a[0] !== l.b[0]);
  const outs = (id: string) => all.filter((l) => l.a[0] === id);
  const ins = (id: string) => all.filter((l) => l.b[0] === id);
  const S = (id: string) => real?.unit ?? (Number(parts[id].size ?? SIZE) || SIZE);
  const half = (id: string, dir?: string) => real?.half(id) ?? chipHalf(String(parts[id].type), { ...parts[id], dir: parts[id].dir ?? dir }, S(id));

  // An edge that meets a part which is still open closes a loop
  const mark = new Map<string, number>();
  const visit = (id: string) => {
    mark.set(id, 1);
    for (const l of outs(id)) {
      const m = mark.get(l.b[0]);
      if (m === 1) l.back = true;
      else if (!m) visit(l.b[0]);
    }
    mark.set(id, 2);
  };
  [...ids.filter((id) => !ins(id).length), ...ids].forEach((id) => mark.has(id) || visit(id));

  // Feedback parts branch off and lead nowhere but back
  const returns = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const id of ids) {
      const next = outs(id);
      if (returns.has(id) || !next.length || !next.every((l) => l.back || returns.has(l.b[0]))) continue;
      if (!ins(id).some((l) => returns.has(l.a[0]) || outs(l.a[0]).some((q) => q.b[0] !== id && !q.back && !returns.has(q.b[0])))) continue;
      returns.add(id);
      grew = true;
    }
  }
  // An input that ends in the top or the bottom of a part stands right there
  const hung = new Map<string, { on: string; up: number }>();
  for (const id of ids) {
    const [l, more] = outs(id);
    if (l && !more && !ins(id).length && /^(top|bottom)$/.test(l.b[1])) hung.set(id, { on: l.b[0], up: l.b[1] === "top" ? 1 : -1 });
  }

  const main = ids.filter((id) => !returns.has(id) && !hung.has(id));
  const col = new Map(main.map((id) => [id, 0]));
  for (let k = 0; k < main.length; k++) for (const l of all) if (!l.back && col.has(l.a[0]) && col.has(l.b[0])) col.set(l.b[0], Math.max(col.get(l.b[0])!, col.get(l.a[0])! + 1));
  const last = Math.max(0, ...col.values());
  for (const id of main) if (parts[id].type === "terminal" && ins(id).length && !outs(id).length) col.set(id, last);

  const mean = ids.reduce((s, id) => s + S(id), 0) / (ids.length || 1);
  const x = new Map<string, number>();
  const y = new Map<string, number>(main.map((id) => [id, 0]));
  const rows = Array.from({ length: last + 1 }, (_, c) => main.filter((id) => col.get(id) === c));
  let edge = 0;
  rows.forEach((row, c) => {
    const w = Math.max(0, ...row.map((id) => half(id)[0]));
    const dots = row.every((id) => parts[id].type === "takeoff");
    if (c) edge += mean * (dots ? 0.5 : row.length + rows[c - 1].length > 2 ? 0.9 : 0.7);
    row.forEach((id) => x.set(id, edge + w));
    edge += 2 * w;
  });
  // Each part moves to the height of what it is connected to, and pushes its neighbours aside
  const port = (e: [string, string]) => real?.port(...e) ?? chipPort(String(parts[e[0]].type), parts[e[0]], S(e[0]), e[1])?.at[1] ?? 0;
  const settle = (row: string[], links: (id: string) => typeof all, start: boolean) => {
    const want = new Map(row.map((id, k) => {
      const near = links(id).filter((l) => !l.back && y.has(l.a[0]) && y.has(l.b[0]));
      const v = near.map((l) => (l.b[0] === id ? y.get(l.a[0])! + port(l.a) - port(l.b) : y.get(l.b[0])! + port(l.b) - port(l.a)));
      return [id, v.length ? middle(v) : start ? -k * mean : y.get(id)!];
    }));
    const order = row.map((id, k) => ({ id, k, w: want.get(id)! })).sort((a, b) => (row === rows[0] ? 0 : b.w - a.w) || a.k - b.k);
    const room = (a: string, b: string) => half(a)[1] + half(b)[1] + mean * (parts[a].type === "terminal" && parts[b].type === "terminal" ? 0.4 : 0.28);
    // Groups that touch share the shift
    const packs: { ids: string[]; at: number[]; w: number }[] = [];
    for (const o of order) {
      let pack = { ids: [o.id], at: [0], w: o.w };
      for (let up = packs.at(-1); up; up = packs.at(-1)) {
        const gap = room(up.ids.at(-1)!, pack.ids[0]);
        const low = up.w + up.at.at(-1)!;
        if (low - gap >= pack.w + pack.at[0] - 1e-9) break;
        packs.pop();
        const ids = [...up.ids, ...pack.ids];
        const at = [...up.at, ...pack.at.map((v) => v + up.at.at(-1)! - gap - pack.at[0])];
        pack = { ids, at, w: middle(ids.map((id, k) => want.get(id)! - at[k])) };
      }
      packs.push(pack);
    }
    for (const p of packs) p.ids.forEach((id, k) => y.set(id, p.w + p.at[k]));
  };
  if (rows.some((r) => r.length > 1)) {
    rows[0].forEach((id, k) => y.set(id, -k * mean * 0.8));
    rows.slice(1).forEach((r) => settle(r, ins, true));
    for (let k = 0; k < 4; k++) {
      [...rows].reverse().forEach((r) => settle(r, outs, false));
      rows.forEach((r) => settle(r, ins, false));
    }
  }

  const spots: Record<string, Spot> = {};
  for (const id of main) spots[id] = { at: [x.get(id)!, y.get(id)!, 0], ...(parts[id].type === "terminal" && { side: ins(id).length ? (outs(id).length ? "top" : "right") : "left" }) };
  for (const [id, h] of hung) {
    const on = spots[h.on];
    if (!on) continue;
    spots[id] = { at: [on.at[0], on.at[1] + h.up * (half(h.on)[1] + mean * 0.55), 0], dir: h.up > 0 ? "down" : "up", side: h.up > 0 ? "top" : "bottom" };
  }

  // Chains of feedback, the shortest next to the main line
  const seen = new Set<string>();
  const chains = [...returns].flatMap((id) => {
    if (seen.has(id) || ins(id).some((l) => returns.has(l.a[0]))) return [];
    const chain: string[] = [];
    for (let q: string | undefined = id; q && !seen.has(q); q = outs(q).find((l) => returns.has(l.b[0]))?.b[0]) {
      seen.add(q);
      chain.push(q);
    }
    const from = ins(id).map((l) => x.get(l.a[0])).find((v) => v !== undefined) ?? edge;
    const end = outs(chain.at(-1)!).find((l) => x.has(l.b[0]));
    return [{ chain, from, to: end ? x.get(end.b[0])! : 0, up: end?.b[1] === "top" }];
  }).sort((a, b) => a.from - a.to - (b.from - b.to));
  const free = [main, main].map((m, i) => (m.length ? (i ? Math.max(...m.map((id) => y.get(id)! + half(id)[1])) : Math.min(...m.map((id) => y.get(id)! - half(id)[1]))) : 0));
  for (const [id, h] of hung) if (spots[id]) free[+(h.up > 0)] = h.up > 0 ? Math.max(free[1], spots[id].at[1]) : Math.min(free[0], spots[id].at[1]);
  for (const c of chains) {
    const tall = Math.max(...c.chain.map((id) => half(id, "left")[1]));
    const s = c.up ? 1 : -1;
    const at = free[+c.up] + s * (tall + mean * 0.35);
    c.chain.forEach((id, k) => (spots[id] = { at: [c.from + ((c.to - c.from) * (k + 1)) / (c.chain.length + 1), at, 0], dir: "left" }));
    free[+c.up] = at + s * tall;
  }
  for (const id of ids) spots[id] ??= { at: [0, 0, 0] };

  const box = [0, 1].map((i) => [Math.min(...ids.map((id) => spots[id].at[i])), Math.max(...ids.map((id) => spots[id].at[i]))]);
  for (const id of ids) spots[id].at = spots[id].at.map((v, i) => {
    if (i > 1) return 0;
    const [lo, hi] = box[i];
    return (v - (lo + hi) / 2) * (size && hi > lo && Number(size[i]) > 0 ? Number(size[i]) / (hi - lo) : 1);
  }) as V3;
  return spots;
}

/** The places that a flow of gates and blocks gives, which follow from the document alone. */
export function flowOf(doc: StemDoc, group: string | undefined): Record<string, Partial<SceneNode>> {
  const own = Object.entries(doc.nodes).filter(([, n]) => n.in === group);
  const size = group === undefined ? undefined : doc.nodes[group].size;
  const spots = flowPlaces(
    Object.fromEntries(own.filter(([, n]) => CHIPS.has(n.type) && n.at === undefined)),
    own.filter(([, n]) => LINKS.has(n.type) && typeof n.from === "string" && typeof n.to === "string").map(([, n]) => ({ from: String(n.from), to: String(n.to) })),
    Array.isArray(size) ? size.map(Number) : undefined,
  );
  // What the author says goes first
  return Object.fromEntries(Object.entries(spots).map(([id, s]) => [id, Object.fromEntries(Object.entries(s).filter(([k]) => doc.nodes[id][k] === undefined)) as Partial<SceneNode>]));
}

/** The one that is closest to the mean, so that at least one wire runs straight. */
const middle = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return v.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) - 1e-9 ? b : a));
};
