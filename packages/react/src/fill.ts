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
  /** Height of the strip where charts are shown too. In a story that can be less than in other steps */
  strap?: number;
  /** What the words and charts need where they go below the scene */
  words: number;
  /** What the words need in the column beside the scene */
  column?: number;
  /** Below a wide scene the strip stands under the words, as in the story, and not beside them */
  stacked: boolean;
  /** The charts to find a place for, each with the number of charts that it stacks */
  charts?: readonly number[];
};
export type Fill = {
  /** Box of the scene in pixels */
  width: number; height: number;
  /** The scene has the whole width, and all the rest is below it */
  across: boolean;
  /** The strip with the controls is in the column beside the scene, below the words */
  aside: boolean;
  /** Charts stand directly below the scene */
  under: boolean;
  /** Height that stays free below the clock, for the strip and for charts */
  spare: number;
  /** How much larger names in the scene are */
  letter: number;
};
/** The lowest scene, when the rest takes the window */
const LEAST = 280;
/** A chart with its names needs this much height, and this much width beside another one. Where it is narrow its names take more lines */
const CHART = 180;
const NARROW = 300;
const SLIM = { width: 560, chart: 218 };
/** In the column the words and charts come closer where they have to */
export const TIGHT = 202;
/** With less than this even the lowest chart would be cut off at the edge of the window */
const NONE = 130;
/** So much lower the words and controls get when they stand closer */
const CLOSER = 60;
const needs = (width: number) => (width < SLIM.width ? SLIM.chart : CHART);
/** Pixels between charts below and beside each other */
const [ROW, COLUMN] = [12, 24];
/** And the words, the button of the story and a line for the values need this much */
const ASIDE = 200;
/** In the column the strip is higher, because the names stand above the sliders and the button below them */
export const asideOf = (dock: number): number => (dock ? dock * 1.3 + 88 : 0);
/** The page for which names have their usual size, and how much they grow at most */
const [PAGE, MOST] = [720, 1.25];
/** What a place for charts below the scene is worth: it is the same in every step, and the more so the higher it is */
const roomier = (height: number) => 1.04 + 0.08 * between(0, (height - SLIM.chart) / 130, 1);
/** What a scene is worth when only one of two charts is in the window with it, or none */
const SEEN = [0.6, 0.88];
const between = (low: number, v: number, high: number) => Math.min(high, Math.max(low, v));

const grown = (size: number) => Math.round(between(1, size / PAGE, MOST) * 100) / 100;

export type Places = { /** Below the scene, in the column beside it, and below everything, where the page scrolls */ under: number[]; side: number[]; low: number[]; /** Columns below the scene */ columns: number };
/**
 * A place for each chart, in the order of the document. None is folded: they stand side by side below the scene, then in the
 * free part of the column, and only what finds no room there goes on below the window. The first one is beside the scene, except where the column has less than the lowest chart needs.
 */
export function placesFor(charts: readonly number[], under: { width: number; height: number } | undefined, side: number): Places {
  const out: Places = { under: [], side: [], low: [], columns: 1 };
  const fits = under ? Math.max(1, Math.floor((under.width + COLUMN) / (NARROW + COLUMN))) : 0;
  /** So many columns as the height allows: narrow charts are higher, so a low place may have room for a wide one only */
  const rowsOf = (wide: number) => (under ? Math.floor((under.height + ROW) / (needs(under.width / Math.min(wide, charts.length) - COLUMN) + ROW)) : 0);
  const wide = rowsOf(fits) > 0 ? fits : Math.min(1, fits);
  const rows = rowsOf(wide);
  let i = 0;
  if (rows > 0) {
    const single = charts.slice(0, wide * rows).every((n) => n === 1);
    while (i < charts.length && i < (single ? wide * rows : wide) && charts[i] <= rows) out.under.push(i++);
    out.columns = Math.max(1, Math.min(wide, out.under.length));
  }
  for (let free = side; i < charts.length; i++) {
    const need = charts[i] * TIGHT;
    if (free < need && (out.under.length || out.side.length || free < NONE)) break;
    out.side.push(i);
    free -= need;
  }
  while (i < charts.length) out.low.push(i++);
  return out;
}

/** The same, where charts that are left over may have room in another place below the scene. */
export function placesIn(charts: readonly number[], under: { width: number; height: number } | undefined, side: number, later?: { width: number; height: number }): Places {
  const all = placesFor(charts, under, side);
  if (!later || !all.low.length || all.under.length) return all;
  const more = placesFor(all.low.map((i) => charts[i]), later, 0);
  const moved = more.under.map((k) => all.low[k]);
  return { under: moved, side: all.side, low: all.low.filter((i) => !moved.includes(i)), columns: more.columns };
}
/** The places below a scene over the whole width: one row beside the words, or the column there when the row is missing. */
export function rowOnly(charts: readonly number[], row: { width: number; height: number } | undefined, side: number): Places {
  const all = placesFor(charts, row, side);
  if (!row) return all;
  const shown = all.under.length ? all.under : all.side.slice(0, 1);
  return { under: [], side: shown, low: charts.map((_, i) => i).filter((i) => !shown.includes(i)), columns: all.columns };
}

/** The box for the scene in which its drawing gets largest, with the first two charts in the window. What has no use for the drawing goes to the words and charts. */
export function fillOf({ width: all, room, aspect, player, dock, strap = dock, words, column = ASIDE, stacked, charts = [] }: Parts): Fill {
  const drawn = (w: number, h: number) => Math.min(w, h * aspect);
  const most = all - GAP - between(300, all * 0.29, 440);
  const free = room - player;
  const shown = (seen: number) => (seen >= Math.min(2, charts.length) ? 1 : SEEN[seen]);
  /** A scene beside the words, as high as `high` allows. `low` is what stands below its charts */
  const beside = (high: number, low: number, side: number) => {
    const size = drawn(most, Math.max(LEAST, high));
    const width = Math.round(between(all * 0.5, size, most));
    const height = Math.round(Math.min(Math.max(LEAST, high), Math.max(LEAST, width / aspect)));
    const under = charts.length > 0 && free - height - low >= CHART + UNDER;
    const at = placesFor(charts, under ? { width, height: free - height - low - UNDER } : undefined, side);
    // The first one is there in any case, but it is a chart to read only where it has room
    const seen = at.under.length + (at.under.length || side >= TIGHT ? at.side.length : 0);
    return { size, width, height, under, plain: size * shown(seen), worth: size * shown(seen) * (under ? roomier(free - height - low - UNDER) : 1) };
  };
  const better = (a: ReturnType<typeof beside>, b: ReturnType<typeof beside>) => (b.worth > a.worth * 1.02 ? b : a);
  const pair = (high: number, low: number, side: number) => {
    const plain = beside(high, low, side);
    // A little lower there can be room for a chart below it, or for two side by side
    return [CHART, SLIM.chart].filter(() => charts.length > 0).reduce((best, chart) => better(best, beside(Math.min(high, free - low - chart - UNDER), low, side)), plain);
  };
  const near = pair(free - dock, strap, room - column);
  const low = Math.max(LEAST, free - (stacked ? words + dock : Math.max(words, dock)) - UNDER);
  const over = drawn(all, low);
  const long = Math.round(Math.min(low, Math.max(LEAST, all / aspect)));
  const wide = placesFor(charts, { width: all * (stacked ? 0.54 : 0.4), height: free - long - UNDER - (stacked ? strap : 0) }, 0).under.length;
  const across = over * shown(wide) > near.plain * 1.15;
  // Many controls below the scene leave it low
  const held = column + asideOf(dock);
  const tall = dock > 0 && held <= room + CLOSER ? pair(free, 0, room - held) : null;
  if (tall && tall.worth > Math.max(near.worth, across ? over * shown(wide) : 0) * 1.06) return { width: tall.width, height: tall.height, across: false, aside: true, under: tall.under, spare: free - tall.height, letter: grown(tall.size) };
  if (!across) return { width: near.width, height: near.height, across, aside: false, under: near.under, spare: free - near.height, letter: grown(near.size) };
  return { width: all, height: long, across, aside: false, under: false, spare: free - long, letter: grown(over) };
}

/** Height of the strip with this many controls and rows of the legend, and of the line that says what a setting is compared with */
export const dockOf = (controls: number, legend: number, pinned: boolean): number => (controls || legend ? 48 : 0) + 30 * controls + 23 * Math.ceil(legend / 2) + (pinned ? 38 : 0);

/** About the height of a text in a column of this width, before it is there. Formulas and values are shorter than what is written for them */
export const textHeight = (text: string, width: number): number =>
  Math.ceil(text.replace(/\$[^$]*\$/g, "xxxxxxxx").replace(/\{[^}]*\}/g, "xxxxx").length / Math.max(20, width / 7.4)) * 24;
/** Height of a compact table of values with this many rows. */
export const readoutsHeight = (rows: number, twoCol = false): number => (rows > 0 ? 36 + 30 * (twoCol && rows >= 4 ? Math.ceil(rows / 2) : rows) : 0);
/** Height of a compact table of values with this many rows, and whether it can stay open beside these charts without taking their room */
export const tableFits = (free: number, rows: number, charts: number): boolean => free >= charts * (SLIM.chart + 30) + 36 + 30 * rows;

/** Whether the table of values starts open on the main explore view: open unless the author or page explicitly folded it. */
export const readoutsOpen = (open: boolean | undefined): boolean => open ?? true;

/** Room in the side column for placing charts when open Values stand below them: open Values never push the primary chart below the fold. */
export const sideRoomFor = (room: number, valuesOpen: boolean, roomAboveValues: number): number =>
  (valuesOpen ? Math.max(room, Math.min(NONE, roomAboveValues)) : room);

/** Minimum chart height so curves and labels stay readable: primary charts keep >= 144 px plot area, stacked subplots >= 130 px. */
export const MIN_PLOT_HIGH = 176;
export const MIN_SUBPLOT_HIGH = 162;
export const minPlotHigh = (index: number, compact = false): number => (compact ? 112 : index === 0 ? MIN_PLOT_HIGH : MIN_SUBPLOT_HIGH);

/** Clamps a downward chart share so no chart or stacked subplot is squashed below its readable minimum height. */
export function plotShare(
  plots: readonly { high: number; polar?: unknown; raw: { high?: number } }[],
  share: number | undefined,
  compact = false,
): number | undefined {
  if (share === undefined || share >= 1 || !plots.length) return share;
  let floorShare = share;
  for (let i = 0; i < plots.length; i++) {
    const p = plots[i];
    const own = compact && p.raw.high === undefined && !p.polar ? 112 : p.high;
    const floor = p.polar ? Math.min(own, 190) : Math.min(own, minPlotHigh(i, compact));
    if (own > 0) floorShare = Math.max(floorShare, floor / own);
  }
  return Math.min(1, floorShare);
}
