"use client";
import { createContext, use, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { nextShare } from "./room.ts";

/** The share of their height that charts have. Undefined where they stand as they like. */
const Share = createContext<number | undefined>(undefined);
export const useShare = (): number | undefined => use(Share);

type Fitted = { tight: boolean; share?: number };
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
 */
export function Desk({ on, children }: { on: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<Fitted>(noStart);
  const now = useRef(state);
  now.current = state;
  /** The height without any of this, and the width it was measured at */
  const free = useRef({ height: 0, width: 0 });
  const steps = useRef({ n: 0, at: 0, room: 0, high: Infinity });
  const look = useCallback(() => {
    const el = root.current;
    const { tight, share } = now.current;
    if (!el) return;
    const [height, width] = [el.offsetHeight, el.offsetWidth];
    if (!on || !width || el.querySelector("[style*='--stem-h']")) {
      if (tight) setState(noStart);
      return;
    }
    const room = roomBelow(el);
    if (!tight) {
      free.current = { height, width };
      if (height > room) setState({ tight: true });
      return;
    }
    if (width !== free.current.width || room >= free.current.height) {
      free.current.width = width;
      setState(noStart);
      return;
    }
    // Each step comes closer. Should two sizes ever chase each other, it ends here
    const t = performance.now();
    if (room !== steps.current.room || t - steps.current.at > 1000) steps.current = { n: 0, at: t, room, high: Infinity };
    steps.current.at = t;
    if (height > room) steps.current.high = Math.min(steps.current.high, share ?? 1);
    const next = nextShare({ height, room, charts: chartRows(el), share, high: steps.current.high });
    if (next === null) return;
    if (steps.current.n++ < 16) setState({ tight: true, share: next });
  }, [on]);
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
    return () => {
      clearTimeout(late);
      sized.disconnect();
      window.removeEventListener("resize", soon);
    };
  }, [look]);
  return (
    <Share value={state.tight ? (state.share ?? 1) : undefined}>
      <div data-slot="stem-desk" data-tight={state.tight || undefined} ref={root}>{children}</div>
    </Share>
  );
}
