/** How a block uses the window when it is the main thing on the page. Only numbers, so that it can be tested without a browser. */

/** Below this width a block is a column, and below this height there is nothing to share out */
export const WIDE = 860;
const LOW = 440;
/** Pixels between the scene and the column beside it, and between the scene and the charts below it */
export const GAP = 32;
export const UNDER = 14;

/** Where a block stands. `after` is the height of what follows it on the page, with the edges of the page. All in pixels. */
export type Stand = { window: number; /** From the start of the page */ top: number; after: number; width: number };
/**
 * The height that a block may fill, or 0 where the page decides. A block is the main thing when it starts in the
 * first screen, is wide, and has next to nothing after it. One in an article has text above and below, or is narrow.
 */
export function roomFor({ window, top, after, width }: Stand): number {
  if (width < WIDE || top > window * 0.35 || after > window * 0.2) return 0;
  const room = Math.floor(window - Math.max(0, top) - after);
  return room < LOW ? 0 : room;
}

export type Parts = {
  /** Of the scene and all that stands below and beside it */
  width: number; room: number;
  /** Width over height of the drawing */
  aspect: number;
  /** Heights of the clock, and of the strip with the controls */
  player: number; dock: number;
  /** What the words and charts need where they go below the scene */
  words: number;
  /** Below a wide scene the strip stands under the words, as in the story, and not beside them */
  stacked: boolean;
  /** There are charts that can go below the scene */
  charts?: boolean;
};
export type Fill = {
  /** Box of the scene in pixels */
  width: number; height: number;
  /** The scene has the whole width, and all the rest is below it */
  across: boolean;
  /** The strip with the controls is in the column beside the scene, below the words */
  aside: boolean;
  /** Height that stays free below the clock, for the strip and for charts */
  spare: number;
  /** How much larger names in the scene are */
  letter: number;
};
/** The lowest scene, when the rest takes the window */
const LEAST = 280;
/** A chart with its names needs this much height */
const CHART = 180;
/** And the words, the button of the story and a line for the values need this much */
const ASIDE = 200;
/** The page for which names have their usual size, and how much they grow at most */
const [PAGE, MOST] = [720, 1.25];
const between = (low: number, v: number, high: number) => Math.min(high, Math.max(low, v));

const grown = (size: number) => Math.round(between(1, size / PAGE, MOST) * 100) / 100;

/** The box for the scene in which its drawing gets largest. What has no use for the drawing goes to the words and charts. */
export function fillOf({ width: all, room, aspect, player, dock, words, stacked, charts }: Parts): Fill {
  const drawn = (w: number, h: number) => Math.min(w, h * aspect);
  const most = all - GAP - between(300, all * 0.29, 440);
  const high = Math.max(LEAST, room - player - dock);
  const beside = drawn(most, high);
  const low = Math.max(LEAST, room - player - (stacked ? words + dock : Math.max(words, dock)) - UNDER);
  const over = drawn(all, low);
  const across = over > beside * 1.15;
  // Many controls below the scene leave it low. In the column they are higher, because the names stand above the sliders
  const free = room - player;
  const tall = drawn(most, free);
  const aside = !stacked && dock > 0 && tall > Math.max(beside, across ? over : 0) * 1.1 && ASIDE + dock * 1.3 <= room && (!charts || free - tall / aspect >= CHART + UNDER);
  if (aside) {
    const width = Math.round(between(all * 0.5, tall, most));
    const height = Math.round(Math.min(free, width / aspect));
    return { width, height, across: false, aside, spare: free - height, letter: grown(tall) };
  }
  const [size, width] = across ? [over, all] : [beside, Math.round(between(all * 0.5, beside, most))];
  const height = Math.round(Math.min(across ? low : high, Math.max(LEAST, width / aspect)));
  return { width, height, across, aside, spare: across ? 0 : room - player - height, letter: grown(size) };
}

/** Height of the strip with this many controls and rows of the legend, and of the line that says what a setting is compared with */
export const dockOf = (controls: number, legend: number, pinned: boolean): number => (controls || legend ? 48 : 0) + 30 * controls + 23 * Math.ceil(legend / 2) + (pinned ? 38 : 0);
/** Whether charts can stand below the scene and its strip, so that the words alone are beside it. */
export const goesUnder = (spare: number, dock: number): boolean => spare - dock >= CHART + UNDER;

/** Whether the table of values can be open beside the words and one large chart. Further charts are one line each. */
export const tableFits = ({ room, rows, charts }: { room: number; rows: number; charts: number }): boolean =>
  room >= 190 + (charts ? 300 + 36 * (charts - 1) : 0) + 40 + 32 * rows;
