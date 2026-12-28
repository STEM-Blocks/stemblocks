import { say, word } from "./say.ts";
/** The panels beside and below the scene: which are folded away, and how they come back. Their sizes are kept by the groups themselves. */
import { createResizableController, Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/react/resizable";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "./icons.tsx";
import { prefs, watchPrefs, type Place } from "./model/prefs.ts";

export type Side = "projects" | "left" | "below" | "right";
const WHERE: Record<Place, string> = { below: word("below"), above: word("above"), left: word("left of"), right: word("right of") };
const NAMES: Record<Side, (place: Place) => string> = { projects: () => say("projects"), left: () => say("lists"), below: (p) => say("panel {a} the scene", { a: say(WHERE[p]) }), right: () => say("side panel") };
export const usePlaces = () => useSyncExternalStore(watchPrefs, prefs);
/** How large each panel was when it was last open */
const sizes = new Map<string, number>();
/** The panels that were open in the layout on the screen. A new layout has new ones, and the group does not know their size */
const seen = new WeakSet<Element>();
const paneOf = (side: string) => document.querySelector<HTMLElement>(`[data-pane="${side}"]`);
/** The part of its group that a panel had when the person folded it, in percent */
const parts = new Map<string, number>();
const partKey = (pane: HTMLElement) => `${pane.dataset.pane} ${pane.parentElement?.classList.contains("st-rows")}`;
const GLIDE = 320;
/** Folds or opens a panel in one movement. What is in it keeps its size on the way, so no line of text breaks anew. */
function glide(id: string, act: () => void): void {
  const pane = paneOf(id);
  const group = pane?.parentElement;
  if (!pane || !group || matchMedia("(prefers-reduced-motion: reduce)").matches) return act();
  const tall = group.classList.contains("st-rows");
  const key = `${id} ${tall}`;
  const now = tall ? pane.offsetHeight : pane.offsetWidth;
  if (now > 1 && !group.dataset.glide && !pane.hasAttribute("data-collapsed")) sizes.set(key, now);
  const size = sizes.get(key);
  if (size) {
    pane.style.setProperty("--kept", `${size}px`);
    pane.dataset.kept = group.firstElementChild === pane ? "end" : "start";
  }
  const run = String(+(group.dataset.glide ?? 0) + 1);
  group.dataset.glide = run;
  // The first frame has the old sizes, or there is nothing to move from
  void pane.offsetWidth;
  act();
  setTimeout(() => {
    if (group.dataset.glide !== run) return;
    delete group.dataset.glide;
    // Also of another panel that moved a moment before
    for (const p of group.querySelectorAll<HTMLElement>(":scope > [data-kept]")) {
      delete p.dataset.kept;
      p.style.removeProperty("--kept");
    }
  }, GLIDE);
}
export type Panes = ReturnType<typeof usePanes>;

/** `kind` names the layout that is on the screen, because each has its own panels */
export function usePanes(kind: string) {
  const [cols] = useState(createResizableController);
  const [rows] = useState(createResizableController);
  /** The column of the projects stands outside the others, so that they do not start again with it */
  const [outer] = useState(createResizableController);
  const [folded, setFolded] = useState<Record<Side, boolean>>({ projects: false, left: false, below: false, right: false });
  const of = useCallback((side: Side) => (side === "projects" ? outer : side === "below" ? rows : cols), [cols, rows, outer]);
  const read = useCallback(() => setFolded((was) => {
    const now = { projects: outer.isCollapsed("projects"), left: cols.isCollapsed("left"), below: rows.isCollapsed("below"), right: cols.isCollapsed("right") };
    return (Object.keys(now) as Side[]).every((k) => now[k] === was[k]) ? was : now;
  }), [cols, rows, outer]);
  /** The sides that must be open in the layout that comes next */
  const wanted = useRef(new Set<Side>());
  const later = useCallback((side: Side) => void wanted.current.add(side), []);
  const unfold = useCallback((side: Side) => glide(side, () => {
    of(side).expand(side);
    // A panel that was never open has no size to go back to
    const pane = paneOf(side);
    if (!pane) return;
    const size = parts.get(partKey(pane)) ?? Number(pane.dataset.size);
    if (size && !seen.has(pane)) of(side).resize(side, size);
    seen.add(pane);
  }), [of]);
  const open = useCallback((side: Side) => void (of(side).isCollapsed(side) && unfold(side)), [of, unfold]);
  // A layout from the last visit comes back without an event
  useEffect(() => {
    read();
    const t = requestAnimationFrame(() => {
      wanted.current.forEach(open);
      wanted.current.clear();
      read();
    });
    return () => cancelAnimationFrame(t);
  }, [read, open, kind]);
  const toggle = useCallback((side: Side) => {
    if (of(side).isCollapsed(side)) return unfold(side);
    const pane = paneOf(side);
    const group = pane?.parentElement;
    if (pane && group) {
      seen.add(pane);
      parts.set(partKey(pane), group.classList.contains("st-rows") ? (100 * pane.offsetHeight) / group.offsetHeight : (100 * pane.offsetWidth) / group.offsetWidth);
    }
    glide(side, () => void of(side).collapse(side));
  }, [of, unfold]);
  return useMemo(() => ({ cols, rows, outer, folded, read, open, later, toggle }), [cols, rows, outer, folded, read, open, later, toggle]);
}
export const Grip = ({ label }: { label: string }) => <ResizableHandle className="st-handle" aria-label={label} title={say("Drag to resize. Double-click to hide or show")} />;
/** One panel of a group. The scene has no `grip`: the panels beside it are pulled at their edge */
export type Pane = { id: string; size?: number; min?: number | `${number}rem`; max?: number; grip?: string; /** It starts folded, until the person opens it */ folded?: boolean; /** What stays of it when it is folded, such as its row of tabs */ strip?: `${number}rem`; children: ReactNode };
/** Panels in a row or a column. Another order is another layout, with sizes of its own. */
export function Group({ name, by, panes, column = false, className = "", all }: { name: string; by: "cols" | "rows" | "outer"; panes: Panes; column?: boolean; className?: string; all: readonly Pane[] }) {
  const order = `${name}-${column ? "column" : "row"}:${all.map((p) => p.id).join("-")}`;
  return (
    <Resizable key={order} className={`${column ? "st-rows" : "st-cols"} ${className}`} orientation={column ? "vertical" : "horizontal"} autoSaveId={`stemblocks-studio:${order}`} controller={panes[by]} onLayoutChange={panes.read}>
      {all.map((p, i) => (
        <Fragment key={p.id}>
          {i > 0 && <Grip label={p.grip ?? all[i - 1].grip ?? say("Size of the panel")} />}
          <ResizablePanel id={p.id} data-pane={p.id} data-size={p.size} defaultSize={p.folded ? (p.strip ?? 0) : p.size} collapsedSize={p.strip} minSize={p.min} maxSize={p.max} collapsible={!!p.grip}>{p.children}</ResizablePanel>
        </Fragment>
      ))}
    </Resizable>
  );
}
/** The scene, and what students get beside it, at the side that the person has chosen */
export function Scene({ name = "scene", panes, stage, size, grip, tabs = false, children }: { name?: string; panes: Panes; stage: ReactNode; /** Of the panel, in percent */ size: number; grip: string; /** The panel has a row of tabs, and starts with nothing but them */ tabs?: boolean; children: ReactNode }) {
  const { below } = usePlaces();
  const column = below === "below" || below === "above";
  const scene: Pane = { id: "scene", min: 25, children: stage };
  const more: Pane = { id: "below", size, min: 15, grip, ...(tabs && column && { folded: true, strip: "2.25rem" }), children };
  return <Group name={name} by="rows" panes={panes} column={column} all={below === "above" || below === "left" ? [more, scene] : [scene, more]} />;
}
/** What a click does with a panel, in words */
export const sayPane = (panes: Panes, side: Side, below: Place) => say("{a} the {b}", { a: panes.folded[side] ? say("Show") : say("Hide"), b: NAMES[side](below) });
export const PANE_KEYS: Partial<Record<Side, string>> = { right: "Ctrl B", below: "Ctrl J" };
/** Folds the panel at the scene down to its tabs, and opens it again */
export function Folder({ panes }: { panes: Panes }) {
  const { below } = usePlaces();
  const label = sayPane(panes, "below", below);
  return <button type="button" className="st-tool st-folder" aria-label={label} aria-expanded={!panes.folded.below} title={`${label} (Ctrl J)`} onClick={() => panes.toggle("below")}><Icon name={panes.folded.below === (below === "above") ? "down" : "up"} /></button>;
}
