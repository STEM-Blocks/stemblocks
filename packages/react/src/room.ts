/** Charts have a lowest height of their own. Below this share all of them have reached it */
export const LEAST = 0.28;
/** Pixels that may stay free, so that a number that gets longer moves nothing */
const LOOSE = 16;

export type Column = { height: number; room: number; /** The heights of the charts, one for each row */ charts: number; share?: number };
/** The next share for a column that is `height` high where `room` is free, or null when it can stay. */
export function nextShare({ height, room, charts, share = 1 }: Column): number | null {
  const over = height - room;
  if (!charts || (over <= 0 && (share >= 1 || over > -LOOSE)) || (over > 0 && share <= LEAST)) return null;
  // Three pixels less, because heights are whole numbers
  const next = Math.min(1, Math.max(LEAST, (share * Math.max(0, charts - over - 3)) / charts));
  return Math.abs(next - share) < 0.002 ? null : next;
}
