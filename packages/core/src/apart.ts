/**
 * Names that a part gives itself, and tones that keep parts apart. An author who draws five curves and
 * says what each is, but gives no colours, gets five black lines. Here those that look the same are
 * told apart: a family (harmonic 1, 2, 3) shares one quiet tone, others get one each.
 */
import { texText } from "./text.ts";
import type { Mode, Text, Tone, SceneNode, StemDoc } from "./types.ts";
import { parseUnit, sameDim } from "./units.ts";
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
export const each = (t: Text, f: (s: string) => string): Text => (typeof t === "string" ? f(t) : Object.fromEntries(Object.entries(t).map(([l, s]) => [l, f(s)])));
const fits = (t: Text) => Object.values(typeof t === "string" ? { t } : t).every((s) => s && s.length <= LONGEST);
/** A name out of what a part says about itself, or nothing when it is too long for a row. */
export const first = (t: Text | undefined, f = nameIn): Text | undefined => {
  const out = t === undefined ? undefined : each(t, f);
  return out !== undefined && fits(out) ? out : undefined;
};

/** A letter with an index in plain words is maths: "Partial sum S_N(x)" is written "Partial sum $S_N(x)$". */
const INDEXED = /(?<![\w\\])([A-Za-z])_(\w+)(\([a-z]\))?/g;
export const symbols = (t: Text): Text => each(t, (s) => (s.includes("$") ? s : s.replace(INDEXED, (_, a: string, i: string, of = "") => `$${a}_{${i}}${of}$`)));

/** R_0, R₀ and (R0) are one symbol, and so are F and a bold F or one with an arrow */
const same = (s: string) => s.normalize("NFKD").replace(/[\s_{}()^\p{M}]/gu, "");
/** Where an equation in plain words ends: "M = r × F about the origin" goes on with "about" */
const GOES_ON = /^(?!(?:sin|cos|tan|cot|exp|log|sqrt|abs|max|min)$)(?:\p{L}{3,}|at|of|on|in|by|to|di|ke)$/iu;
/** Words that are no symbol, though they look like one */
const ARTICLE = /^[aAI]$/;
/**
 * A name beside its symbol. "Weight W = m g" with W is "Weight", "Force F at the end" with F is "Force at the end":
 * the symbol that stands after it says the rest. A name that would lose all its words stays as it is.
 */
export function beside(t: Text, tex: string): Text {
  // Maths that cannot be read has its own message elsewhere, and is only no symbol here
  const plain = (q: string): string => {
    try { return same(texText(q)); } catch { return ""; }
  };
  const mark = plain(tex);
  const one = (s: string): string => {
    const is = (q: string) => q.trim() !== "" && plain(q) === mark;
    // "M, size of the torque" beside M
    const head = /^(\S+)[,:]\s+(?=\p{L}{3})/u.exec(s);
    if (head && is(head[1].replace(/^\$|\$$/g, ""))) return s[head[0].length].toUpperCase() + s.slice(head[0].length + 1);
    // Taken out together with the space before it
    const left = s.replace(/\$([^$]+)\$/g, (all, q: string) => (is(q.split("=")[0]) ? "\0" : all)).split("\0");
    let out = left.map((x, i) => (i < left.length - 1 ? x.trimEnd() : x)).join("");
    if (out === s && !s.includes("$")) {
      const words = s.split(" ");
      const at = words.findIndex((w, i) => i > 0 && same(w) === mark && (words[i + 1] === "=" || !ARTICLE.test(w)));
      if (at < 0) return s;
      let end = at + 1;
      if (words[end] === "=") while (end < words.length && !GOES_ON.test(words[end])) end++;
      words.splice(at, end - at);
      out = words.join(" ");
    }
    out = out.trim().replace(/[\s,:]+$/, "");
    return /\p{L}{3}/u.test(out.replace(/\$[^$]*\$/g, "")) ? out : s;
  };
  return mark ? each(t, one) : t;
}

/** "y₁ (spring 1)", "h = H/2" and "RMS error" start with the symbol and say more about it, so it does not stand there once more. */
function opensWith(label: Text, tex: string): boolean {
  const plain = (q: string): string => {
    try { return same(texText(q)); } catch { return ""; }
  };
  const mark = plain(tex);
  return !!mark && Object.values(typeof label === "string" ? { label } : label).every((s) => {
    const head = /^(?:\$([^$=]+)\$|([^\s$=]+))(?:\s*(?:=|\()|\s+(?=\p{L}))/u.exec(s.trim()) ?? /^\$([^$=]+)=/.exec(s.trim());
    return !!head && !ARTICLE.test(head[2] ?? "") && (head[1] === undefined ? same(head[2]) : plain(head[1])) === mark;
  });
}

/** An internal name such as `err` or `uc` is not a symbol beside a label that already names it, and no symbol stands beside a label that starts with it. */
export function realTex(src: string, tex: string | undefined, label: Text | undefined): string | undefined {
  if (!tex || label === undefined) return tex;
  if (opensWith(label, tex)) return undefined;
  const raw = tex.trim();
  if (/^\\(?:text|mathrm)\{[a-z][a-z0-9_]+\}$/.test(raw)) return undefined;
  const name = src.trim();
  if (!/^[a-z][a-z0-9_]+$/.test(name)) return tex;
  try {
    return texText(raw).trim() === name ? undefined : tex;
  } catch {
    return tex;
  }
}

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

/** Node types that can appear in a pure flat mathematical graph where 3D adds nothing. */
const FLAT_GRAPH_TYPES = new Set(["axes", "line", "point", "phasor", "label", "dimension", "angle", "group", "trail", "mark", "projection", "arrow", "sphere"]);
const isZero = (v: unknown) => v === undefined || v === 0 || (typeof v === "string" && /^\s*-?0(?:\.0+)?\s*$/.test(v));
const vecHasZ = (v: unknown): boolean => Array.isArray(v) && v.length >= 3 && !isZero(v[2]);

/** Whether a document is a pure flat mathematical graph (axes/curves/points in the xy plane, no 3D bodies or depth). */
export function isFlatGraph(doc: StemDoc): boolean {
  if (doc.view?.up === "z") return false;
  const nodes = Object.values(doc.nodes ?? {});
  if (!nodes.length) return false;
  let hasAxes = false;
  let hasCurve = false;
  let hasPlainSphere = false;
  for (const n of nodes) {
    if (!FLAT_GRAPH_TYPES.has(n.type)) return false;
    if (n.type === "axes") {
      if (n.z !== undefined || (Array.isArray(n.names) && n.names.length >= 3)) return false;
      hasAxes = true;
    }
    if (n.type === "line" && n.curve !== undefined) hasCurve = true;
    if (n.type === "sphere") {
      if (n.material !== undefined || n.finish !== undefined) return false;
      hasPlainSphere = true;
    }
    if (vecHasZ(n.at) || vecHasZ(n.from) || vecHasZ(n.to) || vecHasZ(n.vec) || vecHasZ(n.offset)) return false;
    if (Array.isArray(n.points) && n.points.some(vecHasZ)) return false;
    if (vecHasZ((n.curve as { at?: unknown } | undefined)?.at)) return false;
    if (Array.isArray(n.rot) && (!isZero(n.rot[0]) || !isZero(n.rot[1]))) return false;
  }
  if (hasPlainSphere && !hasAxes) return false;
  return hasAxes || hasCurve;
}

/** Bodies that a drawing from the front shows whole, when they all stand in one plane. A spring, a joint or a surface has a shape of its own. */
const FRONT_TYPES = new Set([...FLAT_GRAPH_TYPES, "box", "ground", "bars"]);
/**
 * Whether all that a scene shows lies in one plane: rows of bars, a channel between two walls, a flight over the ground.
 * Perspective only makes equal lengths unequal there. A body alone, or one on springs, is a thing and stays solid.
 */
export function inOnePlane(doc: StemDoc): boolean {
  if (doc.view?.up === "z") return false;
  const nodes = Object.values(doc.nodes ?? {});
  let sign = false;
  let deep = 0;
  const heights = [0];
  /** One depth for all of the run, as a plain number */
  const level = (v: unknown): boolean => {
    if (!Array.isArray(v) || isZero(v[2])) return true;
    const z = Number(v[2]);
    return Number.isFinite(z) && !!heights.push(z);
  };
  for (const n of nodes) {
    if (!FRONT_TYPES.has(n.type)) return false;
    if (n.type === "axes" && (n.z !== undefined || (Array.isArray(n.names) && n.names.length >= 3))) return false;
    if (n.cut !== undefined || n.explode !== undefined) return false;
    const curve = (n.curve as { at?: unknown } | undefined)?.at;
    if (![n.at, n.from, n.to, n.offset, curve, ...(Array.isArray(n.points) ? n.points : [])].every(level) || vecHasZ(n.vec)) return false;
    if (Array.isArray(n.rot) && (!isZero(n.rot[0]) || !isZero(n.rot[1]))) return false;
    if (n.type === "box") {
      const z = Array.isArray(n.size) ? Number(n.size[2]) : NaN;
      if (Number.isFinite(z)) deep = Math.max(deep, z);
    }
    sign ||= n.type === "trail" || n.type === "bars" || (n.type === "box" && n.repeat !== undefined) || (n.type === "line" && n.curve !== undefined);
  }
  return sign && Math.max(...heights) - Math.min(...heights) <= deep;
}

/** Opening view of a document: an explicit author choice always wins; otherwise physical scenes open in 3d, and what lies in one plane is seen straight from the front. */
export function defaultMode(doc: StemDoc): Mode {
  return doc.view?.mode ?? doc.view?.modes?.[0] ?? (isFlatGraph(doc) || inOnePlane(doc) ? "2d" : "3d");
}

/** Views offered to the reader: explicit `view.modes` always wins; otherwise a 3d/iso scene also offers 2d, one that lies in a plane also offers 3d, and a flat graph stays 2d. */
export function modesOf(doc: StemDoc): readonly Mode[] {
  if (doc.view?.modes?.length) return doc.view.modes;
  const mode = defaultMode(doc);
  if (mode === "2d") return doc.view?.mode || isFlatGraph(doc) ? ["2d"] : ["2d", "3d"];
  return [mode, "2d"];
}

/** Whether a document is only ever seen as a flat drawing. */
export const onlyFlat = (doc: StemDoc): boolean => [...modesOf(doc), defaultMode(doc), ...(doc.story ?? []).map((b) => b.view?.mode ?? "2d")].every((m) => m === "2d");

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
  let ink = !nodes.some((n) => (n.type === "sphere" || n.type === "point") && n.raw.tone === "ink");
  const plainPts = nodes.filter((n) => n.type === "point" && plain(n));
  for (const n of nodes) {
    const raw = n.raw as Raw;
    const isBall = n.type === "sphere" && plain(n) && raw.material === undefined && raw.finish === undefined;
    const isPt = n.type === "point" && plain(n) && plainPts.length > 1;
    if (!isBall && !isPt) continue;
    const tone = isBall && ink ? "ink" : free.shift();
    if (isBall) ink = false;
    if (tone) n.quiet = tone;
  }
}

/** What an arrow stands for, by its unit, and the tone of that. The first is taken when there is no unit. */
const KINDS: readonly (readonly [Tone, string])[] = [["force", "N"], ["velocity", "m/s"], ["acceleration", "m/s^2"], ["moment", "N*m"]];
/** Tones for a second arrow of a kind. Those in one group look alike, so only one of them is used. A velocity or an acceleration keeps its own */
const MORE: readonly Tone[] = ["reaction", "warn", "field", "moment", "muted", "ok", "current"];
const HUES: readonly (readonly Tone[])[] = [["reaction", "ok"], ["warn", "moment", "current", "hot"], ["field", "velocity", "cold"], ["force", "accent"], ["acceleration"], ["muted"], ["ink"]];
const hue = (t: Tone) => HUES.findIndex((h) => h.includes(t));

/**
 * Gives arrows without a tone one of their own: that of a velocity, an acceleration, a moment or a force,
 * and another one to the second of a kind. What the author wrote stays, and is not used twice. Arrows of
 * one name, and the parts of one vector, such as F_x and F_y, share theirs. It follows from the document
 * alone, so nothing changes its colour while the reader plays.
 */
export function toneArrows(nodes: readonly CNode[], unitOf: (src: string, node: CNode) => string | undefined): void {
  const arrows = nodes.filter((n) => n.type === "arrow");
  const open = arrows.filter((n) => {
    const raw = n.raw as Raw;
    return raw.tone === undefined && raw.color === undefined && raw.material === undefined;
  });
  if (!open.length) return;
  const kindOf = (n: CNode): Tone => {
    const { legend, vec } = n.raw as { legend?: unknown; vec?: unknown[] };
    const row = typeof legend === "object" && legend ? (legend as { value?: unknown; unit?: string }) : { value: legend };
    const src = (vec ?? []).map(String).filter((x) => !/^\s*-?[\d.]+\s*$/.test(x));
    const said = row.value === undefined || row.value === "none" ? undefined : (row.unit ?? unitOf(String(row.value), n));
    const u = said ?? (src.length ? unitOf(src.length > 1 ? `hypot(${src.join(", ")})` : src[0], n) : undefined);
    const d = u === undefined ? null : parseUnit(u);
    return (d && KINDS.find(([, k]) => sameDim(parseUnit(k)!.d, d.d))?.[0]) || "force";
  };
  const raw = (n: CNode) => n.raw as Raw;
  const plain = (t: Text | undefined) => (t === undefined ? "" : typeof t === "string" ? t : (Object.values(t)[0] ?? ""));
  /** F_x and $F_{y}$ are parts of F. W_1 and W_2 are two weights */
  const part = (n: CNode) => /^\$?\s*(?:\\vec\s*)?\{?([A-Za-z]+)\}?_\{?[xyz]\}?\s*\$?$/.exec(plain(raw(n).label))?.[1];
  const name = (n: CNode) => part(n) ?? JSON.stringify(first(raw(n).about) ?? raw(n).label ?? n.id.split("/").at(-1));
  const had = new Map<string, Tone>();
  const used = new Set<Tone>();
  for (const n of arrows) if (raw(n).tone !== undefined) {
    used.add(raw(n).tone!);
    had.set(`${kindOf(n)}|${name(n)}`, raw(n).tone!);
  }
  const written = new Set(nodes.flatMap((n) => (typeof n.raw.tone === "string" ? [n.raw.tone as Tone] : [])));
  const waiting: CNode[] = [];
  for (const n of open) {
    const kind = kindOf(n);
    const key = `${kind}|${name(n)}`;
    if (!had.has(key) && !used.has(kind)) {
      had.set(key, kind);
      used.add(kind);
    }
    n.quiet = had.get(key);
    if (!n.quiet) waiting.push(n);
  }
  for (const n of waiting) {
    const kind = kindOf(n);
    const key = `${kind}|${name(n)}`;
    if (!had.has(key)) {
      const taken = new Set([...used, ...written]);
      const hues = new Set([...taken].map(hue));
      const tone = MORE.find((t) => !hues.has(hue(t))) ?? MORE.find((t) => !taken.has(t));
      if (tone) used.add(tone);
      had.set(key, tone ?? kind);
    }
    n.quiet = had.get(key);
  }
}
