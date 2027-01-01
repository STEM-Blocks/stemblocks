/**
 * Whether a reader sees what the author placed: parts that leave a fixed view at the ends of the
 * sliders, a view that is far too wide, and arrows that are too short, hidden, or alike.
 */
import { defaultMode } from "./apart.ts";
import { compileBlock, compiled, type Block } from "./block.ts";
import { cameraOf, poseOf, type Camera } from "./camera.ts";
import { finish } from "./expr.ts";
import { boxOf, each, floorsOf, framesOf, PAGE, shapes, shapesOf, wordBox, type Box } from "./frame.ts";
import { aspectOf } from "./layout.ts";
import { writtenAt } from "./landed.ts";
import { arrowsOf, toldOf } from "./lens.ts";
import { light } from "./look.ts";
import { dot, len, sub, unit, type V3 } from "./math.ts";
import { Sim } from "./model.ts";
import { bodiesAt } from "./onbody.ts";
import { SceneRunner, type Item } from "./scene.ts";
import { pick } from "./text.ts";
import type { Issue, Mode, SceneNode, StemDoc, Text, Tone } from "./types.ts";
import type { CNode } from "./vocab.ts";

/** An arrow with less than this to see, in pixels of a page, is lost. The second is a length that can be read. */
const LOST = 8;
const CLEAR = 30;
/** Beside one of the same scale that is some times as long, an arrow needs a little more. */
const SMALL = 12;
const LONGER = 3;
/** An arrow on a body is at least this many times as long as the way from the middle of the body to its side. */
const STUB = 1.7;
/** An arrow that is longer than this share of the picture is in the way. */
const MOST = 0.3;
/** Parts may reach this far over the edge, as a share of the picture. */
const SLACK = 0.03;
/** A body with a path or arrows of its own is what the reader follows. Smaller than this, in pixels, it is only a dot. */
const DOT = 5;
/** Tones that differ by less look like one in a thin line */
const NEAR = 0.176;
/** From amounts of light to steps that an eye sees as equal */
const SEEN = 1 / 2.2;
/** The way of a run that fills less than this of a fixed view is lost in it. */
const FULL = 0.6;
/** So many times wider or higher than the drawing a picture is half empty */
const LOW = 1.4;
/** A picture that is longer than this is a strip on a page, whatever it shows. */
const STRIP = 3.5;
/** A drawing that reaches this far across its picture is as large as it can be. */
const ACROSS = 0.9;
/** An arrow longer than this share of the scene crosses the drawing, and a repair leaves it below the second. */
const CROSSES = 0.9;
const ROOM = 0.85;

/** What to do about a scene without a picture */
export const GRAPH = 'For a graph draw the graph itself, large: `axes`, and a `line` for each curve, such as { "type": "line", "curve": { "over": { "s": [0, "L", 200] }, "at": ["s", "f(s)"] } }';

/** What to take out of a view that somebody framed by hand. A flat drawing then also gets its own shape. */
export const unframed = ({ view, ...rest }: StemDoc): string =>
  view?.aspect && shapes({ ...rest, view: { ...view, aspect: undefined, center: undefined, width: undefined } } as StemDoc) ? "Leave out view.center and view.width, and view.aspect with them" : "Leave out view.center and view.width";
const join = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const over = (b: Box) => Math.max(-b[0], -b[1], b[2] - 1, b[3] - 1);
/** Two figures, never less than it was. */
const up = (v: number) => {
  const p = 10 ** (Math.floor(Math.log10(v)) - 1);
  return +(Math.ceil(v / p - 1e-9) * p).toPrecision(2);
};
const pct = (v: number) => `${Math.round(v * 100)} %`;

/** The usual letters of what arrows show, by the word that tells it. The first that fits is taken. */
const LETTERS: readonly (readonly [RegExp, string])[] = [
  [/\b(drag|air resistance)\b/i, "F_d"], [/\b(weight|gravity)\b/i, "W"], [/\b(tension|rod force|rope|string)\b/i, "T"], [/\bnormal\b/i, "N"], [/\bfriction\b/i, "f"],
  [/\bbuoyan/i, "F_b"], [/\blift\b/i, "L"], [/\b(velocity|speed)\b/i, "v"], [/\bacceleration\b/i, "a"], [/\b(torque|moment)\b/i, "M"],
  [/\b(net|resultant|sum)\b/i, "R"], [/\bmagnetic\b/i, "B"], [/\belectric\b/i, "E"], [/\b(force|push|pull|thrust)\b/i, "F"],
];
/** A letter for an arrow that has no name yet, unlike those beside it. */
function letterFor(about: string, had: ReadonlySet<string>): string {
  const [name] = about.split(/[.,:;(]/);
  const good = LETTERS.find(([r]) => r.test(name))?.[1] ?? /[A-Za-z]/.exec(name)?.[0].toUpperCase() ?? "F";
  if (!had.has(good)) return good;
  for (let i = 2; ; i++) if (!had.has(`${good[0]}_${i}`)) return `${good[0]}_${i}`;
}

/** A place as it is written, so that two parts at one point are known */
const spot = (at: unknown) => JSON.stringify(Array.isArray(at) ? [0, 1, 2].map((i) => String(at[i] ?? 0).replace(/\s/g, "")) : (at ?? "0"));
/** What marks a letter as a vector or as a value in a formula. */
const ACCENT = /\\(?:vec|mathbf|boldsymbol|mathrm|sym)(?![A-Za-z])/g;
/** From where to where a part reaches in height. */
const tallIn = (items: readonly Item[]) => (id: string) => {
  let [low, high] = [Infinity, -Infinity];
  for (const i of items) if (i.node === id && i.t !== "label") each(i, (_x, y) => { low = Math.min(low, y); high = Math.max(high, y); });
  return { low, high };
};

/** Colours as people name them, and the tones that look like that. */
const HUES: Record<string, readonly Tone[]> = {
  red: ["force", "acceleration"], crimson: ["force", "acceleration"], orange: ["accent", "hot", "current"], blue: ["velocity", "field", "cold"], green: ["reaction", "ok"], teal: ["reaction"],
  brown: ["moment", "warn", "current"], yellow: ["moment", "warn", "current"], purple: ["acceleration"], pink: ["acceleration"], grey: ["muted"], gray: ["muted"], black: ["ink"],
};
const HUED = new RegExp(`\\b(${Object.keys(HUES).join("|")}) (?:dashed |solid |thin |thick )?(curve|line|arrow|path|dot|bar)s?\\b`, "gi");
/** Less than these shares of its axes makes a graph small. */
const NARROW = [0.55, 0.5] as const;
/** In space, less than this share of the picture of the axes. */
const SPARSE = 0.25;
/** So far may a path run out below its axes, as a share of their height. */
const PAST = 0.15;

/** The direction of an arrow alone, written out so that it can be copied. */
function unitVec(vec: unknown): string {
  if (!Array.isArray(vec)) return "divide `vec` by its size";
  const all = vec.map(String);
  const own = all.filter((v) => +v !== 0);
  const size = own.length === 1 ? `abs(${own[0]})` : `sqrt(${own.map((v) => `(${v})^2`).join(" + ")})`;
  if (all.join("").length > 90) return "divide each part of `vec` by the length of the whole `vec`";
  return `\`"vec": ${JSON.stringify(all.map((v) => (+v === 0 ? 0 : `(${v})/max(${size}, 1e-9)`)))}\``;
}

export class Fit {
  private readonly b: Block;
  private readonly mode: Mode;
  private readonly cam: Camera;
  private readonly width: number;
  /** What the author framed. The rest follows the settings by itself */
  private readonly fixed: boolean;
  /** The place of each part over the run, at the values the block opens with */
  private readonly home = new Map<string, Box>();
  private readonly gone = new Map<string, { by: number; with: string }>();
  private readonly seen = new Map<string, { free: number; long: number; body?: string; /** From its place to the skin of that body */ deep: number }[]>();
  private readonly range = new Map<string, { min: number; max: number }>();
  private vertical?: string;
  /** Arrows and the largest value each stands for, and those that keep their length while it is 0 */
  private readonly worth = new Map<string, number>();
  private readonly idle = new Map<string, { long: number; with: string }>();
  /** The bodies that a path or an arrow hangs on, with their size in the picture */
  private readonly bodies = new Map<string, number>();
  /** What stands for the ground, and a body that goes on below it, with the moment */
  private readonly floors: string[];
  private readonly sunk = new Map<string, { floor: string; t: number }>();
  /** How high each body that starts on the ground was at the last moment, and those still coming down at the end */
  private readonly air = new Map<string, number>();
  private readonly hangs = new Map<string, { with: string; sets: Record<string, number>[] }>();
  /** Arrows that start at a body, or at the same point as it, by the body */
  private readonly riders = new Map<string, string[]>();
  /** Arrows that go on when their body is gone, with the moment, and bodies that are only missing at the very start */
  private readonly left = new Map<string, { body: string; t: number }>();
  private readonly late = new Set<string>();
  /** Non-floor, non-arrow world span at the opening setting, and bodies/arrows that grow oversized at slider ends */
  private baseSpan = 0;
  private readonly baseBody = new Map<string, number>();
  private readonly baseArrow = new Map<string, number>();
  private readonly bigBody = new Map<string, { share: number; with: string }>();
  private readonly bigArrow = new Map<string, { share: number; with: string }>();
  /** How long each arrow is beside a scene that a setting made small, with the parameters that differ there */
  private readonly spans: { span: number; set: Record<string, number> }[] = [];
  private readonly shares = new Map<string, { share: number; set: Record<string, number> }[]>();
  /** Bodies at one place, and at how many moments they were drawn and stood there */
  private readonly doubled = new Map<string, { id: string; other: string; same: number; both: number }>();
  private looks = 0;
  private first = true;
  private frameOfAxes?: Box;
  private drawnOnAxes?: Box;
  /** Flat-scene fill tracking over the opening run */
  private flatDrawn?: Box;
  private flatWords?: Box;
  private flatStretch?: { id: string; by: number };
  private flatSparse?: { t: number; w: number; h: number; area: number };
  /** Repeated arrow families whose arrows run through the tails of the next row */
  private readonly crowd = new Map<string, number>();
  constructor(b: Block) {
    this.b = b;
    const view = b.doc.view ?? {};
    this.mode = defaultMode(b.doc);
    const frame = framesOf(b)[this.mode];
    this.width = frame.width;
    this.cam = cameraOf(poseOf(view, this.mode, frame), aspectOf(b.doc, false));
    this.fixed = !!view.center && !!view.width;
    this.floors = floorsOf(b.scene);
    for (const n of b.scene.nodes) {
      if (n.raw.show === undefined || n.type === "arrow" || n.type === "line" || n.type === "trail" || n.type === "label" || n.raw.at === undefined) continue;
      const own = b.scene.nodes.filter((a) => a.type === "arrow" && (writtenAt(a.raw.at) === n.id || (a.raw.in === n.raw.in && a.raw.at !== undefined && spot(writtenAt(a.raw.at)) === spot(writtenAt(n.raw.at)))));
      if (own.length) this.riders.set(n.id, own.map((a) => a.id));
    }
  }
  /** Whether a body is there when its arrows are. */
  private rides(sim: Sim, run: SceneRunner, items: readonly Item[], q: number): void {
    const drawn = (all: readonly Item[], id: string) => all.some((i) => i.node === id && i.t === "mesh" && i.n > 0 && i.c[3] > 0.2);
    let soon: Item[] | undefined;
    for (const [id, arrows] of this.riders) {
      if (drawn(items, id)) continue;
      if (q === 0 && sim.duration) {
        if (!soon) {
          sim.at(sim.duration * 0.004);
          soon = run.items({ theme: light, coarse: true, width: this.width, flat: +(this.mode === "2d") });
          sim.at(0);
        }
        if (drawn(soon, id)) this.late.add(id);
      }
      if (q > 0) for (const a of arrows) if (!this.left.has(a) && drawn(items, a)) this.left.set(a, { body: id, t: q * sim.duration });
    }
  }
  /** Looks through the run that `sim` holds. The first one has the values the block opens with. */
  *look(sim: Sim, run: SceneRunner, setting: string): Generator<void, void> {
    const { first } = this;
    this.first = false;
    // The path of a body names it, or goes through the same place
    if (first) for (const n of this.b.scene.nodes) if (n.type === "trail") {
      const to = writtenAt(n.raw.at);
      const id = typeof to === "string" ? to : this.b.scene.nodes.find((o) => o.type === "sphere" && o.raw.in === n.raw.in && spot(writtenAt(o.raw.at)) === spot(writtenAt(n.raw.at)))?.id;
      if (id) this.bodies.set(id, 0);
    }
    if (!first && !this.fixed && !this.seen.size && !(this.floors.length && this.bodies.size)) return;
    const T = sim.duration;
    let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
    const bodySize = new Map<string, number>();
    const arrowSize = new Map<string, number>();
    for (const q of !T ? [0] : first ? [0, 0.1, 0.25, 0.5, 0.75, 1] : this.floors.length ? [0, 0.4, 0.9, 1] : [0, 0.4, 1]) {
      yield;
      sim.at(q * T);
      const items = run.items({ theme: light, coarse: true, width: this.width, flat: +(this.mode === "2d") });
      if (first) {
        if (this.mode !== "2d") this.duplicates(items);
        this.spread(items);
        this.arrows(run, items);
        this.crowded(run);
        if (this.mode === "2d") this.measureFlat(sim, items, q * T);
        if (this.riders.size) this.rides(sim, run, items, q);
        for (const [id, was] of this.bodies) {
          const box = boxOf(items.filter((i) => i.node === id && i.t === "mesh"), this.cam);
          if (Number.isFinite(box[0] + box[2])) this.bodies.set(id, Math.max(was, (box[2] - box[0]) * PAGE[0]));
        }
        if (this.floors.length) this.sinks(items, q * T);
      }
      if (!this.fixed && (this.bodies.size || this.seen.size)) {
        for (const it of items) {
          if (it.t === "label" || this.floors.includes(it.node) || run.arrows.has(it.node)) continue;
          if (this.bodies.has(it.node)) {
            let [bx0, bx1, by0, by1] = [Infinity, -Infinity, Infinity, -Infinity];
            each(it, (x, y) => { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); });
            if (Number.isFinite(bx0 + bx1)) bodySize.set(it.node, Math.max(bodySize.get(it.node) ?? 0, bx1 - bx0, by1 - by0));
            continue;
          }
          each(it, (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
        }
      }
      if (this.floors.length && T) this.flies(items, q, setting, sim);
      for (const { id, d } of run.vectors()) {
        const length = len(d);
        if (!(length > 1e-12)) continue;
        arrowSize.set(id, Math.max(arrowSize.get(id) ?? 0, length));
        const range = this.range.get(id) ?? { min: Infinity, max: 0 };
        range.min = Math.min(range.min, length);
        range.max = Math.max(range.max, length);
        this.range.set(id, range);
        const value = this.value(sim, id);
        if (value !== undefined) {
          this.worth.set(id, Math.max(this.worth.get(id) ?? 0, value));
          if (value < 1e-9 && length > (this.idle.get(id)?.long ?? 0)) this.idle.set(id, { long: length, with: `${setting}${T ? `, t = ${+(q * T).toPrecision(3)}` : ""}` });
        }
        if (first && q === 0 && Math.abs(d[2]) > length * 0.99) {
          const raw = this.b.scene.byId.get(id)?.raw;
          if (/^(weight|gravity|up)\b/i.test(pick(raw?.about ?? "").trim()) || /^(weight|gravity|up)$/i.test(id)) this.vertical = id;
        }
      }
      if (!this.fixed) continue;
      const parts = new Map<string, Item[]>();
      for (const i of items) if (i.t !== "label") parts.set(i.node, [...(parts.get(i.node) ?? []), i]);
      for (const [id, own] of parts) {
        const box = boxOf(own, this.cam);
        if (!Number.isFinite(box[0] + box[1] + box[2] + box[3])) continue;
        const was = this.home.get(id);
        if (first) this.home.set(id, was ? join(was, box) : box);
        // What runs out of the picture from the start, such as the ground, does so on purpose or was told already
        else if (over(box) > SLACK && !(was && over(was) > SLACK) && over(box) > (this.gone.get(id)?.by ?? 0)) this.gone.set(id, { by: over(box), with: setting });
      }
    }
    if (!this.fixed && Number.isFinite(minX + maxX) && Math.max(maxX - minX, maxY - minY) > 1e-9) {
      const span = Math.max(maxX - minX, maxY - minY);
      if (first) {
        this.baseSpan = span;
        for (const [id, sz] of bodySize) this.baseBody.set(id, sz / span);
        for (const [id, sz] of arrowSize) this.baseArrow.set(id, sz / span);
      } else if (this.baseSpan > 0 && span < this.baseSpan * 0.5) {
        this.spans.push({ span, set: this.changed(sim) });
        for (const [id, sz] of bodySize) {
          const raw = this.b.flat.nodes[id] as { r?: unknown } | undefined;
          const share = sz / span;
          if (typeof raw?.r === "number" && (this.baseBody.get(id) ?? 1) < 0.2 && share > 0.45 && share > (this.bigBody.get(id)?.share ?? 0)) {
            this.bigBody.set(id, { share, with: setting });
          }
        }
        for (const [id, sz] of arrowSize) {
          const raw = this.b.flat.nodes[id] as { len?: unknown } | undefined;
          const share = sz / span;
          this.shares.set(id, [...(this.shares.get(id) ?? []), { share, set: this.changed(sim) }]);
          if ((raw?.len === undefined || typeof raw.len === "number") && (this.baseArrow.get(id) ?? 1) < 0.4 && share > CROSSES && share > (this.bigArrow.get(id)?.share ?? 0)) {
            this.bigArrow.set(id, { share, with: setting });
          }
        }
      }
    }
  }
  /** Bodies that have gone through the ground at this moment. */
  private sinks(items: readonly Item[], t: number): void {
    const tall = tallIn(items);
    for (const floor of this.floors) {
      const top = tall(floor).high;
      for (const id of this.bodies.keys()) if (!this.sunk.has(id)) {
        const { low, high } = tall(id);
        if (Number.isFinite(low) && high < top - (high - low) / 2) this.sunk.set(id, { floor, t });
      }
    }
  }
  /** Bodies that leave the ground and are on their way down, but not there yet, when the run ends. */
  private flies(items: readonly Item[], q: number, setting: string, sim: Sim): void {
    const tall = tallIn(items);
    const ground = Math.max(...this.floors.map((f) => tall(f).high));
    if (q === 0) this.air.clear();
    for (const id of this.bodies.keys()) {
      const { low, high } = tall(id);
      const up = (low + high) / 2 - ground;
      const was = this.air.get(id);
      if (q === 0) {
        if (up < (high - low) * 0.8) this.air.set(id, 0);
      } else if (was !== undefined && q < 1) this.air.set(id, up || 0);
      else if (was !== undefined && up < was && up > high - low) this.hangs.set(id, { with: this.hangs.get(id)?.with ?? setting, sets: [...(this.hangs.get(id)?.sets ?? []), this.changed(sim)] });
    }
  }
  /** The parameters that are not at the values the block opens with. */
  private changed(sim: Sim): Record<string, number> {
    return Object.fromEntries(Object.entries(this.b.doc.params ?? {}).flatMap(([n, p]) => (sim.read(n) === p.value ? [] : [[n, sim.read(n)]])));
  }
  /** A length of the run with which every body lands, and none goes on below the ground. */
  private landing(): number | undefined {
    const { doc, source } = this.b;
    const T = doc.time?.duration;
    if (typeof T !== "number" || !source.time) return undefined;
    const sets = [...this.hangs.values()].flatMap((h) => h.sets).slice(0, 12);
    for (const k of [1.1, 1.25, 1.5, 2, 3]) {
      const duration = +(T * k).toPrecision(2);
      const b = compileBlock({ ...source, time: { ...source.time, duration } });
      if (!compiled(b)) return undefined;
      const sim = new Sim(b.program);
      const run = new SceneRunner(b.scene, sim);
      const fit = new Fit(b);
      for (const set of [{}, ...sets]) {
        for (const [n, p] of Object.entries(doc.params ?? {})) sim.set(n, (set as Record<string, number>)[n] ?? p.value);
        finish(sim.prepare());
        finish(fit.look(sim, run, ""));
      }
      if (fit.sunk.size) return undefined;
      if (!fit.hangs.size) return duration;
    }
    return undefined;
  }
  /**
   * A `len` that makes arrows `k` times as long and keeps them inside the scene at every setting. Where a slider
   * makes the whole scene smaller, the arrows follow it. Undefined when no simple formula does both.
   */
  private lenFor(ids: readonly string[], k: number, scale: number | string): string | undefined {
    const plain = Number.isFinite(+scale) ? +(+scale * k).toPrecision(2) : k === 1 ? scale : `${+k.toPrecision(2)}*(${scale})`;
    return this.follow(ids.flatMap((id) => this.shares.get(id) ?? []), k, plain, k === 1 && typeof plain === "string" ? `(${plain})` : String(plain));
  }
  /** The same for an arrow of one length. */
  private fixedLen(long: number): string {
    const plain = +long.toPrecision(2);
    return this.follow(this.spans.map(({ span, set }) => ({ share: plain / span, set })), 1, plain, String(plain)) ?? String(plain);
  }
  private follow(all: readonly { share: number; set: Record<string, number> }[], k: number, plain: number | string, before: string): string | undefined {
    const long = (q: { share: number }) => q.share * k > ROOM;
    if (!all.some(long)) return JSON.stringify(plain);
    const { params } = this.b.doc;
    for (const name of Object.keys(all.filter(long)[0].set)) {
      const start = params![name].value;
      if (!(start > 0) || !all.every((q) => !long(q) || (q.set[name] > 0 && (q.share * k * q.set[name]) / start <= ROOM))) continue;
      return JSON.stringify(`${before}*${name}/${start}`);
    }
    return undefined;
  }
  /** The vectors of a cross product that the scene names. When one of them is an arrow, the others are arrows too. */
  private rods(out: Issue[]): void {
    const { doc, scene } = this.b;
    const equations = Object.values(doc.equations ?? {}).map((q) => (typeof q === "string" ? q : (q.tex ?? "")));
    const words = [pick(doc.about ?? ""), ...equations].map((s) => s.replace(ACCENT, "").replace(/\\times/g, "×").replace(/[{}$]/g, "")).join("\n");
    const found = /(?<![A-Za-z])([A-Za-z])\s*=\s*([A-Za-z])\s*[x×]\s*([A-Za-z])(?![A-Za-z])/.exec(words);
    if (!found) return;
    const nameOf = (n: CNode) => {
      const { label, text } = n.raw as { label?: Text; text?: Text };
      return pick(label ?? text ?? "").replace(ACCENT, "").replace(/[{}$\s]/g, "");
    };
    const arrows = new Set(scene.nodes.filter((n) => n.type === "arrow" && n.raw.tip !== "none").map(nameOf));
    const names = found.slice(1);
    if (!names.some((n) => arrows.has(n))) return;
    for (const n of names) if (!arrows.has(n)) {
      const word = scene.nodes.find((q) => q.type !== "arrow" && nameOf(q) === n);
      out.push({ level: "warning", path: word ? `nodes.${word.id}` : "nodes", message: `"${n}" is a vector of ${found[0]}, and the scene has no arrow with that name`, hint: `Draw it as an \`arrow\` with \`"label": "$${n}$"\` and a tone of its own, also when it runs along a solid part` });
    }
  }
  /** Compare actual copies after show and repeat. Touching caps alone do not count. */
  private duplicates(items: readonly Item[]): void {
    const places = new Map<object, Map<string, string>>();
    const drawn = new Set<string>();
    const pairs = new Map<string, [string, string]>();
    for (const it of items) {
      if (it.t !== "mesh" || !it.geo.solid || it.cut || it.pale || !it.n) continue;
      const node = this.b.flat.nodes[it.node];
      if (!node || !["box", "sphere", "cylinder", "lathe", "cone", "extrude"].includes(node.type)) continue;
      let at = places.get(it.geo);
      if (!at) places.set(it.geo, at = new Map());
      drawn.add(it.node);
      for (let k = 0; k < it.n; k++) {
        const key = it.b[k] + "," + it.m.subarray(k * 16, k * 16 + 16).join(",");
        const other = at.get(key);
        if (other) pairs.set(`${it.node}|${other}`, [it.node, other]);
        else at.set(key, it.node);
      }
    }
    // Two balls that start together and part later are two balls
    for (const [key, [id, other]] of pairs) if (!this.doubled.has(key)) this.doubled.set(key, { id, other, same: 0, both: this.looks && -1 });
    for (const [key, q] of this.doubled) if (drawn.has(q.id) && drawn.has(q.other)) {
      q.both++;
      if (pairs.has(key)) q.same++;
    }
    this.looks++;
  }
  /** Axes that reach for the largest setting of a slider, so that what is drawn on them is small at all others. */
  private spread(items: readonly Item[]): void {
    const [axes, ...more] = this.b.scene.nodes.filter((n) => n.type === "axes");
    const { nodes, byId } = this.b.scene;
    const deep = this.mode !== "2d";
    // A point alone says little about how far the axes should reach
    if (!deep && !nodes.some((n) => n.type === "trail" || n.type === "line")) return;
    if (!axes || more.length || (axes.raw.system !== undefined && axes.raw.system !== "cartesian")) return;
    const raw = axes.raw as { x?: unknown; y?: unknown; triad?: unknown };
    const typed = (v: unknown) => Array.isArray(v) && v.every((q) => typeof q === "number");
    if (raw.triad || !typed(raw.x) || !typed(raw.y)) return;
    const kinds = new Set(["line", "trail", "sphere", "point"]);
    for (const it of items) {
      const own = it.node === axes.id;
      const type = byId.get(it.node)?.type ?? "";
      if (it.t === "label" || !(own || kinds.has(type) || (deep && type !== "axes"))) continue;
      const box = boxOf([it], this.cam);
      if (!Number.isFinite(box[0] + box[1] + box[2] + box[3])) continue;
      if (own) this.frameOfAxes = this.frameOfAxes ? join(this.frameOfAxes, box) : box;
      else this.drawnOnAxes = this.drawnOnAxes ? join(this.drawnOnAxes, box) : box;
    }
  }
  private lost(out: Issue[]): void {
    const [a, d] = [this.frameOfAxes, this.drawnOnAxes];
    if (!a || !d) return;
    const [w, h] = [(d[2] - d[0]) / (a[2] - a[0]), (d[3] - d[1]) / (a[3] - a[1])];
    // Down in the picture is up in its numbers
    const below = this.mode !== "2d" ? 0 : (d[3] - a[3]) / (a[3] - a[1]);
    const path = this.b.scene.nodes.find((n) => n.type === "trail" && Array.isArray(writtenAt(n.raw.at)));
    if (below > PAST && path) {
      const y = String((writtenAt(path.raw.at) as unknown[])[1] ?? "y");
      out.push({ level: "warning", path: `nodes.${path.id}.at`, message: `This path goes on below the axes, by ${pct(below)} of their height, and the picture shrinks to hold it`, hint: `Its numbers may go on, but stop drawing it there: a \`var\` such as "shownY": "${y} < 0 ? none : ${y}", used in \`at\` of the path, the body and its arrows` });
      return;
    }
    const axes = this.b.scene.nodes.find((n) => n.type === "axes")!;
    if (this.mode !== "2d") {
      if (w * h < SPARSE && Math.max(w, h) < FULL) out.push({ level: "warning", path: `nodes.${axes.id}`, message: `The axes are far longer than what stands among them, which takes up only ${pct(w)} of their width and ${pct(h)} of their height. So the picture shows mostly axes, and the parts are small`, hint: 'Let them reach only a little past the parts, and only to the sides where something is, by a formula of the sizes: "x": [0, "1.3*R"], "y": [0, "1.3*R"], "z": ["-1.2*R", "0.3*R"]' });
      return;
    }
    if (!(w < NARROW[0] && h < NARROW[1])) return;
    out.push({ level: "warning", path: `nodes.${axes.id}`, message: `What is drawn takes up only ${pct(w)} of the width and ${pct(h)} of the height of these axes at the values the block opens with, so a reader sees a small drawing in an empty grid`, hint: 'Let both ends follow the parameters, not the largest setting of the sliders: a formula works, as in "x": [0, "1.1*<how far it reaches>"], and the same for y. The picture then fits each setting' });
  }
  /** A colour in the text that nothing on the page has. */
  private colours(out: Issue[]): void {
    const { doc, scene, legend } = this.b;
    if (scene.nodes.some((n) => n.raw.color !== undefined)) return;
    const has = new Set<unknown>([...legend.map((r) => r.tone), ...scene.nodes.flatMap((n) => [n.raw.tone, n.quiet, ...(n.type === "arrow" && !n.raw.tone ? ["force"] : [])]), "ink", "muted"]);
    JSON.stringify(doc.plots ?? {}, (k, v: unknown) => { if (k === "tone") has.add(v); return v; });
    for (const [said, hue] of pick(doc.about ?? "").matchAll(HUED)) {
      const mine = HUES[hue.toLowerCase()].filter((t) => has.has(t));
      if (mine.length) continue;
      out.push({ level: "warning", path: "about", message: `The text speaks of the "${said}", and nothing in the scene has that colour`, hint: "Name the thing itself, as its label or legend does, such as \"the partial sum\". Colours change with the theme" });
      return;
    }
  }
  /** A body that flies, and whose path stands only in a small chart beside the scene. */
  private onlyCharted(out: Issue[]): void {
    const { doc, scene } = this.b;
    if (scene.nodes.some((n) => n.type === "trail" || (n.type === "line" && n.raw.curve !== undefined))) return;
    const names = (v: unknown) => new Set(String(v ?? "").match(/[A-Za-z_]\w*/g) ?? []);
    const ways = Object.entries(doc.plots ?? {}).flatMap(([id, p]) => {
      const { x, y } = p as { x?: unknown; y?: unknown };
      return (Array.isArray(y) ? y : [y]).map((q: unknown) => { const o = (typeof q === "object" && q ? q : { expr: q }) as { expr?: unknown; x?: unknown }; return { id, x: names(o.x ?? x), y: names(o.expr) }; });
    });
    for (const n of scene.nodes) {
      const at = writtenAt(n.raw.at);
      if (n.type !== "sphere" || !Array.isArray(at) || typeof at[0] !== "string" || typeof at[1] !== "string") continue;
      const [a, b] = [names(at[0]), names(at[1])];
      const way = ways.find((w) => [...a].some((v) => v !== "t" && w.x.has(v)) && [...b].some((v) => v !== "t" && !a.has(v) && w.y.has(v)));
      if (!way) continue;
      out.push({ level: "warning", path: `nodes.${n.id}`, message: `The path of this body stands only in the small chart "${way.id}", and the scene, the largest part of the page, shows it as a lone ball`, hint: `Draw the path in the scene: { "type": "trail", "at": "${n.id}", "future": true }, and the same for each body that it is compared with. The chart can go then` });
      return;
    }
  }
  /** Two paths are there to be compared: both need a name, and both start at the same point. */
  private paths(out: Issue[]): void {
    const { scene, legend } = this.b;
    for (const { id, type, raw } of scene.nodes) {
      if (type !== "trail" || id.includes("/") || !legend.some((r) => r.bare && r.node !== id && (r.sign === "line" || r.sign === "dash"))) continue;
      if (raw.legend === "none" && raw.label === undefined) out.push({ level: "warning", path: `nodes.${id}.legend`, message: "The picture shows more than one path, and this one has no name", hint: "Take out `legend`, and start its `about` with the name of the path" });
      const to = writtenAt(raw.at);
      const body = typeof to === "string" ? scene.byId.get(to)?.raw : undefined;
      const [at, r] = [body?.at, body?.r];
      if (body && Array.isArray(at) && typeof r === "string" && at.some((x) => new RegExp(`[+-]\\s*${r.replace(/[^\w]/g, "\\$&")}\\s*$`).test(String(x)))) {
        out.push({ level: "warning", path: `nodes.${to}.at`, message: "This body is moved by its own radius, so its path lies beside the curve it is compared with", hint: `Put its centre on the point itself: take "${r}" out of \`at\`, here and in its arrows` });
      }
    }
  }
  /** How large the quantity is that an arrow stands for: that of its row in the legend, or the first name in its label. */
  private value(sim: Sim, id: string): number | undefined {
    const row = this.b.legend.find((r) => r.node === id && !r.bare);
    if (row) return Math.abs(row.f(sim.e));
    const { label } = this.b.scene.byId.get(id)!.raw as { label?: Text };
    const name = /\{([a-zA-Z_]\w*)(:\d+)?\}/.exec(label === undefined ? "" : pick(label))?.[1];
    return name && this.b.program.scope.find(name) !== undefined ? Math.abs(sim.read(name)) : undefined;
  }
  /** Measures how much of a 2D picture is filled by drawn shapes vs empty room / words. */
  private measureFlat(sim: Sim, items: readonly Item[], t: number): void {
    const shapesOnly = items.filter((i) => i.t !== "label" && !this.floors.includes(i.node));
    const mb = boxOf(shapesOnly, this.cam);
    if (!Number.isFinite(mb[0] + mb[1] + mb[2] + mb[3])) return;
    const clamped: Box = [Math.max(0, mb[0]), Math.max(0, mb[1]), Math.min(1, mb[2]), Math.min(1, mb[3])];
    const [mw, mh] = [Math.max(0, clamped[2] - clamped[0]), Math.max(0, clamped[3] - clamped[1])];
    this.flatDrawn = this.flatDrawn ? join(this.flatDrawn, clamped) : clamped;
    let wb: Box = [...clamped];
    for (const it of items) {
      if (it.t !== "label" || !(it.alpha > 0.3) || it.inside?.of.below) continue;
      const { s, box } = wordBox(it, this.cam, sim.e, false);
      if (!s.trim()) continue;
      const cb: Box = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(1, box[2]), Math.min(1, box[3])];
      wb = join(wb, cb);
      const ext = Math.max(clamped[0] - cb[0], cb[2] - clamped[2], clamped[1] - cb[1], cb[3] - clamped[3]);
      if (ext > (this.flatStretch?.by ?? 0)) this.flatStretch = { id: it.node, by: ext };
    }
    this.flatWords = this.flatWords ? join(this.flatWords, wb) : wb;
    const area = mw * mh;
    if (mw > 0 && mh > 0 && (!this.flatSparse || area < this.flatSparse.area)) this.flatSparse = { t, w: mw, h: mh, area };
  }
  /** Warns when a flat scene's drawn shapes fill only a small part of the picture. */
  private flatFill(out: Issue[]): void {
    const { doc } = this.b;
    if (this.mode !== "2d" || !this.flatDrawn) return;
    // Another shape of the picture, or none that is fixed, comes first. Then this may be gone
    if (out.some((i) => i.path === "view" || i.path === "view.aspect" || (i.path.startsWith("nodes.") && i.message.includes("empty grid")))) return;
    const d = this.flatDrawn;
    const [dw, dh] = [d[2] - d[0], d[3] - d[1]];
    const area = dw * dh;
    const w = this.flatWords ?? d;
    const gap = Math.max(w[2] - w[0] - dw, w[3] - w[1] - dh);
    const sp = this.flatSparse;
    const aspect = aspectOf(doc, false);
    if (area < 0.32 || (dw < 0.55 && dh < 0.55)) {
      const words = gap > 0.22;
      let hint: string;
      if (words) hint = this.aside(w, d);
      else if (this.fixed) hint = `${unframed(doc)}. The camera then fits the drawing by itself`;
      else {
        // A picture that has its own shape can do no more for a strip that fills it from side to side
        if (Math.max(dw, dh) >= ACROSS && shapes({ ...doc, view: { ...doc.view, aspect: undefined } })) return;
        const good = Math.min(3.2, Math.max(1, (aspect * dw) / Math.max(dh, 0.01)));
        const share = good > aspect ? (area * good) / aspect : (area * aspect) / good;
        hint = Math.max(dw, dh) >= ACROSS && share >= 0.34 ? `Write "view": { "aspect": ${+good.toPrecision(2)} }, the shape of the drawing`
          : `Make the parts ${+(0.75 / Math.max(dw, dh, 0.1)).toPrecision(2)} times as large, or bring them closer together`;
      }
      out.push({ level: "warning", path: "nodes", message: `Drawn parts fill only ${pct(dw)} of the width and ${pct(dh)} of the height (${pct(area)} of the picture), leaving most of the flat scene empty`, hint });
      // A path alone always starts from a point
    } else if (sp && !Object.values(doc.nodes).every((n) => n.type === "trail") && sp.area < 0.18 && (area < 0.52 || sp.h < 0.22 || sp.w < 0.22)) out.push({
      level: "warning", path: "nodes",
      message: `At t = ${+sp.t.toPrecision(3)}, drawn parts fill only ${pct(sp.w)} of the width and ${pct(sp.h)} of the height (${pct(sp.area)} of the picture), because the rest is for parts of other moments`,
      hint: "Draw from the start, pale or as an empty frame, where the later parts will stand",
    });
  }
  /** Where the word that holds the picture open stands better: above the drawing, in its middle. */
  private aside(w: Box, d: Box): string {
    const id = this.flatStretch?.id ?? "label";
    const raw = this.b.flat.nodes[id] as { type?: string; at?: unknown; in?: unknown } | undefined;
    const wide = w[2] - w[0] - (d[2] - d[0]);
    const { cam } = this;
    const [x, y] = [cam.center[0] + ((d[0] + d[2]) / 2 - 0.5) * cam.width, cam.center[1] + ((0.5 - d[1]) * cam.width) / cam.aspect];
    const free = raw?.type === "label" && raw.in === undefined && Array.isArray(raw.at) && raw.at.every((v) => typeof v === "number") && cam.up[1] > 0.99;
    const say = `"${id}" holds the picture open by ${pct(Math.max(wide, w[3] - w[1] - (d[3] - d[1])))}. `;
    return free && wide > 0.22 ? `${say}Write it above the drawing: "${id}": { "at": [${+x.toPrecision(3)}, ${+y.toPrecision(3)}, 0], "side": "top" }` : `${say}Move it above or below the shapes, or take it out and say it in \`about\``;
  }
  /** Checks whether arrows of a repeated family run through the tails of neighbouring arrows. */
  private crowded(run: SceneRunner): void {
    const groups = new Map<string, { from: V3; d: V3 }[]>();
    for (const v of run.repeatedVectors()) {
      const list = groups.get(v.id);
      if (list) list.push(v);
      else groups.set(v.id, [v]);
    }
    const px = this.width / PAGE[0];
    for (const [id, all] of groups) {
      if (all.length < 2 || all.length > 160) continue;
      let worst = this.crowd.get(id) ?? 0;
      for (let i = 0; i < all.length; i++) {
        const a = all[i];
        const La = len(a.d);
        if (!(La > 1e-9)) continue;
        const ua = unit(a.d);
        for (let j = 0; j < all.length; j++) {
          if (i === j) continue;
          const b = all[j];
          const Lb = len(b.d);
          if (!(Lb > 1e-9)) continue;
          const w = sub(b.from, a.from);
          const along = dot(w, ua);
          if (along <= La * 0.05 || along >= La * 0.98) continue;
          const perp = Math.hypot(w[0] - along * ua[0], w[1] - along * ua[1], w[2] - along * ua[2]);
          if (perp >= Math.max(along * 0.06, px * 3)) continue;
          if (dot(ua, unit(b.d)) <= 0.3) continue;
          const over = La / along;
          if (over > worst) worst = over;
        }
      }
      if (worst > 1.02) this.crowd.set(id, worst);
    }
  }
  private arrows(run: SceneRunner, items: readonly Item[]): void {
    for (const { id, from, d } of run.vectors()) {
      const L = len(d);
      if (!(L > 1e-12) || !Number.isFinite(L)) continue;
      const bodies = this.mode === "2d" ? [] : bodiesAt(items, from, id, run.arrows);
      let [inside, body] = [0, undefined as string | undefined];
      for (const q of bodies) {
        const out = q.out(unit(d));
        if (out > inside) [inside, body] = [out, q.node];
      }
      // It may have stepped out by itself
      const deep = Math.max(inside, len(run.steps.get(id) ?? [0, 0, 0]));
      const step = run.steps.get(id);
      if (step) inside = Math.max(0, inside - len(step));
      const all = this.seen.get(id) ?? [];
      all.push({ free: L - inside, long: L, body, deep });
      this.seen.set(id, all);
    }
  }
  issues(out: Issue[]): void {
    const { b, width } = this;
    const { nodes } = b.flat;
    // In a picture of the wrong shape all is small. What is told about sizes there is wrong as soon as it has another
    if (this.shape(out)) {
      this.seen.clear();
      this.bodies.clear();
      this.bigArrow.clear();
      this.bigBody.clear();
      this.gone.clear();
      this.home.clear();
    }
    this.paths(out);
    for (const { id, other, same, both } of this.doubled.values()) if (same === both) out.push({
      level: "warning", path: `nodes.${id}`,
      message: id === other ? "Two copies of this body occupy the same place" : `This body occupies the same place as "${other}" and has the same shape`,
      hint: id === other ? "Draw it once: lower the number in `repeat`, or let its place follow the number of the copy" : `Take "${id}" out: "${id}": null. To highlight one slice of a stack, leave it out of the stack with \`"show": "i != selected"\``,
    });
    for (const [id, { floor, t }] of this.sunk) {
      const { at } = nodes[id] as { at?: unknown };
      const y = Array.isArray(at) ? String(at[1]) : "y";
      out.push({ level: "warning", path: `nodes.${id}.at`, message: `This body falls through "${floor}": at t = ${+t.toPrecision(3)} it is below it, and the picture shrinks to hold its way down`, hint: `If the motion ends there, end the run there: a formula for \`time.duration\`. Otherwise stop drawing it there. Make a \`var\` such as "shownY": "${y} < 0 ? none : ${y}" (with the height of the ground for 0) and use it in \`at\` of the body and of its arrows. What is at \`none\` is not drawn, and its path ends there. Do the same for a second body` });
    }
    const hasStates = Object.keys(b.doc.states ?? {}).length > 0;
    const lands = this.hangs.size ? this.landing() : undefined;
    for (const [id, { with: when }] of [...this.hangs].slice(0, 1)) out.push({
      level: "warning",
      path: "time.duration",
      message: `With ${when} the run ends while "${id}" is still coming down, so its path breaks off in the air`,
      hint: lands !== undefined ? `Write "time": { "duration": ${lands} }: then it lands at every setting that was tried. If the task fixes the length of the run, leave this as it is`
        : hasStates
        ? "Let `time.duration` reach the landing at every setting (or write it as a formula of the parameters). If the task fixes the duration, keep it and clip the drawn position at the ground"
        : "Let the duration reach the landing at every setting. When the duration is given, draw the whole path up to the landing as a `line` with a `curve`, in place of the `trail`",
    });
    for (const id of this.late) out.push({ level: "warning", path: `nodes.${id}.show`, message: "This body is missing when the block opens, and there a moment later", hint: "A condition such as y > 0 is false at the start, where y is 0. Write y >= 0, here and in its arrows" });
    const strays = [...this.left.keys()];
    if (strays.length) {
      const { body, t } = this.left.get(strays[0])!;
      const [last, ...rest] = [...strays].reverse();
      out.push({ level: "warning", path: `nodes.${strays[0]}.show`, message: `${rest.length ? `${rest.reverse().map((a) => `"${a}"`).join(", ")} and ` : ""}"${last}" ${rest.length ? "are" : "is"} still drawn when "${body}" is gone, at t = ${+t.toPrecision(3)}, and the picture gets smaller to hold ${rest.length ? "them" : "it"}`, hint: `Give each of them the \`show\` of "${body}"` });
    }
    this.rods(out);
    this.lost(out);
    this.colours(out);
    this.onlyCharted(out);
    this.axesUp(out);
    if (this.vertical) out.push({ level: "warning", path: `nodes.${this.vertical}`, message: "This vertical arrow points along z. The picture has y up", hint: 'Set "view": { "up": "z" } and write every position, vector and axes as [x, y, z]' });
    const pixel = width / PAGE[0];
    // What each mostly looks like. Moments at which it is about zero do not count
    const usual = new Map([...this.seen].map(([id, all]) => {
      const top = Math.max(...all.map((q) => q.long));
      const some = all.filter((q) => q.long > top * 0.1).sort((x, y) => x.free - y.free);
      // A stub in a quarter of the run is one that a reader meets
      return [id, { ...some[some.length >> 1], low: some[some.length >> 2] }] as const;
    }));
    /** As the document says it, or as the library chose it */
    const lenOf = (id: string) => (nodes[id] as { len?: number | string } | undefined)?.len ?? this.b.program.lens?.get(id) ?? 1;
    const scaleOf = (id: string) => JSON.stringify(lenOf(id));
    for (const [id, { free, long, body, low, deep }] of usual) {
      if (this.small(id, low.free, low.long, [...usual].filter(([o]) => scaleOf(o) === scaleOf(id)).map(([o, q]) => [o, q.long]), out) || this.unlike(id, low.free, low.long, out)) continue;
      if (free >= LOST * pixel && deep > 0 && long < STUB * deep && !id.includes("/")) {
        const scale = lenOf(id);
        const k = +((2 * STUB * deep) / long).toPrecision(2);
        // Longer, it would cross the whole scene in a setting of the story. So it is short here because it is small here
        const { size, arrows } = arrowsOf(this.b.flat, this.b.program, this.b.scene, toldOf(this.b.doc));
        if (typeof scale === "number" && arrows.some((a) => a.id === id && a.most * scale * k > size)) continue;
        const family = [...usual.keys()].filter((o) => scaleOf(o) === scaleOf(id));
        const all = this.lenFor(family, k, scale);
        const own = all ?? this.lenFor([id], k, scale);
        out.push({ level: "warning", path: `nodes.${id}.len`, message: `This arrow is no longer than its body is wide, so a reader sees only a stub of it`, hint: own === undefined ? `Draw the body smaller: make its size ${+(1 / k).toPrecision(2)} times as large. A longer arrow would cross the whole drawing at the ends of the sliders` : `Write \`"len": ${own}\`${all === undefined ? ' in this arrow only, and "drawn at its own scale" in its `about`' : family.length > 1 ? ` in ${family.map((o) => `"${o}"`).join(", ")}, all of them` : ""}` });
        continue;
      }
      if (free >= LOST * pixel) continue;
      const range = this.range.get(id)!;
      // Also long enough not to be told as a stub the next time
      const k = Math.max((long - free + CLEAR * pixel) / long, LOST * pixel / range.min, (1.1 * STUB * deep) / long);
      // When the arrow itself is long enough and only buried inside a solid body, report that instead of suggesting a fixed length
      const buried = !!body && long >= LOST * pixel;
      if (!buried && (range.max / range.min > 15 || k * range.max > width)) {
        out.push({ level: "warning", path: `nodes.${id}`, message: "One arrow scale cannot show this range clearly", hint: `Keep the arrow and fix its length: ${unitVec((nodes[id] as { vec?: unknown }).vec)}, give it \`"len": ${this.fixedLen(long - free + 1.5 * CLEAR * pixel)}\`, and \`"show"\` it only while its size is above 0. Its number stands in the legend: \`"legend": "<the quantity>"\`` });
        continue;
      }
      const scale = lenOf(id);
      const longer = Number.isFinite(+scale) ? `\`len\` ${up(+scale * k)} would do: write \`"len": ${up(+scale * k)}\`` : `Write \`"len": ${JSON.stringify(`${up(k)}*(${scale})`)}\``;
      out.push({ level: "warning", path: `nodes.${id}`, message: body ? `This arrow is mostly hidden in "${body}" at the values the block opens with` : `This arrow is only about ${Math.max(1, Math.round(long / pixel))} pixels long at the values the block opens with, too short to see`, hint: buried ? `${longer}. Or start it outside "${body}", with an offset in \`at\`` : `${longer}. Arrows that a reader compares need the same \`len\`, so change them all, or say in \`about\` that this one has its own scale` });
    }
    for (const [id, { share, with: when }] of this.bigBody) {
      out.push({ level: "warning", path: `nodes.${id}.r`, message: `With ${when}, this body grows to ${pct(share)} of the scene, too large for this setting`, hint: 'Scale `r` with a formula of the scene size (e.g. a variable like `"sc": "max(range, 5)"` and `"r": "0.02*sc"`) instead of a fixed number' });
    }
    const told = new Set<string>();
    for (const [id, { share, with: when }] of this.bigArrow) {
      // One repair of its scale does for both
      if (told.has(id) || out.some((i) => i.path === `nodes.${id}.len` && i.hint?.includes('"len"'))) continue;
      const scale = lenOf(id);
      const family = [...new Set([id, ...this.shares.keys()])].filter((o) => scaleOf(o) === scaleOf(id));
      family.forEach((o) => told.add(o));
      const fits = this.lenFor(family, 1, scale);
      if (fits !== undefined) {
        out.push({ level: "warning", path: `nodes.${id}.len`, message: `With ${when}, this arrow grows to ${pct(share)} of the scene, crossing the drawing`, hint: `Write \`"len": ${fits}\`${family.length > 1 ? ` in ${family.map((o) => `"${o}"`).join(", ")}, all of them` : ""}. The arrows then follow the size of the scene` });
        continue;
      }
      out.push({ level: "warning", path: `nodes.${id}.len`, message: `With ${when}, this arrow grows to ${pct(share)} of the scene, crossing the drawing`, hint: 'Scale `len` with a formula of the scene size (shared across arrows that are compared) instead of a fixed number' });
    }
    for (const [id, { long, with: when }] of this.idle) {
      const { min, max } = this.range.get(id)!;
      // Its length does not follow the value, so it has to go by itself
      if (!(this.worth.get(id)! > 1e-6) || long < LOST * pixel || max > min * 1.02) continue;
      out.push({ level: "warning", path: `nodes.${id}`, message: `This arrow is still drawn when what it stands for is 0, with ${when}`, hint: "Hide it there with `show`, such as \"abs(F) > 1e-6\", or let its `vec` be the quantity itself" });
    }
    for (const [id, px] of this.bodies) if (px > 0 && px < DOT) out.push({ level: "warning", path: `nodes.${id}`, message: `The reader follows this body, but it is only ${Math.max(1, Math.round(px))} pixels wide`, hint: `Make its size ${+(14 / px).toPrecision(2)} times as large, and say in \`about\` that it is not to scale` });
    this.words(out);
    const [worst] = [...this.gone].sort((x, y) => y[1].by - x[1].by);
    if (worst) {
      const more = this.gone.size - 1;
      out.push({ level: "warning", path: "view", message: `"${worst[0]}"${more ? ` and ${more} more leave` : " leaves"} the picture in the ${this.mode} view, by ${pct(worst[1].by)} of it, with ${worst[1].with}`, hint: unframed(b.doc) });
    }
    // A view that holds many runs, or a pinned one, is wide for them
    if (!worst && this.fixed && !b.doc.ensemble && !b.doc.pin) this.wide(out);
    this.flatFill(out);
    for (const [id, over] of this.crowd) {
      const scale = lenOf(id);
      const k = +(0.85 / over).toPrecision(2);
      const next = Number.isFinite(+scale) ? `\`"len": ${+(+scale * k).toPrecision(2)}\`` : `multiply \`len\` by ${k} (e.g. \`"len": "${k}*(${scale})"\`)`;
      out.push({
        level: "warning",
        path: `nodes.${id}.len`,
        message: `Arrows of "${id}" run through the tails of the next profile (up to ${+over.toPrecision(2)}× the spacing between them)`,
        hint: `Reduce the arrow scale: ${next}, or widen the spacing between profiles so arrows stay shorter than the gap`,
      });
    }
    this.alike(out);
    this.nameless(out);
    this.barePoints(out);
  }
  /** Cartesian 3D axes set to z up while the scene still has y up, or names swapping y and z. */
  private axesUp(out: Issue[]): void {
    const { doc, scene } = this.b;
    if (doc.view?.up === "z") return;
    const free = scene.nodes.some((n) => !["axes", "point", "phasor", "label", "group"].includes(n.type));
    for (const n of scene.nodes) {
      if (n.type !== "axes" || n.id.includes("/")) continue;
      const raw = n.raw as { system?: string; up?: string; names?: Text[] };
      if ((raw.system ?? "cartesian") !== "cartesian") continue;
      if (raw.up === "z" && free) {
        out.push({
          level: "warning",
          path: `nodes.${n.id}.up`,
          message: 'These axes have `up: "z"`, while the scene has y up, so arrows and bodies do not line up with the axes',
          hint: 'Set `"view": { "up": "z" }`, remove `up` from these axes, and write every position and vector as [x, y, z]',
        });
      } else if (Array.isArray(raw.names) && raw.names.length >= 3) {
        const clean = (t: Text) => pick(t).replace(/[${}\\\s]/g, "").toLowerCase();
        if (clean(raw.names[1]) === "z" && clean(raw.names[2]) === "y") {
          out.push({
            level: "warning",
            path: `nodes.${n.id}.names`,
            message: 'Swapping "$z$" and "$y$" on the axes makes the y axis point the wrong way if vectors use [x, z, -y]',
            hint: 'Set `"view": { "up": "z" }`, remove the swapped `names`, and write every position and vector as [x, y, z]',
          });
        }
      }
    }
  }
  /** A point marker on axes with no label and no legend row leaves an unexplained dot when other parts share the scene. */
  private barePoints(out: Issue[]): void {
    const { nodes } = this.b.scene;
    if (nodes.filter((n) => n.type !== "axes" && n.type !== "group" && n.type !== "label").length < 2) return;
    const wordTones = new Set(nodes.filter((n) => n.type === "label").map((n) => n.raw.tone));
    for (const n of nodes) {
      if (n.type !== "point" || n.id.includes("/")) continue;
      const raw = n.raw as { label?: Text; legend?: unknown; feet?: unknown; tone?: string };
      if (raw.label !== undefined || raw.legend !== undefined || raw.feet !== undefined) continue;
      if (this.b.legend.some((r) => r.node === n.id)) continue;
      if (raw.tone && wordTones.has(raw.tone)) continue;
      out.push({
        level: "warning",
        path: `nodes.${n.id}`,
        message: "This point has no label and no legend entry, so a reader cannot tell what the dot means",
        hint: 'Add a short `"label"` (or `"legend"`) that names what the dot marks, or hide it while unused with `"show": "t > 0"`',
      });
    }
  }
  /** An arrow that is a stub beside others of its scale. A larger scale for all, or one of its own when the long ones have no room for it. */
  private small(id: string, free: number, long: number, others: [string, number][], out: Issue[]): boolean {
    const pixel = this.width / PAGE[0];
    const { len: scale = 1 } = (this.b.flat.nodes[id] ?? {}) as { len?: number | string };
    const [top, most] = others.reduce((a, q) => (q[1] > a[1] ? q : a));
    if (free >= SMALL * pixel || most < LONGER * long || id.includes("/") || this.told(id)) return false;
    const k = (CLEAR * pixel) / long;
    // At the values that the block opens with, and at the ends of the sliders, where it may be a rare one
    const longest = Math.max(...others.flatMap(([o]) => this.seen.get(o)!.map((q) => q.long)));
    const rare = Math.max(...others.map(([o]) => this.range.get(o)?.max ?? 0));
    const fits = this.lenFor(others.map(([o]) => o), k, scale);
    const value = fits ?? this.lenFor([id], k, scale) ?? JSON.stringify(Number.isFinite(+scale) ? +(+scale * k).toPrecision(2) : `${+k.toPrecision(2)}*(${scale})`);
    const names = others.map(([o]) => `"${o}"`).join(", ");
    // Newtons and newton metres on one scale mean nothing, so the short one may simply be drawn larger
    const unitOf = (n: string) => this.b.legend.find((r) => r.node === n && !r.bare)?.unit;
    const other = !!unitOf(id) && !!unitOf(top) && unitOf(id) !== unitOf(top);
    const own = [...new Set([id, ...others.map(([o]) => o).filter((o) => unitOf(o) === unitOf(id))])].map((o) => `"${o}"`).join(" and ");
    const larger = Number.isFinite(+scale) ? +(+scale * k * 1.7).toPrecision(2) : JSON.stringify(`${+(k * 1.7).toPrecision(2)}*(${scale})`);
    out.push({
      level: "warning", path: `nodes.${id}.len`, message: `For a part of the run this arrow is only about ${Math.max(1, Math.round(long / pixel))} pixels long, and "${top}" with the same scale is ${Math.round(most / long)} times as long`,
      hint: other ? `Write \`"len": ${larger}\` in ${own}, and the same number where an \`about\` tells the scale. "${top}" has another unit (${unitOf(top)}), so it keeps its own`
        : fits !== undefined && longest * k <= MOST * this.width && rare * k <= this.width ? `Write \`"len": ${value}\` in ${names}, all of them, and the same number where an \`about\` tells the scale`
        : `Write \`"len": ${value}\` in this arrow only, and "drawn at its own scale" in its \`about\`. The others keep theirs`,
    });
    return true;
  }
  /** An arrow that is a stub because it has a smaller scale than another one of the same unit. */
  private unlike(id: string, free: number, long: number, out: Issue[]): boolean {
    const pixel = this.width / PAGE[0];
    const partOf = (n: string) => (this.b.flat.nodes[n] ?? {}) as { len?: unknown; about?: Text };
    const unitOf = (n: string) => this.b.legend.find((r) => r.node === n && !r.bare)?.unit;
    const [scale, unit] = [+(partOf(id).len ?? 1), unitOf(id)];
    if (free >= SMALL * pixel || !(scale > 0) || !unit || unit === "1" || id.includes("/") || this.told(id) || /own scale|skala(nya)? sendiri/i.test(pick(partOf(id).about ?? ""))) return false;
    const [o] = [...this.seen.keys()].filter((n) => n !== id && unitOf(n) === unit && +(partOf(n).len ?? 1) > scale * 2);
    if (!o) return false;
    const wide = +(partOf(o).len ?? 1);
    out.push({
      level: "warning", path: `nodes.${id}.len`, message: `This arrow is only about ${Math.max(1, Math.round(long / pixel))} pixels long, since it is drawn at ${scale} and "${o}" at ${wide}, though both are in ${unit}`,
      hint: `Write \`"len": ${wide}\` here too, so that a reader can compare the two, or say "drawn at its own scale" in its \`about\``,
    });
    return true;
  }
  /** Whether words in the scene tell the value of an arrow, such as a current that dies away. Then a stub only says that it is small. */
  private told(id: string): boolean {
    const nodes = this.b.flat.nodes as Record<string, { type?: string; vec?: unknown[]; text?: Text }>;
    const names = (nodes[id]?.vec ?? []).flatMap((v) => /^-?\s*([A-Za-z_]\w*)$/.exec(String(v).trim())?.[1] ?? []);
    const words = Object.values(nodes).flatMap((n) => (n.type === "label" && n.text !== undefined ? [pick(n.text)] : []));
    return names.some((v) => words.some((w) => new RegExp(`\\{${v}[:|}]`).test(w)));
  }
  /** Arrows on one body that a reader cannot name: with no word beside them and no row, or in one colour and with no word. */
  private nameless(out: Issue[]): void {
    const { nodes, byId } = this.b.scene;
    const labelOf = (n: CNode) => (n.raw as { label?: Text }).label;
    const toneOf = (n: CNode) => (n.raw.tone as string | undefined) ?? n.quiet ?? "force";
    const aboutOf = (n: CNode) => pick((n.raw as { about?: Text }).about ?? n.id);
    const groups = new Map<string, CNode[]>();
    for (const n of nodes) {
      if (n.type !== "arrow" || n.id.includes("/") || n.tone) continue;
      const at = writtenAt(n.raw.at);
      const on = typeof at === "string" ? byId.get(at) : undefined;
      const key = on && Array.isArray(on.raw.at) ? `${on.raw.in}|${spot(writtenAt(on.raw.at))}` : `${n.raw.in}|${spot(at ?? [0, 0, 0])}`;
      groups.set(key, [...(groups.get(key) ?? []), n]);
    }
    // A word in the scene in the same colour names an arrow too
    const words = new Set(nodes.filter((n) => n.type === "label").map((n) => n.raw.tone));
    for (const all of groups.values()) {
      if (all.length < 2) continue;
      const had = new Set(all.flatMap((n) => (labelOf(n) === undefined ? [] : [pick(labelOf(n)!).replace(/[${}\s]/g, "")])));
      for (const n of all) {
        if (labelOf(n) !== undefined || words.has(toneOf(n))) continue;
        const twin = all.find((o) => o !== n && toneOf(o) === toneOf(n) && aboutOf(o) !== aboutOf(n));
        const row = this.b.legend.some((r) => r.node === n.id);
        if (row && !twin) continue;
        const letter = letterFor(aboutOf(n), had);
        had.add(letter);
        out.push({
          level: "warning", path: `nodes.${n.id}.label`, message: row ? `This arrow and "${twin!.id}" start at one place in one colour, and it has no name beside it` : "Several arrows start here, and nothing in the picture or the legend says what this one is",
          hint: `Give it a short name: \`"label": "$${letter}$"\``,
        });
      }
    }
  }
  /** Text and a lone dot are no picture, and charts beside the scene are small. */
  private words(out: Issue[]): void {
    const { doc, scene } = this.b;
    const words = scene.nodes.filter((n) => n.type === "label").length;
    const rest = scene.nodes.filter((n) => n.type !== "label" && n.type !== "group");
    if (!Object.keys(doc.plots ?? {}).length || !words || rest.length > 1 || rest.some((n) => n.type !== "sphere")) return;
    out.push({ level: "warning", path: "nodes", message: "The scene is only words, and it is the largest part of the page", hint: `${GRAPH}. Move formulas to \`equations\`` });
  }
  private wide(out: Issue[]): void {
    const ground = [...this.home].filter(([, q]) => over(q) > SLACK).map(([id]) => id);
    const rest = [...this.home].filter(([id]) => !ground.includes(id)).map(([, q]) => q);
    if (!rest.length || out.some((i) => i.path === "view" && i.message.startsWith("The scene fills only"))) return;
    const q = rest.reduce(join);
    const [w, h] = [q[2] - q[0], q[3] - q[1]];
    if (Math.max(w, h) >= FULL) return;
    out.push({ level: "warning", path: "view", message: `At the values the page opens with, the drawing uses only ${pct(w)} of the width and ${pct(h)} of the height of the picture, over the whole run. A reader sees a small drawing in an empty box`, hint: unframed(this.b.doc) + ". The camera then fits each setting by itself and stands still while it plays. It need not hold the ends of the sliders, so do not fix it for them" });
  }
  /** A shape that somebody typed, and that leaves half of the picture empty around a flat drawing. */
  private shape(out: Issue[]): boolean {
    const { view, ...rest } = this.b.doc;
    if (!view?.aspect) return false;
    const strip = view.aspect < 1 / STRIP || view.aspect > STRIP;
    if ((view.width || view.center) && !strip) return false;
    const { aspect: _a, ...free } = view;
    const doc = { ...rest, view: free };
    if (!shapes(doc)) {
      if (!strip) return false;
      out.push({ level: "warning", path: "view.aspect", message: `\`aspect\` ${view.aspect} makes the picture a strip, so all in it is small and a large part stays empty`, hint: 'Leave out view.aspect: "view": { "aspect": null }' });
      return true;
    }
    const { own, opening } = shapesOf({ doc, program: this.b.program });
    // The shape that suits all settings is right, and so is that of the picture the page opens with
    const [low, high] = [Math.min(own, opening), Math.max(own, opening)];
    if (view.aspect >= low / LOW && view.aspect <= high * LOW) return false;
    out.push({ level: "warning", path: "view.aspect", message: `The drawing is about ${+own.toPrecision(2)} times as wide as high, and \`aspect\` gives it a picture of ${view.aspect}, so a large part of that stays empty`, hint: 'Leave out view.aspect: "view": { "aspect": null }. A flat drawing then gets a picture of its own shape' });
    return true;
  }
  /** Two curves, or two dots, in tones that can hardly be told from each other, such as accent and hot. */
  private near(out: Issue[]): void {
    const had: CNode[] = [];
    for (const n of this.b.scene.nodes) {
      const raw = n.raw as SceneNode & { tone?: Tone; curve?: unknown; dash?: unknown };
      if (!raw.tone || raw.color !== undefined || !(n.type === "sphere" || (n.type === "line" && raw.curve)) || n.id.includes("/") || !(raw.tone in light.tones)) continue;
      const twin = had.find((o) => {
        const q = o.raw as typeof raw;
        return o.type === n.type && !!q.dash === !!raw.dash && q.tone !== raw.tone && Math.hypot(...light.tones[q.tone!].map((x, i) => x ** SEEN - light.tones[raw.tone!][i] ** SEEN)) < NEAR;
      });
      if (twin) {
        out.push({ level: "warning", path: `nodes.${n.id}.tone`, message: `"${twin.id}" and this ${n.type === "line" ? "curve" : "ball"} have nearly the same colour (${(twin.raw as typeof raw).tone} and ${raw.tone}), so a reader cannot tell them apart in the legend`, hint: "Give one of them a `tone` that is far from it: ink, velocity, reaction or moment" });
        return;
      }
      had.push(n);
    }
  }
  /** Two forces on one point in one colour. Parts of one vector, such as F_x and F_y, may share theirs. */
  private alike(out: Issue[]): void {
    const { b } = this;
    const stem = (t: Text | undefined) => (t === undefined ? "" : pick(t).replace(/\\vec|\\mathbf|[${}\\\s]/g, "").slice(0, 1).toLowerCase());
    this.near(out);
    const had = new Map<string, string>();
    for (const n of b.scene.nodes) {
      const raw = n.raw as SceneNode & { label?: Text; tone?: string };
      const row = n.type === "arrow" ? b.legend.find((r) => r.node === n.id) : undefined;
      if (!row || row.most || n.tone) continue;
      const key = JSON.stringify([raw.in, raw.at, row.tone, row.unit]);
      const was = had.get(key);
      if (was === undefined) had.set(key, n.id);
      else if (stem((b.scene.byId.get(was)!.raw as { label?: Text }).label) !== stem(raw.label)) out.push({ level: "warning", path: `nodes.${n.id}.tone`, message: `Starts where "${was}" does and has the same colour, so a reader mixes them up`, hint: "Give one of them another `tone`, such as reaction, acceleration, warn or muted" });
    }
  }
}
