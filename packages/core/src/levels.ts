/**
 * One block for several school levels. The document is written for its `own` level. Each other level has a merge patch that
 * changes what a reader of that age meets: words, controls, numbers, curves, the story, the pace. The physics stays one model.
 */
import { applyPatch, type Patch } from "./patch.ts";
import type { AnyDoc, StemDoc } from "./types.ts";

/** Indonesian names of the levels, youngest first: ages 6 to 12, 12 to 15, 15 to 18, bachelor, master. */
export const LEVELS = ["sd", "smp", "sma", "s1", "s2"] as const;
export type Level = (typeof LEVELS)[number];
export type LevelEntry = {
  /** Where it is taught, as in "Physics, grade 11" or "Fluid mechanics". In English, translated like every text */
  courses: string[];
  /** What this level changes. The own level has none, because the document is written for it */
  patch?: Patch;
  /** One change worth trying */
  try?: { say: string; patch: Patch };
};
export type LevelFile = { own: Level; levels: Partial<Record<Level, LevelEntry>> };

export const isLevel = (s: unknown): s is Level => LEVELS.includes(s as Level);
/** The levels that a block has, youngest first. */
export const levelsIn = (file: LevelFile): Level[] => LEVELS.filter((l) => file.levels[l]);
/** The document as this level sees it. A level that the block does not have gives the document itself. */
export function atLevel(doc: AnyDoc, file: LevelFile, level: Level): StemDoc {
  const patch = file.levels[level]?.patch;
  if (!patch) return doc as StemDoc;
  const out = applyPatch(doc as StemDoc, patch);
  // Conclusions point at beats, so a level with a story of its own needs its own ones
  if (!out.learn || !Array.isArray(patch.story) || patch.learn !== undefined) return out;
  const { learn: _, ...rest } = out;
  return rest;
}
