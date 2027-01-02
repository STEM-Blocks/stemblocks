import { LIMIT } from "./expr.ts";
import { Sim, snapped, tryCompile, type Program } from "./model.ts";
import type { Expr, Issue, StemDoc } from "./types.ts";

type Values = Readonly<Record<string, number>>;

/** All right sides see the same settings. Reading duration settles the static
 * variables without solving a trajectory or disturbing the reader's run. */
export function setting(program: Program, set: Record<string, Expr>, before: Values, path: string, issues: Issue[]) {
  const values: Record<string, number> = {};
  let sim: Sim | undefined;
  for (const [name, src] of Object.entries(set)) {
    const at = path + "." + name;
    const param = program.params.find((p) => p.name === name);
    if (!param) {
      issues.push({ level: "error", path: at, message: `"${name}" is not a parameter` });
      continue;
    }
    let value = src;
    if (typeof value === "string") {
      const c = tryCompile(value, program.scope, at, issues);
      if (!c) continue;
      if ([...c.deps].some((i) => !program.params.some((p) => p.slot === i) && !program.vars.some((v) => v.slot === i && !v.moves))) {
        issues.push({ level: "error", path: at, message: "Use only parameters and variables that do not change with time" });
        continue;
      }
      try {
        if (!sim) {
          sim = new Sim(program, 2);
          for (const n in before) sim.set(n, before[n]);
          void sim.duration;
          sim.e.work = LIMIT;
        }
        value = c.f(sim.e);
      } catch {
        value = NaN;
      }
    }
    if (!Number.isFinite(value)) issues.push({ level: "error", path: at, message: `"${src}" does not give a finite setting` });
    else values[name] = snapped(program.doc.params![name], value);
  }
  return values;
}

export function ready(doc: StemDoc, program: Program, issues: Issue[]): StemDoc<number> {
  if (!doc.cases && !doc.story && !doc.pin) return doc as StemDoc<number>;
  const current = Object.fromEntries(Object.entries(doc.params ?? {}).map(([n, p]) => [n, p.value]));
  const ids = new Set<string>();
  for (const [i, c] of (doc.cases ?? []).entries()) {
    const path = "cases." + i;
    if (!c.id.trim() || ids.has(c.id)) issues.push({ level: "error", path: path + ".id", message: "Give each case a different, nonempty id" });
    ids.add(c.id);
    const count = issues.length;
    const values = setting(program, c.set, current, path + ".set", issues);
    if (issues.length === count && Object.entries(values).every(([n, x]) => current[n] === x))
      issues.push({ level: "warning", path: path + ".set", message: "This case gives the start settings", hint: "Take this case out, since Reset does the same, or give it another setting" });
  }
  // Preserve the original document (and its identity) for numeric stories.
  const formula = (s?: Record<string, Expr>) => Object.values(s ?? {}).some((x) => typeof x === "string");
  if (!formula(doc.pin?.set) && !doc.story?.some((b) => formula(b.set) || formula(b.ask?.set) || formula(b.pin?.set))) return doc as StemDoc<number>;
  // Copy only the story and pin. Leave absent fields absent so the resolved
  // document can itself be validated or rendered.
  const story = structuredClone(doc.story);
  const pin = structuredClone(doc.pin);
  const resolve = (part: { set?: Record<string, Expr> } | undefined, path: string) => {
    if (part?.set && formula(part.set)) part.set = setting(program, part.set, current, path, issues);
  };
  resolve(pin, "pin.set");
  for (const [i, beat] of (story ?? []).entries()) {
    const path = "story." + i;
    resolve(beat, path + ".set");
    Object.assign(current, beat.set);
    resolve(beat.ask, path + ".ask.set");
    resolve(beat.pin, path + ".pin.set");
  }
  return { ...doc, ...(story && { story }), ...(pin && { pin }) } as StemDoc<number>;
}
