/** The school levels as the site says them. What a level changes in a block is in blocks/levels. */
import type { Level } from "@sulur/stemblocks";
import { word } from "./i18n/word.ts";

export const LEVEL_NAMES: Record<Level, { name: string; /** Who that is */ who: string }> = {
  sd: { name: word("Primary"), who: word("Primary school, ages 6 to 12") },
  smp: { name: word("Lower secondary"), who: word("Lower secondary school, ages 12 to 15") },
  sma: { name: word("Upper secondary"), who: word("Upper secondary school, ages 15 to 18") },
  s1: { name: word("Bachelor"), who: word("Bachelor at university") },
  s2: { name: word("Master"), who: word("Master at university") },
};
/** The picture of a block at a level. scripts/stills.ts draws it */
export const stillAt = (e: { id: string; own: Level }, level?: string | null): string => (level && level !== e.own ? `at-${level}-${e.id}` : e.id);
/** The address of a block. A level that the reader chose stays in it, also the block's own, so that it goes on to the next page. */
export const blockAt = (e: { id: string }, level?: string | null): string => `/blocks/${e.id}${level ? `?level=${level}` : ""}`;
