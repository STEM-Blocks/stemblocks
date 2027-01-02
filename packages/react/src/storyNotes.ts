import type { Stem } from "@sulur/stemblocks";
import { formatTrialParam, infoOf, inLocale, plainMaths, rawPick, unitNow, withUnit } from "@sulur/stemblocks/internal";

export function changedSettings(stem: Stem): string[] {
  if (stem.asking) return [];
  return (stem.snap.changes ?? []).flatMap(({ name, from, to }) => {
    const p = stem.block.doc.params?.[name];
    if (!p) return [];
    const show = (v: number) => formatTrialParam(p, v, stem.locale, stem.env);
    const suffix = p.options ? "" : withUnit("", unitNow(p, stem.env));
    const old = show(from);
    const label = plainMaths(rawPick(p.label, stem.locale)) || name;
    const start = suffix && old.endsWith(suffix) ? old.slice(0, -suffix.length) : old;
    return [`${label} ${start} → ${show(to)}`];
  });
}

// Plain TeX has no link target. Only recognise a whole, unambiguous symbol,
// including its subscript. Never read a command or a term id as letters.
const subscript = (tex: string) => tex.replace(/_\{(\w+)\}/g, "_$1");
const tokens = (tex: string) => subscript(tex).replace(/\\(?:term|sym|text|mathrm|live)\{[^{}]*\}/g, "")
  .match(/(?:\\[a-zA-Z]+|[a-zA-Z])(?:_\w+)?/g) ?? [];

export function unexplained(stem: Stem, tex: string, linked: readonly string[]): string[] {
  const { doc, say } = stem.block;
  const line = say.find((s) => s.beat.id === stem.snap.beat);
  if (!line || stem.asking) return [];
  const parts = inLocale(line.words, stem.locale);
  const words = (s: string) => " " + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const prose = words(parts.map((p) => p.t === "text" || p.t === "ref" ? p.s : " ").join(""));
  const names = new Set(linked);
  const bySymbol = new Map<string, string | null>();
  for (const group of [doc.params, doc.vars, doc.states]) {
    for (const name of Object.keys(group ?? {})) {
      const symbol = subscript(infoOf(doc, name)?.tex ?? name);
      bySymbol.set(symbol, bySymbol.has(symbol) ? null : name);
    }
  }
  for (const token of tokens(tex)) {
    const name = bySymbol.get(token);
    if (name) names.add(name);
  }
  return [...names].filter((name) => {
    const info = infoOf(doc, name);
    const label = plainMaths(rawPick(info?.label, stem.locale));
    return label && info?.kind !== "list" && info?.kind !== "field"
      && !prose.includes(words(label)) && !parts.some((p) => (p.t === "ref" && p.to === name) || (p.t === "value" && p.src === name));
  });
}
