import { say, word } from "./say.ts";
/** What the tree, the menus and the keys do to an entry. */
import type { StemDoc } from "./model/core.ts";
import type { Desk } from "./model/desk.ts";
import { duplicateEntry, family, moveNode, removeEntry, stepEntry, type Spot } from "./model/ops.ts";
import { rename } from "./model/names.ts";
import { get, isObj, split } from "./model/paths.ts";

/** One of these, in a sentence. */
export const ONE: Record<string, string> = {
  nodes: word("part"), params: word("parameter"), states: word("state"), lists: word("list"), vars: word("formula"), fns: word("function"), fields: word("field"), events: word("event"), plots: word("plot"), readouts: word("readout"), equations: word("equation"), story: word("story step"), checks: word("check"), parts: word("kind of part"), styles: word("style"), tones: word("colour"), maps: word("colour map"),
};
export const SECTION: Record<string, string> = {
  params: word("Parameters"), states: word("States"), lists: word("Lists"), vars: word("Formulas"), fns: word("Functions"), fields: word("Fields"), events: word("Events"), plots: word("Plots"), readouts: word("Readouts"), equations: word("Equations"), story: word("Story"), checks: word("Checks"), parts: word("Own parts"), styles: word("Styles"), tones: word("Own colours"), maps: word("Own colour maps"),
};
const text = (v: unknown): string => (typeof v === "string" ? v : isObj(v) ? String(v.en ?? Object.values(v)[0] ?? "") : "");
/** The name of an entry on the screen. */
export function nameOf(doc: StemDoc, at: string): string {
  const [section, key] = split(at);
  if (at === "block") return say("About the block");
  if (!/^\d+$/.test(key)) return key;
  const v = get(doc, at);
  const name = isObj(v) ? text(v.title) || text(v.about) || text(v.label) || String(v.when ?? v.expr ?? "") : String(v ?? "");
  return name || `${say(ONE[section] ?? word("entry"))} ${+key + 1}`;
}
const short = (s: string) => (s.length > 32 ? `${s.slice(0, 30).trimEnd()}…` : s);

export function duplicate(desk: Desk, at: string): void {
  if (at === "block" || desk.view.slip) return;
  const r = duplicateEntry(desk.view.doc, at);
  desk.edit(r.doc, say("Duplicate {a}", { a: short(nameOf(desk.view.doc, at)) }), { select: r.at });
}
export function remove(desk: Desk, at: string): string | null {
  if (at === "block" || desk.view.slip) return null;
  const { doc } = desk.view;
  const [section, key] = split(at);
  const n = section === "nodes" ? family(doc.nodes, key).length - 1 : 0;
  const what = `${short(nameOf(doc, at))}${n ? say(" and {a} {b} in it", { a: n, b: n === 1 ? say("part") : say("parts") }) : ""}`;
  // The neighbour is next, so that several can be taken away with the keyboard
  const all = Object.keys((doc as unknown as Record<string, object>)[section]);
  const next = removeEntry(doc, at);
  const left = Object.keys((next as unknown as Record<string, object>)[section] ?? {});
  const i = all.indexOf(key);
  const to = section === "nodes" || !/^\d+$/.test(key) ? [...all.slice(i + 1), ...all.slice(0, i).reverse()].find((k) => left.includes(k)) : left[Math.min(i, left.length - 1)];
  desk.edit(next, say("Delete {a}", { a: what }), { select: to === undefined ? null : `${section}.${to}` });
  return say("Deleted {a}", { a: what });
}
export function step(desk: Desk, at: string, by: 1 | -1): void {
  if (at === "block" || desk.view.slip) return;
  const r = stepEntry(desk.view.doc, at, by);
  desk.edit(r.doc, by < 0 ? say("Move {a} up", { a: short(nameOf(desk.view.doc, at)) }) : say("Move {a} down", { a: short(nameOf(desk.view.doc, at)) }), { select: r.at });
}
export function move(desk: Desk, id: string, to: Spot): void {
  desk.edit(moveNode(desk.view.doc, id, to), to.in === undefined ? say("Move {a}", { a: id }) : say("Move {a} into {b}", { a: id, b: to.in }), { select: `nodes.${id}` });
}
/** Gives an entry a name. Throws with the reason when it cannot. */
export function name(desk: Desk, at: string, to: string): void {
  const [section, key] = split(at);
  desk.edit(rename(desk.view.doc, section, key, to), say("Rename {a} to {b}", { a: key, b: to }), { select: `${section}.${to}` });
}
