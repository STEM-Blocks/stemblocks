/**
 * Where the reader is now, with the numbers of this moment.
 * Kept separate from `agent.ts` so React and other UI hosts can build ask context
 * without pulling the full agent toolset and document checker into their bundle.
 */
import { infoOf, inLocale } from "./block.ts";
import { compile, Scope } from "./expr.ts";
import type { Stem } from "./stem.ts";
import { askLine } from "./story.ts";
import { pick, plain, unitText } from "./text.ts";
import { describeTrials } from "./trials.ts";

const num = (v: number) => (Number.isFinite(v) ? String(+v.toPrecision(5)) : "not a number");

/** Where the reader is now, with the numbers of this moment. */
export function moment(s: Stem): string {
  const { block: b, snap, locale } = s;
  s.sim.at(s.t);
  const { doc } = b;
  const row = (n: string) => {
    const i = infoOf(doc, n);
    const label = pick(i?.label, locale);
    return `${n} = ${num(s.sim.get(n))}${i?.unit ? " " + i.unit : ""}${label ? ` (${label})` : ""}`;
  };
  const out = [`The reader looks at "${pick(doc.title, locale)}" at ${s.cite()}, ${snap.playing ? "playing" : "paused"}, in the ${snap.mode} view${snap.face ? `, straight from the ${snap.face}` : ""}.`];
  const units = Object.entries(snap.units);
  if (units.length) out.push(`The reader has the values shown in other units: ${units.map(([u, to]) => `${u} as ${unitText(to)}`).join(", ")}. The numbers below are in the units of the document, but for the words of the story.`);
  const beat = b.say.find((x) => x.beat.id === snap.beat);
  if (beat) out.push(`Story beat "${pick(beat.beat.title, locale)}": ${plain(inLocale(beat.words, locale), s.env, locale)}`);
  const ask = askLine(s);
  if (ask) out.push(ask);
  if (snap.selected) {
    const n = doc.nodes[snap.selected];
    out.push(`Selected part: ${snap.selected} (${n.type}). ${pick(n.about, locale)} Definition: ${JSON.stringify(n)}`);
    if (doc.parts && Object.hasOwn(doc.parts, n.type)) out.push(`It is one of the parts "${n.type}" of this document: ${JSON.stringify(doc.parts[n.type])}`);
  }
  const active = s.linked;
  if (active) {
    const name = active.term?.label ? ` (${pick(active.term.label, locale)})` : "";
    out.push(`Highlighted link: ${active.target.kind} ${active.target.id}${name}${active.nodes.size ? `; scene: ${[...active.nodes].join(", ")}` : ""}${active.terms.size ? `; terms: ${[...active.terms].join(", ")}` : ""}${active.series.size ? `; plots: ${[...active.series].join(", ")}` : ""}.`);
  }
  out.push(...(s.duration ? [`t = ${num(s.t)} ${doc.time?.unit ?? "s"}`] : []), ...[...Object.keys(doc.params ?? {}), ...Object.keys(doc.states ?? {}), ...Object.keys(doc.vars ?? {})].map(row));
  const { pinned } = s;
  if (pinned) {
    const e = pinned.at(s.t);
    const of = (n: string) => {
      const i = b.program.scope.find(n);
      return i === undefined ? NaN : e[i];
    };
    const set = Object.keys(doc.params ?? {}).filter((n) => pinned.of.params[n] !== snap.params[n]);
    const went = [...Object.keys(doc.states ?? {}), ...Object.keys(doc.vars ?? {})].filter((n) => num(of(n)) !== num(s.sim.get(n)));
    const both = (n: string) => `${n} = ${num(of(n))} there, ${num(s.sim.get(n))} now${infoOf(doc, n)?.unit ? `, in ${infoOf(doc, n)!.unit}` : ""}`;
    out.push(`${pinned.of.by === "reader" ? "The reader has pinned a setting" : "The document has pinned a setting"}${pinned.of.label ? ` called "${pick(pinned.of.label, locale)}"` : ""}, to compare it with the one of now${pinned.crowded || pinned.of.scene === false ? ". It is shown in the charts and beside the values only" : ""}. ${set.length || went.length ? `At this time: ${[...set, ...went].map(both).join("; ")}.` : "Both are the same so far."}`);
  }
  const many = s.ensemble;
  if (many) out.push(`The document runs the model ${many.of.runs} more times with other values of ${many.of.vary.map((v) => v.name).join(", ")}${many.of.label ? `, called "${pick(many.of.label, locale)}"` : ""}. They are pale in the ${many.of.nodes.length ? "scene and the charts over time" : "charts over time"}.`);
  const logged = describeTrials(b, s.snap.trials, locale, !!s.asking);
  if (logged) out.push(logged);
  if (snap.measure) out.push(`The reader has the ${snap.measure} measuring tool out on the scene.`);
  const read = b.scene.nodes.flatMap((n) => (n.vocab?.reads?.(n) ?? []).map((r) => ({ ...r, id: n.id })));
  for (const r of read) {
    const v = r.secret && s.asking ? "hidden until the reader has answered" : `${num(compile(r.src, new Scope(b.program.scope, true)).f(s.sim.e))}${r.unit ? ` ${r.unit}` : ""}`;
    out.push(`Probe ${r.id}: ${r.src} = ${v}`);
  }
  return out.join("\n");
}
