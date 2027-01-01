import type { Camera } from "./camera.ts";
import { project } from "./camera.ts";
import type { Item, LabelItem } from "./scene.ts";
import type { V3 } from "./math.ts";
import type { Pin } from "./pin.ts";
import { pick } from "./text.ts";

/** Fit two identical projections into one viewport. The live model stays in
 * its own coordinates, so handles and rays still work. For the other model
 * shift by a constant fraction of clip w, also for points nearer the eye. */
export function beside(cam: Camera, live: Item[], other: Item[], pin: Pin, locale: string, aspect: number): Item[] {
  const across = cam.aspect > aspect;
  const scale = across ? 0.48 : 0.42;
  const dx = across ? -0.25 : 0;
  const dy = (across ? 0 : -0.25) + 0.035;
  cam.offset = [dx, dy, scale];
  cam.width /= scale;
  const { vp, right, up, width, dist } = cam;
  for (let k = 0; k < 16; k += 4) {
    vp[k] = scale * vp[k] + 2 * dx * vp[k + 3];
    vp[k + 1] = scale * vp[k + 1] - 2 * dy * vp[k + 3];
  }
  const shift = right.map((x, i) => (across ? x : -up[i] / cam.aspect) * width / (2 * dist));
  const move = (a: Float32Array, k: number, point: boolean) => {
    const w = vp[3] * a[k] + vp[7] * a[k + 1] + vp[11] * a[k + 2] + (point ? vp[15] : 0);
    for (let j = 0; j < 3; j++) a[k + j] += shift[j] * w;
  };
  const labels: LabelItem[] = [];
  const out: Item[] = [];
  for (const it of other) {
    if (it.t === "mesh") {
      const m = it.m.slice(0, 16 * it.n);
      for (let k = 0; k < m.length; k += 4) move(m, k, k % 16 === 12);
      out.push({ ...it, m });
    } else if (it.t === "line") {
      const p = it.p.slice();
      for (let k = 0; k < p.length; k += 3) move(p, k, true);
      out.push({ ...it, p });
    } else if (it.t === "label" && !it.inside) {
      const w = project(cam, ...it.at)[2];
      const at = it.at.map((x, j) => x + shift[j] * w) as V3;
      labels.push({ ...it, key: "pin:" + it.key, at, values: it.values ?? pin.sim.e, free: undefined, shaft: undefined, spots: undefined, split: undefined });
    }
  }
  const id = locale === "id";
  const titles = [id ? "Sekarang" : "Current", pick(pin.of.label, locale) || (id ? "Pembanding" : "Pinned")];
  for (const [i, s] of titles.entries()) {
    const at = cam.center.map((v, j) => v + up[j] * (across ? 0.51 : 0.26) * width / cam.aspect + i * shift[j] * dist) as V3;
    labels.push({ t: "label", key: "case:" + i, node: "", text: [{ t: "text", s }], at, side: "bottom", tone: "ink", alpha: 1, values: null });
  }
  live.push(...labels);
  return out;
}
