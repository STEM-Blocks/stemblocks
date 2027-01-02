/**
 * A block on a page: a canvas, its labels, and what hands can do with them. No framework here;
 * the React package wraps it, and a plain page can use it as it is.
 */
import { project, ray, type Camera } from "./camera.ts";
import { mountCuts, type CutWords } from "./cuthands.ts";
import { arrange, boxOf, type Memory } from "./dodge.ts";
import { LEAD_SEEN, slid } from "./places.ts";
import type { Env } from "./expr.ts";
import { dark, light, rgb, type Theme, type Tone } from "./look.ts";
import type { V3 } from "./math.ts";
import { paintLoupes } from "./loupe.ts";
import { mountLoupes, type LoupeWords } from "./loupehands.ts";
import { mountMeasure, type MeasureWords } from "./measurehands.ts";
import { miniOf } from "./mini.ts";
import { outlines } from "./outline.ts";
import { Pace } from "./pace.ts";
import { overLight } from "./behind.ts";
import { ownerOf } from "./parts.ts";
import { pick as pickAt, type Item, type LabelItem } from "./scene.ts";
import type { Stem } from "./stem.ts";
import { toneCss } from "./style.ts";
import { casingOf, math, partText, texNow } from "./text.ts";
import { targetOn } from "./target.ts";
import type { StemDoc } from "./types.ts";
import { isCommon } from "./spec.ts";
import { mountTips, type TipWords } from "./tiphands.ts";
import type { Pull } from "./vocab.ts";
import { vocabOf } from "./vocabularies.ts";
import { painter } from "./webgl.ts";

/** What dragging a node changes: what its `drag` says, or what its vocabulary says. */
function pullsOf(doc: StemDoc, id: string): Pull[] {
  const n = doc.nodes[id];
  const d = (n && isCommon(n.type, "drag") ? n.drag : undefined) as { param?: string; along?: string; gain?: number } | undefined;
  if (d && d.param === undefined) return [];
  return d ? [{ param: d.param!, along: d.along ?? "x", gain: d.gain ?? 1 }] : ((n && vocabOf(n.type)?.pulls?.(doc, id)) ?? []);
}

/** A drag handle projected onto the stage, in pixels. */
export type ScreenHandle = { node: string; param: string; x: number; y: number; /** How far its ring reaches, for the names around it */ r?: number };

/** Drops handles of the same parameter that fall on an earlier one. */
export function uniqueHandles(handles: readonly ScreenHandle[], gap = 28): ScreenHandle[] {
  const kept: ScreenHandle[] = [];
  const g2 = gap * gap;
  for (const h of handles) {
    if (kept.some((k) => k.param === h.param && (k.x - h.x) ** 2 + (k.y - h.y) ** 2 < g2)) continue;
    kept.push(h);
  }
  return kept;
}

/** Shifts a rendered label box so its DOM bounds stay strictly inside its stage or comparison cell. */
export function clampLabel(side: string, px: number, py: number, mw: number, mh: number, w: number, h: number, cam: Pick<Camera, "offset" | "across">, key: string, pad = 4): [number, number] {
  if (!mw || !mh) return [0, 0];
  const two = !!cam.offset;
  const cellW = two && cam.across ? w / 2 : w;
  const cellH = two && cam.across === false ? h / 2 : h;
  const second = key === "case:1" || key.startsWith("pin:");
  const box = boxOf(side, px, py, mw, mh, [0, 0, 0, 0]);
  return slid(box, px, py, cellW, cellH, pad, second ? w - cellW : 0, second ? h - cellH : 0);
}

/** Chrome may send the first move before cancelling a vertical pan. Handles own both axes. */
export function gesture(dx: number, dy: number, panY: boolean): "wait" | "scroll" | "drag" {
  if (Math.hypot(dx, dy) < 5) return "wait";
  return panY && Math.abs(dy) >= Math.abs(dx) ? "scroll" : "drag";
}

export type StageOptions = {
  /** Turns TeX into HTML, in place of the built-in MathML */
  tex?: (src: string) => string;
  /** A handle in the scene, in the language of the reader */
  handleLabel?: (param: string) => string;
  /** The mark that a reader puts where something will end: its name in the picture, how to move it, and where it stands with {x} and {y} in percent */
  markLabel?: () => { name: string; help: string; at: string };
  /** Words for an arrow that can be dragged by its end */
  tipWords?: Partial<TipWords>;
  /** Words for the tab of a cut that can be pulled */
  cutWords?: Partial<CutWords>;
  /** Words for the ring of a zoom lens */
  loupeWords?: Partial<LoupeWords>;
  /** Words for the ruler and protractor */
  measureWords?: Partial<MeasureWords>;
};

/** Cached 1x1 canvas context for reading computed CSS colour in themeOf(). */
let probeCtx: CanvasRenderingContext2D | null | undefined;
/** Dark or light, from the colour of the text around the block. Works with any theme system. */
function themeOf(el: HTMLElement): Theme {
  const css = getComputedStyle(el);
  if (probeCtx === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    probeCtx = canvas.getContext("2d", { willReadFrequently: true });
  }
  let base = light;
  if (probeCtx) {
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillStyle = css.color;
    probeCtx.fillRect(0, 0, 1, 1);
    const [r, g, b] = probeCtx.getImageData(0, 0, 1, 1).data;
    if (0.3 * r + 0.59 * g + 0.11 * b > 140) base = dark;
  }
  const own: Partial<Theme["tones"]> = {};
  let id = base.id;
  for (const t of Object.keys(base.tones) as Tone[]) {
    const v = css.getPropertyValue(`--stem-tone-${t}`).trim();
    if (/^#[0-9a-f]{6}$/i.test(v)) {
      own[t] = rgb(v);
      id += v;
    }
  }
  return id === base.id ? base : { ...base, id, tones: { ...base.tones, ...own } };
}

/**
 * Ends the fades of colour that a new theme has started. The page turns in one frame, so a text that
 * fades stands on it in the colour of the ground, and for longer when the scene is busy.
 */
export function settle(el: Pick<Element, "getAnimations">): void {
  for (const a of el.getAnimations?.({ subtree: true }) ?? []) if (/color|shadow/.test((a as CSSTransition).transitionProperty ?? "")) a.finish();
}

/** Milliseconds without a new picture before a scene is at rest */
const REST = 250;
/** Where a name stands beside its point, as a property of its own that can move without the point */
const GOES: Record<string, readonly [string, string]> = {
  left: ["-100% - 9px", "-50%"],
  right: ["9px", "-50%"],
  top: ["-50%", "-100% - 6px"],
  bottom: ["-50%", "7px"],
  "top-right": ["7px", "-100% - 5px"],
  "top-left": ["-100% - 7px", "-100% - 5px"],
  "bottom-right": ["7px", "6px"],
  "bottom-left": ["-100% - 7px", "6px"],
  center: ["-50%", "-50%"],
};

/** Puts a block into an element. Returns what takes it away again. */
export function mountStage(stem: Stem, host: HTMLElement, o: StageOptions = {}): () => void {
  const canvas = document.createElement("canvas");
  canvas.dataset.slot = "stem-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const layer = document.createElement("div");
  layer.dataset.slot = "stem-labels";
  layer.setAttribute("aria-hidden", "true");
  // Lines from names that stand off their parts
  const leads = layer.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  leads.dataset.slot = "stem-leads";
  host.append(canvas, layer);
  const target = targetOn(stem, host, o.markLabel);
  const card = painter();
  const ctx = canvas.getContext("2d");
  /** The painter of now, or nothing while there is no graphics card */
  let gl = card?.lost ? null : card;
  // Without WebGL the vector painter takes over. It is only loaded when it is needed
  let still: HTMLElement | null = null;
  let svg: typeof import("./svg.ts") | null = null;
  const vector = () => {
    if (still) return;
    still = document.createElement("div");
    still.dataset.slot = "stem-still";
    canvas.after(still);
    void import("./svg.ts").then((m) => {
      svg = m;
      stem.touch();
    });
  };
  if (!gl) vector();

  let [w, h] = [host.clientWidth, host.clientHeight];
  const pace = new Pace();
  /** A page with room makes the names larger. Then they also need more room among themselves */
  const grown = () => Math.max(1, parseFloat(getComputedStyle(layer).getPropertyValue("--stem-letter")) || 1);
  let letter = grown();
  /** Draws a picture that has come to rest once more, with all its pixels and with every name where it stands without a past.
      So the same moment looks the same, however the reader came to it */
  let sharpen: ReturnType<typeof setTimeout> | undefined;
  let painted = -REST;
  /** Looks at the frames after a picture that a hand has made */
  let watching = 0;
  const watch = () => {
    watching = !stem.snap.playing && pace.frame(performance.now()) ? requestAnimationFrame(watch) : 0;
  };
  let items: Item[] = [];
  let cam: Camera = stem.camera();
  const sides: Memory = new Map();
  let shownHandles: ScreenHandle[] = [];
  let theme = themeOf(host);
  const frame = host.closest<HTMLElement>('[data-slot="stem"]') ?? host;
  frame.dataset.scheme = theme.dark ? "dark" : "light";
  let visible = false;
  const tips = mountTips(stem, host, o.tipWords);
  const cuts = mountCuts(stem, host, o.cutWords);
  const rings = mountLoupes(stem, host, o.loupeWords);
  const measure = mountMeasure(stem, host, o.measureWords);

  type Grab = { panY: boolean; x: number; y: number; moved: boolean; node: string | null; at: V3 | null; drag: null | { param: string; value: number; along: string; gain: number; axis: [number, number]; mid: [number, number]; angle: number; hold: boolean; was: boolean; /** The second parameter of something that goes both ways */ also?: { param: string; value: number; axis: [number, number] }; /** It has a way of its own to follow the hand: the node, and how far from its middle the hand took hold */ reach?: { node: string; x: number; y: number } } };
  let grab: Grab | null = null;

  const rested = () => {
    if (watching || grab) sharpen = setTimeout(rested, REST);
    // Names stay where they stood in the last picture. Only those that stand badly there look for another place
    else paint(true);
  };
  const paint = (full = false) => {
    clearTimeout(sharpen);
    if (!w || !h || !visible || (gl && !gl.ready)) return;
    // A picture that comes alone is sharp at once. Those of a slider, or of a hand that turns the scene, follow each other,
    // even if a slow device needs longer than REST for each. While a run is worked out nothing moves
    const { solving } = stem;
    const alone = !stem.snap.playing && (solving || (!watching && !stem.hurried && !grab?.moved && performance.now() - painted > REST));
    const quality = full || alone ? 1 : pace.quality;
    if (full || alone) letter = grown();
    stem.fit(w);
    const phone = w > 0 && w < 480;
    stem.theme = theme;
    stem.sharp = gl ? quality : 1;
    items = stem.items(!gl);
    cam = stem.camera(w / h, host.parentElement?.hasAttribute("data-wide-story"));
    const pale = stem.comparison(items, cam, !gl);
    shownHandles = stem.focused ? [] : uniqueHandles(stem.handles().flatMap(({ node, param, at }) => {
      const p = put(at);
      return p ? [{ node, param, x: p[0], y: p[1], r: 16 }] : [];
    }));
    // Behind the scene of now, and out of reach of hands and names
    const runs = stem.runs(!gl);
    const ways = tips.items(theme);
    const ruled = measure.items(theme, cam);
    const all = pale.length || ways.length || ruled.length || runs.length ? [...runs, ...pale, ...(gl && !cam.offset ? outlines(pale, cam, theme) : []), ...ways, ...items, ...ruled] : items;
    const wide = (phone ? 7.4 : 8.4) * letter;
    const places = stem.places({ w, h, letter: wide, handles: shownHandles }, !stem.duration, w / h, host.parentElement?.hasAttribute("data-wide-story"));
    arrange(cam.offset ? all : items, cam, { env: stem.env, w, h, letter: wide, locale: stem.locale, memory: sides, places, handles: shownHandles, fade: stem.focused ? stem.fade : undefined, live: full || alone ? undefined : sides });
    const focus = stem.focused;
    if (gl && ctx) {
      if (canvas.style.display) {
        canvas.style.display = "";
        still?.replaceChildren();
      }
      // Adaptive quality via Pace keeps slow devices smooth while allowing crisp 2x playback DPR
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
      const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
      if (canvas.width !== pw || canvas.height !== ph) [canvas.width, canvas.height] = [pw, ph];
      gl.dpr = dpr;
      gl.paint(ctx, pw, ph, { items: all, cam, theme: stem.theme, ground: stem.ground, floor: stem.floor, deep: stem.deep, fade: stem.fade, mark: stem.snap.selected ? stem.mark : undefined, shadows: quality > 0.55, rough: quality < 1 });
      paintLoupes(gl, ctx, items, cam, pw, dpr, theme, stem.fade, stem.snap.selected ? stem.mark : undefined);
      painted = performance.now();
      if (stem.snap.playing) pace.drawn(painted, true);
      else if (!full && !solving) {
        pace.moved(painted);
        if (!watching) watching = requestAnimationFrame(watch);
      }
    } else if (still && svg) {
      // The last picture of a card that is lost stays until this one is there
      canvas.style.display = "none";
      still.innerHTML = svg.toSvg(all, cam, { width: w, theme: stem.theme, env: stem.env, fade: focus ? stem.fade : undefined, labels: false });
    }
    else return; // Keep the waiting picture until the vector painter is ready.
    // The small picture has a camera of its own, so the second setting would stand somewhere in the scene there
    const own = cam.offset ? items.filter((i) => i.t !== "label" || !/^(pin|case):/.test(i.key)) : all;
    miniOf(stem)?.({ items: own, cam, gl: ctx && gl, svg, quality });
    words();
    if (!stem.snap.playing && !full && (quality < 1 || sides.size)) sharpen = setTimeout(rested, REST);
    target.put(cam, w, h);
    tips.draw(cam, [w, h], put);
    cuts.draw(items, cam, w, h);
    rings.draw(items, cam, w, h);
    measure.draw(items, cam, [w, h]);
    host.dataset.live = "";
  };

  // ---------------------------------------------------------------- words

  type Word = { el: HTMLElement; lead?: SVGPathElement; src: unknown; live: { at: Text | HTMLElement; k: number; was?: string }[]; seen: number; side?: string; /** When it was last asked what lies behind it */ asked?: number; mw?: number; mh?: number; mkey?: string };
  const pool = new Map<string, Word>();
  let round = 0;
  let readTick = -1;
  const put = (at: V3): [number, number] | null => {
    const p = project(cam, ...at);
    return p[2] > 0 && p[0] > -0.1 && p[0] < 1.1 && p[1] > -0.1 && p[1] < 1.1 ? [p[0] * w, p[1] * h] : null;
  };
  const maths = (s: string) => (o.tex ? o.tex(s) : math(s, (n) => stem.block.flat.params?.[n]?.tex));
  const build = (l: LabelItem): Word => {
    const el = document.createElement("span");
    el.dataset.slot = "stem-label";
    el.dataset.tone = l.tone;
    const own = toneCss(stem.block.doc, l.tone);
    if (own) el.style.setProperty("--tone", own);
    el.dataset.node = l.node;
    const live: Word["live"] = [];
    l.text.forEach((q, k) => {
      if (q.t === "tex") {
        const s = el.appendChild(document.createElement("span"));
        if (q.live) live.push({ at: s, k });
        else s.innerHTML = maths(q.s);
      } else {
        const at = el.appendChild(document.createTextNode(""));
        if (q.t === "value") live.push({ at, k });
        else at.data = q.s;
      }
    });
    layer.append(el);
    return { el, src: l.text, live, seen: 0 };
  };
  /** Over something light on a dark page a name takes the colours of a light page */
  const ground = (l: LabelItem, q: Word) => {
    q.asked = performance.now();
    if (theme.dark && overLight(items, cam, l, w, h, (q.el.textContent?.length ?? 0) * 8 * (l.size ?? 1), !!q.el.dataset.ground)) q.el.dataset.ground = "light";
    else delete q.el.dataset.ground;
  };
  /** A look behind a name takes time. So while the picture moves it is one name for each picture, and all of them when it rests */
  let grounding: ReturnType<typeof setTimeout> | undefined;
  const grounds = () => {
    for (const l of items) if (l.t === "label") {
      const q = pool.get(l.key);
      if (q && q.el.style.opacity !== "0") ground(l, q);
    }
  };
  const words = () => {
    round++;
    const fresh = readTick !== stem.readTick;
    if (fresh) readTick = stem.readTick;
    let looked = !theme.dark;
    clearTimeout(grounding);
    grounding = setTimeout(grounds, 120);
    const drawn: { l: LabelItem; q: Word; p: [number, number] | null; a: number; dirty: boolean }[] = [];
    for (const l of items) {
      if (l.t !== "label") continue;
      let q = pool.get(l.key);
      if (q && q.src !== l.text) {
        q.el.remove();
        q.lead?.remove();
        q = undefined;
      }
      let dirty = false;
      if (!q) {
        pool.set(l.key, (q = build(l)));
        dirty = true;
      }
      q.seen = round;
      const mkey = `${l.size ?? 1}|${letter}`;
      if (q.mkey !== mkey) {
        q.mkey = mkey;
        dirty = true;
      }
      if (l.size) {
        q.el.style.fontSize = `${l.size}em`;
        q.el.style.setProperty("--casing", `${casingOf(l.size).toFixed(1)}px`);
      } else if (q.el.style.fontSize) {
        q.el.style.removeProperty("font-size");
        q.el.style.removeProperty("--casing");
      }
      const env: Env = l.values ?? stem.env;
      for (const one of q.live) {
        if (!fresh && one.was !== undefined) continue;
        const x = l.text[one.k];
        const s = x.t === "tex" ? texNow(x, env, stem.locale) : partText(x, env, stem.locale);
        if (one.was === s) continue;
        one.was = s;
        dirty = true;
        if (x.t === "tex") (one.at as HTMLElement).innerHTML = maths(s);
        else (one.at as Text).data = s;
      }
      drawn.push({ l, q, p: put(l.at), a: l.alpha * stem.fade(l.node), dirty });
    }
    // Single batched read pass for changed labels so clamping uses exact rendered dimensions without thrashing
    for (const d of drawn) {
      if (d.dirty || d.q.mw === undefined) {
        d.q.mw = d.q.el.offsetWidth;
        d.q.mh = d.q.el.offsetHeight;
      }
    }
    for (const { l, q, p, a } of drawn) {
      const [cx, cy] = p && a > 0.2 ? clampLabel(l.side, p[0], p[1], q.mw ?? 0, q.mh ?? 0, w, h, cam, l.key) : [0, 0];
      if (l.lead && p && a > 0.2) {
        if (!q.lead) {
          q.lead = leads.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path"));
          q.lead.dataset.tone = l.tone;
          const own = q.el.style.getPropertyValue("--tone");
          if (own) q.lead.style.setProperty("--tone", own);
        }
        const [x0, y0, x1, y1] = [l.lead[0] + cx, l.lead[1] + cy, l.lead[2], l.lead[3]].map((v) => v.toFixed(1));
        q.lead.setAttribute("d", `M${x0} ${y0}L${x1} ${y1}`);
        q.lead.style.opacity = String(Math.round(a * 100 * LEAD_SEEN) / 100);
      } else if (q.lead) {
        q.lead.remove();
        q.lead = undefined;
      }
      if (p && a > 0.2 && theme.dark && (q.asked === undefined || (!looked && performance.now() - q.asked > 500))) {
        looked = true;
        ground(l, q);
      }
      q.el.style.opacity = p && a > 0.2 ? String(Math.round(a * 100) / 100) : "0";
      if (p) {
        // A name that steps aside goes there, and does not jump
        const [sx, sy] = l.step ?? [0, 0];
        q.el.style.transform = `translate(${(p[0] + cx - sx).toFixed(1)}px, ${(p[1] + cy - sy).toFixed(1)}px)`;
        const goes = `${l.side} ${sx.toFixed(0)} ${sy.toFixed(0)}`;
        if (q.side !== goes) {
          const [ga, gb] = GOES[l.side] ?? GOES.right;
          q.el.style.translate = `calc(${ga} + ${sx.toFixed(1)}px) calc(${gb} + ${sy.toFixed(1)}px)`;
          // A place for the whole run is gone to frame by frame
          if (l.steady) delete q.el.dataset.steps;
          else if (q.side && (l.free || l.shaft || l.autoSide)) q.el.dataset.steps = "";
          q.side = goes;
        }
      }
    }
    for (const [k, q] of pool) {
      if (q.seen === round) continue;
      q.el.remove();
      q.lead?.remove();
      pool.delete(k);
    }
    grips();
  };

  // ---------------------------------------------------------------- handles

  const knobs = new Map<string, HTMLElement>();
  const grips = () => {
    for (const { node, param, x, y } of shownHandles) {
      let el = knobs.get(node);
      if (!el) {
        el = document.createElement("span");
        el.dataset.slot = "stem-handle";
        el.dataset.node = node;
        el.dataset.along = pullsOf(stem.block.flat, node).map((q) => q.along).join("");
        el.title = o.handleLabel?.(param) ?? "";
        layer.append(el);
        knobs.set(node, el);
      }
      el.style.opacity = "";
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    for (const [id, el] of knobs) {
      if (shownHandles.some((a) => a.node === id)) continue;
      el.remove();
      knobs.delete(id);
    }
  };

  // ---------------------------------------------------------------- hands

  let hoverAt = 0;
  let hoverNode: string | null = null;
  /** Active touch pointers for 2-finger pinch-to-zoom */
  const touches = new Map<number, [number, number]>();
  let pinchDist = 0;
  let pinchAt: [number, number] = [0, 0];
  /** The pointer that slides the picture: the middle button, or the left one with Shift */
  let slide: { id: number; x: number; y: number } | null = null;
  let lastTap: { t: number; x: number; y: number } | null = null;
  const spot = (e: MouseEvent): [number, number] => {
    const r = host.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const dragOf = (id: string | null): string | null => {
    for (let n = id; n; n = stem.block.flat.nodes[n]?.in ?? null) if (pullsOf(stem.block.flat, n).length) return n;
    return null;
  };
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input")) return;
    if (e.pointerType === "mouse" && !grab && !slide && (e.button === 1 || (e.button === 0 && e.shiftKey))) {
      slide = { id: e.pointerId, x: e.clientX, y: e.clientY };
      host.dataset.slide = "";
      host.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0 || slide) return;
    if (e.pointerType === "touch") {
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        pinchAt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        grab = null;
        lastTap = null;
        host.setPointerCapture(e.pointerId);
        return;
      }
      if (touches.size > 2) return;
    }
    const [x, y] = spot(e);
    const knob = (e.target as HTMLElement).closest<HTMLElement>('[data-slot="stem-handle"]')?.dataset.node;
    const hit = knob ? { node: knob, at: stem.handles().find((q) => q.node === knob)!.at } : pickAt(items, cam, x, y, w, h);
    grab = { panY: e.pointerType === "touch" && !knob, x: e.clientX, y: e.clientY, moved: false, node: hit?.node ?? null, at: hit?.at ?? null, drag: null };
    const id = dragOf(grab.node);
    if (id && grab.at) {
      const [d, second] = pullsOf(stem.block.flat, id);
      const { along } = d;
      const small = cam.width * 0.01;
      // A probe goes along its map, everything else along the axes of the scene
      const flat = !stem.block.flat.nodes[id].drag;
      const from = (flat && stem.placeOf(id, [0, 0, 0])) || grab.at;
      const a = project(cam, ...from);
      const axisOf = (along: string): [number, number] => {
        const s: V3 = along === "y" ? [0, small, 0] : along === "z" ? [0, 0, small] : [small, 0, 0];
        const b = project(cam, ...((flat && stem.placeOf(id, s)) || (from.map((v, i) => v + s[i]) as V3)));
        return [((b[0] - a[0]) * w) / small, ((b[1] - a[1]) * h) / small];
      };
      const kind = vocabOf(stem.block.flat.nodes[id].type);
      // What is given by an angle turns about the middle of its axes
      const o0 = project(cam, ...(stem.placeOf(id, along === "turn" && kind?.hold ? [0, 0, 0] : undefined) ?? grab.at));
      const mid: [number, number] = [o0[0] * w, o0[1] * h];
      const hold = stem.shapesStart(d.param);
      grab.drag = { param: d.param, value: stem.snap.params[d.param], along, gain: d.gain, axis: axisOf(along), mid, angle: Math.atan2(mid[1] - y * h, x * w - mid[0]), hold, was: stem.snap.playing, ...(second && { also: { param: second.param, value: stem.snap.params[second.param], axis: axisOf(second.along) } }) };
      const held = flat && kind?.reach && stem.placeOf(id);
      if (held) {
        const q = project(cam, ...held);
        grab.drag.reach = { node: id, x: x - q[0], y: y - q[1] };
      }
    }
    host.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (slide) {
      if (e.pointerId !== slide.id) return;
      stem.pan((e.clientX - slide.x) / w / (cam.offset?.[2] ?? 1), (e.clientY - slide.y) / h / (cam.offset?.[2] ?? 1));
      [slide.x, slide.y] = [e.clientX, e.clientY];
      return;
    }
    if (e.pointerType === "touch" && touches.has(e.pointerId)) {
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinchDist > 1 && dist > 1) {
          const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          stem.pan((mid[0] - pinchAt[0]) / w / (cam.offset?.[2] ?? 1), (mid[1] - pinchAt[1]) / h / (cam.offset?.[2] ?? 1), pinchDist / dist);
          pinchDist = dist;
          pinchAt = mid;
        }
        return;
      }
    }
    if (!grab) {
      if (e.pointerType !== "mouse" || performance.now() - hoverAt < 60) return;
      hoverAt = performance.now();
      const hit = pickAt(items, cam, ...spot(e), w, h);
      host.dataset.over = hit ? (dragOf(hit.node) ? "drag" : "part") : "";
      const next = hit?.node ?? null;
      if (next !== hoverNode) {
        hoverNode = next;
        stem.hover(next ? { kind: "node", id: next } : null);
      }
      return;
    }
    const [dx, dy] = [e.clientX - grab.x, e.clientY - grab.y];
    if (!grab.moved) {
      const intent = gesture(dx, dy, grab.panY);
      if (intent === "wait") return;
      if (intent === "scroll") {
        grab = null;
        return;
      }
      grab.moved = true;
      if (grab.drag?.hold) {
        stem.pause();
        stem.seek(0);
      }
    }
    const { drag } = grab;
    if (!drag) {
      stem.orbit((dx / w) * 3.4, (dy / h) * 1.8);
      [grab.x, grab.y] = [e.clientX, e.clientY];
      return;
    }
    if (drag.reach) {
      const [x, y] = spot(e);
      const { from, dir } = ray(cam, x - drag.reach.x, y - drag.reach.y);
      const next = stem.follow(drag.reach.node, from, dir);
      if (next) stem.set(next);
      if (drag.hold) stem.seek(0);
      return;
    }
    if (drag.also) {
      // How far along both axes at once. Seen from the side they are one, and nothing moves
      const [[ax, ay], [bx, by]] = [drag.axis, drag.also.axis];
      const det = ax * by - ay * bx;
      if (Math.abs(det) > 1e-3 * (ax * ax + ay * ay + bx * bx + by * by)) stem.set({ [drag.param]: drag.value + (dx * by - dy * bx) / det, [drag.also.param]: drag.also.value + (dy * ax - dx * ay) / det });
      return;
    }
    let by: number;
    if (drag.along === "turn") {
      const [x, y] = spot(e);
      let a = Math.atan2(drag.mid[1] - y * h, x * w - drag.mid[0]) - drag.angle;
      a -= Math.round(a / (Math.PI * 2)) * Math.PI * 2;
      by = a * (cam.dir[2] < 0 ? -1 : 1);
    } else {
      const [ax, ay] = drag.axis;
      by = (dx * ax + dy * ay) / Math.max(ax * ax + ay * ay, 1);
    }
    stem.set({ [drag.param]: drag.value + by * drag.gain });
    if (drag.hold) stem.seek(0);
  };
  const menu = (e: MouseEvent) => {
    const hit = pickAt(items, cam, ...spot(e), w, h)?.node;
    stem.pointed = hit ? ownerOf(hit) : null;
  };
  const leave = () => {
    if (hoverNode === null) return;
    hoverNode = null;
    host.dataset.over = "";
    stem.hover(null);
  };
  const up = (e: PointerEvent) => {
    if (slide) {
      if (e.pointerId !== slide.id) return;
      slide = null;
      delete host.dataset.slide;
      return;
    }
    if (e.pointerType === "touch") {
      const wasPinch = touches.size >= 2;
      touches.delete(e.pointerId);
      if (touches.size < 2) pinchDist = 0;
      if (wasPinch) {
        grab = null;
        return;
      }
    }
    if (!grab) return;
    const { moved, drag, node } = grab;
    grab = null;
    if (moved) lastTap = null;
    if (!moved && e.type === "pointerup") {
      if (e.pointerType === "touch" && !drag) {
        const now = performance.now();
        if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
          lastTap = null;
          stem.look(stem.snap.mode, 360);
          return;
        }
        lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
      const next = node === stem.snap.selected ? null : node;
      stem.select(next);
      const same = next !== null && stem.heldLink?.kind === "node" && stem.heldLink.id === next;
      stem.holdLink(next && !same ? { kind: "node", id: next } : null);
    }
    if (drag?.hold && moved && (e.type === "pointerup" || drag.was)) stem.play();
  };
  /** Without this a browser on Windows starts to scroll by itself after a press of the wheel. */
  const noScroll = (e: MouseEvent) => {
    if (e.button === 1 && !(e.target as HTMLElement).closest("button, a, input")) e.preventDefault();
  };
  /** Twice on the free ground: the whole model again. On a part the two presses belong to the part. */
  const twice = (e: MouseEvent) => {
    if (e.shiftKey || (e.target as HTMLElement).closest("button, a, input, [data-slot=\"stem-handle\"]") || pickAt(items, cam, ...spot(e), w, h)) return;
    stem.look(stem.snap.mode, 360);
  };
  const wheel = (e: WheelEvent) => {
    // Pinching a trackpad. A plain scroll belongs to the page
    if (!e.ctrlKey) return;
    e.preventDefault();
    stem.zoom(Math.exp(e.deltaY * 0.012));
  };
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey && !e.altKey && !e.metaKey && e.target === host && e.key.startsWith("Arrow")) {
      e.preventDefault();
      return stem.pan(e.key === "ArrowLeft" ? -0.06 : e.key === "ArrowRight" ? 0.06 : 0, e.key === "ArrowUp" ? -0.06 : e.key === "ArrowDown" ? 0.06 : 0);
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // From a ring, a tab or the end of an arrow back to the scene
    if (e.key === "Escape" && e.target !== host) return void host.focus();
    if (e.target !== host) return;
    const d = stem.duration;
    const side = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const rise = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (e.key === " ") stem.toggle();
    else if (e.shiftKey && (side || rise)) stem.orbit(side * 0.12, rise * 0.09);
    else if (side && d) {
      stem.pause();
      stem.seek(stem.t + (side * d) / 80);
    } else if ((e.key === "[" || e.key === "]") && d) stem.stepMoment(e.key === "]" ? 1 : -1);
    else if (e.key === "Home" && d) stem.seek(0);
    else if (e.key === "+" || e.key === "=") stem.zoom(0.85);
    else if (e.key === "-") stem.zoom(1.18);
    else if (e.key === "0") stem.look(stem.snap.mode, 360);
    else if (e.key === "Escape") {
      // With nothing to let go of it belongs to what is around the scene, such as the small picture
      if (!stem.snap.selected && !stem.heldLink && !stem.snap.measure) return;
      stem.select(null);
      stem.clearLink();
      stem.setMeasure(null);
    } else if ((e.key === "p" || e.key === "P") && stem.pins && !stem.asking) {
      if (stem.snap.pin) stem.unpin();
      else stem.pin();
    }
    else return;
    e.preventDefault();
  };
  host.addEventListener("pointerdown", down);
  host.addEventListener("mousedown", noScroll);
  host.addEventListener("dblclick", twice);
  host.addEventListener("contextmenu", menu);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerleave", leave);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  host.addEventListener("wheel", wheel, { passive: false });
  host.addEventListener("keydown", key);

  // ---------------------------------------------------------------- the page around it

  // By way of the next frame, which a tab in the background does not have
  const again = () => stem.touch();
  const swap = () => {
    gl = card?.lost ? null : card;
    if (!gl) vector();
    begin();
    again();
  };
  card?.changed.add(swap);
  // A phone that is short of memory takes the picture itself away too
  canvas.addEventListener("contextrestored", again);
  let pending = 0;
  let due = 0;
  const draw = (t: number) => {
    if (pending) cancelAnimationFrame(pending);
    pending = 0;
    if (t + 0.5 < due && readTick === stem.readTick) {
      pending = requestAnimationFrame(draw);
      return;
    }
    due = Math.max(due, t - 8) + 1000 / 60;
    paint();
  };
  const off = stem.onFrame(() => draw(performance.now()));
  const size = new ResizeObserver(() => {
    [w, h] = [host.clientWidth, host.clientHeight];
    letter = grown();
    stem.fit(w);
    paint();
  });
  size.observe(host);
  let met = false;
  const sight = new IntersectionObserver((entries) => {
    const e = entries[entries.length - 1];
    if (e.isIntersecting === visible) return;
    visible = e.isIntersecting;
    stem.show(visible);
    begin();
  }, { rootMargin: "80px" });
  // Time starts with the first picture
  const begin = () => {
    if (!visible || met || (gl && !gl.ready)) return;
    met = true;
    if (!stem.begun && !stem.calm && stem.block.flat.time && stem.block.flat.time.autoplay !== false && !stem.snap.touring) stem.play();
  };
  sight.observe(host);
  const retheme = () => {
    const t = themeOf(host);
    if (t.id === theme.id) return;
    theme = t;
    frame.dataset.scheme = theme.dark ? "dark" : "light";
    settle(frame);
    // In the same frame as the page, or the names stand on the new ground beside the old picture
    paint();
  };
  const media = matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", retheme);
  const attrs = new MutationObserver(() => requestAnimationFrame(retheme));
  for (const el of [document.documentElement, document.body]) attrs.observe(el, { attributes: true, attributeFilter: ["class", "style", "data-theme", "data-mode"] });

  return () => {
    off();
    card?.changed.delete(swap);
    if (pending) cancelAnimationFrame(pending);
    size.disconnect();
    sight.disconnect();
    attrs.disconnect();
    media.removeEventListener("change", retheme);
    clearTimeout(sharpen);
    clearTimeout(grounding);
    cancelAnimationFrame(watching);
    if (visible) stem.show(false);
    if (hoverNode !== null) stem.hover(null);
    for (const [n, f] of [["pointerdown", down], ["mousedown", noScroll], ["dblclick", twice], ["contextmenu", menu], ["pointermove", move], ["pointerleave", leave], ["pointerup", up], ["pointercancel", up], ["wheel", wheel], ["keydown", key]] as const) host.removeEventListener(n, f as EventListener);
    tips.off();
    cuts.off();
    rings.off();
    measure.off();
    canvas.remove();
    layer.remove();
    target.remove();
    still?.remove();
    delete host.dataset.live;
  };
}
