import type { Part } from "@sulur/stemblocks/internal";

const PRAISE = ["Right", "Correct", "Betul", "Benar", "Tepat"];
/** The reply to a right answer without a "Right." of its own, because the page says that word before it. */
export function afterRight(parts: readonly Part[], right: string): Part[] {
  const [first, ...rest] = parts;
  if (first?.t !== "text") return [...parts];
  const own = right.replace(/[\s.!,:]+$/, "");
  const word = [own, ...PRAISE].find((w) => w && first.s.trimStart().toLowerCase().startsWith(w.toLowerCase()));
  // "Right now" and "Right-angled" say something else
  const left = word && /^\s*[.!,:]+(?:\s+|$)/.exec(first.s.trimStart().slice(word.length));
  if (!word || !left) return [...parts];
  const s = first.s.trimStart().slice(word.length + left[0].length);
  return [{ ...first, s: s.charAt(0).toUpperCase() + s.slice(1) }, ...rest];
}
