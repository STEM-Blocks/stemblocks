/**
 * Names that a part gives itself, and tones that keep parts apart. An author who draws five curves and
 * says what each is, but gives no colours, gets five black lines. Here those that look the same are
 * told apart: a family (harmonic 1, 2, 3) shares one quiet tone, others get one each.
 */
import type { Text, Tone, SceneNode, StemDoc } from "./types.ts";
import type { CNode } from "./vocab.ts";

const LONGEST = 44;
/** A point inside a number, as in 0.05 m, ends nothing. */
export const sentence = (s: string) => /^.*?(?=[.:!?;](?:\s|$)|\n|$)/.exec(s.trim())![0].trim();
/** "At rest, the ball" and "Dalam air, bola" do not start with a name. */
const OPENS = /^(at|in|on|when|while|if|with|without|as|after|before|here|from|to|under|over|between|di|pada|dalam|saat|ketika|jika|bila|dengan|tanpa|setelah|sebelum|dari|ke|antara) /i;
/** "Mass, length and time" is one name. */
const LISTS = /^[^,]{1,24}(,[^,]{1,24})*,? (and|or|dan|atau) \S+( \S+)?$/i;
/** The name at the start of a sentence: "Weight, drawn at 0.05 m per newton" is about the weight. */
function nameIn(s: string): string {
  const all = sentence(s);
  const [head] = all.split(/,\s|\s\(/);
  return head === all || OPENS.test(all) || LISTS.test(all) ? all : head.trim();
}
const each = (t: Text, f: (s: string) => string): Text => (typeof t === "string" ? f(t) : Object.fromEntries(Object.entries(t).map(([l, s]) => [l, f(s)])));
const fits = (t: Text) => Object.values(typeof t === "string" ? { t } : t).every((s) => s && s.length <= LONGEST);
/** A name out of what a part says about itself, or nothing when it is too long for a row. */
export const first = (t: Text | undefined, f = nameIn): Text | undefined => {
  const out = t === undefined ? undefined : each(t, f);
  return out !== undefined && fits(out) ? out : undefined;
};

/** A letter with an index in plain words is maths: "Partial sum S_N(x)" is written "Partial sum $S_N(x)$". */
const INDEXED = /(?<![\w\\])([A-Za-z])_(\w+)(\([a-z]\))?/g;
export const symbols = (t: Text): Text => each(t, (s) => (s.includes("$") ? s : s.replace(INDEXED, (_, a: string, i: string, of = "") => `$${a}_{${i}}${of}$`)));

/** A number or a letter that counts the members of a family. */
const INDEX = /^(\d+|[A-Za-z]|[A-Za-z]_\w+)$/;
/** "Harmonic 1", "Harmonic 2" and "Harmonic N" are one family: "Harmonic 1, 2, N". Nothing when they are not. */
export function family(names: readonly Text[]): Text | undefined {
  const one = (all: readonly string[]): string | undefined => {
    const words = all.map((s) => s.split(" "));
    const [head] = words;
    if (words.some((w) => w.length !== head.length)) return undefined;
    const at = head.flatMap((w, i) => (words.some((o) => o[i] !== w) ? [i] : []));
    if (at.length !== 1 || !words.every((w) => INDEX.test(w[at[0]]))) return undefined;
    const said = head.map((w, i) => (i === at[0] ? words.map((o) => o[i]).join(", ") : w)).join(" ");
    return said.length <= LONGEST ? said : undefined;
  };
  if (names.every((n) => typeof n === "string")) return one(names);
  if (names.some((n) => typeof n === "string")) return undefined;
  const out: Record<string, string> = {};
  for (const l of Object.keys(names[0])) {
    const s = one(names.map((n) => (n as Record<string, string>)[l] ?? ""));
    if (!s) return undefined;
    out[l] = s;
  }
  return out;
}
/** The names that differ from this one in no more than their number. Three or more are a family. */
export const kin = <T>(all: readonly T[], me: T, name: (x: T) => Text): T[] => {
  const mine = all.filter((o) => o === me || family([name(me), name(o)]));
  return mine.length > 2 && family(mine.map(name)) ? mine : [];
};

/** Quiet next to the accent colour, and unlike each other */
const QUIET: readonly Tone[] = ["muted", "field", "moment", "reaction", "acceleration"];
type Raw = SceneNode & { label?: Text; tone?: Tone; about?: Text; curve?: unknown; dash?: unknown; material?: unknown; finish?: unknown; color?: unknown; style?: unknown };

/** Whether a document is only ever seen as a flat drawing. */
export const onlyFlat = (doc: StemDoc): boolean => [...(doc.view?.modes ?? [doc.view?.mode ?? "3d"]), doc.view?.mode ?? "2d", ...(doc.story ?? []).map((b) => b.view?.mode ?? "2d")].every((m) => m === "2d");

/** Gives curves and dots that say what they are, but look like another one, a tone of their own. */
export function tellApart(doc: StemDoc, nodes: readonly CNode[]): void {
  const used = new Set<unknown>(nodes.map((n) => n.raw.tone));
  const free = QUIET.filter((t) => !used.has(t));
  const plain = (n: CNode) => {
    const raw = n.raw as Raw;
    return raw.tone === undefined && raw.color === undefined && raw.label === undefined && raw.style === undefined && !n.chain.some((c) => c.loops.length) && !n.id.includes("/") && first(raw.about) !== undefined;
  };
  const name = (n: CNode) => first((n.raw as Raw).about)!;
  const lines = nodes.filter((n) => n.type === "line" && (n.raw as Raw).curve && plain(n));
  for (const dash of [false, true]) {
    const same = lines.filter((n) => !!(n.raw as Raw).dash === dash);
    if (same.length < 2) continue;
    const groups: CNode[][] = [];
    for (const n of same) if (!groups.some((g) => g.includes(n))) {
      const g = kin(same.filter((o) => !groups.some((q) => q.includes(o))), n, name);
      groups.push(g.length ? g : [n]);
    }
    // One that stands alone stays black: it is the main curve
    const keeps = groups.find((g) => g.length === 1);
    for (const g of groups) {
      if (g === keeps) continue;
      const tone = free.shift();
      if (tone) for (const n of g) n.quiet = tone;
    }
  }
  // A dot of bare metal on a drawing of curves is a mark, and marks have a colour that the legend can name
  if (!onlyFlat(doc) || !nodes.some((n) => n.type === "line" && (n.raw as Raw).curve)) return;
  let ink = !nodes.some((n) => n.type === "sphere" && n.raw.tone === "ink");
  for (const n of nodes) {
    const raw = n.raw as Raw;
    if (n.type !== "sphere" || !plain(n) || raw.material !== undefined || raw.finish !== undefined) continue;
    const tone = ink ? "ink" : free.shift();
    ink = false;
    if (tone) n.quiet = tone;
  }
}
