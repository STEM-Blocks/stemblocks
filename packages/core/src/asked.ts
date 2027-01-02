/**
 * The setting that a sentence speaks of: "the gap H is doubled", "raise N to 40", "with 2 discs", "switch to the
 * triangle". A question is answered by the case that it asks about, and a task for the reader starts from another one.
 * It reads English, and only what names one control and one value. Everything else is left alone.
 */
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const LITTLE = new Set(["the", "a", "an", "of", "at", "in", "on", "to", "between", "from", "for", "and", "with", "by", "above"]);
const wordsOf = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !LITTLE.has(w));
const alike = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s`;
const DIGITS: Record<string, string> = { zero: "0", two: "2", three: "3", four: "4", five: "5", six: "6", eight: "8", ten: "10" };
const DO = /\b(?:set|switch|change|choose|pick|select|take|turn|use|try|make|raise|lower|move)\b/i;
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The settings that a text names, as controls with their values. `now` are the values that they start from. */
export function asked(said: string, params: Obj, now: Obj): Record<string, number> {
  const out: Record<string, number> = {};
  const controls = Object.entries(params).filter((e): e is [string, Obj] => isObj(e[1]) && !e[1].hidden);
  const plain = said.replace(/\\[a-zA-Z]+/g, (m) => m.slice(1)).replace(/\$|\{[^}]*\}/g, " ").replace(/\]\([^)]*\)|\[/g, " ").replace(/\b(zero|two|three|four|five|six|eight|ten)\b/gi, (w) => DIGITS[w.toLowerCase()]);
  for (const sentence of plain.split(/(?<=[.!?;])\s+/)) {
    // "a1 = 30 mm and a2 = 0" says it of each, while "az - p = 90" or "2*p = 10" is a relation, not setting p
    for (const [k, p] of controls) {
      for (const m of sentence.matchAll(new RegExp(`(?<![\\w'’])${escaped(k)}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)(?![\\d.]*\\d)`, "g"))) {
        if (/(?:[-+−–*/×÷^]|[\d)])\s*$/.test(sentence.slice(0, m.index))) continue;
        const v = Number(m[1]);
        if (Number.isFinite(v) && (typeof p.min !== "number" || v >= p.min) && (typeof p.max !== "number" || v <= p.max)) {
          out[k] ??= v;
          break;
        }
      }
    }
    // The control with the most of its words in the sentence, when it is only one
    const heard = wordsOf(sentence);
    const scored = controls.filter(([, p]) => !p.options).map(([k, p]) => {
      const own = wordsOf(str(p.label).split("(")[0]).filter((w) => w !== k.toLowerCase());
      const letter = new RegExp(`(?<![\\w'’])${escaped(k)}(?![\\w'’])`).test(sentence) && !(k === "a" || k === "I");
      const hits = own.filter((w) => heard.some((h) => alike(h, w)));
      return { k, p, own, hits, score: letter ? 10 : hits.length / Math.max(1, own.length) >= 0.5 && hits.some((w) => w.length > 2) ? hits.length : 0 };
    }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    const best = scored[0];
    if (best && !(scored[1]?.score === best.score)) {
      const { k, p } = best;
      const was = Number(now[k] ?? p.value);
      const at = [...sentence.matchAll(new RegExp([escaped(k), ...best.hits.map((w) => `${escaped(w)}s?`)].map((w) => `(?<![\\w])${w}(?![\\w])`).join("|"), "gi"))].map((m) => ({ start: m.index, end: m.index + m[0].length }));
      const near = (i: number, far: number) => at.some((a) => Math.abs(i - a.end) <= far);
      const times = /\b(doubled?|halved?|tripled?|(\d+) times)\b/i.exec(sentence);
      let v: number | undefined;
      // "2 times longer" is what comes out, not what is set
      if (times && near(times.index, 30) && (!times[2] || (DO.test(sentence) && /^\s*(?:bigger|larger|higher|as)/.test(sentence.slice(times.index + times[0].length))))) v = was * (times[2] ? Number(times[2]) : /^d/i.test(times[0]) ? 2 : /^t/i.test(times[0]) ? 3 : 0.5);
      else {
        for (const m of sentence.matchAll(/(?:\b(?:to|is|at|of|with|are|from)|=)\s*(-?\d+(?:\.\d+)?)(?![\w.]*\d|\s*(?:times|%))/gi)) {
          const from = m[0].startsWith("from");
          const eq = m[0].startsWith("=");
          const counted = best.hits.some((w) => new RegExp(`^\\s*${escaped(w)}s?\\b`, "i").test(sentence.slice(m.index + m[0].length)));
          const direct = eq
            ? at.some((a) => a.end <= m.index && /^\s*$/.test(sentence.slice(a.end, m.index)) && !/(?:[-+−–*/×÷^]|[\d)])\s*$/.test(sentence.slice(0, a.start)))
            : at.some((a) => m.index >= a.end - 1 && m.index - a.end <= 14);
          if (v === undefined && !from && (counted || direct)) v = Number(m[1]);
        }
      }
      if (v !== undefined && Number.isFinite(v) && (typeof p.min !== "number" || v >= p.min) && (typeof p.max !== "number" || v <= p.max)) out[k] ??= +v.toPrecision(12);
    }
    // A choice goes by the name of its button
    if (DO.test(sentence)) for (const [k, p] of controls) if (Array.isArray(p.options)) {
      const named = p.options.filter((o): o is Obj => isObj(o) && typeof o.value === "number" && wordsOf(str(o.label).split(/[:(]/)[0]).length > 0 && wordsOf(str(o.label).split(/[:(]/)[0]).every((w) => heard.some((h) => alike(h, w))));
      if (named.length === 1) out[k] ??= named[0].value as number;
    }
  }
  return out;
}
