import { useEffect, useLayoutEffect, useRef } from "react";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
export type Choice = { value: string; name: string; count: number; title?: string };

/** One row of choices with a line below the one that is on. It scrolls to it where the row is wider than the screen. */
export function SiftRow({ label, now, all, pick }: { label: string; now: string; all: Choice[]; pick: (value: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  useIso(() => {
    const el = row.current;
    if (!el) return;
    const place = () => {
      const b = el.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (b && (b.offsetLeft < el.scrollLeft || b.offsetLeft + b.offsetWidth > el.scrollLeft + el.clientWidth)) el.scrollLeft = b.offsetLeft;
      el.style.setProperty("--x", `${b?.offsetLeft ?? 0}px`);
      el.style.setProperty("--w", b ? String(b.offsetWidth) : "0");
    };
    place();
    void document.fonts?.ready.then(place);
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [now, all]);
  return (
    <div ref={row} role="group" aria-label={label}>
      {all.map((c) => <button key={c.value} type="button" title={c.title} aria-pressed={now === c.value} onClick={() => pick(c.value)}>{c.name}<small>{c.count}</small></button>)}
    </div>
  );
}
