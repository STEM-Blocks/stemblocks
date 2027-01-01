/**
 * The vector painter: the same scene as plain SVG. It is what a server sends before any script
 * runs, and what a printed page shows. Only what can be seen is written, in an order that was
 * worked out from the picture itself, so parts that pass through each other come out right.
 */
import { overLight, PALE_EDGE } from "./behind.ts";
import type { Camera } from "./camera.ts";
import { arrange } from "./dodge.ts";
import type { Env } from "./expr.ts";
import { cover, flatten, neutral, shade, type Flat } from "./flat.ts";
import { INNER } from "./inner.ts";
import { FAINT, fadeOf, groundOf, inkOf, LEAD, leadsOf, RIM, roundOf, within } from "./loupe.ts";
import { hex, light, type Theme } from "./look.ts";
import { unit } from "./math.ts";
import type { Item, LabelItem } from "./scene.ts";
import { casingOf, esc, partText } from "./text.ts";

export type SvgOptions = { width?: number; theme?: Theme; env: Env; locale?: string; fade?: (n: string) => number; title?: string; background?: string; labels?: boolean };

export function toSvg(items: readonly Item[], cam: Camera, o: SvgOptions): string {
  const W = Number(o.width ?? 800);
  const H = Math.round(W / cam.aspect);
  const theme = o.theme ?? light;
  const defs = new Map<string, string>();
  const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
  const path = (l: [number, number][]) => {
    // Relative steps are shorter to write than absolute places
    let [px, py] = [0, 0];
    return l.map(([x, y], i) => {
      const [a, b] = [Math.round(x * 10), Math.round(y * 10)];
      const s = `${i === 0 ? "M" : i === 1 ? "l" : " "}${n1((a - px) / 10)} ${n1((b - py) / 10)}`;
      [px, py] = [a, b];
      return s;
    }).join("");
  };
  const write = (s: Flat): string => {
    const c = hex(s.c);
    if (s.k === "line") return `<path d="${path(s.p[0])}" fill="none" stroke="${c}" stroke-width="${n1(s.r)}" stroke-linecap="round"${s.dash ? ` stroke-dasharray="${n1(7 * +s.dash)} ${n1(5 * +s.dash)}"` : ""}${op(s.alpha)}/>`;
    if (s.k === "ball") {
      const paper = s.look!.paper ?? 0;
      const id = `b${hex(s.base!).slice(1)}${paper ? `p${Math.round(paper * 100)}` : ""}`;
      if (s.r > 2.5 && !defs.has(id)) {
        const at = (x: number, y: number) => hex(neutral(shade(s.base!, 0, s.look!, unit([0, 1, 2].map((i) => cam.right[i] * x + cam.up[i] * y + cam.dir[i] * Math.sqrt(Math.max(0, 1 - x * x - y * y))) as [number, number, number]), cam.dir, cam.light)));
        defs.set(id, `<radialGradient id="${id}" cx=".37" cy=".3" r=".78"><stop offset="0" stop-color="${at(-0.26, 0.4)}"/><stop offset=".45" stop-color="${at(0.1, 0)}"/><stop offset="1" stop-color="${at(0.55, -0.75)}"/></radialGradient>`);
      }
      return `<circle cx="${n1(s.p[0][0][0])}" cy="${n1(s.p[0][0][1])}" r="${n1(Math.max(s.r, 0.6))}" fill="${s.r > 2.5 ? `url(#${id})` : c}"${s.glass && paper < 1 ? ` stroke="#8a9296" stroke-width="${n1(3 * (1 - paper))}"` : ""}${op(s.glass ? s.alpha * (1.6 - 0.6 * paper) : s.alpha)}/>`;
    }
    return `<path d="${s.p.map((l) => path(l) + "z").join("")}" fill="${c}"${s.p.length > 1 ? ' fill-rule="evenodd"' : ""}${s.alpha > 0.985 && !s.thin ? ` stroke="${c}" stroke-width=".7"` : op(s.alpha)}/>`;
  };
  const draw = (all: Flat[], w: number, h: number, skin: number): string => {
    const { inside, front } = covered(all, w, h, skin);
    const pale = [...inside].map(([alpha, l]) => `<g opacity="${Math.round(alpha * INNER * 100) / 100}">${l.map((s) => write({ ...s, alpha: 1 })).join("")}</g>`).join("");
    return order(all, w, h).map(write).join("") + pale + front.map(write).join("");
  };
  const shapes = draw(flatten(items, cam, W, H, { theme, fade: o.fade, wires: true }), W, H, cam.width * 1e-3);
 const round = items.map((it) => {
    if (it.t !== "loupe") return "";
    const alpha = fadeOf(it, o.fade);
    if (alpha < 0.02) return "";
    const q = roundOf(it, cam);
    const [x, y, r, ink, page] = [q.x * W, q.y * W, q.r * W, hex(inkOf(theme)), groundOf(theme)];
    const side = Math.max(2, Math.round(r * 2));
    const id = `l${side}`;
    defs.set(id, `<clipPath id="${id}"><circle cx="${side / 2}" cy="${side / 2}" r="${side / 2}"/></clipPath>`);
    const ring = (cx: number, cy: number, cr: number, stroke: string, wide: number, fill = "none") => `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(cr)}" fill="${fill}" stroke="${stroke}" stroke-width="${wide}"/>`;
    const [u, v, s] = [q.on.x * W, q.on.y * W, q.on.r * W];
    const lead = q.ahead ? `<path d="${leadsOf(q).map((l) => `M${n1(l[0] * W)} ${n1(l[1] * W)}L${n1(l[2] * W)} ${n1(l[3] * W)}`).join("")}" stroke="${ink}" stroke-width="${LEAD}" opacity="${FAINT}"/>${ring(u, v, s, page, RIM + 2.5)}${ring(u, v, s, ink, RIM)}` : "";
    const inside = draw(flatten(it.items, within(cam), side, side, { theme, fade: o.fade, wires: true }), side, side, within(cam).width * 1e-3);
    return `<g${op(alpha)}>${lead}${ring(x, y, r, "none", 0, page)}<g transform="translate(${n1(x - side / 2)} ${n1(y - side / 2)})" clip-path="url(#${id})">${inside}</g>${ring(x, y, r, ink, RIM)}</g>`;
  }).join("");
  if (o.labels !== false) arrange(items, cam, { env: o.env, w: W, h: H, letter: 8.4, locale: o.locale });
  const words = o.labels === false ? "" : items.filter((i): i is LabelItem => i.t === "label").map((l) => {
    const v = cam.vp;
    const [x, y, z] = l.at;
    const w = v[3] * x + v[7] * y + v[11] * z + v[15] || 1e-9;
    const [px, py] = [(0.5 + (v[0] * x + v[4] * y + v[8] * z + v[12]) / w / 2) * W, (0.5 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / w / 2) * H];
    const [dx, anchor, dy] = SIDES[l.side] ?? SIDES.right;
    const s = l.text.map((q) => partText(q, l.values ?? o.env, o.locale ?? "en")).join("");
    // Over something light a name takes the colour that it has on a light page
    const day = theme.dark && l.tone in light.tones && overLight(items, cam, l, W, H, s.length * 8 * (l.size ?? 1));
    const halo = day ? PALE_EDGE : (o.background ?? groundOf(theme));
    const sw = n1(casingOf(l.size));
    return `<text${l.size ? ` font-size="${n1(15*l.size)}"` : ""} x="${n1(px + dx)}" y="${n1(py + dy)}" text-anchor="${anchor}" fill="${hex((day ? light : theme).tones[l.tone])}" stroke="${esc(halo)}" stroke-width="${sw}" paint-order="stroke" stroke-linejoin="round"${op(l.alpha * (o.fade?.(l.node) ?? 1))}>${esc(s)}</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img"${o.title ? ` aria-label="${esc(o.title)}"` : ""}>${defs.size ? `<defs>${[...defs.values()].join("")}</defs>` : ""}${o.background ? `<rect width="${W}" height="${H}" fill="${esc(o.background)}"/>` : ""}<g stroke-linejoin="round">${shapes}${round}</g>${words ? `<g font-family='B612, "STIX Two Text", system-ui, sans-serif' font-size="15" font-weight="600">${words}</g>` : ""}</svg>`;
}
const SIDES: Record<string, readonly [number, string, number]> = {
  left: [-9, "end", 5],
  right: [9, "start", 5],
  top: [0, "middle", -9],
  bottom: [0, "middle", 20],
  "top-right": [7, "start", -7],
  "top-left": [-7, "end", -7],
  "bottom-right": [7, "start", 18],
  "bottom-left": [-7, "end", 18],
  center: [0, "middle", 5],
};
const op = (a: number) => (a < 0.985 ? ` opacity="${Math.max(0, Math.round(a * 100) / 100)}"` : "");

/**
 * The faces of arrows that a body covers, far ones first and by how opaque they are, and those that nothing
 * covers. The pale ones are painted over the picture. On the arrow itself they change nothing, and the
 * faces that are wholly in front come once more after them.
 */
function covered(all: readonly Flat[], W: number, H: number, skin: number): { inside: Map<number, Flat[]>; front: Flat[] } {
  const inside = new Map<number, Flat[]>();
  const arrows = all.filter((s) => s.shines);
  if (!arrows.length) return { inside, front: [] };
  const cell = Math.max(1, W / 420);
  const [w, h] = [Math.ceil(W / cell), Math.ceil(H / cell)];
  const near = new Float64Array(w * h);
  const first = new Float64Array(w * h);
  for (const s of all) if (s.k !== "line" && !s.glass && s.alpha > 0.5) cover(s, w, h, cell, (i, iw) => {
    if (!s.shines && iw > near[i]) near[i] = iw;
    if (iw > first[i]) first[i] = iw;
  });
  const hit = new Set<string>();
  const front: Flat[] = [];
  for (const s of arrows) {
    let [under, ahead] = [false, true];
    cover(s, w, h, cell, (i, iw) => {
      if (iw + iw * iw * skin < near[i]) under = true;
      if (iw < first[i] * (1 - 1e-5)) ahead = false;
    });
    if (under) hit.add(s.node);
    if (ahead) front.push(s);
  }
  for (const s of arrows) if (hit.has(s.node)) inside.set(s.alpha, [...(inside.get(s.alpha) ?? []), s]);
  for (const l of inside.values()) l.sort((a, b) => b.z - a.z);
  return { inside, front: hit.size ? front.filter((s) => s.alpha > 0.985).sort((a, b) => b.z - a.z) : [] };
}
/**
 * Drops what is hidden and sorts the rest. A coarse picture tells, for each cell, who is in
 * front of whom; those pairs are the order in which things must be drawn.
 */
export function order(all: Flat[], W: number, H: number): Flat[] {
  const cell = Math.max(1, W / 420);
  const [w, h] = [Math.ceil(W / cell), Math.ceil(H / cell)];
  const near = new Float64Array(w * h);
  const who = new Int32Array(w * h).fill(-1);
  const full = (s: Flat) => s.k !== "line" && !s.glass && s.alpha > 0.5;
  all.forEach((s, k) => {
    if (!full(s)) return;
    cover(s, w, h, cell, (i, iw) => {
      if (iw < near[i] || (iw === near[i] && (s.alpha < 0.985 || who[i] < 0 || all[who[i]].alpha >= 0.985))) return;
      near[i] = iw;
      who[i] = k;
    });
  });
  // Keep the nearest faint face in front of the body. Preserve the body's
  // depth for ordering lines and for the dependency graph below.
  const faint = (s: Flat) => s.k !== "line" && !s.glass && !s.pale && s.alpha <= 0.5;
  const seen = new Uint8Array(all.length);
  if (all.some(faint)) {
    const depth = near.slice();
    const top = new Int32Array(w * h).fill(-1);
    all.forEach((s, k) => {
      if (!faint(s)) return;
      cover(s, w, h, cell, (i, iw) => {
        if (iw <= depth[i] * (1 + 1e-9)) return;
        depth[i] = iw;
        top[i] = k;
      });
    });
    for (const k of top) if (k >= 0) seen[k] = 1;
  }
  for (const k of who) if (k >= 0) seen[k] = 1;
  all.forEach((s, k) => {
    if (seen[k]) return;
    let [cells, any] = [0, false];
    cover(s, w, h, cell, (i, iw) => {
      cells++;
      // Anything a hair behind the front still counts: it may be the front's own neighbour
      if (!faint(s) && (full(s) ? iw !== near[i] && iw >= near[i] * (1 - 1e-5) : iw >= near[i])) any = true;
    });
    if (any || (cells === 0 && !full(s))) seen[k] = 1;
  });
  // before[k]: how many must be drawn before k. after[k]: who waits for k
  const after = all.map(() => new Set<number>());
  const before = new Int32Array(all.length);
  const rule = (a: number, b: number) => {
    if (a === b || after[a].has(b) || after[b].has(a)) return;
    after[a].add(b);
    before[b]++;
  };
  all.forEach((s, k) => {
    if (!seen[k]) return;
    cover(s, w, h, cell, (i, iw) => {
      const f = who[i];
      if (f < 0 || f === k) return;
      if (!full(s) && iw > near[i]) rule(f, k);
      else rule(k, f);
    });
  });
  // Farthest first among those that are free
  const heap: number[] = [];
  const push = (k: number) => {
    let [lo, hi] = [0, heap.length];
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (all[heap[m]].z < all[k].z) lo = m + 1;
      else hi = m;
    }
    heap.splice(lo, 0, k);
  };
  const left = new Set<number>();
  all.forEach((_, k) => {
    if (!seen[k]) return;
    left.add(k);
    if (!before[k]) push(k);
  });
  const out: Flat[] = [];
  while (left.size) {
    let k = heap.pop();
    if (k === undefined) {
      // Three parts that overlap in a ring: start with the farthest
      k = [...left].reduce((a, b) => (all[b].z > all[a].z ? b : a));
      before[k] = 0;
    }
    if (!left.delete(k)) continue;
    out.push(all[k]);
    for (const b of after[k]) if (--before[b] === 0 && left.has(b)) push(b);
  }
  return out;
}
