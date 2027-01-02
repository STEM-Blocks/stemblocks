/**
 * Runs that go on after their end: the ball has landed and is gone, while charts and values run on to heights below
 * zero. What a reader sees and what a reader reads are then two different things. `fitcheck.ts` names a body that
 * sinks through the ground.
 */
import { plainMaths, pick } from "./text.ts";
import { infoOf, type Block } from "./block.ts";
import type { Env, Fn } from "./expr.ts";
import { Sim, varOf } from "./model.ts";
import type { Issue } from "./types.ts";
import type { CNode } from "./vocab.ts";

const STEPS = 120;
/** This much of a run may be left when its end is seen: a picture or two */
const TAIL = 0.03;
/** Parts that stand for a thing. A name, an arrow or a path may go away at any time */
const NO_BODY = new Set(["arrow", "label", "line", "trail", "dimension", "angle", "group", "field", "surface", "axes"]);
/** The name that a curve has by itself, which a longer formula would lose. */
const first = (b: Block, src: string) => pick(infoOf(b.doc, src)?.label ?? src);
const WORD = /[A-Za-z_]\w*/g;

export function endIssues(b: Block): Issue[] {
  const { doc, program } = b;
  if (!doc.time || [...program.runs.values()].some((r) => r.slow)) return [];
  const moving = new Set([...Object.keys(doc.states ?? {}), ...Object.keys(doc.vars ?? {})]);
  const bodies = [...b.scene.byId.values()].filter((n) => !NO_BODY.has(n.type) && !n.parent && !n.loops.length && Array.isArray(n.raw.at) && n.p.at);
  const words = (src: unknown): string[] => (String(src).match(WORD) ?? []).filter((w) => moving.has(w));
  /** Names that decide whether it is seen, and also where it is */
  const tested = new Map<CNode, string[]>();
  for (const n of bodies) {
    if (n.raw.show === undefined || !n.p.show) continue;
    const place = new Set((n.raw.at as unknown[]).flatMap(words));
    const both = words(n.raw.show).filter((w) => place.has(w));
    if (both.length) tested.set(n, both);
  }
  if (!tested.size) return [];

  const sim = new Sim(program);
  const { duration } = sim;
  if (!(duration > 0)) return [];
  const e: Env = sim.e;
  const values = [
    ...b.plots.filter((c) => c.kind === "time").flatMap((c) => c.y.flatMap((y, i) => (y.show ? [] : [{ f: y.f, src: y.src, what: `the chart "${c.id}"`, hold: (when: string) => {
      const raw = doc.plots![c.id].y[i];
      return [`plots.${c.id}.y.${i}`, { ...(typeof raw === "object" ? {} : { label: first(b, y.src) }), expr: `${when} ? ${y.src} : none` }] as const;
    } }]))),
    ...b.readouts.flatMap((r, i) => (r.show ? [] : [{ f: r.f, src: r.src, what: `the value "${r.label ? plainMaths(pick(r.label)) : r.src}"`, hold: (when: string) => [`readouts.${i}`, { ...(typeof doc.readouts![i] === "object" ? {} : { expr: r.src }), show: when }] as const }])),
  ];
  const slots = new Map([...new Set([...tested.values()].flat())].map((w) => [w, program.scope.find(w)]));
  /** From which step on it is gone for the rest of the run */
  const gone = new Map<CNode, number>();
  const seen = new Set<CNode>();
  const rows: number[][] = [];
  const names: Map<string, number>[] = [];
  const all = [...b.scene.byId.values()].filter((n) => !NO_BODY.has(n.type) && !n.parent && !n.loops.length && n.p.at);
  const places: Map<CNode, string>[] = [];
  for (let k = 0; k <= STEPS; k++) {
    sim.at((duration * k) / STEPS);
    rows.push(values.map((v) => v.f(e)));
    names.push(new Map([...slots].flatMap(([w, s]) => (s === undefined ? [] : [[w, e[s]] as [string, number]]))));
    places.push(new Map(all.flatMap((n) => (Array.isArray(n.p.at) && (!n.p.show || (n.p.show as Fn)(e) > 0.02) ? [[n, (n.p.at as Fn[]).map((f) => f(e).toPrecision(6)).join()] as [CNode, string]] : []))));
    for (const n of tested.keys()) {
      if ((n.p.show as Fn)(e) > 0.02) {
        seen.add(n);
        gone.delete(n);
      } else if (seen.has(n) && !gone.has(n)) gone.set(n, k);
    }
  }
  /** A curve or a value that is not at rest from step k on */
  const on = (k: number) => values.filter((_, i) => {
    const all = rows.map((r) => r[i]).filter(Number.isFinite);
    const late = rows.slice(k).map((r) => r[i]).filter(Number.isFinite);
    return late.length > 1 && Math.max(...late) - Math.min(...late) > 0.01 * (Math.max(...all) - Math.min(...all));
  });
  /** What a formula follows: the states behind it, or the variables that move when it has none */
  const behind = (src: string): Set<string> => {
    const open = new Set<string>();
    const go = (s: unknown) => {
      for (const w of words(s)) if (!open.has(w)) {
        open.add(w);
        const [v, q] = [doc.vars?.[w], doc.states?.[w]];
        if (v !== undefined) go(varOf(v).expr);
        if (q) go(q.rate);
      }
    };
    go(src);
    const states = [...open].filter((w) => doc.states?.[w]);
    return new Set(states.length ? states : open);
  };
  for (const [n, k] of gone) {
    if (k > STEPS * (1 - TAIL)) continue;
    // What it hangs on moves on all the time. A step or a phase that is over moves now and then
    const moves = tested.get(n)!.some((w) => {
      const late = names.slice(k).map((q) => q.get(w) ?? NaN);
      return late.filter((v, i) => i && Math.abs(v - late[i - 1]) > 1e-9 * Math.abs(v)).length > 0.8 * (late.length - 1);
    });
    let going = moves ? on(k) : [];
    if (!going.length) continue;
    // While another body is still on its way the run has not ended. Then only what belongs to this one has to stop
    const other = all.some((o) => o !== n && places.slice(k).filter((p, i, late) => i && p.has(o) && late[i - 1].has(o) && p.get(o) !== late[i - 1].get(o)).length > 1);
    const own = behind(tested.get(n)!.join(" "));
    if (other) going = going.filter((v) => [...behind(v.src)].some((w) => own.has(w)));
    if (!going.length) continue;
    const [goes] = going;
    const end = +((duration * k) / STEPS).toPrecision(2);
    const unit = doc.time.unit ?? "s";
    // One end of a run is one fault, however many parts go with it
    return [{
      level: "warning", path: `nodes.${n.id}.show`,
      message: `"${n.id}" is gone at about ${end} ${unit}, but the run goes on to ${+duration.toPrecision(3)} ${unit} and ${goes.what} still changes`,
      hint: other ? `Another body still moves, so the run may go on, but what belongs to "${n.id}" has to stop with it. Write ${going.map((v) => v.hold(String(n.raw.show).replace(/\s*\?\s*1\s*:\s*0\s*$/, ""))).map(([path, v]) => `${path}: ${JSON.stringify(v)}`).join("; ")}` : 'End the run there: "time": { "duration": ... } with the formula of that moment, so that it follows the controls. If that moment has no formula, hold the last state: a state "going" with init 1 and rate 0, an entry in `events` that sets it to 0 at the end, and every other `rate` times going. Then leave out `show`, and the body stays where it ended',
    }];
  }
  return [];
}
