/**
 * A block that runs: time, settings, view, story and edits in one place. Interfaces, articles
 * and agents all use these same methods, so whatever a reader can do, an agent can do.
 */
import { tooSoon } from "./early.ts";
import { beside } from "./beside.ts";
import { setting } from "./cases.ts";
import { defaultMode, modesOf } from "./apart.ts";
import { arrange, type Crowd, type HandleSpot, type Memory } from "./dodge.ts";
import { askedOf, fitting, isDrawn, settingsAt, whole, type Guess } from "./guess.ts";
import { compileBlock, compiled, inLocale, isStill, StemError, type Block, type Words } from "./block.ts";
import { cameraOf, lerpPose, orbit, poseOf, type Camera, type Pose } from "./camera.ts";
import { copyEnv, finish, type Env, type Fn } from "./expr.ts";
import { FACES, facePose, other, samePose, type Shown } from "./facing.ts";
import { aspectOf, pageAspect } from "./layout.ts";
import { bandOf } from "./loupe.ts";
import { copies, type CLegend } from "./legend.ts";
import { linkFocus, sameTarget, type LinkSet, type LinkTarget } from "./links.ts";
import { light, type Theme } from "./look.ts";
import { clamp, ease, mix, type V3 } from "./math.ts";
import { scaleOf } from "./measure.ts";
import { Sim, snapped } from "./model.ts";
import { hasAutoSlow, momentsOf, slowAt, stepMoment as nextMomentOf, visibleMoments, type Moment, type SlowState } from "./moments.ts";
import { blend, left } from "./morph.ts";
import { ownerOf } from "./parts.ts";
import { applyPatch, type Patch } from "./patch.ts";
import { Ensemble, valuesOf } from "./ensemble.ts";
import { around, Pin, type Pinned } from "./pin.ts";
import { choosePlaces, type Places } from "./places.ts";
import { themeOf } from "./style.ts";
import { alike, frameSteps, framesOf, holds, HARDLY, KEEP, KEEP_MOVED, stepped, sidesOf, sideSteps, type Frame } from "./frame.ts";
import { spoils } from "./withhold.ts";
import { boundsOf, compileScene, SceneRunner, type Item, type SceneOptions, type SceneProgram } from "./scene.ts";
import { replyOf } from "./story.ts";
import { choicesOf, showIn, unitsOf, type Showing, type ShownUnits, type UnitRow } from "./shown.ts";
import { Reach, type Cells } from "./reach.ts";
import { pick, plain, rawPick, unitText, valuesOf as written, type Part } from "./text.ts";
import { captureTrial, formatTrialParam, MAX_TRIALS, type Trial } from "./trials.ts";
import type { Beat, BeatAsk, Face, Issue, MeasureTool, Mode, Param, PinSpec, StemDoc, Text, UiPart, View } from "./types.ts";
import { uiOf } from "./ui.ts";

/** What changes at a click, not at every frame. A new object each time. */
export type Snap = {
  doc: StemDoc;
  /** Goes up when the document changes */
  version: number;
  playing: boolean;
  speed: number;
  activeCase?: string;
  /** Where the parameters are, or are on their way to */
  params: Readonly<Record<string, number>>;
  mode: Mode;
  /** The reader looks straight from one side. `null` is the view of the author, or one turned by hand: then `turned` is true */
  face: Face | null;
  turned: boolean;
  /** What the small picture shows when it is open. See `mini` of the block */
  mini: Shown;
  /** The reader opened or closed it. Before that the document and the width decide */
  miniOpen: boolean | null;
  explode: number;
  beat: string | null;
  /** Settings on arrival, before a reader moves any controls in the step. */
  changes?: readonly { name: string; from: number; to: number }[];
  /** What the reader chose at each question of the story: the number of the option, from 0, or their drawing or mark */
  answers: Readonly<Record<string, Answer>>;
  /** A drawing or a mark that is not handed in yet */
  draft: Guess | null;
  /** The story moves on by itself */
  touring: boolean;
  focus: readonly string[];
  selected: string | null;
  canUndo: boolean;
  /** Parts of the interface that the reader opened or closed */
  folds: Partial<Record<UiPart, boolean>>;
  /** The setting that is held fast to compare with. While a question waits it is there, but not shown: see `pinned` */
  pin: Pinned | null;
  /** Saved trials recorded by the reader. Hidden while a question waits: see `trials` */
  trials: readonly Trial[];
  /** Units of the document that the reader sees in another one: { "kPa": "bar" }. Only what is written follows; the model and all that is saved do not */
  units: ShownUnits;
  /** Active measuring tool (ruler or protractor), stowed (null) by default */
  measure: MeasureTool | null;
};
export type Cite = { id: string; t?: number; params: Record<string, number>; mode?: Mode; from?: Face; sel?: string; beat?: string; /** Pinned values that differ from the document */ pin?: Record<string, number> };
export type Answer = number | "skipped" | Guess;
export type Edit = { ok: boolean; issues: Issue[] };
type Tween = { key: string; from: number; ms: number; step: (s: number) => void; done?: () => void };

const now = () => (typeof performance === "undefined" ? 0 : performance.now());
/** How long a setting has to stand still, in milliseconds. */
const REST = 140;
/** Shared rhythm for refreshing live numbers while playing, in milliseconds. */
export const READ_MS = 100;
/** What changes fast is read more often, or its number would be that of a moment before: after this many milliseconds, when a value has gone this far on its way */
const QUICK_MS = 33;
const QUICK = 0.04;
/** Opacity of parts outside the focus of a beat or a pointer. */
export const UNFOCUSED = 0.72;
const EMPTY_TRIALS: readonly Trial[] = [];

// ------------------------------------------------------------------ one clock for the page

/** How many moments of a run are looked at before its names get their places */
const GLIMPSES = 16;
/** A setting or a camera that has not moved for so many milliseconds has come to rest, and names may look for new places */
const CALM = 120;
/** So many milliseconds the first picture waits for the places of its names */
const PATIENT = 1200;
/** The picture that names stand in, in pixels, and how wide a letter is */
export type NameRoom = { w: number; h: number; letter: number; handles?: readonly HandleSpot[] };
/** Nodes keep buffers, so moments that lie ahead are drawn with others. Made once for a block */
const twins = new WeakMap<Block, SceneProgram>();
const twinOf = (b: Block): SceneProgram => {
  let s = twins.get(b);
  if (!s) twins.set(b, (s = compileScene(b.program)));
  return s;
};

const awake = new Set<Stem>();
/** Milliseconds in each picture for a run that is solved while the page lives */
const SLICE = 7;
/** The same while nothing can move before the run is further */
const LONG = 30;
/** A run that takes longer than this many milliseconds is solved between the pictures while a setting moves */
const HEAVY = 25;
let timer = 0;
let before = 0;
function tick(t: number) {
  // A tab that was asleep does not leap ahead, and the first picture may carry an earlier time than the clock
  const dt = Math.max(0, Math.min(0.1, (t - before) / 1000));
  before = t;
  for (const s of [...awake]) if (!s.step(dt)) awake.delete(s);
  timer = awake.size ? requestAnimationFrame(tick) : 0;
}
function wake(s: Stem) {
  if (typeof requestAnimationFrame === "undefined") return;
  awake.add(s);
  if (timer) return;
  before = now();
  timer = requestAnimationFrame(tick);
}

export class Stem {
  block!: Block;
  private model!: Sim;
  snap: Snap;
  t = 0;
  private look_: Theme = light;
  /** What the block is about, with the numbers of its model written out. A page asks for it before anybody looks, so it does not start the block. */
  get about(): string {
    const words = inLocale(this.block.about, this.locale);
    return plain(words, words.some((p) => p.t === "value" || (p.t === "tex" && p.live?.length)) ? this.env : this.spell, this.locale);
  }
  /** The colours that are painted with, those of the document among them */
  get theme(): Theme {
    return themeOf(this.block.doc, this.look_);
  }
  set theme(t: Theme) {
    this.look_ = t;
  }
  locale: string;
  /** No motion that the reader did not ask for */
  calm = false;
  private place!: Pose;
  private runner!: SceneRunner;
  private view!: View;
  private goal!: Pose;
  /** How far a hand has slid the picture from the middle that the scene asks for */
  private slid: V3 = [0, 0, 0];
  private boom = 0;
  /** How far the scene is a flat drawing: circuits show symbols there */
  private plan = 0;
  private readonly tweens = new Map<string, Tween>();
  private readonly fades = new Map<string, number>();
  private old: { items: Item[]; s: number } | null = null;
  private stop: number | null = null;
  private readonly slowed: SlowState = { factor: 1, moment: null };
  private readonly history: StemDoc[] = [];
  private readonly changes = new Set<() => void>();
  private readonly frames = new Set<(t: number) => void>();
  private readonly reads = new Set<(t: number) => void>();
  private readonly linkListeners = new Set<() => void>();
  private readAt = -Infinity;
  private readCount = 0;
  private readDirty = true;
  private readLocale = "";
  /** The part under the last press of the right button. Whoever shows a menu there reads it */
  pointed: string | null = null;
  private hovered: LinkTarget | null = null;
  private keptLink: LinkTarget | null = null;
  private beatLook: LinkTarget | null = null;
  private shown = 0;
  private spent = 0;
  private reach = 0;
  /** When a setting last moved, and whether the picture still has to be drawn in full after it */
  private moved = -1e9;
  private hasty = false;
  /** A setting is on its way */
  get hurried(): boolean {
    return this.hasty;
  }
  private held = false;
  /** Settings whose run is still being solved. Until it is there, the picture shows the last run */
  private readonly later = new Map<string, number>();
  private coming: { steps: Generator<void, void>; values: ReadonlyMap<string, number> } | null = null;
  /** Nothing moves, and pictures come only because a long run is still being worked out */
  solving = false;
  /** Share of the pixels along each side that the next picture gets */
  sharp = 1;
  /** The settings the camera was set up for */
  private seat: Readonly<Record<string, number>> = {};
  /** The settings of the picture that controls are judged against: those of the opening, or of the beat. So the size of a picture follows from the settings alone, and not from what was moved before */
  private home: Readonly<Record<string, number>> = {};
  private trialSeq = 1;

  private phone = false;
  /** The width of the picture is known */
  private met = false;

  /** With `lazy` the document is compiled now, and the rest waits until somebody looks. See `start`. */
  constructor(doc: StemDoc, o: { locale?: string; calm?: boolean; lazy?: boolean; block?: Block } = {}) {
    this.locale = o.locale ?? "en";
    this.calm = !!o.calm;
    const mode = defaultMode(doc);
    this.snap = { doc, version: 0, playing: false, speed: 1, params: {}, mode, face: null, turned: false, mini: doc.view?.mini ?? "top", miniOpen: null, explode: 0, beat: null, changes: undefined, answers: {}, draft: null, touring: false, focus: [], selected: null, canUndo: false, folds: {}, pin: null, trials: [], units: {}, measure: null };
    this.load(doc, {}, o.block?.doc === doc ? o.block : undefined);
    this.plan = +(mode === "2d");
    if (!o.lazy) this.start();
  }
  /** The model is solved and the camera has its place. */
  started = false;
  /**
   * Solves the model and measures the scene, which is most of the work of a new block. It happens by
   * itself as soon as a value, a picture or a change is wanted.
   */
  start(): void {
    if (this.started) return;
    // What `warm` has begun is not done twice
    if (this.warming) finish(this.warming);
    this.warming = null;
    const { mode } = this.snap;
    this.place = this.goal = poseOf(this.view, mode, this.frame(mode));
    this.model.at(this.t);
    this.lay();
    this.started = true;
  }
  private warming: Generator<void, unknown> | null = null;
  private readonly waiting = new Set<() => void>();
  /**
   * Starts the block bit by bit, so that the page can answer in between, and calls f when it is there: at once if it
   * already runs. Whoever wants a value earlier gets it, and then all the rest is done in one go. Returns what forgets f.
   */
  warm(f: () => void): () => void {
    if (this.started) {
      f();
      return () => undefined;
    }
    if (!this.waiting.size) setTimeout(this.bit);
    this.waiting.add(f);
    return () => void this.waiting.delete(f);
  }
  private readonly bit = (): void => {
    if (!this.waiting.size) return;
    if (!this.started) {
      this.warming ??= frameSteps(this.block, false, this.seat, this.phone);
      const end = now() + SLICE;
      let more = true;
      while (more && now() < end) more = !this.warming.next().done;
      if (more) return void setTimeout(this.bit);
      this.start();
    }
    const all = [...this.waiting];
    this.waiting.clear();
    for (const f of all) f();
  };
  /** Tells a block that has not started how wide its picture will be, so that it is not measured for a page and then once more for a phone. */
  expect(px: number): void {
    if (!this.started && !this.warming) this.phone = px > 0 && px < 480;
  }
  /** Gives the nodes that a layout places their place, also before the first picture. */
  private lay(): void {
    this.block.scene.arranger?.fill(this.model.e, this.phone, {});
  }
  /** The model with its values. It does not start the block: a number or a chart needs no camera, and that is most of the work. */
  get sim(): Sim {
    if (!this.started && this.solved !== this.model) {
      this.solved = this.model;
      this.model.at(this.t);
    }
    return this.model;
  }
  private solved: Sim | null = null;
  /** For the units that are shown now, and names. The model may not be solved yet, so its values do not count. */
  get spell(): Env {
    return this.model.e;
  }
  get pose(): Pose {
    this.start();
    return this.place;
  }
  set pose(p: Pose) {
    this.start();
    this.place = p;
  }
  get id(): string {
    return this.block.doc.id;
  }
  get env(): Env {
    return this.sim.e;
  }
  /** The value of a name at this moment as the model gives it, also for a body that the page lets lie where it landed. */
  value(name: string): number {
    const { sim } = this;
    return sim.read(name, sim.p.land ? sim.fill(copyEnv(sim.e), this.t, sim.p.vars, true) : sim.e);
  }
  /** How long it plays. The run that the document writes may be longer, and `seek` reaches all of it. */
  get duration(): number {
    return this.model.duration;
  }

  // ---------------------------------------------------------------- listening

  subscribe = (f: () => void): (() => void) => {
    this.changes.add(f);
    return () => void this.changes.delete(f);
  };
  /** Calls f whenever something visible moved. */
  onFrame(f: (t: number) => void): () => void {
    this.frames.add(f);
    this.touch();
    return () => void this.frames.delete(f);
  }
  /** Calls f on the shared number-refresh rhythm: together across scene labels, chart keys, legend and readouts, and immediately at rest. */
  onRead(f: (t: number) => void): () => void {
    this.reads.add(f);
    this.touch();
    return () => void this.reads.delete(f);
  }
  /** Increments whenever all live numbers should be refreshed together from the same moment. */
  get readTick(): number {
    return this.readCount;
  }
  private emit(next: Partial<Snap>) {
    if ("playing" in next || "params" in next || "units" in next || "beat" in next || "answers" in next || "pin" in next || "version" in next) this.readDirty = true;
    this.snap = { ...this.snap, ...next };
    this.changes.forEach((f) => f());
    this.touch();
  }
  private dirty = true;
  touch() {
    this.dirty = true;
    wake(this);
  }
  /** On screen or not. A block out of sight costs nothing. */
  get visible(): boolean {
    return this.shown > 0;
  }
  show(on: boolean) {
    this.shown += on ? 1 : -1;
    if (on) this.touch();
  }

  // ---------------------------------------------------------------- loading

  private load(doc: StemDoc, values: Readonly<Record<string, number>>, b = compileBlock(doc)): Issue[] {
    if (!compiled(b)) throw new StemError(b.issues);
    this.block = b;
    // On a page a slow run is solved between two pictures, elsewhere before the first one
    this.model = new Sim(b.program, typeof requestAnimationFrame === "undefined" ? 0 : 1);
    this.runner = new SceneRunner(b.scene, this.model);
    showIn(this.model.e, this.shownIn);
    this.shownIn.tops!.clear();
    this.view = doc.view ?? {};
    this.reach = 0;
    this.hovered = this.keptLink = this.beatLook = null;
    this.later.clear();
    this.coming = null;
    this.late.clear();
    this.known.clear();
    this.readDirty = true;
    this.recast();
    const params: Record<string, number> = {};
    for (const [n, p] of Object.entries(doc.params ?? {})) {
      const v = values[n];
      params[n] = fits(p, v) ? v : p.value;
      this.model.set(n, params[n]);
    }
    this.seat = this.home = params;
    // An answer belongs to the question as it was asked
    const asked = (d: StemDoc, id: string) => JSON.stringify(d.story?.find((x) => x.id === id)?.ask);
    const same = (id: string) => doc.id === this.snap.doc.id && asked(doc, id) === asked(this.snap.doc, id);
    const answers = Object.fromEntries(Object.entries(this.snap.answers).filter(([id]) => same(id)));
    const draft = this.snap.beat !== null && same(this.snap.beat) ? this.snap.draft : null;
    // What the reader opened or closed stays so, unless the document now says something else
    const folds = Object.fromEntries(Object.entries(this.snap.folds).filter(([p]) => uiOf(doc, p as UiPart).open === uiOf(this.snap.doc, p as UiPart).open));
    const own = this.snap.pin?.by === "reader" && this.snap.doc.id === doc.id ? this.snap.pin : null;
    const mini = doc.view?.mini && doc.view.mini !== this.snap.doc.view?.mini ? other("own", this.snap.face ?? "own", doc.view.mini) : this.snap.mini;
    this.snap = { ...this.snap, activeCase: undefined, doc, params, changes: undefined, answers, draft, folds, mini, trials: [], units: this.inUnits(this.snap.units, doc), measure: scaleOf(doc) ? this.snap.measure : null };
    // A pin of the reader goes on to the edited model, with what it still has of the old settings
    this.hold(own ? { ...own, params: Object.fromEntries(Object.entries(doc.params ?? {}).map(([n, p]) => [n, fits(p, own.params[n]) ? own.params[n] : p.value])) } : this.given());
    return b.issues;
  }

  // ---------------------------------------------------------------- units

  /** One object for all that has the values of this block, so that a change reaches every painter */
  private readonly shownIn: Showing = { now: {}, moves: () => this.snap.playing, tops: new Map() };
  /** Those of the choices that the document still offers. They are what is shown from now on. */
  private inUnits(units: ShownUnits, doc: StemDoc): ShownUnits {
    return (this.shownIn.now = Object.fromEntries(Object.entries(units).filter(([u, to]) => choicesOf(doc, u).includes(to))));
  }
  /** The units of this block, with what they are made of and what else they can be shown in. */
  units(): UnitRow[] {
    return unitsOf(this.block, this.locale);
  }
  /** Apply the same choices as the individual controls, in one repaint. */
  showSystem(system: "si" | "us"): void {
    const next = { ...this.snap.units };
    for (const row of this.units()) {
      if (!row.system) continue;
      const key = unitText(row.unit);
      const target = unitText(row.system[system]);
      if (key === target) delete next[key];
      else next[key] = row.choices.find((u) => unitText(u) === target)!;
    }
    this.emit({ units: this.inUnits(next, this.block.doc) });
  }
  /** Shows every value that has this unit in the document in another one, or in its own again. False when that is not offered. */
  showUnit(unit: string, to: string | null = null): boolean {
    const back = to === null || unitText(to) === unitText(unit);
    const of = back ? undefined : choicesOf(this.block.doc, unit).find((u) => unitText(u) === unitText(to));
    if (!back && !of) return false;
    const { [unitText(unit)]: _, ...rest } = this.snap.units;
    this.emit({ units: this.inUnits(of ? { ...rest, [unitText(unit)]: of } : rest, this.block.doc) });
    return true;
  }

  // ---------------------------------------------------------------- time

  /** Somebody has already picked a moment or played it, so it should not start by itself */
  begun = false;
  play(until?: number): void {
    this.begun = true;
    if (!this.duration) return;
    // Whoever presses play wants to see what happens
    if (this.asking) {
      this.answer((this.ready && this.snap.draft) || "skipped");
      if (until === undefined && (this.snap.playing || isStill(this.beat))) return;
      if (until === undefined) {
        this.jump(this.point);
        until = this.beat?.until;
      }
    }
    const end = this.duration * (1 - 1e-9);
    if (this.t >= end || (until !== undefined && this.t >= until)) this.seek(0);
    this.stop = until ?? null;
    this.emit({ playing: true });
  }
  pause(): void {
    this.begun = true;
    this.stop = null;
    this.slowed.factor = 1;
    this.slowed.moment = null;
    this.emit({ playing: false, touring: false });
  }
  toggle(): void {
    if (!this.asking && (this.snap.playing || this.snap.touring)) this.pause();
    else this.play();
  }
  /** Goes to a moment. While a question waits, no further than the moment it asks about. */
  seek(t: number): void {
    this.jump(this.asking ? Math.min(t, this.point) : t);
  }
  /** The run may have become shorter with a setting. */
  private within(): void {
    const end = this.beyond ? this.model.written : this.model.duration;
    if (this.t > end) this.t = end;
  }
  /** Somebody asked for a moment after the end of play, such as 6 s of a flight that lands at 4 s */
  private beyond = false;
  private jump(t: number): void {
    this.begun = true;
    this.beyond = t > this.duration;
    this.t = clamp(t, 0, this.beyond ? this.model.written : this.duration);
    this.readDirty = true;
    this.touch();
  }
  /** Opens or closes a part of the interface, such as the legend or the controls. */
  fold(part: UiPart, open: boolean): void {
    this.emit({ folds: { ...this.snap.folds, [part]: open } });
  }
  /**
   * The rows of the legend with their values now. A question must not be answered here: while it waits
   * there are no values (`told` is false), and a part that is not in the picture gives no row (`away`)
   * until the last question is answered. Its place stays free, at the end, so that nothing jumps.
   */
  rows(): (CLegend & { value: number; seen: boolean; told: boolean; away: boolean; gone: boolean })[] {
    const told = !this.asking;
    const all = this.block.legend.map((r) => ({ ...r, value: told ? r.f(this.env) : NaN, told, ...this.rowState(r) })).filter((r) => !r.gone);
    return [...all.filter((r) => !r.last), ...all.filter((r) => r.last)];
  }
  /** Rows that were away at the start of a beat, and the beat in which each row was last looked at. */
  private readonly late = new Set<CLegend>();
  private readonly known = new Map<CLegend, string | null>();
  /**
   * Whether a row of the legend is in the picture, and whether it stands behind the others. A row that
   * is away when a beat starts goes to the end, and the others stand in the order of the document. While
   * the beat plays no row moves. A row that has nothing to say in this beat is `gone` and takes no place.
   */
  rowState(r: CLegend): { seen: boolean; away: boolean; last: boolean; gone: boolean } {
    const seen = r.on(this.env, this.snap.mode === "2d") && !(r.node !== undefined && this.withheld(r.node));
    const away = this.ahead && !seen;
    const { beat } = this.snap;
    if (beat !== null && this.known.get(r) !== beat) {
      // The settings of the beat may still be on their way. Until they are there the order of before stays
      const settled = ![...this.tweens.keys()].some((k) => k.startsWith("p:"));
      if (away) this.late.add(r);
      else if (settled) this.late.delete(r);
      if (settled) this.known.set(r, beat);
    }
    let here = this.cast.get(r);
    if (here === undefined) this.cast.set(r, (here = this.comes(r)));
    // What the reader brought in by hand has a row from then on
    if (!here && seen && !this.tweens.size) this.cast.set(r, (here = true));
    return { seen, away, last: beat !== null && this.late.has(r), gone: !here };
  }
  /** Whether a row belongs to this beat, or to the block while no beat is open. Decided once, so that the list stands still. */
  private readonly cast = new Map<CLegend, boolean>();
  /** The moments of this beat, for its rows: worked out when the first one asks, with the settings that it goes to */
  private scout: { sim: Sim; times: number[] }[] | null = null;
  /**
   * What a row names is in the picture at some moment of the beat, or a control that stands beside the
   * scene may bring it. Without a beat every control is there, and the run is not looked through.
   */
  private comes(r: CLegend): boolean {
    if (!r.needs) return true;
    const { beat } = this;
    const { program, doc, say } = this.block;
    const free = beat ? say.find((s) => s.beat === beat)!.show.params : Object.keys(doc.params ?? {}).filter((n) => !doc.params![n].hidden);
    if (program.params.some((p) => r.needs!.has(p.slot) && free.includes(p.name))) return true;
    const flat = this.snap.mode === "2d";
    if (!beat) return r.needs.has(program.t) || r.on(this.env, flat);
    if (!this.scout) {
      const from = beat.at ?? 0;
      const look = (values: Readonly<Record<string, number>>, to?: number) => {
        const sim = new Sim(program, 2);
        for (const n in values) sim.set(n, values[n]);
        const end = to ?? beat.until ?? sim.duration;
        return { sim, times: end > from ? Array.from({ length: 25 }, (_, i) => from + ((end - from) * i) / 24) : [from] };
      };
      const after = this.settingsAt(this.beats.indexOf(beat));
      this.scout = [look(after), ...(this.asking ? [look({ ...after, ...this.asking.set }, from)] : [])];
    }
    return this.scout.some(({ sim, times }) => times.some((t) => r.on(sim.at(t), flat)));
  }
  /** The settings that the story has brought up to a beat. */
  private settingsAt(at: number): Record<string, number> {
    return settingsAt(this.block.doc, at);
  }
  private recast(): void {
    this.cast.clear();
    this.scout = null;
  }
  setSpeed(speed: number): void {
    this.emit({ speed });
  }
  /** Named events and moments visible on the time bar right now. */
  moments(): readonly Moment[] {
    if (!this.duration) return [];
    return visibleMoments(momentsOf(this.sim), this.t, !!this.asking, this.ahead);
  }
  /** Whether this block can slow down automatically at any event or moment. */
  get hasSlow(): boolean {
    return hasAutoSlow(this.block.doc);
  }
  /** Current automatic slow-motion state. Always normal speed when paused, scrubbing or calm. */
  slow(): SlowState {
    if (!this.snap.playing || this.calm) return { factor: 1, moment: null };
    return this.slowed;
  }
  /** Jumps to the previous (-1) or next (1) visible moment on the time bar. */
  stepMoment(dir: -1 | 1): boolean {
    const m = nextMomentOf(this.moments(), this.t, dir, this.duration);
    if (!m) return false;
    this.pause();
    this.seek(m.t);
    return true;
  }

  // ---------------------------------------------------------------- settings

  /** Apply a complete case or leave the run unchanged if a formula is undefined. */
  tryCase(id: string): boolean {
    const c = this.block.doc.cases?.find((x) => x.id === id);
    if (!c || this.snap.beat !== null) return false;
    const issues: Issue[] = [];
    const values = setting(this.block.program, c.set, this.snap.params, "set", issues);
    if (issues.length) return false;
    this.set({ ...this.snap.params, ...values });
    this.seek(0);
    this.emit({ activeCase: id });
    if (this.block.doc.time) this.play();
    return true;
  }

  /** Moves parameters. Unknown names are ignored, values are kept inside their limits. */
  set(values: Record<string, number>, ms = 0): void {
    this.start();
    const params = { ...this.snap.params };
    // Under a hand on a slider the camera waits until the hand rests
    let wait = this.shown > 0 && ms === 0;
    for (const [n, x] of Object.entries(values)) {
      const p = this.block.doc.params?.[n];
      if (!p || !Number.isFinite(x)) continue;
      const v = snapped(p, x);
      params[n] = v;
      const from = this.later.get(n) ?? this.sim.get(n);
      if (p.options && from !== v) wait = false;
      if (p.options || from === v) {
        this.tweens.delete(`p:${n}`);
        this.give(n, v);
      } else {
        this.tween(`p:${n}`, ms, (s) => {
          this.give(n, s < 1 ? snapped(p, mix(from, v, s)) : v);
          this.moved = now();
          // Kept until the picture has been drawn in full, even if no frame came in between
          if (this.shown) this.hasty = true;
        });
      }
    }
    this.within();
    if (wait) this.emit({ params, activeCase: undefined });
    else
      this.reframe(() => {
        this.seat = params;
        this.emit({ params, activeCase: undefined });
      }, Math.max(ms, 700), false, true);
  }
  /** Gives the model a setting, or keeps it for later when the page would stand still until the run is solved. */
  private give(n: string, v: number): void {
    this.shownIn.tops!.clear();
    const { model } = this;
    const slot = model.p.params.find((q) => q.name === n)?.slot;
    const waits = this.shown > 0 && model.e.soon === 1 && model.cost > HEAVY && slot !== undefined && model.p.drives.has(slot);
    if (waits && (this.later.size || this.coming || model.get(n) !== v)) this.later.set(n, v);
    else {
      this.later.delete(n);
      // A run that is being solved for an older value would put that one back
      if (slot !== undefined && model.p.drives.has(slot) && model.get(n) !== v || this.coming?.values.has(n)) this.coming = null;
      model.set(n, v);
    }
  }
  private bound: { key: string; sim: Sim } | null = null;
  /** The model with the settings that it is on its way to, such as in the first second of a step. Nothing when it is there, or when its run is slow. */
  get arriving(): Sim | null {
    const { model } = this;
    if (model.cost > HEAVY || ![...this.tweens.keys()].some((k) => k.startsWith("p:"))) return null;
    const key = JSON.stringify(this.snap.params);
    if (this.bound?.key !== key) {
      const sim = new Sim(model.p, 1);
      sim.rest = model.rest;
      for (const { name } of model.p.params) sim.set(name, this.snap.params[name] ?? model.get(name));
      this.bound = { key, sim };
    }
    return this.bound.sim;
  }
  /** Solves a little more of the run for the settings that wait. True when it is done and the model has them. */
  private catchUp(): boolean {
    const { model, later } = this;
    if (!this.coming) {
      const sim = new Sim(model.p, 1);
      for (const { name } of model.p.params) sim.set(name, later.get(name) ?? model.get(name));
      this.coming = { steps: sim.prepare(), values: new Map(later) };
    }
    const { steps, values } = this.coming;
    const end = now() + SLICE;
    do if (steps.next().done) {
      this.coming = null;
      // The solution is kept, so the model finds it. What has moved on since then comes next
      for (const [n, v] of values) {
        model.set(n, v);
        if (later.get(n) === v) later.delete(n);
      }
      return true;
    } while (now() < end);
    return false;
  }
  reset(): void {
    this.stop = null;
    this.set(Object.fromEntries(Object.entries(this.block.doc.params ?? {}).map(([n, p]) => [n, p.value])), 400);
    this.view = this.block.doc.view ?? {};
    this.seek(0);
    this.explode(0);
    this.look(this.view.mode ?? defaultMode(this.block.doc));
    this.recast();
    this.clearLink(true);
    this.emit({ beat: null, changes: undefined, answers: {}, draft: null, touring: false, focus: [], selected: null, speed: 1 });
    this.repin(this.given());
  }

  // ---------------------------------------------------------------- a pinned setting

  private kept: Pin | null = null;
  /** The pinned model, for whoever draws it. None while a question waits, because it could answer it. */
  get pinned(): Pin | null {
    return this.kept && !this.asking ? this.kept : null;
  }
  /** Whether there is a control to move away from a pinned setting with. */
  get pins(): boolean {
    return Object.values(this.block.doc.params ?? {}).some((p) => !p.hidden);
  }
  /** Pins this setting, or this one with other values, so that the next changes can be compared with it. */
  pin(values: Readonly<Record<string, number>> = {}, label?: Pinned["label"]): void {
    const { params } = this.block.doc;
    const own = Object.entries(values).flatMap(([n, v]) => (params?.[n] && Number.isFinite(v) ? [[n, snapped(params[n], v)]] : []));
    this.repin({ params: { ...this.snap.params, ...Object.fromEntries(own) }, by: "reader", ...(label !== undefined && { label }) });
  }
  unpin(): void {
    if (this.snap.pin) this.repin(null);
  }
  private repin(p: Pinned | null): void {
    this.reframe(() => {
      this.hold(p);
      this.emit({});
    }, 700);
  }
  private hold(p: Pinned | null): void {
    this.kept = p && new Pin(this.block, p, this.shownIn);
    // The flows of both go on from the same place
    if (this.kept && this.model.live) this.kept.sim.live = this.model.live.slice();
    this.snap = { ...this.snap, pin: p };
  }
  /** What the document pins here: a beat only its own, and the block without a beat that of the document. */
  private given(): Pinned | null {
    const { beat } = this;
    const spec: PinSpec<number> | undefined = beat ? beat.pin : this.block.doc.pin;
    if (!spec) return null;
    return { params: { ...this.settingsAt(beat ? this.beats.indexOf(beat) : -1), ...spec.set }, by: "document", label: spec.label, scene: spec.scene, beside: spec.beside };
  }
  // ---------------------------------------------------------------- many runs

  private many: Ensemble | null = null;
  /** For which settings and beat `many` was made */
  private manyOf: unknown[] = [];
  /** The runs beside this one. None while a question waits, or while a setting is on its way. */
  get ensemble(): Ensemble | null {
    const { ensembles } = this.block;
    if (!ensembles || this.asking || this.hasty) return null;
    const { beat, params } = this.snap;
    const of = beat === null ? ensembles.doc : ensembles.beats[this.beats.findIndex((b) => b.id === beat)];
    if (!of) return null;
    for (const k of this.tweens.keys()) if (k.startsWith("p:")) return null;
    if (this.manyOf[0] !== of || this.manyOf[1] !== params) {
      void this.sim.duration; // Works out the formulas of the settings
      const values = valuesOf(of, this.block.doc, this.env, params);
      if (this.many?.of !== of || this.many.key !== JSON.stringify(values)) this.many = new Ensemble(this.block, of, values);
      this.manyOf = [of, params];
    }
    // A picture that nobody plays has all of them at once
    return this.shown ? this.many : this.many!.all();
  }
  /** What to draw of the other runs, behind everything else. */
  runs(coarse = false): Item[] {
    const e = this.ensemble;
    return e?.of.nodes.length ? e.items(this.t, this.env, this.options(coarse)) : [];
  }

  /** Prepare a fresh camera and list for all painters. Keep the second model out of hit testing. */
  comparison(items: Item[], cam: Camera, coarse = false): Item[] {
    const pin = this.pinned;
    if (!pin || pin.crowded || pin.of.scene === false) return [];
    void pin.sim;
    pin.settle(this.t, this.settingsAt(this.beat ? this.beats.indexOf(this.beat) : -1), this.options(coarse), cam);
    if (!pin.settled) return [];
    if (!pin.separated) return this.pale(items, coarse);
    const other = this.open(pin.whole(this.t, this.options(coarse)));
    if (!pin.reach) {
      pin.reach = new Reach();
      pin.reach.add(items, this.env);
      pin.reach.add(other, pin.sim.e);
    }
    // For the picture as it is when the camera has arrived. A reader who turns it gets a new one, and one who comes closer does not
    // And a control that makes the live case larger makes room for it
    if (this.snap.params !== this.cells?.at) pin.reach.add(items, this.env);
    const key = [pin.reach.size, ...cam.dir.map((v) => v.toFixed(1)), cam.aspect.toFixed(2), this.phone].join();
    if (this.cells?.of !== pin || this.cells.key !== key) {
      const goal = this.shot(this.goal, cam.aspect, this.phone, this.wideStory);
      const ahead = { ...goal, dir: cam.dir, right: cam.right, up: cam.up };
      this.cells = { of: pin, key, at: this.snap.params, cells: pin.reach.cells(ahead, this.phone) };
    }
    // While a setting is on its way there is more to come
    this.cells.at = [...this.tweens.keys()].some((k) => k.startsWith("p:")) ? null : this.snap.params;
    return beside(cam, items, other, pin, this.cells.cells, this.caseNames(pin), /\b(pale|pucat)\b/i.test(pick(this.beat?.say, "en")));
  }
  private cells: { of: Pin; key: string; at: unknown; cells: Cells } | null = null;
  private wideStory = false;
  /** What the live case and the pinned one are called above their pictures. */
  private caseNames(pin: Pin): [string, string] {
    const { doc } = this.block;
    const id = this.locale === "id";
    const live = this.settingsAt(this.beat ? this.beats.indexOf(this.beat) : -1);
    const own = Object.keys(doc.params ?? {}).filter((n) => pin.of.params[n] !== (live[n] ?? pin.of.params[n]));
    const given = pick(pin.of.label, this.locale);
    const named = (n: string, v: number) => `${pick(doc.params![n].label, this.locale) || n} = ${formatTrialParam(doc.params![n], v, this.locale, this.env)}`;
    if (own.length !== 1) return [id ? "Sekarang" : "Current", given || (id ? "Pembanding" : "Pinned")];
    // The reader may have moved it since
    const now = named(own[0], this.snap.params[own[0]]);
    // A name of its own stays. One that says the setting gets the other setting beside it
    const says = !given || given.startsWith(pick(doc.params![own[0]].label, this.locale) || "\0");
    return [says ? now : id ? "Sekarang" : "Current", given || named(own[0], pin.of.params[own[0]])];
  }

  /** What to draw of the pinned setting, behind the items of now. */
  pale(items: readonly Item[], coarse = false): Item[] {
    const { pinned } = this;
    if (!pinned || pinned.crowded || pinned.of.scene === false) return [];
    const out = this.open(pinned.items(this.t, items, this.options(coarse)));
    // The camera has made room for it, and the interface says where it is shown
    if (pinned.crowded) queueMicrotask(() => pinned === this.kept && this.reframe(() => this.emit({}), 700));
    return out;
  }

  // ---------------------------------------------------------------- saved trials

  /** Saved trials visible right now. Empty while a question waits so nothing gives the answer away. */
  get trials(): readonly Trial[] {
    return this.asking ? EMPTY_TRIALS : this.snap.trials;
  }
  /** Records the current settings, moment and readouts as a trial. Only called on demand; at most 12 rows. */
  saveTrial(): Trial | null {
    if (this.asking || this.snap.trials.length >= MAX_TRIALS) return null;
    if (!Object.keys(this.block.doc.params ?? {}).length) return null;
    this.start();
    const trial = captureTrial(this.trialSeq++, this.block, this.sim, this.t);
    this.emit({ trials: [...this.snap.trials, trial] });
    return trial;
  }
  /** Brings the model back to a saved trial, at its settings and its moment. */
  applyTrial(id: number): boolean {
    if (this.asking) return false;
    const trial = this.snap.trials.find((x) => x.id === id);
    if (!trial) return false;
    if (this.snap.playing) this.pause();
    const dynamic = typeof this.block.doc.time?.duration === "string";
    this.set({ ...trial.params }, dynamic && trial.t > this.duration ? 0 : 400);
    if (this.duration) this.seek(trial.t);
    return true;
  }
  /** Removes one saved trial by id. */
  removeTrial(id: number): boolean {
    if (!this.snap.trials.some((x) => x.id === id)) return false;
    this.emit({ trials: this.snap.trials.filter((x) => x.id !== id) });
    return true;
  }
  /** Removes all saved trials. */
  clearTrials(): void {
    if (!this.snap.trials.length) return;
    this.emit({ trials: [] });
  }

  // ---------------------------------------------------------------- measuring tools

  /** Takes out the ruler or protractor, or stows it with null. Ignored when the scene has no scale. */
  setMeasure(tool: MeasureTool | null): void {
    if (tool && (!scaleOf(this.block.doc) || this.asking)) return;
    if (this.snap.measure === tool) return;
    this.emit({ measure: tool });
  }

  // ---------------------------------------------------------------- view

  look(mode: Mode, ms = 900): void {
    this.start();
    // A setting that made no difference from the front may well do so from the side
    this.roomy = null;
    this.seat = this.snap.params;
    this.leave();
    this.fly(poseOf(this.view, mode, this.frame(mode)), ms);
    this.flatten(mode, ms);
    if (mode !== this.snap.mode) this.recast();
    this.emit({ mode });
  }
  /** Looks straight from the front, the top or the side, or again as the author does. The camera travels there. */
  from(face: Face | null, ms = 900): void {
    this.start();
    const { mode } = this.snap;
    // A flat drawing has no sides
    const deep = mode === "2d" ? modesOf(this.block.doc).find((m) => m !== "2d") : mode;
    if (!deep) return;
    if (deep !== mode) this.look(deep, ms);
    if (!this.snap.face) this.mine = this.goal;
    this.slid = [0, 0, 0];
    this.roomy = null;
    this.seat = this.snap.params;
    this.turned(face, false);
    this.fly(this.aim(), ms);
    this.emit({});
  }
  /** What the small picture shows, or null while there is none. */
  get mini(): Shown | null {
    const { mini, miniOpen, mode, doc } = this.snap;
    return doc.view?.mini && mode !== "2d" && this.met && (miniOpen ?? !this.phone) ? mini : null;
  }
  showMini(on: boolean): void {
    this.near = null;
    this.emit({ miniOpen: on });
  }
  /** The large and the small picture change places. */
  trade(): void {
    const { mini, mine } = this;
    if (!mini) return;
    if (mini !== "own") return this.from(mini);
    this.slid = [0, 0, 0];
    this.turned(null, !!mine && this.byHand);
    this.fly(mine ? { ...this.aim(), yaw: mine.yaw, pitch: mine.pitch, fov: mine.fov } : this.aim(), 900);
    this.emit({});
  }
  /** The view before the reader looked from a side, and whether a hand had turned it */
  private mine: Pose | null = null;
  private byHand = false;
  /** The camera of the small picture, and where it goes */
  private near: Pose | null = null;
  private far: Pose | null = null;
  private turned(face: Face | null, turned: boolean): void {
    const was = this.snap;
    if (!was.face) this.byHand = was.turned;
    this.snap = { ...was, face, turned, mini: other(was.face ?? "own", face ?? "own", was.mini) };
  }
  /** Back to the camera of the document. */
  private leave(): void {
    this.slid = [0, 0, 0];
    if (this.snap.face || this.snap.turned) this.turned(null, false);
  }
  /** Where the camera stands for what is chosen, and what the picture has to hold. */
  private aim(now: Frame = this.frame()): Pose {
    const { face, mode } = this.snap;
    const pose = face ? facePose(this.view, face, now) : poseOf(this.view, mode, now);
    return { ...pose, center: pose.center.map((v, i) => v + this.slid[i]) as V3 };
  }
  /** The camera of the small picture. It has some room around the scene, for the mark. */
  miniCamera(aspect: number): Camera | null {
    const { mini } = this;
    if (!mini) return null;
    const { mode } = this.snap;
    const now = this.frame(mode, mini === "own" ? null : mini);
    const to = mini === "own" ? { ...poseOf(this.view, mode, now), ...(this.mine && { yaw: this.mine.yaw, pitch: this.mine.pitch }) } : facePose(this.view, mini, now);
    if (!this.near) this.near = this.far = to;
    else if (!samePose(to, this.far!)) {
      const from = this.near;
      const yaw = from.yaw + Math.PI - ((((from.yaw - to.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      this.far = to;
      this.tween("mini", 900, (s) => (this.near = s < 1 ? lerpPose(from, { ...to, yaw }, s) : to));
    }
    return this.shot({ ...this.near, width: this.near.width * 1.12 }, aspect);
  }
  private frame(mode: Mode = this.snap.mode, face: Face | null = this.snap.face): Frame {
    const best = this.fitting(mode, face);
    const { roomy } = this;
    return roomy && roomy.of === best && roomy.seat === this.seat ? roomy.frame : best;
  }
  /** The picture after a control moved, as long as nothing else changes: see `stepped` */
  private roomy: { of: Frame; seat: unknown; frame: Frame } | null = null;
  /** The frame in which a scene is as large as it can be. */
  private fitting(mode: Mode, face: Face | null): Frame {
    const k = this.block.scene.explodes ? this.snap.explode : 0;
    const { pinned } = this;
    // Both settings stay in the picture
    const beside = pinned && !pinned.crowded && pinned.of.scene !== false ? pinned.of.params : null;
    // So do those before and after a question, which the reader compares from memory
    const { beat } = this;
    const other = beat?.ask?.set && Object.keys(beat.ask.set).length ? { ...this.settingsAt(this.beats.indexOf(beat)), ...(this.asking ? {} : beat.ask.set) } : null;
    const of = (apart: boolean) => {
      const at = (p: Readonly<Record<string, number>>) => (face ? sidesOf(this.block, apart, p, this.phone)[face] : framesOf(this.block, apart, p, this.phone)[mode]);
      const own = beside ? around(at(this.seat), at(beside)) : at(this.seat);
      if (!other) return own;
      const both = around(own, at(other));
      // One scale is worth some size, but not a picture too small to read: then each has its own
      const [asked, after] = this.asking ? [own, at(other)] : [at(other), own];
      return both.width <= asked.width * 1.5 && both.width <= after.width * 1.3 ? both : own;
    };
    const whole = of(false);
    if (k <= 0) return whole;
    const apart = of(true);
    if (k >= 1) return apart;
    return {
      center: whole.center.map((c, i) => mix(c, apart.center[i], k)) as V3,
      width: mix(whole.width, apart.width, k),
      span: mix(whole.span, apart.span, k),
    };
  }
  private framing: Generator<void, unknown> | null = null;
  /** Works out bit by bit what `frame` will want for these settings, which then has it at once. */
  private *measure(params: Readonly<Record<string, number>>): Generator<void, void> {
    const { snap, mini } = this;
    // The small picture has a camera of its own
    const sides = [!!snap.face, ...(mini ? [mini !== "own"] : [])];
    for (const apart of this.block.scene.explodes && snap.explode > 0 ? [false, true] : [false])
      for (const side of new Set(sides)) yield* (side ? sideSteps : frameSteps)(this.block, apart, params, this.phone);
  }
  /** Tells how wide the picture is, in pixels of the page. A narrow one needs more room for its words. */
  fit(px: number): void {
    const phone = px > 0 && px < 480;
    const first = !this.met && px > 0;
    if (first) this.met = true;
    // Now it is known whether there is room for the small picture
    if (this.snap.doc.view?.mini && (first || phone !== this.phone)) queueMicrotask(() => this.emit({}));
    if (phone === this.phone) return;
    this.start();
    const was = this.frame();
    this.phone = phone;
    const { center, width, span, rise } = this.aim();
    this.tweens.delete("pose");
    this.pose = this.goal = { ...this.goal, center, span, rise, width: (width * this.goal.width) / was.width };
    this.touch();
  }
  get small(): boolean {
    return this.phone;
  }
  /** Turns the camera by hand, in radians. */
  orbit(dx: number, dy: number): void {
    if (this.snap.mode === "2d") return;
    this.tweens.delete("pose");
    this.pose = this.goal = orbit(this.pose, dx, dy);
    if (this.snap.face || !this.snap.turned) {
      this.turned(null, true);
      this.emit({});
    }
    this.touch();
  }
  /**
   * Slides the picture under a hand, in shares of its width and height, and comes closer by `k` at once.
   * The scene keeps at least its middle within one width of the picture, so it is never lost.
   */
  pan(dx: number, dy: number, k = 1): void {
    this.start();
    const cam = this.shot(this.pose, this.aspect, this.phone);
    const full = this.frame().width;
    const [x, y] = [-dx * cam.width, (dy * cam.width) / cam.aspect];
    const was = this.slid;
    const to = was.map((v, i) => v + cam.right[i] * x + cam.up[i] * y) as V3;
    const far = Math.hypot(...to);
    const keep = far > full ? full / far : 1;
    this.slid = to.map((v) => v * keep) as V3;
    this.tweens.delete("pose");
    this.pose = this.goal = { ...this.pose, center: this.pose.center.map((v, i) => v + this.slid[i] - was[i]) as V3, width: clamp(this.pose.width * k, full * 0.2, full * 2) };
    if (!this.snap.turned) {
      this.turned(this.snap.face, true);
      this.emit({});
    }
    this.touch();
  }
  zoom(k: number): void {
    this.start();
    const full = this.frame().width;
    const w = clamp(this.goal.width * k, full * 0.2, full * 2);
    this.fly({ ...this.goal, width: w }, 160);
  }
  private fly(to: Pose, ms: number): void {
    const from = this.pose;
    // The short way round
    const yaw = to.yaw + Math.round((from.yaw - to.yaw) / (Math.PI * 2)) * Math.PI * 2;
    this.goal = { ...to, yaw };
    this.tween("pose", ms, (s) => (this.pose = lerpPose(from, this.goal, s)));
  }
  private flatten(mode: Mode, ms: number): void {
    const [from, to] = [this.plan, +(mode === "2d")];
    if (this.block.scene.twofold && from !== to) this.tween("plan", ms, (s) => (this.plan = mix(from, to, s)));
    else {
      this.tweens.delete("plan");
      this.plan = to;
    }
  }
  explode(k: number, ms = 900): void {
    const from = this.boom;
    const to = clamp(k, 0, 1);
    this.tween("explode", ms, (s) => (this.boom = mix(from, to, s)));
    this.reframe(() => this.emit({ explode: to }), ms, true);
  }
  /** Whether the picture can stay as it was. On the wide stage of a story the height decides, and a low scene gets lost there sooner. */
  private stays(was: Frame, now: Frame, keep = KEEP): boolean {
    if (!holds(was, now, keep)) return false;
    if (this.phone || was.width === now.width) return true;
    if (this.stage?.of !== this.block) this.stage = { of: this.block, aspect: this.storyAspect };
    const { aspect } = this.stage;
    const wide = (f: Frame) => f.width * Math.max((aspect / aspectOf(this.block.doc, false)) * Math.min(1, (f.rise ?? 1) + 0.04), Math.min(1, f.span + 0.06));
    return wide(now) > wide(was) * keep;
  }
  private stage?: { of: Block; aspect: number };
  /** Steps back or closer when a change needs another picture, but keeps the direction the reader chose. */
  private reframe(change: () => void, ms: number, exact = false, steps = false): void {
    this.start();
    const was = this.frame();
    const { seat } = this;
    change();
    let now = this.frame();
    if (steps && !this.view.width && !this.view.center) {
      const here = this.seat;
      this.roomy = null;
      const best = this.frame();
      this.seat = this.home;
      const first = this.frame();
      if (this.stays(first, best, KEEP_MOVED)) now = first;
      else {
        this.seat = here;
        this.roomy = { of: best, seat: here, frame: stepped(first, best, aspectOf(this.block.doc, this.phone)) };
        now = this.roomy.frame;
      }
      if (now.width === was.width && now.center.every((v, i) => v === was.center[i])) return;
      // A picture that is hardly wider than it has to be stays, so that it does not go back and forth under a slider
      if (now.width < was.width && was.width <= now.width * HARDLY && holds(was, best, 0)) {
        this.roomy = { of: this.fitting(this.snap.mode, this.snap.face), seat: this.seat, frame: was };
        return;
      }
    } else if (now === was) return;
    else if (!exact && this.stays(was, now)) return void (this.seat = seat);
    const { center, width, span, rise } = this.aim(now);
    this.fly({ ...this.goal, center, span, rise, width: (width * this.goal.width) / was.width }, ms);
  }
  focus(ids: readonly string[]): void {
    this.emit({ focus: ids.filter((i) => this.block.flat.nodes[i]) });
  }
  select(id: string | null): void {
    // What is inside an own part belongs to that part
    if (id !== null && !this.block.doc.nodes[id]) id = ownerOf(id);
    if (id !== null && !this.block.doc.nodes[id]) return;
    if (id === null && this.keptLink?.kind === "node") {
      this.keptLink = null;
      this.notifyLink();
    }
    if (id !== this.snap.selected) this.emit({ selected: id });
  }
  /** Tells when what is linked changes, without re-rendering Snap subscribers. */
  onLink(f: () => void): () => void {
    this.linkListeners.add(f);
    return () => void this.linkListeners.delete(f);
  }
  private notifyLink(): void {
    this.linkListeners.forEach((f) => f());
    this.touch();
  }
  /** Active resolved link across scene, plots and equations (pointing, then a tap that holds, then the beat). */
  get linked(): LinkSet | null {
    const t = this.hovered ?? this.keptLink ?? this.beatLook;
    return this.block.links.resolve(t);
  }
  /** What a tap or a click holds, if any. */
  get heldLink(): LinkTarget | null {
    return this.keptLink;
  }
  /** True when either explicit focus or an active linked scene part dims the rest of the scene. */
  get focused(): boolean {
    return this.snap.focus.length > 0 || (this.linked?.nodes.size ?? 0) > 0;
  }
  /** Transient pointer or keyboard focus highlight. Does not trigger React Snap re-renders. */
  hover(target: LinkTarget | null): void {
    const next = target && this.block.links.resolve(target) ? target : null;
    if (sameTarget(this.hovered, next)) return;
    this.hovered = next;
    this.notifyLink();
  }
  /** Holds a highlight (for taps on touch screens or clicks on desktop). */
  holdLink(target: LinkTarget | null): void {
    const next = target && this.block.links.resolve(target) ? target : null;
    if (sameTarget(this.keptLink, next)) return;
    this.keptLink = next;
    if (next && next.kind !== "node" && this.snap.selected !== null) this.emit({ selected: null });
    this.notifyLink();
  }
  /** Lets go of what is pointed at and held (and beat look when `all` is true). */
  clearLink(all = false): void {
    const changed = this.hovered !== null || this.keptLink !== null || (all && this.beatLook !== null);
    this.hovered = null;
    this.keptLink = null;
    if (all) this.beatLook = null;
    if (changed) this.notifyLink();
  }

  // ---------------------------------------------------------------- story

  get beats(): readonly Beat<number>[] {
    return this.block.doc.story ?? [];
  }
  private get beat(): Beat<number> | undefined {
    return this.snap.beat === null ? undefined : this.beats.find((b) => b.id === this.snap.beat);
  }
  /** The moment that the question of this beat asks about. */
  private get point(): number {
    return this.beat?.at ?? 0;
  }
  /** The question of this beat while it waits for an answer. */
  get asking(): BeatAsk<number> | null {
    const { beat } = this;
    return (beat && !Object.hasOwn(this.snap.answers, beat.id) && beat.ask) || null;
  }
  /** A question of the story still waits or lies ahead. What comes after it is not for the charts to tell. */
  get ahead(): boolean {
    const at = this.beats.findIndex((b) => b.id === this.snap.beat);
    return at >= 0 && this.beats.some((b, i) => i >= at && !!b.ask && !Object.hasOwn(this.snap.answers, b.id));
  }
  /** Takes the choice of the reader and runs the beat from the question on. They may choose again. */
  answer(choice: Answer): boolean {
    const { beat } = this;
    if (!beat?.ask) return false;
    const own = askedOf(this);
    if (typeof choice === "object") {
      const fits = own && fitting(own.guess, choice, own.span);
      if (!fits) return false;
      choice = fits;
    } else if (choice !== "skipped" && !beat.ask.options?.[choice]) return false;
    this.emit({ answers: { ...this.snap.answers, [beat.id]: choice } });
    this.goto(beat.id, this.snap.touring);
    return true;
  }
  /** Shows a drawing or a mark that the reader is still at work on. */
  draw(draft: Guess | null): void {
    const own = askedOf(this);
    if (own?.waits && (!draft || isDrawn(draft) === (own.guess.kind === "sketch"))) this.emit({ draft });
  }
  /** A run of the model, such as that of grains, is still being solved. Values of moments that it has not reached are not numbers yet. */
  get counting(): boolean {
    return this.sim.known < Infinity;
  }
  /** Whether a sentence of this beat speaks of something that is still to come. */
  tooSoon(sentence: readonly Part[]): boolean {
    return !this.asking && tooSoon(this.block, this.beat, sentence, this.env, this.duration, (t) => this.sim.fill(copyEnv(this.env), t));
  }
  /** Nothing can move, because the run is not solved up to this moment. */
  get stuck(): boolean {
    const { known } = this.sim;
    return known < Math.max(0, this.t) || (this.snap.playing && known <= this.t);
  }
  /** The drawing has reached its end, or the mark has been moved: it can be handed in. */
  get ready(): boolean {
    const own = askedOf(this);
    return !!own?.waits && !!this.snap.draft && whole(this.snap.draft, own.span);
  }
  /** Asks the question of this beat again, with the drawing or the mark of before to change. */
  again(): void {
    const own = askedOf(this);
    if (!own || own.waits) return;
    const { [this.snap.beat!]: _, ...answers } = this.snap.answers;
    this.emit({ answers });
    this.goto(this.snap.beat);
    this.draw(own.shown);
  }
  /** Goes to a beat. What it shows does not depend on how the reader got there. */
  goto(id: string | null, tour = false): void {
    const at = this.beats.findIndex((b) => b.id === id);
    this.recast();
    if (at < 0) {
      this.clearLink(true);
      this.emit({ beat: null, changes: undefined, answers: {}, draft: null, touring: false, focus: [] });
      // What the reader has pinned stays, as the settings do
      if (this.snap.pin?.by !== "reader") this.repin(this.given());
      return;
    }
    this.start();
    const { doc } = this.block;
    const beat = this.beats[at];
    this.known.clear();
    let view: View & Beat["view"] = { ...doc.view };
    const values = this.settingsAt(at);
    for (const b of this.beats.slice(0, at + 1)) {
      // A closer look belongs to its own beat; a direction or a mode stays
      const { at: _, zoom: __, center: ___, width: ____, ...rest } = view;
      view = { ...rest, center: doc.view?.center, width: doc.view?.width, ...b.view };
    }
    // A question comes first: the scene is set up, and the rest waits for the choice
    const waits = !!beat.ask && !Object.hasOwn(this.snap.answers, beat.id);
    if (waits) {
      Object.assign(values, beat.ask!.set);
      // The setting of the question waits as well where a name in the scene would say the answer with it
      const was = this.settingsAt(at - 1);
      const changed = Object.keys(values).filter((n) => values[n] !== was[n] && !doc.params?.[n]?.hidden);
      if (spoils(doc, at, this.block.scene, this.block.program, changed)) for (const n of changed) values[n] = was[n];
    }
    this.view = view;
    const ms = this.snap.beat === null && at === 0 ? 500 : 800;
    // The pin of a beat is its own, whatever was pinned before. The camera flies further down
    const before = this.snap.params;
    // The answer to a question comes to the same beat again: what has changed since the beat before is still worth a line
    const since = this.snap.beat === beat.id ? new Map(this.snap.changes?.map((c) => [c.name, c.from])) : undefined;
    const was = this.snap.beat !== null && !this.snap.face ? this.snap.mode : null;
    this.snap = { ...this.snap, beat: beat.id, changes: undefined };
    this.hold(this.given());
    const { seat } = this;
    this.set(values, ms);
    this.roomy = null;
    this.seat = this.snap.params;
    // Without motion the end of the run answers the question
    const still = this.calm && !!beat.ask && !waits;
    const from = still ? (beat.until ?? beat.at) : beat.at;
    if (from !== undefined || beat.ask) this.jump(from ?? 0);
    this.explode(waits ? 0 : (beat.explode ?? 0), ms + 200);
    const mode = view.mode ?? defaultMode(doc);
    this.leave();
    // The picture of the beat before stays where it holds this one too, so that a part that grows is seen to grow
    if (was === mode && !view.zoom && !view.at) {
      const best = this.frame(mode);
      this.seat = seat;
      const old = this.frame(mode);
      if (!alike(old, best) || !this.stays(old, best)) this.seat = this.snap.params;
    }
    this.home = this.seat;
    const pose = poseOf(view, mode, this.frame(mode));
    if (view.zoom) pose.width = this.frame(mode).width / view.zoom;
    pose.center = (view.at && this.placeOf(view.at)) || pose.center;
    this.fly(pose, ms + 200);
    this.flatten(mode, ms + 200);
    this.stop = isStill(beat) ? null : (beat.until ?? null);
    this.spent = 0;
    const moves = !!this.duration && !waits && !still && !isStill(beat) && (beat.play ?? (!!beat.ask || beat.until !== undefined || this.snap.playing || tour));
    this.hovered = null;
    this.keptLink = null;
    this.beatLook = !waits && beat.look ? this.block.links.resolveLook(beat.look) : null;
    this.linkListeners.forEach((f) => f());
    const changes = Object.entries(this.snap.params)
      .map(([name, to]) => ({ name, from: before[name] !== to ? before[name] : (since?.get(name) ?? to), to }))
      .filter(({ name, from, to }) => from !== to && !doc.params?.[name]?.hidden).slice(0, 3);
    const focus = new Set(beat.focus);
    const line = this.block.say[at];
    const words = waits ? line.ask?.question : line.words;
    if (focus.size && words) {
      for (const p of inLocale(words, this.locale)) {
        if (p.t === "ref" && this.block.flat.nodes[p.to]) focus.add(p.to);
      }
      for (const id of this.namedIn(words)) focus.add(id);
    }
    this.emit({ beat: beat.id, changes, draft: null, touring: tour, mode, focus: [...focus], selected: null, playing: moves && !(this.calm && !tour) });
  }
  /** Parts that a sentence names without a link: by the words of their label, or by a value that they write as well. */
  private namedIn(words: Words): string[] {
    const ps = inLocale(words, this.locale);
    const values = new Set(written(ps).map((v) => v.src));
    const said = ` ${plain(ps, this.env, this.locale).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
    return Object.entries(this.block.flat.nodes).flatMap(([id, n]) => {
      const own = (n.type === "label" ? n.text : n.label) as Text | undefined;
      if (own === undefined || id.includes("/")) return [];
      const text = rawPick(own, this.locale);
      // Its words, without the numbers that change
      const name = text.replace(/\$[^$]*\$|\{[^{}]*\}/g, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const writes = n.type === "label" && [...text.matchAll(/\{([^{}:|]+)/g)].some((m) => values.has(m[1].trim()));
      return writes || (name.length > 2 && said.includes(` ${name} `)) ? [id] : [];
    });
  }
  /** Plays the whole story, from this beat or from the start. */
  tour(): void {
    const b = this.beats;
    if (!b.length) return this.play();
    const at = b.findIndex((x) => x.id === this.snap.beat);
    const from = at < 0 || at === b.length - 1 ? 0 : at;
    // From the start the questions are new again
    if (!from) this.emit({ answers: {} });
    this.goto(b[from].id, true);
  }
  next(by = 1): void {
    const at = this.beats.findIndex((x) => x.id === this.snap.beat);
    const to = this.beats[at < 0 ? (by > 0 ? 0 : this.beats.length - 1) : at + by];
    if (to) this.goto(to.id);
  }
  /** How long a beat needs to be read, in seconds. */
  private reading(b: Beat): number {
    const said = this.block.say.find((s) => s.beat === b);
    const reply = replyOf(this);
    const all = [said?.words ?? {}, ...(reply ? [reply.words] : [])];
    const words = all.reduce((n, w) => n + plain(inLocale(w, this.locale), this.env, this.locale).split(/\s+/).length, 0);
    return Math.max(b.hold ?? 0, 1.2 + words / 3.1);
  }

  // ---------------------------------------------------------------- edits

  /** Check units, composition and changed physics before applying. Reject new errors and stale edits. */
  async patchChecked(p: Patch): Promise<Edit> {
    const { block } = this;
    const doc = structuredClone(applyPatch(block.source, p));
    const { checkEdit } = await import("./check.ts");
    const next = compileBlock(doc);
    if (!compiled(next)) return { ok: false, issues: next.issues };
    const issues = await checkEdit(block, next);
    if (this.block !== block) return { ok: false, issues: [{ level: "error", path: "", message: "The document changed during the check. Read it again and retry the edit" }] };
    if (issues.some((i) => i.level === "error")) return { ok: false, issues };
    this.install(next);
    return { ok: true, issues };
  }

  /** Compile only. Use patchChecked to test units and laws as well. */
  patch(p: Patch): Edit {
    return this.replace(applyPatch(this.block.source, p));
  }
  /** Replace after compilation only, without testing units or laws. */
  replace(doc: StemDoc): Edit {
    const b = compileBlock(doc);
    if (!compiled(b)) return { ok: false, issues: b.issues };
    this.install(b);
    return { ok: true, issues: b.issues };
  }
  private install(b: Block) {
    const was = this.block.source;
    this.history.push(was);
    if (this.history.length > 50) this.history.shift();
    this.swap(b.source, was, b);
  }
  undo(): boolean {
    const doc = this.history.pop();
    if (!doc) return false;
    this.swap(doc, this.block.source);
    return true;
  }
  private swap(doc: StemDoc, was: StemDoc, block?: Block) {
    // The model it belongs to is not touched again, so its values can be read as they are
    const items = left(this.items(), this.sim.e);
    const full = this.frame().width;
    // A setting the reader chose stays, unless the edit gives it a new default
    const keep = Object.fromEntries(Object.entries(this.snap.params).filter(([n]) => was.params?.[n]?.value === doc.params?.[n]?.value));
    const live = this.sim.live && new Map(this.block.program.states.map((s, i) => [s.name, this.sim.live![i]]));
    // The camera and the parts that are on their way still have to arrive
    for (const k of this.tweens.keys()) if (k !== "pose" && k !== "explode" && k !== "plan") this.tweens.delete(k);
    this.load(doc, keep, block);
    this.t = Math.min(this.t, this.duration);
    this.sim.at(this.t);
    if (live) {
      this.sim.advance(0);
      this.block.program.states.forEach((s, i) => {
        if (s.live && live.has(s.name)) this.sim.live![i] = live.get(s.name)!;
      });
      if (this.kept) this.kept.sim.live = this.sim.live!.slice();
    }
    this.old = { items, s: 0 };
    // Another block altogether has nothing to carry over, so it does not take as long
    const other = doc.id !== was.id;
    this.tween("morph", other ? 380 : 650, (s) => (this.old = s < 1 ? { items, s } : null));
    const has = (id: string | null) => (id !== null && doc.nodes[id] ? id : null);
    const beat = this.beats.some((b) => b.id === this.snap.beat) ? this.snap.beat : null;
    const moved = Math.abs(this.frame().width / full - 1) > 0.06;
    if (moved || JSON.stringify(was.view) !== JSON.stringify(doc.view)) this.look(defaultMode(was) === defaultMode(doc) ? this.snap.mode : defaultMode(doc), other ? 500 : 900);
    this.emit({ version: this.snap.version + 1, canUndo: this.history.length > 0, selected: has(this.snap.selected), beat, focus: this.snap.focus.filter((f) => this.block.flat.nodes[f]), playing: this.snap.playing && this.duration > 0 });
    // The edit put a question before the beat that is open
    if (this.asking && this.t > this.point) this.goto(beat);
  }

  // ---------------------------------------------------------------- moments

  /** This moment, as a link an answer or an article can point at. */
  cite(): string {
    const { params, mode, selected, beat } = this.snap;
    const q = new URLSearchParams();
    if (this.duration) q.set("t", String(+this.t.toFixed(3)));
    for (const [n, p] of Object.entries(this.block.doc.params ?? {})) if (params[n] !== p.value) q.set(n, String(+params[n].toPrecision(6)));
    if (mode !== defaultMode(this.block.doc)) q.set("view", mode);
    if (this.snap.face) q.set("from", this.snap.face);
    if (selected) q.set("sel", selected);
    if (beat) q.set("beat", beat);
    const { pin } = this.snap;
    if (pin?.by === "reader") q.set("pin", Object.entries(this.block.doc.params ?? {}).filter(([n, p]) => pin.params[n] !== p.value).map(([n]) => `${n}:${+pin.params[n].toPrecision(6)}`).join() || "start");
    const s = q.toString();
    return `stem:${this.id}${s ? `?${s}` : ""}`;
  }
  /** Goes to a cited moment. */
  go(cite: string | Cite): boolean {
    const c = typeof cite === "string" ? parseCite(cite) : cite;
    if (!c || c.id !== this.id) return false;
    if (c.beat) this.goto(c.beat);
    // A link to a later moment of a beat has gone past its question
    if (c.t !== undefined && this.asking && c.t > this.point + 1e-3) this.answer("skipped");
    if (Object.keys(c.params).length) this.set({ ...(c.beat ? {} : Object.fromEntries(Object.entries(this.block.doc.params ?? {}).map(([n, p]) => [n, p.value]))), ...c.params }, 500);
    if (c.mode) this.look(c.mode);
    if (c.from) this.from(c.from);
    if (c.t !== undefined) {
      this.pause();
      this.seek(c.t);
    }
    if (c.sel !== undefined) this.select(c.sel);
    if (c.pin) this.pin({ ...Object.fromEntries(Object.entries(this.block.doc.params ?? {}).map(([n, p]) => [n, p.value])), ...c.pin });
    return true;
  }

  // ---------------------------------------------------------------- frames

  private tween(key: string, ms: number, step: (s: number) => void) {
    // Nothing on screen, or no motion wanted: arrive at once
    if (ms <= 0 || this.calm || !this.shown) {
      this.tweens.delete(key);
      step(1);
    } else this.tweens.set(key, { key, from: 0, ms, step });
    this.touch();
  }
  /** Moves on by dt seconds. Returns false when there is nothing left to move. */
  step(dt: number): boolean {
    if (!this.shown && !this.frames.size && !this.reads.size) return false;
    let busy = false;
    let works = false;
    const seen = this.shown > 0;
    let came = false;
    for (const w of [...this.tweens.values()]) {
      w.from = Math.min(1, w.from + (dt * 1000) / w.ms);
      w.step(ease(w.from));
      if (w.from >= 1) {
        this.tweens.delete(w.key);
        came ||= w.key.startsWith("p:");
      }
      busy = true;
    }
    // Charts and the time bar may have been drawn while the settings were on their way. Now they are there
    if (came) this.emit({ params: { ...this.snap.params } });
    const pending = this.later.size > 0 || !!this.coming;
    if (pending) {
      works = true;
      if (this.catchUp()) {
        busy = true;
        this.emit({ params: { ...this.snap.params } });
      }
    }
    const { playing, touring, speed } = this.snap;
    const { time } = this.block.doc;
    this.within();
    // A page with few frames gets more done in each, and blocks that run together share the time
    const pin = this.pinned;
    // While all waits for a run, that gets most of the time. A tap is still answered between two slices
    const { known } = this.sim;
    const short = !this.held && (known < 0 || (playing && known <= this.t));
    if (seen && this.sim.ahead(Math.max(2, Math.min(40, Math.max(short ? LONG : SLICE, dt * 400)) / Math.max(1, awake.size)))) works = true;
    else if (seen && pin?.sim.ahead(SLICE / 2)) works = true;
    // The runs of an ensemble come one after the other. The charts take them when all are there
    const many = seen ? this.ensemble : null;
    if (many && !many.whole) {
      const from = now();
      while (many.next() && now() - from < SLICE / 2);
      if (many.whole) this.emit({});
      works = true;
    }
    // Before the first moment is known no picture can differ from the last one
    const blind = works && this.sim.known < 0;
    if (playing && time && seen && !blind) {
      const ms = momentsOf(this.sim);
      const warp = this.calm ? 1 : slowAt(ms, this.t, this.slowed).factor;
      const d = dt * (time.rate ?? 1) * speed * warp;
      this.sim.at(this.t);
      this.sim.advance(d);
      if (pin) {
        pin.at(this.t);
        pin.sim.advance(d);
      }
      // It plays as fast as a slow run is solved
      this.t = Math.min(this.t + d, Math.max(this.t, this.sim.known));
      const end = Math.min(this.stop ?? Infinity, this.duration);
      if (this.t >= end) {
        if (this.stop === null && time.loop !== false && !touring) {
          this.t %= this.duration;
          if (!this.calm) slowAt(ms, this.t, this.slowed);
        } else {
          this.t = end;
          this.stop = null;
          [this.slowed.factor, this.slowed.moment] = [1, null];
          this.emit({ playing: false });
        }
      } else if (!this.calm) slowAt(ms, this.t, this.slowed);
      if (this.calm) [this.slowed.factor, this.slowed.moment] = [1, null];
      busy = true;
    }
    if (touring && seen && !this.asking) {
      this.spent += dt;
      const at = this.beats.findIndex((b) => b.id === this.snap.beat);
      const b = this.beats[at];
      if (b && this.spent > this.reading(b) && (!this.snap.playing || this.stop === null)) {
        if (at + 1 < this.beats.length) this.goto(this.beats[at + 1].id, true);
        else this.emit({ touring: false });
      }
      busy = true;
    }
    if (this.settle(dt)) busy = true;
    // While a setting moves the picture is a little rougher. It is drawn in full once it rests.
    // A hand that rests on the slider moves nothing, so nothing is drawn until then
    const waits = this.hasty && (this.held || this.later.size > 0 || !!this.coming || now() - this.moved < REST);
    if (!waits && this.hasty) {
      this.hasty = false;
      busy = true;
      this.framing = this.measure(this.snap.params);
    }
    // Whether the camera has to step back is found out between the pictures. A hand that moves on makes it start again
    if (this.framing && this.hasty) this.framing = null;
    else if (this.framing) {
      const end = now() + SLICE;
      let more = true;
      while (more && now() < end) more = !this.framing.next().done;
      if (!more) {
        this.framing = null;
        this.reframe(() => (this.seat = this.snap.params), 700, false, true);
      }
    }
    const frames = !!this.framing;
    this.solving = works && !busy && !waits && !this.dirty;
    busy ||= works && !blind;
    if (busy || this.dirty) {
      this.dirty = false;
      this.sim.at(this.t);
      const at = now();
      const fresh = !this.snap.playing || this.readDirty || this.readLocale !== this.locale || at - this.readAt >= READ_MS || (at - this.readAt >= QUICK_MS && this.ranOff());
      if (fresh) {
        this.readDirty = false;
        this.readLocale = this.locale;
        this.readAt = at;
        this.readCount++;
        for (let i = 0; i < this.live.length; i++) this.readings[i] = this.sim.e[this.live[i]];
      }
      this.frames.forEach((f) => f(this.t));
      if (fresh) this.reads.forEach((f) => f(this.t));
    }
    const names = seen && this.lookAhead(dt);
    // The camera may have been sent on its way in this very step
    return busy || names || works || waits || frames || this.tweens.size > 0;
  }
  /** Slots of the values that move with time, what each was when the numbers were last written, and its largest size so far */
  private live: readonly number[] = [];
  private readings = new Float64Array(0);
  private sizes = new Float64Array(0);
  private liveOf: unknown;
  private ranOff(): boolean {
    const { program } = this.block;
    const { e } = this.sim;
    if (this.liveOf !== program) {
      this.liveOf = program;
      this.live = [...program.states.map((s) => s.slot), ...program.vars.filter((v) => v.moves).map((v) => v.slot)].filter((k) => k !== program.t);
      this.readings = Float64Array.from(this.live, (k) => e[k]);
      this.sizes = new Float64Array(this.live.length);
    }
    let off = false;
    for (let i = 0; i < this.live.length; i++) {
      const v = e[this.live[i]];
      const size = Math.abs(v);
      if (size > this.sizes[i] && size < Infinity) this.sizes[i] = size;
      if (Math.abs(v - this.readings[i]) > QUICK * this.sizes[i]) off = true;
    }
    return off;
  }
  private settle(dt: number): boolean {
    const active = this.linked;
    const isReader = this.hovered !== null || this.keptLink !== null;
    const on = new Set(linkFocus(active, isReader, this.snap.focus));
    let busy = false;
    for (const n of this.block.scene.nodes) {
      const to = !on.size || n.chain.some((c) => on.has(c.id)) ? 1 : UNFOCUSED;
      const v = this.fades.get(n.id) ?? 1;
      if (v === to) continue;
      const k = this.calm ? 1 : 1 - Math.exp(-dt * 9);
      const w = Math.abs(to - v) < 0.01 ? to : v + (to - v) * k;
      this.fades.set(n.id, w);
      busy = true;
    }
    return busy;
  }
  fade = (node: string): number => this.fades.get(node) ?? 1;
  mark = (node: string): boolean => node === this.snap.selected || (this.snap.selected !== null && node.startsWith(`${this.snap.selected}/`));

  /** What to draw now. */
  items(coarse = false): Item[] {
    this.start();
    const items = this.runner.items(this.options(coarse));
    return this.open(this.old ? blend(this.old.items, items, this.old.s) : items);
  }
  /** Without what would answer the question. */
  private open(items: Item[]): Item[] {
    return this.withholds.length ? items.filter((i) => !this.withheld(i.node)) : items;
  }
  /** Nodes that would answer a question that waits or still lies ahead. Before its beat only those that no beat has named. */
  private get withholds(): readonly string[] {
    const at = this.beats.findIndex((b) => b.id === this.snap.beat);
    if (at < 0) return [];
    return this.block.say.slice(at).flatMap(({ beat, hide }, k) => (!beat.ask || Object.hasOwn(this.snap.answers, beat.id) ? [] : k ? hide.before : hide.asked));
  }
  /** Whether a node, or the group that it is in, would answer a question. */
  withheld(id: string): boolean {
    const hide = this.withholds;
    return hide.length > 0 && (hide.includes(id) || !!this.block.scene.byId.get(id)?.chain.some((c) => hide.includes(c.id)));
  }
  private options(coarse: boolean): SceneOptions {
    return { theme: this.theme, explode: this.boom, flat: this.plan, coarse, draft: this.hasty, locale: this.locale, small: this.phone, asking: !!this.asking, width: this.frame().width, sharp: this.sharp };
  }
  // ---------------------------------------------------------------- places of names

  /** Draws moments that lie ahead, with a model and nodes of its own */
  private oracle: { of: Block; sim: Sim; runner: SceneRunner } | null = null;
  /** The places of names, the setting that they are for, and how far the names have come to them */
  private stood: { key: string; now: Places; was?: Places; part: number } | null = null;
  private choosing: { key: string; steps: Generator<void, Places> } | null = null;
  /** The picture that wants places, and since when it is the same */
  private wanted: { key: string; room: NameRoom; aspect: number; wide: boolean; since: number } | null = null;
  /** Moments of the run at which names are looked at: some over all of it, and those at which a reader stops. */
  private glimpses(): { t: number; weight: number }[] {
    const T = this.duration;
    if (!T) return [{ t: this.t, weight: 1 }];
    const rests = new Set(this.beats.flatMap((b) => [b.at, b.until]).filter((t): t is number => t !== undefined && t >= 0 && t <= T));
    return [...Array.from({ length: GLIMPSES }, (_, k) => ({ t: (T * k) / (GLIMPSES - 1), weight: 1 })), ...[...rests].slice(0, 8).map((t) => ({ t, weight: 2 }))].sort((a, b) => a.t - b.t);
  }
  private *choose(room: NameRoom, aspect: number, wide: boolean, was?: Places): Generator<void, Places> {
    if (this.oracle?.of !== this.block) {
      // First the nodes: they ask for room in the values of the model
      const scene = twinOf(this.block);
      const sim = new Sim(this.block.program, typeof requestAnimationFrame === "undefined" ? 0 : 1);
      showIn(sim.e, this.shownIn);
      this.oracle = { of: this.block, sim, runner: new SceneRunner(scene, sim) };
    }
    const { runner, sim } = this.oracle;
    for (const [n, v] of Object.entries(this.snap.params)) sim.set(n, v);
    const moments: { crowd: Crowd; weight: number }[] = [];
    const now = this.t;
    const o = { ...this.options(true), explode: this.snap.explode, flat: +(this.snap.mode === "2d"), draft: false, asking: false };
    for (const { t, weight } of this.glimpses()) {
      // Whoever looks in between finds the moment that is shown
      try {
        this.t = t;
        sim.at(t);
        const items = runner.items(o);
        const cam = this.shot(this.goal, aspect, this.phone, wide);
        const pale = this.comparison(items, cam, true);
        arrange(cam.offset ? [...items, ...pale] : items, cam, { env: sim.e, w: room.w, h: room.h, letter: room.letter, locale: this.locale, handles: room.handles, survey: (crowd) => moments.push({ crowd, weight }) });
      } finally {
        this.t = now;
      }
      yield;
    }
    return yield* choosePlaces(moments, was);
  }
  /**
   * Where the names of this picture stand. They are chosen for the whole run, and again when a setting, the camera or the
   * size has come to rest. Until then they stay where they are beside their parts. With `once` they are chosen at once.
   */
  places(room: NameRoom, once = false, aspect = room.w / room.h, wide = false): { now: Places; was?: Places; part: number } | undefined {
    // Grains and long runs are not known ahead
    if (this.sim.live || this.sim.known < this.duration) return undefined;
    const g = this.goal;
    const pin = this.pinned;
    const key = [this.snap.version, Object.values(this.snap.params).join(), this.snap.mode, this.snap.explode, this.locale, this.phone, Math.round(room.w), Math.round(room.h), room.letter.toFixed(1), ...g.center.map((v) => (v / g.width).toFixed(2)), g.width.toPrecision(3), g.yaw.toFixed(2), g.pitch.toFixed(2), wide, pin ? `${pin.of.by}${Object.values(pin.of.params).join()}` : "", this.duration ? "" : this.t].join("|");
    if (this.stood?.key === key) return this.stood;
    const at = now();
    if (this.wanted?.key !== key) this.wanted = { key, room, aspect, wide, since: at };
    if (once) {
      this.settleNames(key, finish(this.choose(room, aspect, wide, this.stood?.now)), true);
      return this.stood!;
    }
    wake(this);
    return this.stood ?? undefined;
  }
  /** The first places are still being chosen. Names come when they are there, and need not move then */
  get nameless(): boolean {
    return !this.stood && !!this.wanted && now() - this.wanted.since < PATIENT;
  }
  private settleNames(key: string, places: Places, once = false): void {
    const old = this.stood;
    this.choosing = null;
    once ||= !old;
    this.stood = { key, now: places, was: once ? undefined : old?.now, part: once ? 1 : 0 };
    const { stood } = this;
    if (once) this.touch();
    else this.tween("names", 320, (s) => (stood.part = s));
  }
  /** Chooses places between two pictures. Returns whether there is more to do. */
  private lookAhead(dt = 0): boolean {
    const { wanted } = this;
    if (!wanted || this.stood?.key === wanted.key) return false;
    // A hand that turns the scene or moves a setting goes on
    if (this.hasty || this.held || [...this.tweens.keys()].some((k) => k.startsWith("p:")) || (this.stood && now() - wanted.since < CALM)) return true;
    if (this.choosing?.key !== wanted.key) this.choosing = { key: wanted.key, steps: this.choose(wanted.room, wanted.aspect, wanted.wide, this.stood?.now) };
    // The first places are wanted soon, and a page with few frames gets more done in each
    const end = now() + Math.max(this.stood ? SLICE : LONG / 2, Math.min(40, dt * 400));
    let q = this.choosing.steps.next();
    while (!q.done && now() < end) q = this.choosing.steps.next();
    if (!q.done) return true;
    this.settleNames(wanted.key, q.value);
    return false;
  }
  private readonly sides: Memory = new Map();
  /** Lets the names of arrows keep off lines and other words, in a picture of w by h pixels. */
  arrange(items: readonly Item[], cam: Camera, w: number, h: number): void {
    const letter = this.phone ? 7.4 : 8.4;
    arrange(items, cam, { env: this.env, w, h, letter, locale: this.locale, memory: this.sides, places: this.places({ w, h, letter }, true, cam.aspect), fade: this.focused ? this.fade : undefined });
  }
  /** A single seat for the story. A close look or a tall trajectory in one beat
   * should not decide the shape for all the others. Each frame covers its whole run. */
  get storyAspect(): number {
    const { doc } = this.block;
    const aspect = aspectOf(doc, false);
    if (doc.view?.width || !this.beats.length) return aspect;
    let mode = defaultMode(doc);
    const shapes = this.beats.map((beat, i) => {
      mode = beat.view?.mode ?? mode;
      const frame = framesOf(this.block, !!beat.explode, this.settingsAt(i))[mode];
      return aspect * Math.min(1, frame.span + 0.06) / Math.min(1, (frame.rise ?? 1) + 0.04);
    });
    shapes.sort((a, b) => a - b);
    return shapes[Math.floor(shapes.length / 2)];
  }
  /** The shape of the picture the author had in mind. */
  get aspect(): number {
    return pageAspect(this.block.doc, this.phone);
  }
  /** Shows all that the author framed, whatever the shape of the picture. In a tall one the empty sides go. */
  camera(aspect = this.aspect, wideStory = false): Camera {
    if (!this.reach) this.reach = Math.max(boundsOf(this.items()).r * 3, this.frame().width * 1.5);
    this.wideStory = wideStory;
    return this.shot(this.pose, aspect, this.phone, wideStory);
  }
  /** On a phone a band below the scene belongs to the zoom lenses (`page`), so the camera looks a little lower. */
  private shot(p: Pose, aspect: number, page = false, wideStory = false): Camera {
    const band = page ? bandOf(this.block.doc) : 0;
    const shape = band ? 1 / Math.max(0.2, 1 / aspect - band) : aspect;
    // A wide stage can lose the empty bands above and below the measured view.
    // Keep the full frame for a hand-turned picture or a camera placed by the author.
    const rise = wideStory && !this.phone && !this.snap.turned && !this.view.width && !this.view.center
      ? Math.min(1, (p.rise ?? 1) + 0.04) : 1;
    const fit = Math.max(shape * rise / aspectOf(this.block.doc, this.phone), Math.min(1, (p.span ?? 1) + 0.06));
    // The wide stage is a part cut out of the measured picture, so the eye stays where it was. At the same
    // opening angle it would come nearer, and what is close to it would grow out of the picture.
    if (wideStory) p = { ...p, fov: 2 * Math.atan((Math.tan(p.fov / 2) * fit * aspectOf(this.block.doc, this.phone)) / aspect) };
    const now = cameraOf({ ...p, width: p.width * fit }, aspect, this.reach * (1 + this.boom));
    return band ? cameraOf({ ...p, width: now.width, center: p.center.map((v, i) => v - now.up[i] * now.width * (1 / aspect - 1 / shape) * 0.5) as V3 }, aspect, this.reach * (1 + this.boom)) : now;
  }
  /** The camera once it has arrived, for what is laid out around the picture. */
  settled(aspect = this.aspect): Camera {
    return this.shot(this.goal, aspect, this.phone);
  }
  /** How much of a space the scene is: 0 for a flat drawing, 1 in the other views, between them while it turns. */
  get deep(): number {
    return 1 - this.plan;
  }
  /** How far the parts are taken apart now, 0 to 1. */
  get apart(): number {
    return this.boom;
  }
  /** Something in the picture can be taken apart now. A machine that a later beat brings in does not count before it is there. Does not start the block. */
  get divides(): boolean {
    if (!this.block.scene.explodes) return false;
    if (!this.started) void this.model.duration;
    const { e } = this.model;
    const flat = this.snap.mode === "2d";
    return this.block.scene.nodes.some((n) => n.p.explode && n.chain.every((c) => !c.only || (c.only === "2d") === flat) && copies(n, e, () => true));
  }
  /** Height of the floor that catches shadows in 3D: explicit `view.ground`, or the lowest solid over the run. */
  get ground(): number | undefined {
    if (this.block.flat.view?.ground !== undefined) return this.block.flat.view.ground;
    return this.started ? this.frame().base : undefined;
  }
  /** How much of the shadow on the floor is drawn. Straight from above it lies under everything and looks like a part. */
  get floor(): number {
    return this.deep * clamp((1.5 - this.pose.pitch) / 0.25, 0, 1);
  }
  /** A hand holds something in the scene, so the camera stays where it is: what is held must not slip away. Afterwards it goes where it was going. */
  grip(on: boolean): void {
    if (this.held === on) return;
    this.held = on;
    if (on) this.tweens.delete("pose");
    else if (this.pose !== this.goal) this.fly(this.goal, 400);
    this.touch();
  }
  /** Nodes a reader can move by hand, and where to take hold of them. */
  handles(): { node: string; param: string; at: V3 }[] {
    this.start();
    return this.block.scene.nodes.flatMap((n) => {
      const d = n.p.drag as { param?: string; handle?: Fn[] } | undefined;
      const at = d?.param !== undefined && this.runner.placeOf(n.id, d.handle);
      return d?.param !== undefined && at ? [{ node: n.id, param: d.param, at }] : [];
    });
  }
  /** Where a node is, or a point given by its own x, y and z. */
  placeOf(node: string, own?: V3): V3 | null {
    this.start();
    this.lay();
    return this.runner.placeOf(node, own?.map((v) => () => v));
  }
  /** What the parameters of a node become when a hand holds it on a line of sight. Null when its kind has no such way. */
  follow(node: string, from: V3, dir: V3): Record<string, number> | null {
    this.start();
    return this.runner.reach(node, from, dir);
  }
  /** A parameter that sets how a run begins. */
  shapesStart(param: string): boolean {
    const s = this.block.program.params.find((q) => q.name === param);
    return !!s && this.block.program.starts.has(s.slot);
  }
}

const fits = (p: Param, v: number | undefined): boolean => v !== undefined && (p.options ? p.options.some((o) => o.value === v) : v >= (p.min ?? -Infinity) && v <= (p.max ?? Infinity));

const VIEWS = new Set(["2d", "iso", "3d"]);
export function parseCite(s: string): Cite | null {
  const m = /^stem:([A-Za-z0-9_-]+)(?:\?(.*))?$/.exec(s.trim());
  if (!m) return null;
  const out: Cite = { id: m[1], params: {} };
  for (const [k, v] of new URLSearchParams(m[2] ?? "")) {
    if (k === "sel") out.sel = v;
    else if (k === "beat") out.beat = v;
    else if (k === "pin") out.pin = Object.fromEntries(v.split(",").map((q) => q.split(":")).filter(([n, x]) => n && x && Number.isFinite(+x)).map(([n, x]) => [n, +x]));
    else if (k === "view") {
      if (VIEWS.has(v)) out.mode = v as Mode;
    } else if (k === "from") {
      if ((FACES as readonly string[]).includes(v)) out.from = v as Face;
    } else if (v !== "" && Number.isFinite(+v)) {
      if (k === "t") out.t = +v;
      else out.params[k] = +v;
    }
  }
  return out;
}
