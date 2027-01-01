/**
 * Runs that go on after their end: the ball has landed and is gone, while charts and values run on to heights below
 * zero. What a reader sees and what a reader reads are then two different things. `fitcheck.ts` names a body that
 * sinks through the ground.
 */
import { plainMaths, pick } from "./text.ts";
import type { Block } from "./block.ts";
import type { Env, Fn } from "./expr.ts";
import { Sim } from "./model.ts";
import type { Issue } from "./types.ts";
import type { CNode } from "./vocab.ts";

const STEPS = 120;
/** This much of a run may be left when its end is seen: a picture or two */
const TAIL = 0.03;
/** Parts that stand for a thing. A name, an arrow or a path may go away at any time */
const NO_BODY = new Set(["arrow", "label", "line", "trail", "dimension", "angle", "group", "field", "surface", "axes"]);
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
    ...b.plots.filter((c) => c.kind === "time").flatMap((c) => c.y.filter((y) => !y.show).map((y) => ({ f: y.f, what: `the chart "${c.id}"` }))),
    ...b.readouts.filter((r) => !r.show).map((r) => ({ f: r.f, what: `the value "${r.label ? plainMaths(pick(r.label)) : r.src}"` })),
  ];
  const slots = new Map([...new Set([...tested.values()].flat())].map((w) => [w, program.scope.find(w)]));
  /** From which step on it is gone for the rest of the run */
  const gone = new Map<CNode, number>();
  const seen = new Set<CNode>();
  const rows: number[][] = [];
  const names: Map<string, number>[] = [];
  for (let k = 0; k <= STEPS; k++) {
    sim.at((duration * k) / STEPS);
    rows.push(values.map((v) => v.f(e)));
    names.push(new Map([...slots].flatMap(([w, s]) => (s === undefined ? [] : [[w, e[s]] as [string, number]]))));
    for (const n of tested.keys()) {
      if ((n.p.show as Fn)(e) > 0.02) {
        seen.add(n);
        gone.delete(n);
      } else if (seen.has(n) && !gone.has(n)) gone.set(n, k);
    }
  }
  /** A curve or a value that is not at rest from step k on */
  const on = (k: number) => values.find((_, i) => {
    const all = rows.map((r) => r[i]).filter(Number.isFinite);
    const late = rows.slice(k).map((r) => r[i]).filter(Number.isFinite);
    return late.length > 1 && Math.max(...late) - Math.min(...late) > 0.01 * (Math.max(...all) - Math.min(...all));
  });
  for (const [n, k] of gone) {
    if (k > STEPS * (1 - TAIL)) continue;
    // What it hangs on moves on all the time. A step or a phase that is over moves now and then
    const moves = tested.get(n)!.some((w) => {
      const late = names.slice(k).map((q) => q.get(w) ?? NaN);
      return late.filter((v, i) => i && Math.abs(v - late[i - 1]) > 1e-9 * Math.abs(v)).length > 0.8 * (late.length - 1);
    });
    const goes = moves && on(k);
    if (!goes) continue;
    const end = +((duration * k) / STEPS).toPrecision(2);
    const unit = doc.time.unit ?? "s";
    // One end of a run is one fault, however many parts go with it
    return [{
      level: "warning", path: `nodes.${n.id}.show`,
      message: `"${n.id}" is gone at about ${end} ${unit}, but the run goes on to ${+duration.toPrecision(3)} ${unit} and ${goes.what} still changes`,
      hint: 'End the run there: "time": { "duration": ... } with the formula of that moment, so that it follows the controls. If that moment has no formula, hold the last state: a state "going" with init 1 and rate 0, an entry in `events` that sets it to 0 at the end, and every other `rate` times going. Then leave out `show`, and the body stays where it ended',
    }];
  }
  return [];
}
