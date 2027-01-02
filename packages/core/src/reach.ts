/**
 * How far a scene reaches over its run, as the few points that reach furthest and the words that stand in it. Two pictures
 * beside each other are laid out with it once, so neither of them jumps while it plays, and words keep their size.
 */
import type { Camera } from "./camera.ts";
import type { Env } from "./expr.ts";
import { each, PAGE, PHONE } from "./frame.ts";
import { dot, sub, type V3 } from "./math.ts";
import type { Item } from "./scene.ts";
import { labelExtent } from "./text.ts";

const HALVES = [-1, -0.5, 0, 0.5, 1];
const DIRS: V3[] = HALVES.flatMap((x) => HALVES.flatMap((y) => HALVES.map((z): V3 => [x, y, z]))).filter((d) => d.some(Boolean));
/** The directions along the axes */
const SIDES = DIRS.flatMap((d, i) => (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) === 1 && d.some((v) => Math.abs(v) === 1) ? [i] : []));
/** How the two pictures stand: the middle of the live one and of the other in shares of the whole, and their scale. */
export type Cells = { across: boolean; scale: number; live: [number, number]; step: [number, number]; /** Top of the scene above its middle, with its words */ top: number; /** Horizontal midpoint of the scene relative to camera center */ mid?: number };
/** Words of a scene that is drawn smaller get smaller in step, while staying crisp. */
export const wordScale = (scale: number): number => Math.min(1, Math.max(0.62, scale * 0.72 + 0.3));
/** Two pictures may be this much larger than one in the scale that the block keeps */
const LARGEST = 1.6;
/** The room that a name of a case takes, in lines of text */
const NAME = 1.2;

export class Reach {
  private readonly points = DIRS.map((): V3 | null => null);
  private readonly most = DIRS.map(() => -Infinity);
  /** Words by the part that they belong to, as wide as they get */
  private readonly words = new Map<string, { at: V3; side: string; chars: number; rows: number }>();
  /** Grows with the scene, in steps that can be seen */
  get size(): string {
    return SIDES.map((i) => this.most[i].toPrecision(2)).join();
  }
  add(items: readonly Item[], e: Env): void {
    for (const it of items) {
      if (it.t === "label") {
        if (it.alpha < 0.05 || it.inside) continue;
        const x = labelExtent(it.text, it.values ?? e);
        const size = it.size ?? 1;
        const key = `${it.key}|${it.at.map((v) => v.toPrecision(3)).join()}`;
        if (x.chars && this.words.size < 400) this.words.set(key, { at: [...it.at], side: it.side, chars: x.chars * size, rows: x.rows * size });
      } else each(it, (x, y, z) => DIRS.forEach((d, i) => {
        const v = d[0] * x + d[1] * y + d[2] * z;
        if (v > this.most[i]) [this.most[i], this.points[i]] = [v, [x, y, z]];
      }));
    }
  }
  /** The largest two pictures for a camera that shows one scene alone. */
  cells(cam: Camera, small: boolean): Cells {
    const [wide, letter, row] = small ? PHONE : PAGE;
    const put = (p: V3): [number, number] => {
      const d = sub(p, cam.center);
      const k = cam.dist / Math.max(cam.dist * 0.1, cam.dist - dot(d, cam.dir));
      return [(dot(d, cam.right) * k) / cam.width, (-dot(d, cam.up) * k * cam.aspect) / cam.width];
    };
    const points = this.points.filter((p): p is V3 => !!p).map(put);
    const line = (row * cam.aspect) / wide;
    const words = [...this.words.values()].map((w) => {
      const [x, h] = [((w.chars * letter + 10) / wide), w.rows * line];
      const left = w.side.endsWith("left") ? 1 : w.side.endsWith("right") ? 0 : 0.5;
      const top = w.side.startsWith("top") ? 1.3 : w.side.startsWith("bottom") ? -0.3 : 0.5;
      return { at: put(w.at), x0: -left * x, x1: (1 - left) * x, y0: -top * h, y1: (1 - top) * h };
    });
    const box = (s: number) => {
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      const grow = (x0: number, y0: number, x1: number, y1: number) => {
        b[0] = Math.min(b[0], x0);
        b[1] = Math.min(b[1], y0);
        b[2] = Math.max(b[2], x1);
        b[3] = Math.max(b[3], y1);
      };
      for (const [x, y] of points) grow(x * s, y * s, x * s, y * s);
      const k = wordScale(s);
      for (const w of words) grow(w.at[0] * s + w.x0 * k, w.at[1] * s + w.y0 * k, w.at[0] * s + w.x1 * k, w.at[1] * s + w.y1 * k);
      return b[0] <= b[2] ? b : [0, 0, 0, 0];
    };
    const name = NAME * line;
    const best = (across: boolean): Cells => {
      const room = [across ? 0.475 : 0.97, (across ? 0.97 : 0.485) - name];
      // The steady picture may have more room around one setting than two of them need
      let [lo, hi] = [0.2, LARGEST];
      for (let k = 0; k < 12; k++) {
        const s = k ? (lo + hi) / 2 : LARGEST;
        const b = box(s);
        if (b[2] - b[0] <= room[0] && b[3] - b[1] <= room[1]) lo = s;
        else hi = s;
      }
      const b = box(lo);
      const [w, h] = [b[2] - b[0], b[3] - b[1] + name];
      // Two flat pictures stand together in the middle, not each in the middle of its half
      const step: [number, number] = across ? [Math.min(0.5, w + 0.04), 0] : [0, Math.min(0.5, h + 0.6 * line)];
      const mid = (b[0] + b[2]) / 2;
      return { across, scale: lo, step, top: b[1], mid, live: [-step[0] / 2 - mid, -step[1] / 2 + name / 2 - (b[1] + b[3]) / 2] };
    };
    const [a, b] = [best(true), best(false)];
    return a.scale > b.scale * 1.05 || (a.scale >= b.scale && cam.aspect > 2) ? a : b;
  }
}
