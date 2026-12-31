/**
 * Whether a reader sees what the author placed: parts that leave a fixed view at the ends of the
 * sliders, a view that is far too wide, and arrows that are too short, hidden, or alike.
 */
import type { Block } from "./block.ts";
import { cameraOf, poseOf, type Camera } from "./camera.ts";
import { boxOf, each, framesOf, PAGE, type Box } from "./frame.ts";
import { aspectOf } from "./layout.ts";
import { light } from "./look.ts";
import { len, unit } from "./math.ts";
import type { Sim } from "./model.ts";
import { bodiesAt } from "./onbody.ts";
import type { Item, SceneRunner } from "./scene.ts";
import { pick } from "./text.ts";
import type { Issue, Mode, SceneNode, Text } from "./types.ts";

/** An arrow with less than this to see, in pixels of a page, is lost. The second is a length that can be read. */
const LOST = 8;
const CLEAR = 30;
/** Parts may reach this far over the edge, as a share of the picture. */
const SLACK = 0.03;
/** A body with a path or arrows of its own is what the reader follows. Smaller than this, in pixels, it is only a dot. */
const DOT = 5;
/** The way of a run that fills less than this of a fixed view is lost in it. */
const FULL = 0.6;

/** What to do about a scene without a picture */
export const GRAPH = 'For a graph draw the graph itself, large: `axes`, and a `line` for each curve, such as { "type": "line", "curve": { "over": { "s": [0, "L", 200] }, "at": ["s", "f(s)"] } }';

const join = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const over = (b: Box) => Math.max(-b[0], -b[1], b[2] - 1, b[3] - 1);
const pct = (v: number) => `${Math.round(v * 100)} %`;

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
  private first = true;
  constructor(b: Block) {
    this.b = b;
    const view = b.doc.view ?? {};
    this.mode = view.mode ?? view.modes?.[0] ?? "3d";
    const frame = framesOf(b)[this.mode];
    this.width = frame.width;
    this.cam = cameraOf(poseOf(view, this.mode, frame), aspectOf(b.doc, false));
    this.fixed = !!view.center && !!view.width;
    this.floors = b.scene.nodes.filter((n) => ["ground", "box", "plate", "line"].includes(n.type) && /\b(ground|floor|table)\b/i.test(`${n.id} ${n.type} ${pick(n.raw.about ?? "").split(/[.,:;]/)[0]}`)).map((n) => n.id);
  }
  /** Looks through the run that `sim` holds. The first one has the values the block opens with. */
  *look(sim: Sim, run: SceneRunner, setting: string): Generator<void, void> {
    const { first } = this;
    this.first = false;
    if (first) for (const n of this.b.scene.nodes) if (n.type === "trail" && typeof n.raw.at === "string") this.bodies.set(n.raw.at, 0);
    if (!first && !this.fixed && !this.seen.size) return;
    const T = sim.duration;
    for (const q of !T ? [0] : first ? [0, 0.1, 0.25, 0.5, 0.75, 1] : [0, 0.4, 1]) {
      yield;
      sim.at(q * T);
      const items = run.items({ theme: light, coarse: true, width: this.width, flat: +(this.mode === "2d") });
      if (first) {
        this.arrows(run, items);
        for (const [id, was] of this.bodies) {
          const box = boxOf(items.filter((i) => i.node === id && i.t === "mesh"), this.cam);
          if (Number.isFinite(box[0] + box[2])) this.bodies.set(id, Math.max(was, (box[2] - box[0]) * PAGE[0]));
        }
        if (this.floors.length) this.sinks(items, q * T);
      }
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
    const tall = (id: string) => {
      let [low, high] = [Infinity, -Infinity];
      for (const i of items) if (i.node === id && i.t !== "label") each(i, (_x, y) => { low = Math.min(low, y); high = Math.max(high, y); });
      return { low, high };
    };
    for (const floor of this.floors) {
      const top = tall(floor).high;
      for (const id of this.bodies.keys()) if (!this.sunk.has(id)) {
        const { low, high } = tall(id);
        if (Number.isFinite(low) && high < top - (high - low) / 2) this.sunk.set(id, { floor, t });
      }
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
    if (this.vertical) out.push({ level: "warning", path: `nodes.${this.vertical}`, message: "This vertical arrow points along z. The picture has y up", hint: "Map every position and vector from z up to [x, z, -y], including gravity" });
    const pixel = width / PAGE[0];
    for (const [id, all] of this.seen) {
      // What it mostly looks like. Moments at which it is about zero do not count
      const top = Math.max(...all.map((q) => q.long));
      const some = all.filter((q) => q.long > top * 0.1).sort((x, y) => x.free - y.free);
      const { free, long, body } = some[some.length >> 1];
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
    this.alike(out);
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
    out.push({ level: "warning", path: "view", message: `Over the whole run the scene uses only ${pct(w)} of the width and ${pct(h)} of the height of the picture`, hint: "Leave out view.center and view.width" });
  }
  /** Two forces on one point in one colour. Parts of one vector, such as F_x and F_y, may share theirs. */
  private alike(out: Issue[]): void {
    const { b } = this;
    const stem = (t: Text | undefined) => (t === undefined ? "" : pick(t).replace(/\\vec|\\mathbf|[${}\\\s]/g, "").slice(0, 1).toLowerCase());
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
