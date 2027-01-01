/** Charts have a lowest height of their own. Below this share all of them have reached it */
export const LEAST = 0.28;
/** In a block that fills the window charts go down to this share before the words get smaller, and up to this one */
export const [READ, MOST] = [0.66, 2];
/** Pixels that may stay free, so that a number that gets longer moves nothing */
const LOOSE = 16;

export type Column = { height: number; room: number; /** The heights of the charts, one for each row */ charts: number; share?: number; /** A share that was too high a moment ago. A square chart that gets narrower has its names beside it, so a little less can free a lot, and going back up would never end */ high?: number; /** The lowest and the highest share */ least?: number; most?: number };
/** The next share for a column that is `height` high where `room` is free, or null when it can stay. */
export function nextShare({ height, room, charts, share = 1, high = Infinity, least = LEAST, most = 1 }: Column): number | null {
  const over = height - room;
  if (!charts || (over <= 0 && (share >= most || over > -LOOSE)) || (over > 0 && share <= least)) return null;
  // Three pixels less, because heights are whole numbers
  const next = Math.min(most, Math.max(least, (share * Math.max(0, charts - over - 3)) / charts));
  if (next > share && next >= high - 0.002) return null;
  return Math.abs(next - share) < 0.002 ? null : next;
}
