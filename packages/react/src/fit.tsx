"use client";
import { createContext, use, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { fillOf, roomFor, type Fill } from "./fill.ts";
import { useBlock } from "./root.tsx";
import { LEAST, MOST, nextShare, READ } from "./room.ts";

/** The share of their height that charts have. Undefined where they stand as they like. */
const Share = createContext<number | undefined>(undefined);
export const useShare = (): number | undefined => use(Share);

type Fitted = { tight: boolean; share?: number };
/** How much larger the letters of charts are */
const Letter = createContext(1);
export const useLetter = (): number => use(Letter);
/** Charts outside of a column, with the same letters */
export const Larger = ({ letter, children }: { letter: number; children: ReactNode }) => <Letter value={letter}>{children}</Letter>;
const noStart = { tight: false } satisfies Fitted;
/** Height of the window that is left from the top of the column on, when the reader looks at the block from its start. */
function roomBelow(el: HTMLElement): number {
  const fig = el.closest<HTMLElement>("[data-slot=stem]")!;
  const top = fig.getBoundingClientRect().top + window.scrollY;
  // Further down on a page the reader scrolls until the title is at the upper edge
  const start = top < window.innerHeight * 0.35 ? top : parseFloat(getComputedStyle(fig).getPropertyValue("--stem-top")) || 0;
  return window.innerHeight - start - (el.getBoundingClientRect().top - fig.getBoundingClientRect().top) - 10;
}
/** Charts that stand beside each other share one row. */
function chartRows(el: HTMLElement): number {
  const rows = new Map<number, number>();
  for (const svg of el.querySelectorAll<SVGSVGElement>("[data-slot=stem-plot] svg[role=img]")) {
    const { top, height } = svg.getBoundingClientRect();
    const near = [...rows.keys()].find((t) => Math.abs(t - top) < 24);
    rows.set(near ?? top, Math.max(height, near === undefined ? 0 : rows.get(near)!));
  }
  return [...rows.values()].reduce((a, b) => a + b, 0);
}

/**
 * The column beside the scene. Where its charts and values do not fit into the window they stand closer, and
 * the charts share the height that is left. What still finds no room goes on below, with charts that can be read.
 * In a block that fills the window (`fill`, with the height that other things need below it) the charts also grow, and the
 * words get smaller only where low charts are not enough.
 */
export function Desk({ on, fill, under, columns, of, letter = 1, children }: { on: boolean; /** Another step of the story starts from the usual sizes */ of?: string; letter?: number; fill?: number; /** Stands below the scene */ under?: boolean; /** Charts beside each other */ columns?: number; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<Fitted>(noStart);
  const now = useRef(state);
  now.current = state;
  /** The height without any of this, and the width it was measured at */
  const free = useRef({ height: 0, width: 0 });
  const steps = useRef({ n: 0, at: 0, room: 0, width: 0, high: Infinity });
  /** Once all is at rest a block that fills the window looks again, without what it met on the way */
  const calm = useRef<{ for: string; late?: ReturnType<typeof setTimeout> }>({ for: "" });
  const look = useCallback(() => {
    const el = root.current;
    const { tight, share } = now.current;
    if (!el) return;
    const [height, width] = [el.offsetHeight, el.offsetWidth];
    if (!on || !width || el.querySelector("[style*='--stem-h']")) {
      if (tight || share !== undefined) setState(noStart);
      return;
    }
    const room = roomBelow(el) + (fill === undefined ? 0 : 10 - fill);
    // Each step comes closer. Should two sizes ever chase each other, it ends here
    const step = (least: number, most: number) => {
      const t = performance.now();
      if (room !== steps.current.room || (fill !== undefined && width !== steps.current.width) || t - steps.current.at > 1000) steps.current = { n: 0, at: t, room, width, high: Infinity };
      steps.current.at = t;
      if (height > room) steps.current.high = Math.min(steps.current.high, share ?? 1);
      const next = nextShare({ height, room, charts: chartRows(el), share, high: steps.current.high, least, most });
      return next !== null && steps.current.n++ < 16 ? next : null;
    };
    if (fill !== undefined && height < room - 40) {
      const key = [room, width, of].join();
      clearTimeout(calm.current.late);
      if (calm.current.for !== key) calm.current.late = setTimeout(() => {
        calm.current.for = key;
        steps.current.at = -Infinity;
        again.current();
      }, 300);
    }
    if (!tight && fill !== undefined) {
      free.current = { height, width };
      const next = step(READ, MOST);
      if (next !== null) setState({ tight: false, share: next });
      else if (height > room && (share ?? 1) <= READ + 0.01) setState({ tight: true, share: READ });
      else if (height > room && !chartRows(el)) setState({ tight: true });
      return;
    }
    if (!tight) {
      free.current = { height, width };
      if (height > room) setState({ tight: true });
      return;
    }
    if (width !== free.current.width || (fill === undefined && room >= free.current.height)) {
      free.current.width = width;
      setState(noStart);
      return;
    }
    const next = step(LEAST, fill === undefined ? 1 : MOST);
    if (next !== null) setState({ tight: true, share: next });
  }, [on, fill, of]);
  const again = useRef(look);
  again.current = look;
  const step = useRef(of);
  useLayoutEffect(() => {
    if (step.current === of) return;
    step.current = of;
    steps.current.at = 0;
    setState(noStart);
  }, [of]);
  useLayoutEffect(look, [look, state]);
  useEffect(() => {
    let late: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(late);
      late = setTimeout(look, 60);
    };
    const sized = new ResizeObserver(soon);
    sized.observe(root.current!);
    window.addEventListener("resize", soon);
    const { current: waits } = calm;
    return () => {
      clearTimeout(late);
      clearTimeout(waits.late);
      sized.disconnect();
      window.removeEventListener("resize", soon);
    };
  }, [look]);
  return (
    <Letter value={letter}><Share value={state.tight ? (state.share ?? 1) : on && fill !== undefined ? state.share : undefined}>
      <div data-slot={under ? "stem-under" : "stem-desk"} data-tight={state.tight || undefined} data-columns={columns} style={columns ? { "--stem-cols": columns } as CSSProperties : undefined} ref={root}>{children}</div>
    </Share></Letter>
  );
}

/** What follows an element on the page, down to the end: its own height and the edges around it, in pixels. */
function following(el: HTMLElement): number {
  let sum = 0;
  for (let at: HTMLElement | null = el; at && at !== document.documentElement; at = at.parentElement) {
    const low = at.getBoundingClientRect().bottom - 1;
    for (let next = at.nextElementSibling; next; next = next.nextElementSibling) {
      const { top, height } = next.getBoundingClientRect();
      if (height && top >= low && !/fixed|absolute/.test(getComputedStyle(next).position)) sum += height;
    }
    const look = getComputedStyle(at);
    sum += (parseFloat(look.marginBottom) || 0) + (at === el ? 0 : (parseFloat(look.paddingBottom) || 0) + (parseFloat(look.borderBottomWidth) || 0));
  }
  return sum;
}
/** Whether something between the block and the page scrolls by itself, as in an editor. The window says nothing there. */
function boxed(el: HTMLElement): boolean {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return true;
  return false;
}
/** Height of the rows below the scene and its column. One that is open counts as shut, because the reader opens it. Charts below the window do not count. */
function rowsBelow(body: HTMLElement): number {
  let sum = 0;
  for (let at = body.nextElementSibling as HTMLElement | null; at; at = at.nextElementSibling as HTMLElement | null) {
    if (at.dataset.slot === "stem-further") continue;
    const shown = at.dataset.slot === "stem-more" ? (at.querySelector<HTMLElement>("[data-slot=collapsible-trigger]") ?? at) : at;
    if (shown.offsetHeight) sum += shown.offsetHeight + (parseFloat(getComputedStyle(at).marginTop) || 0);
  }
  return sum;
}
export type Filled = Fill & { /** The strip, as it is or as the story needs it */ dock: number; /** Width of all of it */ all: number; /** Height for all of it, and what has to stay free below */ room: number; below: number };
export type Wish = {
  on: boolean;
  /** Width over height of the drawing */
  aspect: number;
  /** In the story the strip with the controls comes and goes, so its largest height is kept free from the first step on */
  dock?: number;
  strap?: number; words: number; column: number;
  /** The charts that need a place, as in fill.ts */
  charts: readonly number[];
  /** When this changes, everything is measured again. Otherwise only a new size of the window does that, so nothing moves under a hand */
  of: string;
};
/**
 * The size of the scene in a block that fills the window, or null where the page decides. Only the room that there is counts.
 */
export function useFill(body: RefObject<HTMLDivElement | null>, { on, aspect, dock, strap, words, column, charts, of }: Wish): Filled | null {
  const { stem } = useBlock();
  const [fill, setFill] = useState<Filled | null>(null);
  const units = charts.join();
  const was = useRef({ key: "", dock: 0, player: 0, below: 0, folds: stem.snap.folds, n: 0 });
  const look = useCallback(() => {
    const el = body.current;
    const fig = el?.closest<HTMLElement>("[data-slot=stem]");
    const scene = el?.querySelector<HTMLElement>("[data-slot=stem-scene]");
    if (!el || !fig || !scene) return;
    const after = following(fig);
    const at = fig.getBoundingClientRect().top + window.scrollY;
    const whole = on && !boxed(fig) ? roomFor({ window: window.innerHeight, top: at, after, width: el.offsetWidth }) : 0;
    if (!whole) return void setFill(null);
    const key = [of, el.offsetWidth, window.innerHeight].join();
    const now = was.current;
    if (now.key !== key) {
      was.current = { key, dock: 0, player: now.player, below: rowsBelow(el), folds: stem.snap.folds, n: 0 };
      // The strip is measured where it has the width of the scene
      if (fill?.aside) return void setFill(null);
    }
    // What the reader folds or opens stays where it is
    else if (stem.snap.folds !== now.folds || now.n > 8) return;
    const q = was.current;
    q.n++;
    q.dock = Math.max(q.dock, dock ?? el.querySelector<HTMLElement>("[data-slot=stem-show] > [data-slot=stem-dock]")?.offsetHeight ?? 0);
    const room = Math.floor(whole - (el.getBoundingClientRect().top - fig.getBoundingClientRect().top) - q.below - (parseFloat(getComputedStyle(el).paddingTop) || 0));
    // The names of moments below the time bar come and go. The scene does not change its size with them
    q.player = Math.max(q.player, scene.closest<HTMLElement>("[data-slot=stem-screen]")!.offsetHeight - scene.offsetHeight);
    const next = { ...fillOf({ width: el.clientWidth, room, aspect, player: q.player, dock: q.dock, strap, words, column, stacked: dock !== undefined, charts: units ? units.split(",").map(Number) : [] }), dock: q.dock, all: el.clientWidth, room, below: Math.ceil(after + q.below) };
    setFill((old) => (old && (Object.keys(next) as (keyof Filled)[]).every((k) => old[k] === next[k]) ? old : next));
  }, [body, stem, on, aspect, dock, strap, words, column, units, of, fill]);
  useLayoutEffect(look, [look]);
  useEffect(() => {
    let next = 0;
    const soon = () => {
      cancelAnimationFrame(next);
      next = requestAnimationFrame(look);
    };
    const sized = new ResizeObserver(soon);
    const el = body.current!;
    sized.observe(el);
    const strip = el.querySelector("[data-slot=stem-dock]");
    if (strip) sized.observe(strip);
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(next);
      sized.disconnect();
      window.removeEventListener("resize", soon);
    };
  }, [body, look]);
  return fill;
}
