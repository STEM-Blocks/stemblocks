/**
 * How much a finding matters to a reader, and which of them are told at once. An author who gets twenty findings
 * in one list repairs the easy ones, so what is wrong comes first, then what is hard to read. Polish waits.
 */
import type { Issue } from "./types.ts";

/** 0: the document does not work. 1: a reader sees something wrong, or does not see it. 2: hard to read. 3: polish. */
export type Weight = 0 | 1 | 2 | 3;

const POLISH = /^Only on a phone|^The same quantity has more figures|^This case gives the start settings|is a whole number in every setting|because the rest is for parts of other moments|^Draws \d|points typed by hand|labelled objects stand|^Says little|font of a PNG|^"[^"]*" is not used|is written with \d+ figures|is written as .*hard to read/;
const UNSEEN = /too short to see|mostly hidden/;
const HARD = /^Words |pixels (?:long|wide)|only a stub|grows to|stays empty|mostly empty|flat scene empty|small drawing|mostly axes|has no name|no label and no legend|nothing in the picture or the legend|so a reader (?:mixes|does not know)|same colour|run through the tails|stands only in the small chart|have no name|only called|range cuts off|is typed, and it is wrong/;
export const weightOf = (i: Issue): Weight => (i.level === "error" ? 0 : POLISH.test(i.message) ? 3 : HARD.test(i.message) && !UNSEEN.test(i.message) ? 2 : 1);

/** The same finding at several places, told once. */
export type Finding = Issue & { paths: string[]; weight: Weight };
export type Told = { /** The most important ones, the worst first */ now: Finding[]; /** How many more there are, without polish */ more: number; /** Only when nothing else is left */ polish: Finding[] };
/** The most that are told at once. */
export const AT_ONCE = 6;
export function ranked(issues: readonly Issue[], most = AT_ONCE): Told {
  const by = new Map<string, Finding>();
  for (const i of issues) {
    // What differs only in its place is one repair
    const key = `${i.level}|${i.message}|${i.hint ?? ""}`;
    const had = by.get(key);
    if (had) had.paths.push(i.path);
    else by.set(key, { ...i, paths: [i.path], weight: weightOf(i) });
  }
  const all = [...by.values()].sort((a, b) => a.weight - b.weight);
  const real = all.filter((f) => f.weight < 3);
  return { now: real.slice(0, most), more: Math.max(0, real.length - most), polish: real.length ? [] : all.slice(0, 3) };
}
