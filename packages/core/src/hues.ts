/**
 * Colours in the words. An author writes "the yellow strip" before the strip is there, and it comes out brown. The tone
 * of the part that is meant decides which colour can be said, and a page that shows no such colour needs another word.
 */
import type { Block } from "./block.ts";
import { pick } from "./text.ts";
import type { Text, Tone } from "./types.ts";

/** Colours as people name them, and the tones that look like that on a light page. Nothing there is yellow. */
const HUES: Record<string, readonly Tone[]> = {
  red: ["force", "acceleration"], crimson: ["force", "acceleration"], orange: ["accent", "hot", "current", "warn"], blue: ["velocity", "field", "cold"], green: ["reaction", "ok"], teal: ["reaction"],
  brown: ["moment", "warn", "current"], yellow: [], purple: ["acceleration"], pink: ["acceleration"], grey: ["muted"], gray: ["muted"], black: ["ink"],
};
/** The word for a tone that is right on a light and on a dark page */
const WORDS: Partial<Record<Tone, string>> = { force: "red", acceleration: "pink", accent: "orange", hot: "orange", current: "orange", velocity: "blue", field: "blue", cold: "blue", reaction: "green", ok: "green", muted: "grey" };
/** Tones that somebody can have taken for this colour */
const NEAR: Record<string, readonly Tone[]> = { red: ["hot", "accent"], crimson: ["hot", "accent"], yellow: ["current"], purple: ["acceleration"], pink: ["force"] };
/** Things that a drawing consists of. A red cell and a green plant are red and green by themselves */
const THINGS = "curve|line|arrow|path|dot|bar|strip|slice|area|region|segment|band|profile|trail|graph|disc|disk";
const names = Object.keys(HUES).join("|");
const SAID = new RegExp(`(?<![\\w-])(?:(?:dark|light|pale|bright) )?(${names})(?=(?: (?:dashed|solid|thin|thick|small|large))?\\]?(?:\\([\\w.-]+\\))? \\[?(?:${THINGS})s?\\b)|(?<=^|[.!?] |\\n)(${names})(?=:)`, "gi");
const ANY = new RegExp(`(?<![\\w-])(?:${names})(?![\\w-])`, "gi");

export type Hue = { path: string; /** The words as they stand, and what to write for them */ said: string; now: string };

/** Colours in the texts that nothing on the page has. Only where the page has no paint but its tones. */
export function wrongHues(b: Block): Hue[] {
  const { doc, scene, legend } = b;
  const painted = (n: Record<string, unknown>) => ["color", "colors", "colour", "map", "material"].some((k) => n[k] !== undefined && !/^(?:steel|concrete|glass)$/.test(String(n[k])));
  if (doc.tones || scene.nodes.some((n) => n.raw.color !== undefined || n.raw.colors !== undefined || n.raw.map !== undefined)) return [];
  const has = new Set<unknown>([...legend.map((r) => r.tone), ...scene.nodes.flatMap((n) => [n.raw.tone, n.quiet, ...(n.type === "arrow" && !n.raw.tone ? ["force"] : [])]), "ink", "muted"]);
  JSON.stringify(doc.plots ?? {}, (k, v: unknown) => { if (k === "tone") has.add(v); return v; });
  const byId = new Map(scene.nodes.map((n) => [n.id, n]));
  const plain = !scene.nodes.some((n) => painted(n.raw));
  const out: Hue[] = [];
  const look = (path: string, given: Text | undefined) => {
    const text = pick(given ?? "");
    for (const m of text.matchAll(SAID)) {
      const hue = (m[1] ?? m[2]).toLowerCase();
      // The part that the words are a link to. Otherwise any part will do
      const rest = text.slice(m.index);
      const id = /^(?:[^[\]]*|[a-z ]+ \[[^[\]]*)\]\(([\w.-]+)\)/i.exec(rest)?.[1];
      const node = id === undefined ? undefined : byId.get(id);
      const tone = node && !painted(node.raw) ? (node.raw.tone as Tone | undefined) : undefined;
      if (node && tone === undefined) continue;
      if (tone ? HUES[hue].includes(tone) : !plain || HUES[hue].some((t) => has.has(t))) continue;
      const near = [...new Set((tone ? [tone] : (NEAR[hue] ?? []).filter((t) => has.has(t))).map((t) => WORDS[t]))];
      // Where colours tell parts apart, or stand for one, a word must stay. Otherwise the thing has its name
      const apart = m[2] !== undefined || new Set([...text.matchAll(ANY)].map((x) => x[0].toLowerCase())).size > 1;
      // Two parts with one word for both would be worse
      const other = near.length === 1 && !new RegExp(`\\b${near[0]}\\b`, "i").test(text) ? near[0] : undefined;
      const capital = /^[A-Z]/.test(m[0]);
      if (apart && !other) {
        out.push({ path, said: m[0], now: "" });
        continue;
      }
      const [, open = "", next = ""] = /^ (\[?)([a-z]+)/.exec(text.slice(m.index + m[0].length)) ?? [];
      if (apart) out.push({ path, said: m[0], now: capital ? other![0].toUpperCase() + other!.slice(1) : other! });
      else out.push({ path, said: `${m[0]} ${open}${next}`, now: next && `${open}${capital ? next[0].toUpperCase() + next.slice(1) : next}` });
    }
  };
  look("about", doc.about);
  for (const [i, s] of (doc.story ?? []).entries()) {
    look(`story.${i}.say`, s.say);
    look(`story.${i}.ask.question`, s.ask?.question);
    for (const [k, o] of (s.ask?.options ?? []).entries()) for (const f of ["text", "reply"] as const) look(`story.${i}.ask.options.${k}.${f}`, o[f]);
  }
  for (const [i, l] of (doc.learn ?? []).entries()) for (const f of ["idea", "because"] as const) look(`learn.${i}.${f}`, l[f]);
  return out;
}
