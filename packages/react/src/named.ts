/** Names without the symbol that stands right after them, and rows of values without a half. Only text and numbers, so that it can be tested without a browser. */
import { texText } from "@sulur/stemblocks/internal";

/** R_0, R₀ and (R0) are one symbol */
const same = (s: string) => s.normalize("NFKC").replace(/[\s_{}()^]/g, "");
/** "Force F" with the symbol F is "Force", and "M" with M is nothing: the symbol says it. */
export function unsaid(name: string, tex: string): string {
  const all = name.trimEnd();
  const at = all.search(/\S+$/);
  const symbol = same(texText(tex));
  if (at < 0 || !symbol || same(all.slice(at)) !== symbol) return name;
  return all.slice(0, at).replace(/[\s,:]+$/, "");
}

/**
 * Which rows take the full width where values stand in two columns: the long ones, and each short one
 * that has no other short one beside it. The order stays.
 */
export function wholeRows(long: readonly boolean[]): boolean[] {
  const out = [...long];
  for (let i = 0; i < out.length; i++) {
    if (out[i]) continue;
    if (i + 1 < out.length && !out[i + 1]) i++;
    else out[i] = true;
  }
  return out;
}
