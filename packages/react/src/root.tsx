"use client";
import { moment, register, Stem, StemError, stemById, stems, onStems, type Issue, type AnyDoc, type Snap, type StemDoc, type Text } from "@sulur/stemblocks";
import { inLocale, plainMaths, rawPick, READ_MS } from "@sulur/stemblocks/internal";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { LocaleContext } from "./locale.tsx";

/** Everything an assistant needs to answer a question about this very moment. */
export type Ask = { stem: Stem; /** A link back to this moment */ cite: string; /** The moment in words and numbers */ context: string; selected: string | null };

/** Words of the interface. Replace them to translate it. */
export const strings = {
  play: "Play", pause: "Pause", time: "Time", restart: "Start again", speed: "Speed", view: "View", flat: "2D", iso: "2.5D", deep: "3D", from: "Look from", front: "Front", top: "Top", side: "Side", home: "Back to the first view", small: "Small picture", smallHow: "Small picture. It looks from: {view}. Press to change places with the large one", apart: "Take apart", together: "Put back together",
  predict: "What do you expect?", skip: "Show me without choosing", right: "Right.", wrong: "Not this one.", chosen: "Your choice",
  check: "Check", again: "Try again", drawHere: "Draw here", drawHow: "Draw to the right edge with a finger or the mouse. With the keyboard, move the five points.", drawKeys: "The up and down keys move this point. The left and right keys go to the next one.", point: "Point", yours: "Your line goes from {from} to {to}.",
  mark: "Your mark", markHow: "Drag the mark in the picture, or move it with the arrow keys.", markAt: "{x}% from the left, {y}% from the top",
  more: "Show", less: "Hide", values: "values", plots: "plots", equations: "equations", legend: "Legend", controls: "Controls", trials: "Saved runs", units: "Units", unitSystem: "Unit system", siUnits: "SI units", usUnits: "US customary units", us: "US", unitOf: "Show {unit} as", move: "Move with the arrow keys or by dragging",
  walk: "Explain step by step", inShort: "In short", next: "Next", back: "Back", close: "Close", of: "of", reset: "Reset", pin: "Pin", unpin: "Unpin", pinned: "Pale", compared: "Beside it", changed: "Changed", where: "where", runs: "Other runs, pale", pinHint: "Compare this setting live with another", unpinHint: "Stop comparing", compare: "This setting is held. Move a control to compare with it.", stopCompare: "Stop comparing", compareRun: "Compare", compareRunHint: "Hold this run in the scene and the charts, and compare it with what you set now", crowded: "Shown in the charts and values only.", difference: "Difference from the pinned setting:",
  saveTrial: "Save this run", clearTrials: "Clear all", removeTrial: "Remove run", goToTrial: "Go back to run", trialsChanged: "You changed", trialsCame: "Came out", copyTable: "Copy table", copyLatex: "Copy for LaTeX", downloadCsv: "Download CSV", copied: "Copied", trialsSame: "Same in all", trialsEmpty: "Set the controls, then save the run. Each run becomes a row that you can go back to, compare and copy into a report.", trialsFull: "All 50 runs are saved. Remove one or clear all to save another.", trialsAtStart: "Values are those at the start. Play or move the time bar to record a later moment.",
  ask: "Ask about this moment", askPart: "Ask about this part", drag: "Drag to change", cut: "Cut", cutOpen: "{x}% open", lens: "Zoom lens",
  measure: "Measure", ruler: "Ruler", protractor: "Protractor", rulerStart: "Ruler start", rulerEnd: "Ruler end", protractorVertex: "Protractor vertex", protractorArmA: "First arm", protractorArmB: "Second arm", planeXY: "xy plane", planeXZ: "xz plane", planeYZ: "yz plane", snappedTo: "snapped to {part}",
  arrow: "Arrow", limit: "limit", arrowRight: "right", arrowLeft: "left", arrowUp: "up", arrowDown: "down", arrowNear: "towards you", arrowAway: "away from you", and: "and", above: "above level", below: "below level", long: "length",
  counting: "being calculated", countingAll: "The grains are still being calculated. Their numbers follow in a moment.",
  cases: "Starting settings", caseError: "This setting is undefined. Try moving a slider first.",
  settings: "Settings", downloadSvg: "Download SVG", copyCsv: "Copy CSV", allParams: "Explore all parameters", lessParams: "Hide extra parameters", broken: "This block has an error",
  moments: "Moments", prevMoment: "Previous moment", nextMoment: "Next moment", slow: "Slow", showNumbers: "Show numbers",
  full: "Full screen", unfull: "Leave full screen", float: "Keep the picture in sight", floatBack: "Put the picture back", floatAway: "The picture is in a corner of the window. The settings here still drive it.",
  floatAt: "The picture is at the {corner} of the window.", topLeft: "top left", topRight: "top right", bottomLeft: "bottom left", bottomRight: "bottom right",
  floatMove: "Move the picture to another corner, by dragging or with the arrow keys", floatSize: "Size of the picture", floatWide: "{w} pixels wide",
  keys: "Space plays or pauses. The arrow keys step through time. Square brackets step between moments. Shift with an arrow key turns the scene. Control with an arrow key slides it. 0 goes back to the first view. P pins this setting, to compare it with others.",
};
export type Strings = typeof strings;

type Context = { stem: Stem; onAsk?: (a: Ask) => void; tex?: (src: string) => string; words: Strings };
const StemContext = createContext<Context | null>(null);

export type StemRootProps = {
  /** The document, or what you import from its JSON file */
  doc: AnyDoc;
  /** A block that already runs, to go on with its time, camera and settings. Without it the document makes a new one. Read once, at the first render */
  stem?: Stem;
  /** The language of its texts and numbers. By default that of <StemLocale>, or "en" */
  locale?: string;
  strings?: Partial<Strings>;
  /** Shows the ask buttons. Send `context` to your assistant with the question */
  onAsk?: (a: Ask) => void;
  /** Runs after an edit, by an agent or through `patch`, so the document can be saved */
  onDocChange?: (doc: StemDoc) => void;
  /** Turns TeX into HTML, in place of the built-in MathML */
  renderTex?: (src: string) => string;
  /** Shown when the document cannot run */
  fallback?: (issues: Issue[]) => ReactNode;
  children?: ReactNode;
};

/** Makes a block out of a document and gives it to the parts inside. A new document morphs into place. */
export function StemRoot({ doc: any, stem: running, locale: chosen, strings: own, onAsk, onDocChange, renderTex, fallback, children }: StemRootProps) {
  const doc = any as StemDoc;
  const around = use(LocaleContext);
  const locale = chosen ?? around?.locale ?? "en";
  const [made] = useState(() => {
    if (running) return { stem: running, issues: [] as Issue[] };
    try {
      return { stem: new Stem(doc, { locale, lazy: true }), issues: [] as Issue[] };
    } catch (e) {
      if (!(e instanceof StemError)) throw e;
      return { stem: null, issues: e.issues };
    }
  });
  const { stem } = made;
  // One that ran before may still have an older document
  const given = useRef(stem?.block.source ?? doc);
  const save = useRef(onDocChange);
  save.current = onDocChange;
  useEffect(() => {
    if (!stem || given.current === doc) return;
    given.current = doc;
    if (JSON.stringify(doc) !== JSON.stringify(stem.block.source)) stem.replace(doc);
  }, [stem, doc]);
  useEffect(() => {
    if (!stem) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => void (stem.calm = calm.matches);
    set();
    calm.addEventListener("change", set);
    let version = stem.snap.version;
    const off = stem.subscribe(() => {
      if (stem.snap.version === version) return;
      version = stem.snap.version;
      if (stem.block.source !== given.current) save.current?.(stem.block.source);
    });
    const gone = register(stem);
    return () => {
      gone();
      off();
      calm.removeEventListener("change", set);
    };
  }, [stem]);
  useEffect(() => {
    if (stem && stem.locale !== locale) {
      stem.locale = locale;
      stem.touch();
    }
  }, [stem, locale]);
  const near = around?.locale === locale ? around.strings : undefined;
  const words = useMemo(() => ({ ...strings, ...near, ...own }), [near, own]);
  const context = useMemo(() => stem && { stem, onAsk, tex: renderTex, words }, [stem, onAsk, renderTex, words]);
  if (!context) return fallback ? fallback(made.issues) : <StemIssues title={words.broken} issues={made.issues} />;
  return <StemContext value={context}>{children}</StemContext>;
}

export function StemIssues({ title, issues }: { title: string; issues: readonly Issue[] }) {
  return (
    <div data-slot="stem-issues" role="alert">
      <p>{title}</p>
      <ul>
        {issues.map((i, k) => (
          <li key={k}>
            <code>{i.path || "document"}</code> {i.message}. {i.hint}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function useBlock(): Context {
  const c = use(StemContext);
  if (!c) throw new Error("Put this part inside <StemRoot> or <StemBlock>");
  return c;
}
/** The block around this component, or the one with this id anywhere on the page. */
export function useStem(id: string): Stem | undefined;
export function useStem(): Stem;
export function useStem(id?: string): Stem | undefined {
  const near = use(StemContext)?.stem;
  const all = useSyncExternalStore(onStems, stems, () => stems());
  if (id === undefined) {
    if (!near) throw new Error("There is no block around this. Give useStem the id of one");
    return near;
  }
  return near?.id === id ? near : (all.find((s) => s.id === id) ?? stemById(id));
}
/**
 * What changes at a click: settings, view, story, selection. Not the time. Give `pick` to render
 * only when that part changes; it returns something the snapshot holds, or a plain value.
 */
export function useSnap(stem: Stem): Snap;
export function useSnap<T>(stem: Stem, pick: (s: Snap) => T): T;
export function useSnap<T>(stem: Stem, pick?: (s: Snap) => T): T | Snap {
  const get = () => (pick ? pick(stem.snap) : stem.snap);
  return useSyncExternalStore(stem.subscribe, get, get);
}
const never = () => () => {};
export function useMaybeSnap<T>(stem: Stem | undefined, pick: (s: Snap) => T): T | undefined {
  const get = () => stem && pick(stem.snap);
  return useSyncExternalStore(stem?.subscribe ?? never, get, get);
}
/** A number for people, or words where a slow run has not reached it yet. */
export const orWait = (stem: Stem, words: Strings, v: number, s: string): string => (Number.isNaN(v) && stem.counting ? words.counting : s);
const watched = new WeakMap<Element, (e: IntersectionObserverEntry) => void>();
let sight: IntersectionObserver | undefined;
/**
 * Tells when an element comes within half a screen of what the reader sees, and when it leaves.
 * What is on the screen comes first: the rest is told a moment later, one by one.
 */
export function near(el: Element, f: (on: boolean) => void): () => void {
  let late: ReturnType<typeof setTimeout> | undefined;
  sight ??= new IntersectionObserver((all) => all.forEach((e) => watched.get(e.target)?.(e)), { rootMargin: "50% 0px" });
  watched.set(el, ({ isIntersecting: on, boundingClientRect: r }) => {
    clearTimeout(late);
    if (on && (r.bottom < 0 || r.top > innerHeight)) late = setTimeout(() => f(true), 120);
    else f(on);
  });
  sight.observe(el);
  return () => {
    clearTimeout(late);
    watched.delete(el);
    sight!.unobserve(el);
  };
}
/** The same for a part of a block. It is told that it is near once the block has started, which happens in small steps. */
export function nearBlock(stem: Stem, el: Element, f: (on: boolean) => void): () => void {
  let forget: (() => void) | undefined;
  const gone = near(el, (on) => {
    forget?.();
    forget = undefined;
    if (on) forget = stem.warm(() => f(true));
    else f(false);
  });
  return () => {
    forget?.();
    gone();
  };
}
/**
 * Runs `f` while the block moves and the element is near the screen, straight on the element and
 * without a render. `every` keeps numbers slow enough to read, in milliseconds.
 */
export function useLive<E extends Element>(stem: Stem | undefined, f: (el: E, stem: Stem) => void, every = 0): (el: E | null) => (() => void) | undefined {
  const run = useRef(f);
  run.current = f;
  return useCallback(
    (el: E | null) => {
      if (!el || !stem) return undefined;
      let last = -Infinity;
      const go = () => {
        last = performance.now();
        run.current(el, stem);
      };
      let off: (() => void) | undefined;
      const live = (on: boolean) => {
        if (on === !!off) return;
        if (on) {
          off = every >= READ_MS
            ? stem.onRead(go)
            : every > 0
              ? stem.onFrame(() => {
                  if (!stem.snap.playing || performance.now() - last >= every) go();
                })
              : stem.onFrame(go);
          stem.sim.at(stem.t);
          go();
        } else {
          off!();
          off = undefined;
        }
      };
      // A block that runs already has its values, so they are here from the first moment
      if (stem.started) live(true);
      const gone = nearBlock(stem, el, live);
      return () => {
        gone();
        live(false);
      };
    },
    [stem, every],
  );
}
export function askOf(stem: Stem): Ask {
  return { stem, cite: stem.cite(), context: moment(stem), selected: stem.snap.selected };
}
/** Plain words, for a name that is read aloud or stands where no maths can be drawn. `Named` draws it. */
export const said = (stem: Stem, t: Text | undefined) => plainMaths(rawPick(t, stem.locale));
export { inLocale };
