/**
 * Where the parts of the interface stand. A document says it in `ui`, a page in the prop `ui` of a
 * block, and the page has the last word. What nobody says is as in DEFAULTS.
 */
import type { Block } from "./block.ts";
import type { StemDoc, Ui, UiBox, UiPart, UiPlace } from "./types.ts";

const DEFAULTS: Record<UiPart, UiPlace> = {
  title: "above", views: "above", mini: "over", keys: "box", player: "box", controls: "box", legend: "box", trials: "box", story: "beside", readouts: "more", plots: "more", equations: "more", units: "more",
};
export const UI = Object.keys(DEFAULTS) as UiPart[];
export type Placed = UiBox & { place: UiPlace; /** Nobody chose the place */ free: boolean };

const box = (x: UiPlace | UiBox | undefined): UiBox => (typeof x === "string" ? { place: x } : (x ?? {}));
export function uiOf(doc: StemDoc, part: UiPart, page?: Ui, wide = false): Placed {
  const own = { ...box(doc.ui?.[part]), ...box(page?.[part]) };
  // A place on the scene is a wish to float there
  const floats = own.at !== undefined || own.x !== undefined || own.y !== undefined;
  const beside = wide && (part === "plots" || part === "readouts");
  return { ...own, ...(part === "trials" && own.open === undefined && { open: false }), place: own.place ?? (floats ? "over" : beside ? "beside" : DEFAULTS[part]), free: own.place === undefined && !floats };
}

/** A clock alone does not need a player. Keep it when a setting could start motion,
 * even if the picture happens to stand still at the initial setting. */
export function hasPlayback({ program, scene, plots, say, flat }: Block): boolean {
  if (!flat.time) return false;
  if (program.states.length || program.fields.length || program.moments.length || program.vars.some((v) => v.moves)) return true;
  if (scene.nodes.some((n) => n.moves) || plots.some((p) => p.kind === "time") || say.some(({ beat }) => beat.at !== undefined || beat.until !== undefined)) return true;
  // Direct references in text, readouts, chart cursors and camera formulas.
  return /\bt\b/.test(JSON.stringify([flat.about, flat.readouts, flat.legend, flat.equations, flat.plots, flat.view, flat.story, flat.log, flat.nodes]));
}
