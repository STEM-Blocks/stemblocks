/**
 * Arrows and what covers them. Where a body hides an arrow, every painter shows it through the body,
 * pale, as the hidden lines of a technical drawing. And of two arrows along one line the inner one
 * is brought a little towards the eye, so that it is seen on the outer one.
 */
import type { V3 } from "./math.ts";
import type { MeshItem } from "./scene.ts";

/** How much of an arrow is left where a body covers it */
export const INNER = 0.42;
/** So many copies are a field of arrows. They would shine through everything */
const FIELD = 20;
/** Whether the covered part of this is shown. */
export const shines = (it: MeshItem): boolean => !!it.arrow && !it.pale && !it.glass && it.n <= FIELD;
/** Nearer to the eye by `fore`, and as much smaller; or further away and larger, where it is below 0. So it looks the same, and only stands before what was at its place. */
export function toward(it: MeshItem, eye: V3): MeshItem {
  if (!it.fore) return it;
  const m = it.m.slice(0, it.n * 16);
  for (let k = 0; k < it.n; k++) {
    const o = k * 16;
    const f = 1 - Math.min(0.5, it.fore / (Math.hypot(m[o + 12] - eye[0], m[o + 13] - eye[1], m[o + 14] - eye[2]) || 1));
    for (let i = 0; i < 12; i++) if (i % 4 < 3) m[o + i] *= f;
    for (let i = 0; i < 3; i++) m[o + 12 + i] = eye[i] + (m[o + 12 + i] - eye[i]) * f;
  }
  return { ...it, m };
}
