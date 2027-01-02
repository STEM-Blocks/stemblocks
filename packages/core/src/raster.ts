/**
 * The pixel painter: a picture without a browser or a GPU. An agent that writes a block can
 * look at it. Parts can carry numbers, so what is seen can be matched to node ids.
 */
import type { Camera } from "./camera.ts";
import { project } from "./camera.ts";
import { cover, flatten, neutral, shade, SUN, turned, type Flat } from "./flat.ts";
import { INNER } from "./inner.ts";
import { groundOf, pixelLoupes } from "./loupe.ts";
import { rgb, type Theme } from "./look.ts";
import { cross, unit, type V3 } from "./math.ts";
import type { Item } from "./scene.ts";

export type Mark = { n: number; node: string; at: V3 };

/** 1/w plane for a projected 2D polygon on the floor. */
function shadowPlane(p: V3[]): number[] {
  let best = 0;
  let out = [0, 0, 1 / p[0][2]];
  const a = p[0];
  for (let i = 1; i + 1 < p.length; i++) {
    const [b, c] = [p[i], p[i + 1]];
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) <= best) continue;
    best = Math.abs(det);
    const [u, v] = [1 / b[2] - 1 / a[2], 1 / c[2] - 1 / a[2]];
    const x = (u * (c[1] - a[1]) - v * (b[1] - a[1])) / det;
    const y = (v * (b[0] - a[0]) - u * (c[0] - a[0])) / det;
    out = [x, y, 1 / a[2] - x * a[0] - y * a[1]];
  }
  return out;
}

export function toPixels(items: readonly Item[], cam: Camera, o: { width: number; theme: Theme; background: string; fade?: (n: string) => number; marks?: Mark[]; /** How many times as thick lines are, 1 by default */ stroke?: number; /** Height of the floor that catches shadows in 3D */ ground?: number }): { width: number; height: number; data: Uint8Array } {
  const SS = 2;
  const [W, H] = [o.width, Math.round(o.width / cam.aspect)];
  const [w, h] = [W * SS, H * SS];
  const flat = flatten(items, cam, w, h, { theme: o.theme, fade: o.fade });
  const near = new Float64Array(w * h);
  const c = new Float32Array(w * h * 3);
  const bg = rgb(o.background);
  if (bg[0] === bg[1] && bg[1] === bg[2]) c.fill(bg[0]);
  else for (let i = 0; i < c.length; i++) c[i] = bg[i % 3];
  const put = (i: number, k: readonly number[], a: number) => {
    for (let q = 0; q < 3; q++) c[i * 3 + q] += (k[q] - c[i * 3 + q]) * a;
  };
  const hidden = flat.filter((s) => s.behind);
  const solid = flat.filter((s) => !s.glass && s.alpha >= 0.985 && !s.behind);
  const rest = flat.filter((s) => (s.glass || s.alpha < 0.985) && !s.behind).sort((a, b) => b.z - a.z);
  const sheet = (s: Flat) => !s.pale && !s.glass && s.k !== "line";
  // What covers an arrow comes first, then the arrows inside, once in each pixel, and then those in front
  const arrows = flat.filter((s) => s.shines);
  const bodies = arrows.length ? solid.filter((s) => !s.shines) : solid;
  const inside = () => {
    const nearest = new Float64Array(w * h);
    const who = new Int32Array(w * h).fill(-1);
    // Not what only touches the skin of a body
    const skin = cam.width * 1e-3;
    arrows.forEach((s, k) => cover(s, w, h, 1, (i, iw) => {
      if (iw + iw * iw * skin >= near[i] || iw <= nearest[i]) return;
      nearest[i] = iw;
      who[i] = k;
    }));
    for (let i = 0; i < who.length; i++) if (who[i] >= 0) put(i, arrows[who[i]].c, arrows[who[i]].alpha * INNER);
  };
  let resolving = false;
  const paint = (s: Flat) => {
    const last = s.alpha >= 0.985 && !s.glass;
    const t = s.k === "line" ? { ...s, r: Math.max(s.r * (o.stroke ?? 1), 1) * SS } : s;
    cover(t, w, h, 1, (i, iw, x, y) => {
      if (resolving) {
        if (near[i] !== -iw) return;
        near[i] = iw;
      } else if (s.behind ? iw * (1 - 3e-3) >= near[i] : iw <= near[i] * (1 + 1e-9)) return;
      let [col, a] = [s.c, s.alpha];
      if (s.k === "ball" && s.r > 3) {
        const [nx, ny] = [(x - s.p[0][0][0]) / s.r, (s.p[0][0][1] - y) / s.r];
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        col = neutral(shade(s.base!, 0, s.look!, unit([0, 1, 2].map((q) => cam.right[q] * nx + cam.up[q] * ny + cam.dir[q] * nz) as V3), cam.dir, cam.light));
        // Glass is seen at its rim
        if (s.glass) {
          const rim = (1 - nz) * (1 - (s.look!.paper ?? 0));
          [col, a] = [col.map((v) => v * (1 - 0.65 * rim)) as typeof col, rim ? Math.min(0.75, a + 0.7 * rim * (1 - nz)) : a];
        }
      }
      if (last) near[i] = iw;
      put(i, col, a);
    });
  };
  bodies.forEach(paint);
  if (o.ground !== undefined && cam.dir[1] > 0.02) {
    const sun = turned(SUN, cam.light);
    if (sun[1] > 0.08) {
      const ground = o.ground;
      const [sx, sz] = [sun[0] / sun[1], sun[2] / sun[1]];
      const u1 = unit([sun[2], 0, -sun[0]]);
      const u2 = unit(cross(sun, u1));
      const mask = new Uint8Array(w * h);
      const drop = (x: number, y: number, z: number): V3 => {
        const dy = Math.max(0, y - ground);
        const q = project(cam, x - dy * sx, ground, z - dy * sz);
        return [q[0] * w, q[1] * h, q[2]];
      };
      const stamp = (pts: V3[]) => {
        if (pts.some((q) => !(q[2] > 0))) return;
        const iw = shadowPlane(pts);
        const poly: Flat = { k: "face", node: "", p: [pts.map((q) => [q[0], q[1]])], iw, z: 0, c: [0, 0, 0], alpha: 1, r: 0 };
        cover(poly, w, h, 1, (i, d) => {
          if (d >= near[i] * (1 - 2e-3)) mask[i] = 1;
        });
      };
      for (const it of items) {
        if (it.t !== "mesh" || it.arrow || it.mark || it.noShadow || it.glass || it.pale || !it.geo.solid || it.n <= 0) continue;
        const fade = o.fade?.(it.node) ?? 1;
        const { geo: g } = it;
        for (let k = 0; k < it.n; k++) {
          if (it.c[k * 4 + 3] * fade <= 0.5) continue;
          const m = it.m.subarray(k * 16, k * 16 + 16);
          if (g.round === "sphere") {
            const r = Math.hypot(m[0], m[1], m[2]) / 2;
            const [cx, cy, cz] = [m[12], m[13], m[14]];
            if (cy + r < ground - 1e-4) continue;
            const ring: V3[] = [];
            for (let q = 0; q < 16; q++) {
              const a = (q / 16) * Math.PI * 2;
              const [ca, sa] = [Math.cos(a) * r, Math.sin(a) * r];
              ring.push(drop(cx + u1[0] * ca + u2[0] * sa, cy + u1[1] * ca + u2[1] * sa, cz + u1[2] * ca + u2[2] * sa));
            }
            stamp(ring);
            continue;
          }
          for (const face of g.faces) {
            const ring = face[0];
            if (ring.length < 3) continue;
            const pts: V3[] = [];
            let above = false;
            for (const vi of ring) {
              const [x, y, z] = [g.c[vi * 3], g.c[vi * 3 + 1], g.c[vi * 3 + 2]];
              const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
              const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
              const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
              if (wy >= ground - 1e-4) above = true;
              pts.push(drop(wx, wy, wz));
            }
            if (above) stamp(pts);
          }
        }
      }
      const inkS: readonly number[] = o.theme.dark ? [0, 0, 0] : [0.05, 0.05, 0.06];
      const strength = o.theme.dark ? 0.36 : 0.18;
      for (let py = 0; py < h; py++) {
        const ny = Math.abs((py + 0.5) / h * 2 - 1);
        for (let px = 0; px < w; px++) {
          const i = py * w + px;
          if (!mask[i]) continue;
          const edge = 1 - Math.max(Math.abs((px + 0.5) / w * 2 - 1), ny);
          const e = edge <= 0 ? 0 : edge >= 0.16 ? 1 : (edge / 0.16) ** 2 * (3 - (2 * edge) / 0.16);
          if (e > 0) put(i, inkS, strength * e);
        }
      }
    }
  }
  if (arrows.length) {
    inside();
    for (const s of solid) if (s.shines) paint(s);
  }
  // As in WebGL, blend only the nearest body, then the nearest pale sheet.
  // A negative reciprocal depth is a pending sample. The first match consumes
  // it, without a second full-size image or a second blend at a shared face.
  resolving = true;
  for (let pass = 0; pass < 2; pass++) {
    for (const s of rest) if (sheet(s) && +(s.alpha <= 0.5) === pass) {
      cover(s, w, h, 1, (i, iw) => {
        if (iw > Math.abs(near[i]) * (1 + 1e-9)) near[i] = -iw;
      });
    }
    for (const s of rest) if (sheet(s) && +(s.alpha <= 0.5) === pass) paint(s);
  }
  resolving = false;
  for (const s of rest) if (!sheet(s)) paint(s);
  hidden.forEach(paint);
  const data = new Uint8Array(W * H * 4);
  const out = (v: number) => Math.round(Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) * 255);
  // Adjacent pixels often share a flat colour. Compare the exact linear sum
  // before applying the expensive sRGB transfer, with no quantisation.
  const previous = [NaN, NaN, NaN];
  const bytes = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      for (let q = 0; q < 3; q++) {
        const i = (y * w + x) * 6 + q;
        const j = i + w * 3;
        const s = c[i] + c[i + 3] + c[j] + c[j + 3];
        if (s !== previous[q]) {
          previous[q] = s;
          bytes[q] = out(s / 4);
        }
        data[(y * W + x) * 4 + q] = bytes[q];
      }
      data[(y * W + x) * 4 + 3] = 255;
    }
  }
  pixelLoupes({ width: W, height: H, data }, items, cam, o.theme, o.stroke ?? 1, o.fade, (inside, near, width) => toPixels(inside, near, { ...o, width, background: groundOf(o.theme), marks: undefined }));
  // Numbered marks, white on black, twice the size of the 3 by 5 digits
  for (const m of o.marks ?? []) {
    const p = project(cam, ...m.at);
    const s = String(m.n);
    const [bw, bh] = [s.length * 8 + 4, 14];
    const [x0, y0] = [Math.round(Math.min(W - bw, Math.max(0, p[0] * W - bw / 2))), Math.round(Math.min(H - bh, Math.max(0, p[1] * H - bh / 2)))];
    const dot = (x: number, y: number, v: number) => data.fill(v, (y * W + x) * 4, (y * W + x) * 4 + 3);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) dot(x0 + x, y0 + y, 20);
    [...s].forEach((d, k) => {
      for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (DIGITS[+d][y] & (4 >> x)) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) dot(x0 + 3 + k * 8 + x * 2 + i, y0 + 2 + y * 2 + j, 255);
    });
  }
  return { width: W, height: H, data };
}
const DIGITS = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 1, 1], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];

/** One mark for each node, where its label is or in the middle of what is drawn. */
export function marksOf(items: readonly Item[]): Mark[] {
  const seen = new Map<string, V3>();
  for (const it of items) {
    if (it.t === "loupe") continue;
    if (it.t === "label") seen.set(it.node, seen.get(it.node) ?? it.at);
    else if (seen.has(it.node)) continue;
    else if (it.t === "line") {
      const k = Math.floor(it.p.length / 6) * 3;
      seen.set(it.node, [it.p[k], it.p[k + 1], it.p[k + 2]]);
    } else if (it.n) {
      const m = it.m;
      const c = it.geo.c;
      // The origin of a shape may lie outside it
      const mid = [0, 1, 2].map((q) => {
        let [lo, hi] = [Infinity, -Infinity];
        for (let i = q; i < c.length; i += 3) [lo, hi] = [Math.min(lo, c[i]), Math.max(hi, c[i])];
        return (lo + hi) / 2;
      });
      seen.set(it.node, [0, 1, 2].map((r) => m[r] * mid[0] + m[4 + r] * mid[1] + m[8 + r] * mid[2] + m[12 + r]) as V3);
    }
  }
  return [...seen].map(([node, at], i) => ({ n: i + 1, node, at }));
}
