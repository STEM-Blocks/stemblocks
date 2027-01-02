import type { Camera } from "./camera.ts";
import { project } from "./camera.ts";
import { unseen } from "./behind.ts";
import type { Item, LabelItem } from "./scene.ts";
import type { V3 } from "./math.ts";
import type { Pin } from "./pin.ts";
import { wordScale, type Cells } from "./reach.ts";

/** How much of its colour a case keeps that the text calls pale */
const PALE = 0.62;
/** Fit two identical projections into one viewport. The live model stays in
 * its own coordinates, so handles and rays still work. For the other model
 * shift by a constant fraction of clip w, also for points nearer the eye.
 * The text may call the other case pale. Then it is, though nothing lies under it.
 * `cells` says where the two stand, and `names` what they are called. */
export function beside(cam: Camera, live: Item[], other: Item[], pin: Pin, { scale, live: [dx, dy], step, top, mid = 0, across }: Cells, names: readonly string[], pale: boolean): Item[] {
  const gone = unseen(other, cam);
  cam.across = across;
  cam.offset = [dx, dy, scale];
  cam.width /= scale;
  const { vp, right, up, width, dist } = cam;
  for (let k = 0; k < 16; k += 4) {
    vp[k] = scale * vp[k] + 2 * dx * vp[k + 3];
    vp[k + 1] = scale * vp[k + 1] - 2 * dy * vp[k + 3];
  }
  const shift = right.map((x, i) => ((x * step[0] - (up[i] / cam.aspect) * step[1]) * width) / dist);
  const move = (a: Float32Array, k: number, point: boolean) => {
    const w = vp[3] * a[k] + vp[7] * a[k + 1] + vp[11] * a[k + 2] + (point ? vp[15] : 0);
    for (let j = 0; j < 3; j++) a[k + j] += shift[j] * w;
  };
  const k = wordScale(scale);
  const faint = (c: Float32Array) => (pale ? c.map((v, i) => (i % 4 === 3 ? v * PALE : v)) : c);
  for (const it of live) if (it.t === "label" && k < 1) it.size = (it.size ?? 1) * k;
  const movedLines = new Map<Float32Array, Float32Array>();
  const rawLabels: LabelItem[] = [];
  const out: Item[] = [];
  for (const it of other) {
    if (it.t === "mesh") {
      const m = it.m.slice(0, 16 * it.n);
      for (let k = 0; k < m.length; k += 4) move(m, k, k % 16 === 12);
      out.push({ ...it, m, ...(pale && { c: faint(it.c), pale }) });
    } else if (it.t === "line") {
      const p = it.p.slice();
      for (let k = 0; k < p.length; k += 3) move(p, k, true);
      movedLines.set(it.p, p);
      out.push({ ...it, p, ...(pale && { c: [it.c[0], it.c[1], it.c[2], it.c[3] * PALE], pale }) });
    } else if (it.t === "label" && !it.inside && !gone.has(it.node)) {
      rawLabels.push(it);
    }
  }
  const over = (q: V3): V3 => {
    const w = project(cam, ...q)[2];
    return q.map((x, j) => x + shift[j] * w) as V3;
  };
  const along = <T extends { from: V3; to: V3 }>(q?: T): T | undefined => q && { ...q, from: over(q.from), to: over(q.to) };
  const labels: LabelItem[] = [];
  for (const it of rawLabels) {
    const split = it.split && {
      from: over(it.split.from),
      to: over(it.split.to),
      middle: over(it.split.middle),
      aside: over(it.split.aside),
      first: it.split.first.map((q) => movedLines.get(q) ?? q),
      second: it.split.second.map((q) => movedLines.get(q) ?? q),
    };
    labels.push({ ...it, key: "pin:" + it.key, at: over(it.at), size: (it.size ?? 1) * k, values: it.values ?? pin.sim.e, free: along(it.free), shaft: along(it.shaft), spots: it.spots?.map(over), split });
  }
  for (const [i, s] of names.entries()) {
    // Centered right above its own picture, which need not be as high as its half of the page
    const at = cam.center.map((v, j) => v + right[j] * mid * width + (up[j] * -top * width) / cam.aspect + i * shift[j] * dist) as V3;
    labels.push({ t: "label", key: "case:" + i, node: "", text: [{ t: "text", s }], at, side: "top", tone: "ink", alpha: 1, values: null });
  }
  live.push(...labels);
  return out;
}
