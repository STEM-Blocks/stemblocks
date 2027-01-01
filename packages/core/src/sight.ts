/**
 * What a reader would notice. The checker asks two things here: does play change the scene, and does
 * each control change anything? Both stop at the first difference, so a good block costs a few drawings.
 */
import { defaultMode, modesOf } from "./apart.ts";
import { infoOf, inLocale, type Block } from "./block.ts";
import { cameraOf, poseOf, project, type Camera } from "./camera.ts";
import { copyEnv, type Env } from "./expr.ts";
import { framesOf } from "./frame.ts";
import { aspectOf } from "./layout.ts";
import { light } from "./look.ts";
import { within } from "./loupe.ts";
import { Sim, snapped, varOf } from "./model.ts";
import { markerOf, samplePlot } from "./plot.ts";
import { SceneRunner, type Item } from "./scene.ts";
import type { Shown } from "./story.ts";
import { fmt, plain } from "./text.ts";
import type { Issue, Mode } from "./types.ts";

type Settings = Record<string, number>;
/** Numbers in steps that an eye can just tell apart, with the names of what they belong to. */
type Sight = { names: string[]; n: number[] };

/** Steps for one width of the picture: a step is about one and a half pixels */
const PLACE = 500;
/** Steps from black to white */
const COLOUR = 50;
/** Moments of a run. They keep no beat, or a wheel would be seen after whole turns only */
const MOMENTS = [0, 0.37, 0.071, 0.19, 0.533, 0.717, 0.893, 1];

export const same = (a: Sight, b: Sight, tol = 1): boolean =>
  a.n.length === b.n.length && a.names.length === b.names.length && a.names.every((s, i) => s === b.names[i]) && a.n.every((v, i) => v === b.n[i] || Math.abs(v - b.n[i]) < tol || (v !== v && b.n[i] !== b.n[i]));

/** The scene as numbers. They are copied, because the next drawing may use the same buffers. */
export function sight(items: readonly Item[], cam: Camera, e: Env, words: boolean): Sight {
  const names: string[] = [];
  const n: number[] = [];
  const at = (x: number, y: number, z: number) => {
    const [u, v] = project(cam, x, y, z);
    n.push(u * PLACE, (v * PLACE) / cam.aspect);
  };
  const tint = (c: ArrayLike<number>, i: number, size: number) => {
    for (let k = 0; k < size; k++) n.push(c[i + k] * COLOUR);
  };
  for (const it of items) {
    if (it.t === "label") {
      if (!words || it.alpha < 0.02) continue;
      names.push(it.node, plain(it.text, it.values ?? e));
      at(...it.at);
      n.push(it.alpha * COLOUR);
    } else if (it.t === "loupe") {
      if (it.alpha < 0.02) continue;
      names.push(it.node);
      at(...it.on);
      at(...it.at);
      n.push(it.alpha * COLOUR);
      // The round picture is a part of the whole one, and its steps are smaller
      const own = sight(it.items, within(cam), e, false);
      names.push(...own.names);
      for (const v of own.n) n.push((v * it.size * 2) / cam.width);
    } else if (it.t === "line") {
      if (it.c[3] < 0.02) continue;
      names.push(it.node, String(it.dash));
      const all = it.p.length / 3;
      for (let k = 0, step = Math.max(1, all / 200); k < all; k += step) at(...triple(it.p, Math.floor(k)));
      if (all) at(...triple(it.p, all - 1));
      if (it.col) for (let k = 0, step = Math.max(1, it.col.length / 200); k < it.col.length; k += step) n.push(it.col[Math.floor(k)] * COLOUR);
      tint(it.c, 0, 4);
      n.push(it.width);
    } else {
      const { geo, m } = it;
      const corners = geo.c.length / 3;
      // A shape can change in itself, as a surface does. Of many copies the place and the size are enough
      const few = Math.max(8, Math.floor(160 / Math.max(1, it.n)));
      for (let k = 0; k < it.n; k++) {
        if (it.c[k * 4 + 3] < 0.02) continue;
        names.push(it.node);
        const o = k * 16;
        const put = (x: number, y: number, z: number) => at(m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12], m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13], m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]);
        put(0, 0, 0);
        // Nobody sees a plain ball turn
        if (geo.round === "sphere") for (let r = 0; r < 3; r++) n.push(((Math.hypot(m[o], m[o + 1], m[o + 2]) * geo.r) / cam.width) * PLACE);
        else for (let j = 0, step = Math.max(1, corners / few); j < corners; j += step) put(...triple(geo.c, Math.floor(j)));
        tint(it.c, k * 4, 4);
      }
      if (geo.col) for (let j = 0, step = Math.max(1, geo.col.length / 300); j < geo.col.length; j += step) n.push(geo.col[Math.floor(j)] * COLOUR);
      if (it.cut) for (const plane of [it.cut.a, it.cut.b]) if (plane) n.push(...Array.from(plane as ArrayLike<number>, (v) => v * 100));
    }
  }
  return { names, n };
}
const triple = (p: ArrayLike<number>, i: number): [number, number, number] => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];

/** One model with one scene, which can be put to any setting and moment. */
class Eye {
  readonly sim: Sim;
  private readonly run: SceneRunner;
  private readonly cams = new Map<Mode, { cam: Camera; width: number }>();
  private readonly b: Block;
  constructor(b: Block) {
    this.b = b;
    this.sim = new Sim(b.program);
    this.run = new SceneRunner(b.scene, this.sim);
  }
  *put(s: Settings): Generator<void, void> {
    for (const n in s) this.sim.set(n, s[n]);
    yield* this.sim.prepare();
  }
  scene(mode: Mode, words: boolean): Sight {
    let c = this.cams.get(mode);
    if (!c) {
      const frame = framesOf(this.b)[mode];
      this.cams.set(mode, (c = { cam: cameraOf(poseOf(this.b.doc.view, mode, frame), aspectOf(this.b.doc, false)), width: frame.width }));
    }
    return sight(this.run.items({ theme: light, coarse: true, width: c.width, flat: +(mode === "2d") }), c.cam, this.sim.e, words);
  }
  /** Everything that is written beside the scene, at this moment. */
  words(show: Shown, beat: number): string {
    const { b, sim: { e } } = this;
    const say = b.say[beat];
    return JSON.stringify([
      say ? plain(inLocale(say.words, "en"), e) : plain(inLocale(b.about, "en"), e),
      b.readouts.filter((r) => show.readouts.includes(r.id)).map((r) => (r.show && !(r.show(e) > 0) ? "–" : fmt(r.f(e), r.digits))),
      b.legend.filter((r) => r.on(e, defaultMode(b.doc) === "2d")).map((r) => fmt(r.f(e), r.digits)),
      b.equations.filter((q) => show.equations.includes(q.id)).map((q) => plain(inLocale(q.words, "en"), e)),
    ]);
  }
  /** The curves and the marker of each chart. */
  charts(show: Shown): { id: string; n: number[] }[] {
    const { b, sim } = this;
    return b.plots.filter((c) => show.plots.includes(c.id)).map((c) => {
      const q = samplePlot(c, sim, copyEnv(sim.e), 48);
      const now = markerOf(c, sim, copyEnv(sim.e));
      return { id: c.id, n: [...q.x, ...q.y, ...(q.y2 ?? []), ...q.xss.flatMap((v) => [...v]), ...q.ys.flatMap((v) => [...v]), ...(now ? [now.x, ...now.y] : []), ...q.points.flatMap((p) => [p.x, p.y])] };
    });
  }
}
const sameCharts = (a: ReturnType<Eye["charts"]>, b: ReturnType<Eye["charts"]>): boolean =>
  a.every((c, i) => {
    const d = b[i];
    const size = c.n.reduce((m, v) => (Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0);
    return c.n.length === d.n.length && c.n.every((v, k) => v === d.n[k] || Math.abs(v - d.n[k]) <= Math.min(size, Math.max(Math.abs(v), Math.abs(d.n[k]), size * 1e-3)) * 2e-3 || (v !== v && d.n[k] !== d.n[k]));
  });

/** What runs along in a scene whose result does not follow the time: at most two marks, and points of a chart. `at` sets the moment. */
function runners(b: Block, at: (q: number) => Env): { nodes: string[]; points: string[] } {
  const p = b.program;
  const live = new Set([p.t, ...p.vars.filter((v) => v.moves).map((v) => v.slot)]);
  const moving = b.scene.nodes.filter((n) => n.deps.some((d) => live.has(d)));
  const marks = moving.filter((n) => n.type === "point" || n.type === "sphere");
  if (marks.length < moving.length) return { nodes: [], points: [] };
  const placeOf = (e: Env) => marks.map((n) => ((n.p.coords ?? n.p.at) as unknown as ((e: Env) => number)[] | undefined)?.map((f) => (typeof f === "function" ? f(e) : 0)).join() ?? "");
  const dots = b.plots.flatMap((c) => (c.kind === "time" ? [] : c.points.map((q) => ({ path: `plots.${c.id}.points.${q.id}`, q }))));
  const seen = [0, 0.37].map((q) => {
    const e = at(q);
    return { places: placeOf(e), dots: dots.map(({ q: d }) => [d.x(e), d.y(e)]) };
  });
  const nodes = marks.filter((_, i) => seen[0].places[i] !== seen[1].places[i]).map((n) => n.id);
  if (nodes.length > 2) return { nodes: [], points: [] };
  return {
    nodes,
    points: dots.filter((_, i) => Number.isFinite(seen[0].dots[i][0]) && String(seen[0].dots[i]) !== String(seen[1].dots[i])).map((d) => d.path),
  };
}

/** Warns about a run in which nothing moves, and about controls that do nothing. `others` are more settings to try a control with. */
export function* unseen(b: Block, others: readonly Settings[], out: Issue[]): Generator<void, void> {
  const { doc } = b;
  if (!b.scene.nodes.length) return;
  const modes = [...new Set([defaultMode(doc), ...modesOf(doc)])] as Mode[];
  const base: Settings = Object.fromEntries(Object.entries(doc.params ?? {}).map(([n, p]) => [n, p.value]));
  const eye = new Eye(b);

  if (doc.time) {
    yield* eye.put(base);
    const T = eye.sim.duration;
    let moves = !(T > 0);
    for (const mode of modes) {
      let first: Sight | undefined;
      for (const q of MOMENTS) {
        if (moves) break;
        yield;
        eye.sim.at(q * T);
        const now = eye.scene(mode, false);
        moves = !!first && !same(first, now);
        first ??= now;
      }
    }
    // A mark that runs along a chart is something to see as well
    const chart = () => b.plots.some((c) => c.kind !== "time" && c.points.some((q) => {
      const at = [0.3, 0.6].map((s) => {
        eye.sim.at(s * T);
        return q.x(eye.sim.e) + q.y(eye.sim.e);
      });
      return Number.isFinite(at[0] + at[1]) && at[0] !== at[1];
    }));
    const staticModel = !doc.states && !doc.fields && !b.program.events?.length;
    if (!moves && !chart()) out.push({
      level: "warning",
      path: "time",
      message: "Play changes nothing you can see: the scene looks the same at every moment that was tried",
      hint: staticModel
        ? 'This model has no states or fields. Remove `time` so there is no unused time bar (do not invent a dummy moving arrow; only if playback is required, move one small named point along a curve with `"show": "t > 0"`)'
        : "Leave `time` out if nothing happens in time. If something does, let that part of the scene follow `t` or a state",
    });
  }

  // Without states time only adds a show. The reader who does not press play has to see the result all the same,
  // unless a story leads through the run. One whose beats all stay at the same later moment does not
  const times = new Set(doc.story?.flatMap((beat) => [beat.until, beat.at].filter((t) => t !== undefined)));
  const still = !times.size || (times.size === 1 && !times.has(0) && doc.story!.length > 1);
  if (doc.time && still && !doc.states && !doc.fields && !b.program.events?.length) {
    const other = new Eye(b);
    yield* eye.put(base);
    const drawn = (q: number) => {
      eye.sim.at(q * eye.sim.duration);
      return new Set(eye.scene(modes[0], false).names);
    };
    const early = drawn(0);
    // A trail is where something has been, so it starts as nothing
    const runs = runners(b, (q) => {
      eye.sim.at(q * eye.sim.duration);
      return copyEnv(eye.sim.e);
    });
    const late = [...drawn(1)].filter((n) => b.scene.byId.has(n) && b.scene.byId.get(n)!.type !== "trail" && !early.has(n) && !runs.nodes.includes(n));
    // A mark that only shows that the page plays is one too many in the picture that a reader studies
    const idle = runs.nodes.filter((n) => early.has(n)).map((n) => `nodes.${n}`).concat(runs.points);
    if (idle.length) out.push({ level: "warning", path: `${idle[0]}.show`, message: "Nothing but this mark follows the time, so it stands about in the finished picture before play is pressed", hint: 'Give it "show": "t > 0". Then it is only there while the page plays' });
    if (late.length) out.push({ level: "warning", path: `nodes.${late[0]}`, message: `Before play is pressed ${late.slice(0, 3).map((n) => `"${n}"`).join(", ")} cannot be seen`, hint: "Draw the whole result at every moment, also at t = 0. Leave `time` out, or let it move only something extra" });
    for (const [name, p] of Object.entries(doc.params ?? {})) {
      if (p.hidden || p.options || p.min === undefined || p.max === undefined) continue;
      yield* eye.put(base);
      yield* other.put({ ...base, [name]: p.value === p.max ? p.min : p.max });
      const alike = (q: number) => {
        eye.sim.at(q * eye.sim.duration);
        other.sim.at(q * other.sim.duration);
        return modes.every((m) => same(eye.scene(m, false), other.scene(m, false)));
      };
      yield;
      if (alike(0) && !alike(1)) out.push({ level: "warning", path: `params.${name}`, message: "Before play is pressed this control changes nothing in the scene: the picture at t = 0 is not the result yet", hint: "Draw the whole result at every moment, also at t = 0. Leave `time` out, or let it move only something extra" });
    }
  }

  // Where a control stands: beside the opening scene, and in the beats that show it
  const free = Object.entries(doc.params ?? {}).flatMap(([n, p]) => (p.hidden ? [] : [n]));
  const all: Shown = { params: free, plots: b.plots.map((c) => c.id), equations: b.equations.map((q) => q.id), readouts: b.readouts.map((r) => r.id) };
  const told = { ...base };
  const places: { s: Settings; show: Shown; beat: number; times: number[] }[] = [{ s: base, show: all, beat: -1, times: [] }];
  b.say.forEach(({ beat, show }, i) => places.push({ s: { ...Object.assign(told, beat.set) }, show, beat: i, times: [beat.until, beat.at].filter((t) => t !== undefined) }));
  const twin = new Eye(b);
  for (const [name, p] of Object.entries(doc.params ?? {})) {
    if (!p.options && (p.min === undefined || p.max === undefined)) continue;
    const at = places.filter((c) => c.show.params.includes(name));
    if (!at.length) continue;
    const values = p.options ? p.options.map((o) => o.value) : [p.max!, p.min!, snapped(p, (p.min! + p.max!) / 2)];
    // Some controls matter only next to another setting. They are tried last, and only while nothing was seen
    const more = others.map((s) => ({ s, show: all, beat: -1, times: [] }));
    let seen = false;
    for (const c of [...at, ...more]) {
      const from = c.s[name];
      for (const v of new Set(values)) {
        if (seen || v === from) continue;
        yield* eye.put(c.s);
        yield* twin.put({ ...c.s, [name]: v });
        const [T, U] = [eye.sim.duration, twin.sim.duration];
        const times = T > 0 && U > 0 ? [...c.times.map((t) => [Math.min(t, T), Math.min(t, U)]), ...MOMENTS.map((q) => [q * T, q * U])] : [[0, 0]];
        for (const [t, u] of times) {
          if (seen) break;
          yield;
          eye.sim.at(t);
          twin.sim.at(u);
          seen = modes.some((m) => !same(eye.scene(m, true), twin.scene(m, true))) || eye.words(c.show, c.beat) !== twin.words(c.show, c.beat);
        }
        // Charts show the whole run at once, so a few moments are enough
        for (const [t, u] of times.slice(0, 3)) {
          if (seen || !c.show.plots.length) break;
          yield;
          eye.sim.at(t);
          twin.sim.at(u);
          seen = !sameCharts(eye.charts(c.show), twin.charts(c.show));
        }
      }
      if (seen) break;
    }
    if (!seen) {
      out.push({ level: "warning", path: `params.${name}`, message: "This control changes nothing you can see: the scene, the charts and the texts stay the same over its whole range", hint: "Use it in a formula of something that is drawn, or give it `hidden: true`, or take it out" });
      continue;
    }
    // A slider that clearly changes readouts while changing almost nothing in the main scene (e.g. drawn normalised as x/Le)
    if (!p.hidden && !p.options && p.min !== undefined && p.max !== undefined && b.readouts.length) {
      yield* eye.put({ ...base, [name]: p.min });
      yield* twin.put({ ...base, [name]: p.max });
      const [T, U] = [eye.sim.duration, twin.sim.duration];
      const qs = T > 0 && U > 0 ? [0, 0.37, 0.71, 1] : [0];
      let readoutMoved = false;
      let sceneMoved = false;
      for (const q of qs) {
        yield;
        eye.sim.at(q * T);
        twin.sim.at(q * U);
        if (!readoutMoved) {
          for (const r of b.readouts) {
            const va = r.f(eye.sim.e), vb = r.f(twin.sim.e);
            if (Number.isFinite(va) && Number.isFinite(vb) && Math.abs(va - vb) > 0.05 * Math.max(Math.abs(va), Math.abs(vb), 1e-9)) {
              readoutMoved = true;
              break;
            }
          }
        }
        if (!sceneMoved && modes.some((m) => !same(eye.scene(m, false), twin.scene(m, false), 3))) sceneMoved = true;
        if (sceneMoved) break;
      }
      if (readoutMoved && !sceneMoved) {
        out.push({
          level: "warning",
          path: `params.${name}`,
          message: "Moving this control clearly changes the readouts, but changes almost nothing in the main scene",
          hint: divided(b, name) ?? "draw it in real units on a fixed scale, so that the change is seen",
        });
      }
    }
  }
}

/** A formula in the scene that divides by something which follows a control, so that its change is lost. With the value of the start in its place it is seen. */
function divided(b: Block, control: string): string | undefined {
  const { doc } = b;
  const follows = (src: unknown, open: readonly string[] = []): boolean => (String(src).match(/[A-Za-z_]\w*/g) ?? []).some((w) => w === control || (!open.includes(w) && doc.vars?.[w] !== undefined && follows(varOf(doc.vars[w]).expr, [...open, w])));
  const scene = JSON.stringify(Object.values(doc.nodes).map(({ about: _a, ...n }) => n));
  const sim = new Sim(b.program);
  for (const [n, v] of Object.entries(doc.vars ?? {})) {
    const src = String(varOf(v).expr);
    const by = /\/\s*([A-Za-z_]\w*)(?!\w|\s*\()/.exec(src);
    if (!by || !new RegExp(`\\b${n}\\b`).test(scene) || !follows(by[1])) continue;
    const value = b.program.scope.find(by[1]) === undefined ? NaN : sim.read(by[1]);
    if (!Number.isFinite(value) || !value) continue;
    const fixed = `${n}0`;
    if (b.program.scope.find(fixed) !== undefined) continue;
    const unit = infoOf(doc, by[1])?.unit;
    return `"${n}" divides by ${by[1]}, which follows this control, so the change is lost. Divide by a fixed length, its value at the start: "params": { "${fixed}": { "value": ${+value.toPrecision(3)}, ${unit ? `"unit": "${unit}", ` : ""}"hidden": true } }, "vars": { "${n}": { "expr": ${JSON.stringify(src.replace(by[0], by[0].replace(by[1], fixed)))} } }`;
  }
  return undefined;
}
