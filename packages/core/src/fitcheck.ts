/**
 * Whether a reader sees what the author placed: parts that leave a fixed view at the ends of the
 * sliders, a view that is far too wide, and arrows that are too short, hidden, or alike.
 */
import { defaultMode } from "./apart.ts";
import type { Block } from "./block.ts";
import { cameraOf, poseOf, type Camera } from "./camera.ts";
import { boxOf, each, floorsOf, framesOf, PAGE, shapeOf, shapes, type Box } from "./frame.ts";
import { aspectOf } from "./layout.ts";
import { light } from "./look.ts";
import { len, unit } from "./math.ts";
import type { Sim } from "./model.ts";
import { bodiesAt } from "./onbody.ts";
import type { Item, SceneRunner } from "./scene.ts";
import { pick } from "./text.ts";
import type { Issue, Mode, SceneNode, Text, Tone } from "./types.ts";
import type { CNode } from "./vocab.ts";

/** An arrow with less than this to see, in pixels of a page, is lost. The second is a length that can be read. */
const LOST = 8;
const CLEAR = 30;
/** Beside one of the same scale that is some times as long, an arrow needs a little more. */
const SMALL = 12;
const LONGER = 3;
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

/** What to do about a scene without a picture */
export const GRAPH = 'For a graph draw the graph itself, large: `axes`, and a `line` for each curve, such as { "type": "line", "curve": { "over": { "s": [0, "L", 200] }, "at": ["s", "f(s)"] } }';

const join = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const over = (b: Box) => Math.max(-b[0], -b[1], b[2] - 1, b[3] - 1);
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
  private readonly seen = new Map<string, { free: number; long: number; body?: string }[]>();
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
  private readonly hangs = new Map<string, string>();
  /** Arrows that start at a body, or at the same point as it, by the body */
  private readonly riders = new Map<string, string[]>();
  /** Arrows that go on when their body is gone, with the moment, and bodies that are only missing at the very start */
  private readonly left = new Map<string, { body: string; t: number }>();
  private readonly late = new Set<string>();
  private first = true;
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
      const own = b.scene.nodes.filter((a) => a.type === "arrow" && (a.raw.at === n.id || (a.raw.in === n.raw.in && a.raw.at !== undefined && spot(a.raw.at) === spot(n.raw.at))));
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
      const id = typeof n.raw.at === "string" ? n.raw.at : this.b.scene.nodes.find((o) => o.type === "sphere" && o.raw.in === n.raw.in && spot(o.raw.at) === spot(n.raw.at))?.id;
      if (id) this.bodies.set(id, 0);
    }
    if (!first && !this.fixed && !this.seen.size && !(this.floors.length && this.bodies.size)) return;
    const T = sim.duration;
    for (const q of !T ? [0] : first ? [0, 0.1, 0.25, 0.5, 0.75, 1] : this.floors.length ? [0, 0.4, 0.9, 1] : [0, 0.4, 1]) {
      yield;
      sim.at(q * T);
      const items = run.items({ theme: light, coarse: true, width: this.width, flat: +(this.mode === "2d") });
      if (first) {
        this.arrows(run, items);
        if (this.riders.size) this.rides(sim, run, items, q);
        for (const [id, was] of this.bodies) {
          const box = boxOf(items.filter((i) => i.node === id && i.t === "mesh"), this.cam);
          if (Number.isFinite(box[0] + box[2])) this.bodies.set(id, Math.max(was, (box[2] - box[0]) * PAGE[0]));
        }
        if (this.floors.length) this.sinks(items, q * T);
      }
      if (this.floors.length && T) this.flies(items, q, setting);
      for (const { id, d } of run.vectors()) {
        const length = len(d);
        if (!(length > 1e-12)) continue;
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
  private flies(items: readonly Item[], q: number, setting: string): void {
    const tall = tallIn(items);
    const ground = Math.max(...this.floors.map((f) => tall(f).high));
    if (q === 0) this.air.clear();
    for (const id of this.bodies.keys()) {
      if (this.hangs.has(id)) continue;
      const { low, high } = tall(id);
      const up = (low + high) / 2 - ground;
      const was = this.air.get(id);
      if (q === 0) {
        if (up < (high - low) * 0.8) this.air.set(id, 0);
      } else if (was !== undefined && q < 1) this.air.set(id, up || 0);
      else if (was !== undefined && up < was && up > high - low) this.hangs.set(id, setting);
    }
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
    const arrows = new Set(scene.nodes.filter((n) => n.type === "arrow").map(nameOf));
    const names = found.slice(1);
    if (!names.some((n) => arrows.has(n))) return;
    for (const n of names) if (!arrows.has(n)) {
      const word = scene.nodes.find((q) => q.type !== "arrow" && nameOf(q) === n);
      out.push({ level: "warning", path: word ? `nodes.${word.id}` : "nodes", message: `"${n}" is a vector of ${found[0]}, and the scene has no arrow with that name`, hint: `Draw it as an \`arrow\` with \`"label": "$${n}$"\` and a tone of its own, also when it runs along a solid part` });
    }
  }
  /** Two paths are there to be compared: both need a name, and both start at the same point. */
  private paths(out: Issue[]): void {
    const { scene, legend } = this.b;
    for (const { id, type, raw } of scene.nodes) {
      if (type !== "trail" || id.includes("/") || !legend.some((r) => r.bare && r.node !== id && (r.sign === "line" || r.sign === "dash"))) continue;
      if (raw.legend === "none" && raw.label === undefined) out.push({ level: "warning", path: `nodes.${id}.legend`, message: "The picture shows more than one path, and this one has no name", hint: "Take out `legend`, and start its `about` with the name of the path" });
      const body = typeof raw.at === "string" ? scene.byId.get(raw.at)?.raw : undefined;
      const [at, r] = [body?.at, body?.r];
      if (body && Array.isArray(at) && typeof r === "string" && at.some((x) => new RegExp(`[+-]\\s*${r.replace(/[^\w]/g, "\\$&")}\\s*$`).test(String(x)))) {
        out.push({ level: "warning", path: `nodes.${raw.at}.at`, message: "This body is moved by its own radius, so its path lies beside the curve it is compared with", hint: `Put its centre on the point itself: take "${r}" out of \`at\`, here and in its arrows` });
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
      const step = run.steps.get(id);
      if (step) inside = Math.max(0, inside - len(step));
      const all = this.seen.get(id) ?? [];
      all.push({ free: L - inside, long: L, body });
      this.seen.set(id, all);
    }
  }
  issues(out: Issue[]): void {
    const { b, width } = this;
    const { nodes } = b.flat;
    this.paths(out);
    for (const [id, { floor, t }] of this.sunk) {
      const { at } = nodes[id] as { at?: unknown };
      const y = Array.isArray(at) ? String(at[1]) : "y";
      out.push({ level: "warning", path: `nodes.${id}.at`, message: `This body falls through "${floor}": at t = ${+t.toPrecision(3)} it is below it, and the picture shrinks to hold its way down`, hint: `Its numbers may go on, but stop drawing it there. Make a \`var\` such as "shownY": "${y} < 0 ? none : ${y}" (with the height of the ground for 0) and use it in \`at\` of the body and of its arrows. What is at \`none\` is not drawn, and its path ends there. Do the same for a second body` });
    }
    for (const [id, when] of [...this.hangs].slice(0, 1)) out.push({ level: "warning", path: "time.duration", message: `With ${when} the run ends while "${id}" is still coming down, so its path breaks off in the air`, hint: "Let the duration reach the landing at every setting. When the duration is given, draw the whole path up to the landing as a `line` with a `curve`, in place of the `trail`" });
    for (const id of this.late) out.push({ level: "warning", path: `nodes.${id}.show`, message: "This body is missing when the block opens, and there a moment later", hint: "A condition such as y > 0 is false at the start, where y is 0. Write y >= 0, here and in its arrows" });
    const strays = [...this.left.keys()];
    if (strays.length) {
      const { body, t } = this.left.get(strays[0])!;
      const [last, ...rest] = [...strays].reverse();
      out.push({ level: "warning", path: `nodes.${strays[0]}.show`, message: `${rest.length ? `${rest.reverse().map((a) => `"${a}"`).join(", ")} and ` : ""}"${last}" ${rest.length ? "are" : "is"} still drawn when "${body}" is gone, at t = ${+t.toPrecision(3)}, and the picture gets smaller to hold ${rest.length ? "them" : "it"}`, hint: `Give each of them the \`show\` of "${body}"` });
    }
    this.rods(out);
    if (this.vertical) out.push({ level: "warning", path: `nodes.${this.vertical}`, message: "This vertical arrow points along z. The picture has y up", hint: "Map every position and vector from z up to [x, z, -y], including gravity" });
    const pixel = width / PAGE[0];
    // What each mostly looks like. Moments at which it is about zero do not count
    const usual = new Map([...this.seen].map(([id, all]) => {
      const top = Math.max(...all.map((q) => q.long));
      const some = all.filter((q) => q.long > top * 0.1).sort((x, y) => x.free - y.free);
      // A stub in a quarter of the run is one that a reader meets
      return [id, { ...some[some.length >> 1], low: some[some.length >> 2] }] as const;
    }));
    const scaleOf = (id: string) => JSON.stringify((nodes[id] as { len?: unknown } | undefined)?.len ?? 1);
    for (const [id, { free, long, body, low }] of usual) {
      if (this.small(id, low.free, low.long, [...usual].filter(([o]) => scaleOf(o) === scaleOf(id)).map(([o, q]) => [o, q.long]), out) || this.unlike(id, low.free, low.long, out)) continue;
      if (free >= LOST * pixel) continue;
      const range = this.range.get(id)!;
      const k = Math.max((long - free + CLEAR * pixel) / long, LOST * pixel / range.min);
      if (range.max / range.min > 15 || k * range.max > width) {
        out.push({ level: "warning", path: `nodes.${id}`, message: "One arrow scale cannot show this range clearly", hint: `Keep the arrow and fix its length: divide \`vec\` by its size, give it \`"len": ${+(long - free + 1.5 * CLEAR * pixel).toPrecision(2)}\`, and \`"show"\` it only while its size is above 0. Its number stands in the legend: \`"legend": "<the quantity>"\`` });
        continue;
      }
      const { len: scale = 1 } = nodes[id] as SceneNode & { len?: number | string };
      const longer = Number.isFinite(+scale) ? `\`len\` ${+(+scale * k).toPrecision(2)} would do` : `Make its \`len\` ${+k.toPrecision(2)} times as large`;
      out.push({ level: "warning", path: `nodes.${id}`, message: body ? `This arrow is mostly hidden in "${body}" at the values the block opens with` : `This arrow is only about ${Math.max(1, Math.round(long / pixel))} pixels long at the values the block opens with, too short to see`, hint: `${longer}. Arrows that a reader compares need the same \`len\`, so change them all, or say in \`about\` that this one has its own scale` });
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
      out.push({ level: "warning", path: "view", message: `"${worst[0]}"${more ? ` and ${more} more leave` : " leaves"} the picture in the ${this.mode} view, by ${pct(worst[1].by)} of it, with ${worst[1].with}`, hint: "Leave out view.center and view.width" });
    }
    // A view that holds many runs, or a pinned one, is wide for them
    if (!worst && this.fixed && !b.doc.ensemble && !b.doc.pin) this.wide(out);
    this.shape(out);
    this.alike(out);
    this.nameless(out);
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
    const value = Number.isFinite(+scale) ? +(+scale * k).toPrecision(2) : JSON.stringify(`${+k.toPrecision(2)}*(${scale})`);
    const names = others.map(([o]) => `"${o}"`).join(", ");
    // Newtons and newton metres on one scale mean nothing, so the short one may simply be drawn larger
    const unitOf = (n: string) => this.b.legend.find((r) => r.node === n && !r.bare)?.unit;
    const other = !!unitOf(id) && !!unitOf(top) && unitOf(id) !== unitOf(top);
    const own = [...new Set([id, ...others.map(([o]) => o).filter((o) => unitOf(o) === unitOf(id))])].map((o) => `"${o}"`).join(" and ");
    const larger = Number.isFinite(+scale) ? +(+scale * k * 1.7).toPrecision(2) : JSON.stringify(`${+(k * 1.7).toPrecision(2)}*(${scale})`);
    out.push({
      level: "warning", path: `nodes.${id}.len`, message: `For a part of the run this arrow is only about ${Math.max(1, Math.round(long / pixel))} pixels long, and "${top}" with the same scale is ${Math.round(most / long)} times as long`,
      hint: other ? `Write \`"len": ${larger}\` in ${own}, and the same number where an \`about\` tells the scale. "${top}" has another unit (${unitOf(top)}), so it keeps its own`
        : longest * k <= MOST * this.width && rare * k <= this.width ? `Write \`"len": ${value}\` in ${names}, all of them, and the same number where an \`about\` tells the scale`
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
      const on = typeof n.raw.at === "string" ? byId.get(n.raw.at) : undefined;
      const key = on && Array.isArray(on.raw.at) ? `${on.raw.in}|${spot(on.raw.at)}` : `${n.raw.in}|${spot(n.raw.at ?? [0, 0, 0])}`;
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
    out.push({ level: "warning", path: "view", message: `At the values the page opens with, the drawing uses only ${pct(w)} of the width and ${pct(h)} of the height of the picture, over the whole run. A reader sees a small drawing in an empty box`, hint: "Leave out view.center and view.width. The camera then fits each setting by itself and stands still while it plays. It need not hold the ends of the sliders, so do not fix it for them" });
  }
  /** A shape that somebody typed, and that leaves half of the picture empty around a flat drawing. */
  private shape(out: Issue[]): void {
    const { view, ...rest } = this.b.doc;
    if (!view?.aspect || view.width || view.center) return;
    const { aspect: _a, ...free } = view;
    const doc = { ...rest, view: free };
    if (!shapes(doc)) return;
    const own = shapeOf({ doc, program: this.b.program });
    if (Math.max(own / view.aspect, view.aspect / own) < LOW) return;
    out.push({ level: "warning", path: "view.aspect", message: `The drawing is ${+own.toPrecision(2)} times as wide as high, and \`aspect\` gives it a picture of ${view.aspect}, so a large part of that stays empty`, hint: "Leave out view.aspect. A flat drawing then gets a picture of its own shape" });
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
