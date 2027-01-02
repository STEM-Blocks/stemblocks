"use client";
import type { Param, Stem } from "@sulur/stemblocks";
import { alike, askedOf, spread, strands, coveredIn, readAt, realTex, restOf, bandOf, bars, baseOf, edges, flight, fmt, infoOf, inLocale, isBand, lastAt, changeOf, decimals, formatTrialParam, MAX_TRIALS, plainMaths, rawPick, texText, told, topOf, typed, unitless, unitNow, unitText, layout, dotOf, marksOf, markerOf, pathOf, pointsNow, ringOf, samplePlot, shownTo, shutIn, sizeOf, spot, stacks, stemOf, stretches, under, wide, windowOf, trialDots, trialTimeCurves, withTrialRange, type Chart, type CPlot, type CReadout, type Side, type TrialCurve, type TrialDot } from "@sulur/stemblocks/internal";
import { Button } from "@ui-sdk/react/button";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { NumberInput, NumberInputControl } from "@ui-sdk/react/number-input";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type PointerEvent } from "react";
import { CaseButtons } from "./cases.ts";
import { unsaid, wholeRows } from "./named.ts";
import { SketchPad } from "./sketch.tsx";
import { StemEquations, usePlotLinks } from "./links.tsx";
import { TrialCurves, TrialDots } from "./trials.tsx";
import { minPlotHigh, plotShare } from "./fill.ts";
import { useLetter, useShare } from "./fit.tsx";
import { orWait, said, useBlock, useLive, useSnap } from "./root.tsx";
import { zoomOf } from "./seat.tsx";
import { light, Maths, Named, Rich, StemTex, symbolOf, toned, unlight } from "./words.tsx";
export { StemEquations };

const isControllable = (p: Param): boolean => !!p.options || (p.min !== undefined && p.max !== undefined);

function Cases() {
  const { stem, words } = useBlock();
  const active = useSnap(stem, (s) => s.activeCase);
  const params = useSnap(stem, (s) => s.params);
  const [failed, setFailed] = useState<typeof params>();
  const choices = stem.snap.doc.cases!.map(({ id, label, watch }) => ({ id, label: said(stem, label), watch: <Rich parts={inLocale(stem.block.watch.get(id) ?? { "": [{ t: "text", s: said(stem, watch) }] }, stem.locale)} /> }));
  return <CaseButtons choices={choices} active={active} name={words.cases} error={failed === params ? words.caseError : undefined}
    choose={(id) => setFailed(stem.tryCase(id) ? undefined : params)} />;
}

/** A control for every parameter the reader may change, or for the ones named in `only`. */
export function StemControls({ only, hiddenOnly, ...props }: { only?: readonly string[]; hiddenOnly?: boolean } & ComponentProps<"div">) {
  const { stem, words } = useBlock();
  const doc = useSnap(stem, (s) => s.doc);
  const [exploreAll, setExploreAll] = useState(false);
  const entries = Object.entries(doc.params ?? {});
  const visible = entries.filter(([n, p]) => (only ? only.includes(n) : !p.hidden));
  const hiddenExtras = only ? [] : entries.filter(([, p]) => p.hidden && isControllable(p));
  if (hiddenOnly) {
    if (doc.cases || visible.length > 0 || !hiddenExtras.length) return null;
    return (
      <div data-slot="stem-explore" {...props}>
        <Button data-kind="explore" aria-expanded={exploreAll} onClick={() => setExploreAll((v) => !v)}>
          {exploreAll ? words.lessParams : words.allParams}
        </Button>
        {exploreAll && (
          <div data-slot="stem-controls" role="group" aria-label={words.settings}>
            {hiddenExtras.map(([n, p]) => <Control key={n} name={n} p={p} />)}
            <StemReset />
          </div>
        )}
      </div>
    );
  }
  const all = exploreAll ? [...visible, ...hiddenExtras] : visible;
  if (!all.length && !hiddenExtras.length && !doc.cases) return null;
  return (
    <div data-slot="stem-controls" role="group" aria-label={words.settings} {...props}>
      {!only && doc.cases && <Cases />}
      {all.map(([n, p]) => <Control key={n} name={n} p={p} />)}
      {hiddenExtras.length > 0 && (
        <div data-slot="stem-explore-row">
          <Button data-kind="explore" aria-expanded={exploreAll} onClick={() => setExploreAll((v) => !v)}>
            {exploreAll ? words.lessParams : words.allParams}
          </Button>
        </div>
      )}
    </div>
  );
}
/** Puts every parameter back where the document has it. */
export function StemReset(props: ComponentProps<typeof Button>) {
  const { stem, words } = useBlock();
  const same = useSnap(stem, (s) => Object.entries(s.doc.params ?? {}).every(([n, p]) => s.params[n] === p.value));
  const all = Object.entries(stem.block.doc.params ?? {});
  return <Button data-kind="reset" disabled={same} onClick={() => stem.set(Object.fromEntries(all.map(([n, p]) => [n, p.value])), 400)} {...props}>{words.reset}</Button>;
}
/** Holds this setting fast, so that the next one can be compared with it, or lets it go. */
export function StemPin(props: ComponentProps<typeof Button>) {
  const { stem, words } = useBlock();
  const on = useSnap(stem, (s) => !!s.pin);
  useSnap(stem, (s) => s.version);
  if (!stem.pins) return null;
  return <Button data-kind="pin" title={on ? words.unpinHint : words.pinHint} onClick={() => (on ? stem.unpin() : stem.pin())} {...props}>{on ? words.unpin : words.pin}</Button>;
}
/** Keeps this setting and what came out as a row, and opens the table of the rows. */
export function StemSave(props: ComponentProps<typeof Button>) {
  const { stem, words } = useBlock();
  const full = useSnap(stem, (s) => s.trials.length >= MAX_TRIALS);
  return <Button data-kind="run" disabled={full} onClick={() => { stem.saveTrial(); stem.fold("trials", true); }} {...props}>{words.saveTrial}</Button>;
}
/** What is pinned, in a line of words. It is the only name that the pale picture has. */
export function StemPinned(props: ComponentProps<"div">) {
  const { stem, words } = useBlock();
  const { pin, params, doc } = useSnap(stem);
  const pinned = useSnap(stem, () => stem.pinned);
  const [, refresh] = useState(0);
  const on = !!pinned;
  const crowded = !!pinned?.crowded;
  const beside = !!(pinned?.separated || pinned?.of.beside);
  useEffect(() => {
    if (!pinned) return;
    if (Boolean(pinned.separated || pinned.of.beside) !== beside || pinned.crowded !== crowded) refresh((n) => n + 1);
    return pinned.onSettle(() => refresh((n) => n + 1));
  }, [pinned, beside, crowded]);
  const many = useSnap(stem, () => stem.ensemble?.of ?? null);
  const own = Object.entries(doc.params ?? {}).filter(([n, p]) => pin && pin.params[n] !== params[n] && !(p.hidden && !p.label));
  const name = pin && (said(stem, pin.label) || own.map(([n, p]) => `${said(stem, p.label) || n} ${valueOf(stem, p, pin.params[n])}`).join(", "));
  return (
    <div data-slot="stem-pinned" role="status" {...props}>
      {on && <p><i aria-hidden="true" />{name ? <span>{beside ? words.compared : words.pinned}: <b>{name}</b>{crowded && <>. {words.crowded}</>}</span> : <span>{words.compare}</span>}{pin!.by === "reader" && <Button data-kind="tool" onClick={() => stem.unpin()}>{words.stopCompare}</Button>}</p>}
      {many && <p data-runs=""><i aria-hidden="true" /><span>{words.runs}: <b>{said(stem, many.label) || many.runs}</b></span></p>}
    </div>
  );
}
const stepOf = (p: Param) => p.step ?? (p.max! - p.min!) / 100;
const digitsOf = (step: number) => Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)));
/** A value of a parameter as its control writes it. */
function valueOf(stem: Stem, p: Param, v: number): string {
  return formatTrialParam(p, v, stem.locale, stem.env);
}
function Control({ name, p }: { name: string; p: Param }) {
  const { stem } = useBlock();
  useSnap(stem, (s) => s.units);
  const value = useSnap(stem, (s) => s.params[name]);
  const id = useId();
  // A finger that scrolls the page from the slider first moves the knob. The browser then cancels the press, and the value goes back
  const was = useRef(value);
  const label = said(stem, p.label) || name;
  if (p.options) {
    return (
      <div data-slot="stem-control" data-path={`params.${name}`}>
        <span data-slot="stem-control-label" id={id}><Named text={p.label ?? name} /></span>
        <SegmentedControl aria-labelledby={id} value={String(value)} onValueChange={(v) => { if (v === null) return; stem.set({ [name]: +v }); if (stem.shapesStart(name)) { stem.seek(0); stem.play(); } }}>
          <SegmentedControlIndicator />
          {p.options.map((o) => <SegmentedControlItem key={o.value} value={String(o.value)}><Named text={o.label} /></SegmentedControlItem>)}
        </SegmentedControl>
      </div>
    );
  }
  const step = stepOf(p);
  const digits = digitsOf(step);
  const text = (v: number) => valueOf(stem, p, v);
  const tex = realTex(name, p.tex, p.label);
  return (
    <div data-slot="stem-control" data-path={`params.${name}`} onPointerEnter={(e) => e.pointerType === "mouse" && !e.buttons && light(stem, name)} onPointerLeave={() => unlight(stem)}>
      <span data-slot="stem-control-label" data-bare={bare(label, tex)} id={id}><Named text={p.label ?? name} tex={tex} /> {tex && <StemTex>{tex}</StemTex>}</span>
      {p.control === "slider"
        ? <output data-slot="stem-control-value">{text(value)}</output>
        : <Field name={name} p={p} step={step} digits={digits} label={label} />}
      {p.control !== "field" && <Slider min={p.min} max={p.max} step={step} value={value} format={text} onValueChange={(v: number) => stem.set({ [name]: v })}>
        <SliderControl onPointerDownCapture={() => { was.current = value; }} onPointerCancel={() => scrolled(() => stem.set({ [name]: was.current }))}><SliderTrack><SliderIndicator /><SliderThumb aria-label={label} /></SliderTrack></SliderControl>
      </Slider>}
    </div>
  );
}
/**
 * A finger that scrolls the page may start on a slider, and moves it a little before the browser takes over. That is
 * undone. WebKit also cancels a press that it goes on to count as a tap, and what a tap has set must stay. So the page
 * has to have scrolled.
 */
function scrolled(undo: () => void) {
  const stop = () => removeEventListener("scroll", back, true);
  const back = () => {
    stop();
    undo();
  };
  addEventListener("scroll", back, true);
  setTimeout(stop, 400);
}
/** The value as a field to type in. It takes finer steps than the slider, and stays between the same ends. */
function Field({ name, p, step: steps, digits: few, label }: { name: string; p: Param; step: number; digits: number; label: string }) {
  const { stem } = useBlock();
  const own = useSnap(stem, (s) => s.params[name]);
  useSnap(stem, (s) => s.units);
  // The field works in the unit that the reader chose. What it gives back is in the unit of the document
  const c = changeOf(p, stem.spell);
  const there = (v: number) => (c ? +(v * c.k + c.b).toPrecision(12) : v);
  const [value, min, max] = [own, p.min!, p.max!].map(there);
  const step = c ? +(steps * c.k).toPrecision(9) : steps;
  const digits = c ? decimals(step) : few;
  const format = useMemo(() => ({ minimumFractionDigits: digits, maximumFractionDigits: c ? digits : digits + 3, useGrouping: false }), [digits, c]);
  const unit = p.unit === "1" ? "" : unitText(unitNow(p, stem.spell));
  // On the way to 25 a reader types 2. The model waits for a value it may have
  const type = (v: number | null) => {
    if (v === null || v === value) return;
    const to = typed(v, p, stem.env, [own, p.min!, p.max!]);
    if (to >= p.min! && to <= p.max!) stem.set({ [name]: to });
  };
  // A value can be finer than the steps, 623.15 between 600 and 900, and is read whole
  const wide = Math.max(...[min, max].map((v) => v.toFixed(digits).length), ...[there(p.value), value].map((v) => String(+v.toFixed(digits + 3)).length)) + 1;
  return (
    <span data-slot="stem-control-value">
      <NumberInput value={value} min={min} max={max} step={step} locale={stem.locale} format={format} onValueChange={type}>
        <NumberInputControl aria-label={unit ? `${label}, ${unit}` : label} style={{ width: `calc(${wide}ch + 0.75rem)` }} />
      </NumberInput>
      {unit && <span aria-hidden="true">{unit}</span>}
    </span>
  );
}

/** The numbers that matter, live. All of them, or the ones named in `only` by their formula. */
export function StemReadouts({ only, ...props }: { only?: readonly string[] } & ComponentProps<"dl">) {
  const { stem } = useBlock();
  useSnap(stem, (s) => s.version);
  const places = useMemo(() => new Map((stem.block.doc.readouts ?? []).map((x, i) => [String(typeof x === "string" ? x : x.expr), i])), [stem.block]);
  const readouts = stem.block.readouts.filter((r) => !only || only.includes(r.id));
  if (!readouts.length) return null;
  const whole = wholeRows(readouts.map((r) => longer(rawPick(r.label, stem.locale), r.tex, r.unit)));
  return (
    <dl data-slot="stem-readouts" {...props}>
      {readouts.map((r, i) => (
        <div key={r.id} data-long={whole[i] ? "" : undefined} data-path={`readouts.${places.get(r.id) ?? -1}`} onPointerEnter={(e) => e.pointerType === "mouse" && light(stem, r.src)} onPointerLeave={() => unlight(stem)}>
          <dt data-bare={bare(rawPick(r.label, stem.locale), r.tex)}><Named text={r.label} tex={r.tex} /> {r.tex && <StemTex>{r.tex}</StemTex>}</dt>
          <Readout r={r} />
        </div>
      ))}
    </dl>
  );
}
/** Set where the symbol is all there is of a name, so that it stands at the edge. */
const bare = (name: string, tex?: string) => (tex && !unsaid(name, tex) ? "" : undefined);
/** Whether a name needs a line of its own where values stand in two columns. */
const longer = (name: string, tex?: string, unit?: string) => (tex ? unsaid(plainMaths(name), tex) : plainMaths(name)).length + (tex ? texText(tex).length + 1 : 0) + unitText(unit).length > 17;
function Readout({ r }: { r: CReadout }) {
  const { stem, words } = useBlock();
  const held = () => !!r.show && !(r.show(stem.env) > 0);
  const text = () => {
    if (held()) return "–";
    const v = r.f(stem.env);
    return orWait(stem, words, v, told(v, r.digits, r, stem.env, stem.locale));
  };
  const ref = useLive<HTMLElement>(stem, (el) => {
    const off = held();
    const s = text();
    if (el.textContent !== s) el.textContent = s;
    el.toggleAttribute("data-held", off);
    if (off) el.setAttribute("aria-hidden", "true");
    else el.removeAttribute("aria-hidden");
  }, 100);
  const off = held();
  return <><Difference of={r} /><dd ref={ref} data-held={off ? "" : undefined} aria-hidden={off || undefined} suppressHydrationWarning>{text()}</dd></>;
}
/** The value of the pinned setting at the same time. Nothing stands here while nothing is pinned, or while both are the same. */
export function Difference({ of }: { of: Compared }) {
  const { stem } = useBlock();
  const on = useSnap(stem, (s) => !!stem.pinned && !stem.pinned.same(s.params));
  return on ? <Apart of={of} /> : null;
}
type Compared = { f: (e: Float64Array) => number; digits: number; /** With it the number follows the unit that the reader chose */ unit?: string; src?: string; show?: (e: Float64Array) => number };
function Apart({ of: { f, digits, unit, src, show } }: { of: Compared }) {
  const { stem, words } = useBlock();
  const pinned = useSnap(stem, () => stem.pinned);
  const [, refresh] = useState(0);
  const beside = !!(pinned?.separated || pinned?.of.beside);
  useEffect(() => {
    if (!pinned) return;
    if (Boolean(pinned.separated || pinned.of.beside) !== beside) refresh((n) => n + 1);
    return pinned.onSettle(() => refresh((n) => n + 1));
  }, [pinned, beside]);
  const text = () => {
    const pin = stem.pinned;
    if (!pin || (show && !(show(stem.env) > 0))) return "";
    const [v, was] = [f(stem.env), f(pin.at(stem.t))];
    if (!Number.isFinite(v - was)) return "";
    // As many decimals as the value beside it, and nothing left of rounding
    const { k, b } = changeOf({ unit }, stem.env) ?? { k: 1, b: 0 };
    const most = Math.max(topOf(src, v, stem.env), Math.abs(v), Math.abs(was));
    return Math.abs(v - was) <= most * 1e-6 ? "" : `${(pin.separated || pin.of.beside ? words.compared : words.pinned).toLowerCase()} ${fmt(was * k + b, digits, stem.locale, most * k)}`;
  };
  const ref = useLive<HTMLElement>(stem, (el) => {
    const s = text();
    const at = el.lastChild!;
    if (at.textContent !== s) at.textContent = s;
  }, 100);
  return <dd ref={ref} data-slot="stem-difference" suppressHydrationWarning><span suppressHydrationWarning>{text()}</span></dd>;
}

/** The plots of the block. Those that share an x axis stand below each other. */
export function StemPlots({ only, large, ...props }: { only?: readonly string[]; large?: boolean } & ComponentProps<"div">) {
  const { stem } = useBlock();
  const version = useSnap(stem, (s) => s.version);
  // The same lists for as long as the block stays the same: a new list has all its curves worked out again
  const wanted = only?.join();
  const all = useMemo(() => {
    const plots = stem.block.plots.filter((p) => wanted === undefined || wanted.split(",").includes(p.id));
    const high = plots.length === 1 ? 260 : 196;
    const grouped = stacks(plots.map((p) => large && p.high < high && p.raw.high === undefined ? { ...p, high } : p));
    const compact = only === undefined && grouped.length >= 3;
    return grouped.map((pile) => pile.map((p, i) => {
      const floor = minPlotHigh(i, compact);
      return !compact && !p.polar && p.raw.high === undefined && p.high < floor ? { ...p, high: floor } : p;
    }));
  }, [stem, stem.block, version, wanted, large]);
  if (!all.length) return null;
  return <div data-slot="stem-plots" {...props}>{all.map((plots) => <PlotStack key={`${plots.map((p) => p.id).join()}${version}`} plots={plots} compact={only === undefined && all.length >= 3} />)}</div>;
}
/** Where a mark waits that has no place now. Charts do not cut off what leaves them, so a near place would show it on the scene */
const AWAY = "translate(-9999 -9999)";
const settingsOf = ({ p, e }: Stem["sim"]) => p.params.map((q) => e[q.slot]).join();
/** What the frames of one chart move. */
type Moving = { cursor: HTMLElement | null; mark: SVGGElement | null; rule: SVGLineElement | null; past: SVGRectElement | null; vals: (HTMLElement | null)[]; dots: (SVGCircleElement | null)[]; /** The places of the pinned setting */ was: (SVGCircleElement | null)[]; lines: (SVGPathElement | null)[]; points: (SVGGElement | null)[]; singles: (SVGGElement | null)[] };
const still = (): Moving => ({ cursor: null, mark: null, rule: null, past: null, vals: [], dots: [], was: [], lines: [], points: [], singles: [] });

function PlotStack({ plots, compact }: { plots: readonly CPlot[]; compact: boolean }) {
  const { stem } = useBlock();
  const share = plotShare(plots, useShare(), compact);
  // The hand on the slider comes first, the curves follow when there is time
  const params = useDeferredValue(useSnap(stem, (s) => s.params));
  const units = useSnap(stem, (s) => s.units);
  // Before the answer the charts keep to themselves what comes
  const ahead = useSnap(stem, () => stem.ahead);
  // The chart that the reader draws in, while time is in the part to draw
  const drawn = useSnap(stem, () => {
    const q = askedOf(stem);
    const id = q?.guess.kind === "sketch" ? q.guess.plot.id : null;
    return id && plots.some((p) => p.id === id) ? q : null;
  });
  const sketching = !!drawn;
  // Larger letters come from a smaller drawing that is shown larger. Hands draw in pixels, so a chart for them keeps its size
  const large = useLetter();
  const byHand = useSnap(stem, () => {
    const q = askedOf(stem);
    const id = q?.guess.kind === "sketch" ? q.guess.plot.id : null;
    return !!id && plots.some((p) => p.id === id);
  });
  const zoom = byHand ? 1 : large;
  const end = drawn ? windowOf(stem, plots) : undefined;
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(420);
  const [, again] = useState(0);
  const scratch = useMemo(() => new Float64Array(stem.env.length), [stem, plots]);
  // The first picture has the right width already
  useLayoutEffect(() => {
    if (box.current!.clientWidth) setW(Math.max(180, box.current!.clientWidth));
  }, []);
  useEffect(() => {
    let next = 0;
    // The height follows the width. In the same frame that would call the observer once more, which a browser reports as an error
    const o = new ResizeObserver(([e]) => {
      cancelAnimationFrame(next);
      next = requestAnimationFrame(() => setW(Math.max(180, Math.round(e.contentRect.width))));
    });
    o.observe(box.current!);
    return () => {
      cancelAnimationFrame(next);
      o.disconnect();
    };
  }, []);
  // The curves depend on settings, and those over a place also on the moment
  const inputs = useRef("");
  const key = () => plots.map((p) => p.deps.map((d) => stem.env[d]).join()).join("|");
  const lively = plots.some((p) => p.lively);
  // A setting comes through `params`, so that the curves can wait for the hand
  const now = lively ? (inputs.current = key()) : "";
  const { curves, made } = useMemo(() => {
    // A setting may still be on its way. Then the curves are already those of where it goes, and not of half the way
    const sim = stem.arriving ?? stem.sim;
    sim.at(stem.t);
    const made = settingsOf(sim);
    return { made, curves: plots.map((plot) => {
      const c = samplePlot(plot, sim, scratch);
      sim.at(stem.t);
      return c;
    }) };
  }, [plots, stem, scratch, params, now]);
  // The pinned setting has curves of its own, and the axes hold both. At the moment of the pin they are the same ones
  const pin = useSnap(stem, () => stem.pinned);
  const trials = useSnap(stem, () => stem.trials);
  const dots = useMemo(() => plots.map((plot) => trialDots(stem.block, plot, trials)), [stem, plots, trials]);
  const timeCurves = useMemo(() => plots.map((plot) => trialTimeCurves(plot, trials)), [plots, trials]);
  const held = useMemo(() => pin && plots.map((plot, i) => pin.curves(plot, stem.t, settingsOf(pin.sim) === made ? curves[i] : undefined)), [pin, plots, stem, curves, made]);
  const many = useSnap(stem, () => (stem.ensemble?.whole ? stem.ensemble : null));
  const runs = useMemo(() => plots.map((plot) => many?.curves(plot, stem.t) ?? []), [many, plots, stem]);
  const sides = useRef(plots.map(() => new Map<string, Side>()));
  const look = useMemo(() => ({ doc: stem.block.doc, locale: stem.locale, env: stem.env, compact, share }), [stem, stem.block, stem.locale, compact, share]);
  // The axes have room for what the controls of this step can reach
  const hands = useSnap(stem, () => stem.hands()?.join());
  const charts = useMemo(() => layout(plots.map((plot, i) => ({ plot, curves: shownTo(stem, plot, withTrialRange(spread(held ? wide(curves[i], held[i]) : curves[i], runs[i]), plot, dots[i], timeCurves[i]), end), sides: sides.current[i] })), Math.round(w / zoom), look), [look, plots, units, curves, held, runs, dots, timeCurves, w, zoom, ahead, stem, sketching, end, hands]);
  const pales = useMemo(() => held && charts.map((c, i): Chart => ({ ...c, curves: { ...held[i], x: c.curves.x, y: c.curves.y, y2: c.curves.y2 } })), [held, charts]);
  const parts = useRef<Moving[]>(plots.map(still));
  // What each of them says now: only a change is written. A new drawing starts from nothing
  const wrote = useMemo(() => new Map<Element, string>(), [charts]);
  const put = (el: Element | null | undefined, name: string, v: string) => {
    if (!el || wrote.get(el) === v) return;
    wrote.set(el, v);
    if (name) el.setAttribute(name, v);
    else el.textContent = v;
  };
  const cursorNames = useMemo(() => plots.map((plot) => {
    // A chart over x reads "x = 1.00", unless the x axis and cursor both name the control (e.g. over M with now N and xLabel "... N")
    const own = infoOf(stem.block.doc, String(plot.raw.now ?? plot.name)) ?? infoOf(stem.block.doc, plot.name);
    const label = plainMaths(unitless(rawPick(plot.raw.xLabel, stem.locale) || rawPick(own?.label, stem.locale), plot.xUnit));
    if (!infoOf(stem.block.doc, plot.name) && plot.name.length === 1) {
      const now = plot.raw.now !== undefined ? String(plot.raw.now).trim() : "";
      const has = (sym: string) => !!sym && new RegExp(`(?<![A-Za-z0-9_])${sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_])`).test(label);
      const nowTex = own?.tex ? texText(own.tex) : "";
      if (!label || has(plot.name) || (!has(now) && !has(nowTex))) return plot.name;
    }
    return own?.tex ? texText(own.tex) : (label || plot.name);
  }), [plots, stem, stem.locale]);
  const read = useMemo(() => ({ at: -1 }), [charts]);
  const root = useLive<HTMLDivElement>(stem, (_, s) => {
    if ((lively && key() !== inputs.current) || (drawn && windowOf(s, plots) !== end)) again((n) => n + 1);
    // Numbers refresh on the block's shared rhythm so scene labels, chart keys, legend and readouts stay in step
    const fresh = read.at !== s.readTick;
    if (fresh) read.at = s.readTick;
    charts.forEach((c, k) => {
      const { plot } = c;
      const at = parts.current[k];
      const m = markerOf(plot, s.sim, scratch);
      s.sim.at(s.t);
      const was = pin && !pin.same(s.snap.params) ? pin.marker(plot, s.t) : null;
      at.was.forEach((el, i) => {
        const [px, y] = was ? spot(c, was.xs[i], was.y[i], i) : [NaN, NaN];
        put(el, "transform", `translate(${Number.isFinite(px + y) ? `${px.toFixed(1)} ${y.toFixed(1)}` : "-9999 -9999"})`);
      });
      const covered = coveredIn(s, plot, c.curves.ys);
      // A point such as "Ball now" goes along with the run, and the names of the others step aside
      if (plot.points.some((q) => q.moves)) {
        const here = pointsNow(c, s.env, look, sides.current[k]);
        plot.points.forEach((p, i) => {
          const g = at.points[i];
          if (!g) return;
          const q = here.find((x) => x.id === p.id);
          const [dot, words] = g.children;
          if (q?.series !== undefined) put(g, "data-series", String(q.series));
          else if (g.hasAttribute("data-series")) g.removeAttribute("data-series");
          put(dot, "r", String(q?.annotation ? 0 : q?.on ?? 3.4));
          put(dot, "transform", q ? `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})` : AWAY);
          put(words, "transform", q ? `translate(${q.tx.toFixed(1)} ${q.ty.toFixed(1)})` : AWAY);
          if (q) (put(words, "text-anchor", q.anchor), put(words, "", q.s));
        });
      }
      put(at.mark, "visibility", !covered && m && m.xs.some(Number.isFinite) ? "visible" : "hidden");
      if (!m) return;
      const x = c.X(m.x);
      // A chart that has nothing to mark says so with a place that is no number
      if (Number.isFinite(x)) put(at.rule, "transform", c.round ? `translate(${c.round.cx} ${c.round.cy}) rotate(${c.round.turn(m.x).toFixed(1)})` : `translate(${x.toFixed(1)} 0)`);
      readAt(plot, m).forEach((v, i) => {
        const [px, y] = spot(c, m.xs[i], v, i);
        const ok = Number.isFinite(px + y);
        put(at.dots[i], "transform", `translate(${ok ? px.toFixed(1) : -9999} ${ok ? y.toFixed(1) : -9999})`);
      });
      if (plot.kind === "time") {
        put(at.past, "width", Math.max(0, x || 0).toFixed(1));
        const { run } = c.curves;
        // A curve that goes back and forth is not cut by a clip but where time is now
        at.lines.forEach((el, i) => {
          if (!el || !roams(plot, i)) return;
          const n = lastAt(run, s.t + 1e-9 * run[run.length - 1]);
          const { d, ends } = traced(c, i);
          const [px, y] = spot(c, m.xs[i], m.y[i], i);
          const on = ends[n] && Number.isFinite(px + y + spot(c, c.curves.xss[i][n], c.curves.ys[i][n], i)[1]);
          put(el, "d", `${d.slice(0, ends[Math.max(0, Math.min(ends.length - 1, n))]) || "M0 0"}${on ? `L${px.toFixed(1)} ${y.toFixed(1)}` : ""}`);
        });
        at.points.forEach((el, i) => put(el, "visibility", shuts(c) && plot.raw.x === undefined && !c.round && (c.points.find((q) => q.id === plot.points[i].id)?.x ?? 0) > x + 1 ? "hidden" : "visible"));
        at.singles.forEach((g) => {
          if (!g) return;
          for (const el of g.children) put(el, "data-late", +el.getAttribute("data-at")! > s.t + 1e-9 * run[run.length - 1] ? "true" : "false");
        });
      }
      if (!fresh) return;
      // The animated marker keeps its own position. At rest the legend can
      // read a shared probe instead, with its coordinate beside the values.
      const reading = plot.probe && !s.snap.playing ? markerOf(plot, s.sim, scratch, true) ?? m : m;
      if (at.cursor) {
        const value = told(reading.x, plot.xAs.digits, plot.xAs, s.env, s.locale);
        put(at.cursor, "", covered || !Number.isFinite(reading.x) ? "" : `${cursorNames[k]} = ${value}`);
      }
      readAt(plot, reading).forEach((v, i) => {
        const y = plot.y[i];
        if (!y.mark || flight(plot)) return;
        const el = at.vals[i];
        if (!el) return;
        const held = !covered && !!y.show && !(y.show(s.env) > 0);
        put(el, "", covered ? "" : held ? "–" : Number.isFinite(v) ? told(v, y.digits, y, s.env, s.locale) : "");
        el.toggleAttribute("data-held", held);
        if (held) el.setAttribute("aria-hidden", "true");
        else el.removeAttribute("aria-hidden");
      });
    });
  });
  const shuts = (c: Chart) => shutIn(stem, c.plot);
  // Another size or another curve moves the marker, also at rest
  useEffect(() => stem.touch(), [stem, charts]);
  const hold = useCallback((el: HTMLDivElement | null) => {
    box.current = el;
    return root(el);
  }, [root]);
  return (
    <div data-slot="stem-plot-stack" ref={hold}>
      {charts.map((c, k) => <PlotView key={c.plot.id} c={c} pale={pales?.[k]} runs={runs[k]} dots={dots[k]} timeCurves={timeCurves[k]} shut={shuts(c)} at={parts.current[k]} zoom={zoom} />)}
    </div>
  );
}
/** Over time, with a horizontal value of its own: it need not run to the right. */
const roams = (plot: CPlot, i: number) => plot.kind === "time" && (plot.raw.x !== undefined || !!plot.y[i].x || !!plot.polar);
const paths = new WeakMap<Chart, { d: string; ends: Uint32Array }[]>();
/** The path of a curve, and how much of it there is after each sample. */
function traced(c: Chart, i: number): { d: string; ends: Uint32Array } {
  let all = paths.get(c);
  if (!all) paths.set(c, (all = []));
  if (all[i]) return all[i];
  const ends = new Uint32Array(c.curves.ys[i].length);
  let d = "";
  let n = 0;
  for (const { p, at } of stretches(c, i)) p.forEach(([x, y], k) => {
    while (n < at[k]) ends[n++] = d.length;
    d += `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  while (n < ends.length) ends[n++] = d.length;
  return (all[i] = { d, ends });
}
/** An area under a curve, or inside it when it has no `base`. */
const areaOf = (c: Chart, i: number, base?: number) => edges(c, i).filter(({ p }) => p.length > 1).map(({ p }) => {
  const [a, b] = [p[0][0].toFixed(1), p[p.length - 1][0].toFixed(1)];
  if (c.round && base !== undefined) return `M${c.round.cx} ${c.round.cy}L${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
  return `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}${base === undefined ? "" : `L${b} ${base.toFixed(1)}L${a} ${base.toFixed(1)}`}Z`;
}).join("");
/** A pinned curve in one path: a line as it is, bars as outlines, dots and the ends of stems as rings. */
const paleOf = (c: Chart, i: number, env: Float64Array): string => {
  const { as } = c.plot.y[i];
  const n1 = (v: number) => v.toFixed(1);
  if (as === "line") return traced(c, i).d;
  if (as === "bars") return bars(c, i, env).map(([x0, y0, x1, y1]) => `M${n1(x0)} ${n1(y0)}H${n1(x1)}V${n1(y1)}H${n1(x0)}Z`).join("");
  return [...c.curves.ys[i]].map((_, n) => {
    const { foot, tip: [x, y] } = stemOf(c, i, n);
    return Number.isFinite(x + y) ? `${as === "stems" ? `M${n1(foot[0])} ${n1(foot[1])}L${n1(x)} ${n1(y)}` : ""}M${n1(x - 3)} ${n1(y)}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0` : "";
  }).join("");
};
const bandPath = (c: Chart, i: number) => bandOf(c, i).map((p) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`).join("");
/** Error bars, residual lines and boxes, each with its moment when the chart runs over time. */
const around = (c: Chart, i: number, env: Float64Array, time: boolean) => marksOf(c, i, env).map((q, k) => {
  const late = time ? c.curves.run[q.n] : undefined;
  if (q.t === "dot") return <circle key={`m${k}`} data-at={late} cx={q.p[0]} cy={q.p[1]} r={q.r} />;
  const d = `M${q.p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
  return q.t === "area" ? <path key={`m${k}`} data-at={late} d={`${d}Z`} data-bar="" fillOpacity={q.alpha / 0.75} /> : <path key={`m${k}`} data-at={late} d={d} data-around={c.plot.y[i].as} strokeWidth={q.w} />;
});
/** The lines and the numbers of a round chart. */
function Round({ round }: { round: NonNullable<Chart["round"]> }) {
  return (
    <>
      <path data-ray="" d={round.rays.map(([x, y]) => `M${round.cx} ${round.cy}L${x.toFixed(1)} ${y.toFixed(1)}`).join("")} />
      {round.rings.map((r) => <circle key={r} cx={round.cx} cy={round.cy} r={r} />)}
      <circle cx={round.cx} cy={round.cy} r={round.R} data-rim="" />
      {round.rim.map((q) => <text key={q.s} x={q.x} y={q.y} textAnchor={q.anchor}>{q.s}</text>)}
    </>
  );
}
const plotCsvCell = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Exports visible non-band series of a chart as RFC-4180 CSV with headers and active units. */
export function plotToCsv(c: Chart, locale = "en", env?: Float64Array, covered?: readonly boolean[] | null): string {
  const { plot, curves } = c;
  const visible = plot.y.map((s, i) => ({ s, i })).filter(({ s, i }) => !s.band && !covered?.[i]);
  if (!visible.length) return "";
  const xUnit = plot.xUnit && plot.xUnit !== "1" ? unitText(unitNow(plot.xAs, env)) : "";
  const xLabelBase = c.xName ? c.xName.replace(/\s*\([^)]*\)\s*$/, "").trim() : (plot.kind === "time" ? "t" : plot.name);
  const xHeader = xUnit ? `${xLabelBase || "x"} (${xUnit})` : (xLabelBase || "x");
  const xChange = changeOf(plot.xAs, env);
  const xsBase = curves.xss[visible[0].i] ?? curves.xs;
  const headers = [
    plotCsvCell(xHeader),
    ...visible.map(({ s }) => {
      const label = plainMaths(rawPick(s.label, locale)) || s.src;
      const u = s.unit && s.unit !== "1" ? unitText(unitNow(s, env)) : "";
      return plotCsvCell(u ? `${label} (${u})` : label);
    }),
  ];
  const yChanges = visible.map(({ s }) => changeOf(s, env));
  const n = xsBase.length;
  const rows: string[] = [headers.join(",")];
  for (let row = 0; row < n; row++) {
    const xv = xsBase[row];
    const xShown = Number.isFinite(xv) ? (xChange ? xv * xChange.k + xChange.b : xv) : NaN;
    const cells = [
      Number.isFinite(xShown) ? String(+xShown.toPrecision(7)) : "",
      ...visible.map(({ i }, k) => {
        const yv = curves.ys[i][row];
        if (!Number.isFinite(yv)) return "";
        const ch = yChanges[k];
        const yShown = ch ? yv * ch.k + ch.b : yv;
        return String(+yShown.toPrecision(7));
      }),
    ];
    rows.push(cells.join(","));
  }
  return rows.join("\r\n");
}

/** Builds a clean standalone SVG string from a rendered plot SVG element. */
export function serializePlotSvg(svg: SVGSVGElement, w: number, h: number): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelector('[data-slot="stem-plot-cross"]')?.remove();
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("viewBox", `0 0 ${w} ${h}`);
  clone.setAttribute("width", String(w));
  clone.setAttribute("height", String(h));
  const font = '"B612", system-ui, -apple-system, sans-serif';
  clone.style.fontFamily = font;
  // Inline computed presentation attributes so the standalone SVG renders identically outside the page
  const srcNodes = [svg, ...svg.querySelectorAll<SVGElement>("*")];
  const dstNodes = [clone, ...clone.querySelectorAll<SVGElement>("*")];
  const props = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "opacity", "font-size", "font-weight", "font-family", "visibility"] as const;
  for (let i = 0; i < srcNodes.length && i < dstNodes.length; i++) {
    const s = srcNodes[i];
    const d = dstNodes[i];
    if (s.getAttribute("data-slot") === "stem-plot-cross") continue;
    const cs = typeof getComputedStyle === "function" ? getComputedStyle(s) : null;
    if (!cs) continue;
    for (const prop of props) {
      const val = cs.getPropertyValue(prop);
      if (val) d.style.setProperty(prop, prop === "font-family" ? font : val);
    }
  }
  const pageBg = typeof getComputedStyle === "function" ? getComputedStyle(svg.closest("[data-slot=stem]") ?? svg).getPropertyValue("--stem-page").trim() || "#ffffff" : "#ffffff";
  const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  bg.setAttribute("width", String(w));
  bg.setAttribute("height", String(h));
  bg.setAttribute("fill", pageBg);
  clone.insertBefore(bg, clone.firstChild);
  return new XMLSerializer().serializeToString(clone);
}

/** Interpolates the nearest visible curve sample at pointer pixel `(px, py)` for zero-rerender crosshair readout. */
export function probeChart(
  c: Chart,
  px: number,
  py: number,
  covered?: readonly boolean[] | null,
): { series: number; x: number; y: number; sx: number; sy: number } | null {
  if (c.round || px < c.l || px > c.r || py < c.t || py > c.b) return null;
  const xTarget = c.xAt(px);
  if (!Number.isFinite(xTarget)) return null;
  let best: { series: number; x: number; y: number; sx: number; sy: number; dist: number } | null = null;
  for (let i = 0; i < c.plot.y.length; i++) {
    const s = c.plot.y[i];
    if (s.band || covered?.[i]) continue;
    const xs = c.curves.xss[i];
    const ys = c.curves.ys[i];
    const n = ys.length;
    if (!n) continue;
    let x = NaN;
    let y = NaN;
    const monotonic = n > 1 && xs[n - 1] > xs[0] && !roams(c.plot, i);
    if (monotonic) {
      // Binary search for bracketing segment
      let lo = 0;
      let hi = n - 1;
      if (xTarget <= xs[0]) {
        x = xs[0];
        y = ys[0];
      } else if (xTarget >= xs[hi]) {
        x = xs[hi];
        y = ys[hi];
      } else {
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (xs[mid] <= xTarget) lo = mid;
          else hi = mid;
        }
        const x0 = xs[lo];
        const x1 = xs[hi];
        const y0 = ys[lo];
        const y1 = ys[hi];
        if (Number.isFinite(x0 + x1 + y0 + y1) && x1 > x0) {
          const f = (xTarget - x0) / (x1 - x0);
          x = xTarget;
          y = y0 + (y1 - y0) * f;
        } else if (Number.isFinite(y0)) {
          x = x0;
          y = y0;
        } else if (Number.isFinite(y1)) {
          x = x1;
          y = y1;
        }
      }
    } else {
      let minD = Infinity;
      for (let k = 0; k < n; k++) {
        const [kx, ky] = spot(c, xs[k], ys[k], i);
        if (!Number.isFinite(kx + ky)) continue;
        const d = Math.hypot(kx - px, ky - py);
        if (d < minD) {
          minD = d;
          x = xs[k];
          y = ys[k];
        }
      }
    }
    if (!Number.isFinite(x + y)) continue;
    const [sx, sy] = spot(c, x, y, i);
    if (!Number.isFinite(sx + sy)) continue;
    const dist = monotonic ? Math.abs(sy - py) : Math.hypot(sx - px, sy - py);
    if (!best || dist < best.dist) best = { series: i, x, y, sx, sy, dist };
  }
  return best ? { series: best.series, x: best.x, y: best.y, sx: best.sx, sy: best.sy } : null;
}

async function copyPlotText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function PlotView({ c, pale, runs, dots, timeCurves, shut, at, zoom }: { c: Chart; pale?: Chart; runs: readonly Omit<Chart["curves"], "now">[]; dots: readonly TrialDot[]; timeCurves: readonly { id: number; curve: TrialCurve }[]; shut: boolean; at: Moving; zoom: number }) {
  const { stem, words } = useBlock();
  const { plot, curves, w, h } = c;
  const { root: plotRoot, keyProps, svgOver, svgLeave } = usePlotLinks(stem, plot.id, plot.y.length, !!pale || timeCurves.length > 0);
  const svgRef = useRef<SVGSVGElement>(null);
  const crossRef = useRef<SVGGElement>(null);
  const crossVRef = useRef<SVGLineElement>(null);
  const crossHRef = useRef<SVGLineElement>(null);
  const crossDotRef = useRef<SVGCircleElement>(null);
  const crossBoxRef = useRef<SVGGElement>(null);
  const crossBgRef = useRef<SVGRectElement>(null);
  const crossTextRef = useRef<SVGTextElement>(null);
  const [copiedCsv, setCopiedCsv] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  // A chart in the window keeps the block going, also where the scene has left it: the run goes on in its curves
  useEffect(() => {
    let on = false;
    const tell = (now: boolean) => {
      if (now !== on) stem.show((on = now));
    };
    const sight = new IntersectionObserver((all) => tell(all[all.length - 1].isIntersecting));
    sight.observe(plotRoot.current!);
    return () => {
      sight.disconnect();
      tell(false);
    };
  }, [stem, plotRoot]);
  const clip = useId();
  const actions = useId();
  const time = plot.kind === "time";
  const env = stem.env;
  const covered = coveredIn(stem, plot, curves.ys);
  const asked = useSnap(stem, () => askedOf(stem));
  const hideCross = () => {
    crossRef.current?.setAttribute("visibility", "hidden");
  };
  // The plot is a control too: pull the marker to go to that moment or that setting
  const own = plot.raw.x !== undefined ? undefined : plot.kind === "param" && plot.raw.now === undefined ? plot.name : plot.kind === "local" ? String(plot.raw.now) : undefined;
  const param = own === undefined ? undefined : stem.block.doc.params?.[own];
  const range = snapParam(param);
  const pulls = (time && plot.raw.x === undefined) || !!param;
  const pull = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (e.type === "pointermove" && !e.buttons) {
      if (c.round || shut || asked || e.pointerType !== "mouse" || !box.width || !box.height) {
        hideCross();
        return;
      }
      const px = ((e.clientX - box.left) * w) / box.width;
      const py = ((e.clientY - box.top) * h) / box.height;
      const hit = probeChart(c, px, py, covered);
      if (!hit || !crossRef.current) {
        hideCross();
        return;
      }
      crossRef.current.setAttribute("visibility", "visible");
      crossVRef.current?.setAttribute("x1", hit.sx.toFixed(1));
      crossVRef.current?.setAttribute("x2", hit.sx.toFixed(1));
      crossHRef.current?.setAttribute("y1", hit.sy.toFixed(1));
      crossHRef.current?.setAttribute("y2", hit.sy.toFixed(1));
      crossDotRef.current?.setAttribute("cx", hit.sx.toFixed(1));
      crossDotRef.current?.setAttribute("cy", hit.sy.toFixed(1));
      const s = plot.y[hit.series];
      const xTop = Math.max(Math.abs(curves.x[0]), Math.abs(curves.x[1]));
      const yRange = s.right && curves.y2 ? curves.y2 : curves.y;
      const yTop = Math.max(Math.abs(yRange[0]), Math.abs(yRange[1]));
      const xStr = told(hit.x, plot.xAs.digits, plot.xAs, stem.env, stem.locale, xTop);
      const yStr = told(hit.y, s.digits, s, stem.env, stem.locale, yTop);
      const label = `(${xStr}, ${yStr})`;
      if (crossTextRef.current && crossTextRef.current.textContent !== label) {
        crossTextRef.current.textContent = label;
      }
      const textW = Math.max(54, label.length * 6.8 + 12);
      const boxH = 20;
      const placeLeft = hit.sx + 10 + textW > c.r;
      const bx = Math.max(c.l + 2, Math.min(c.r - textW - 2, placeLeft ? hit.sx - textW - 8 : hit.sx + 8));
      const by = Math.max(c.t + 2, Math.min(c.b - boxH - 2, hit.sy - boxH - 6));
      crossBgRef.current?.setAttribute("width", textW.toFixed(1));
      crossBgRef.current?.setAttribute("height", String(boxH));
      crossBoxRef.current?.setAttribute("transform", `translate(${bx.toFixed(1)} ${by.toFixed(1)})`);
      return;
    }
    if (!pulls || (e.type === "pointermove" && !e.buttons)) return;
    hideCross();
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    const v = under(c, ((e.clientX - box.left) * w) / box.width, ((e.clientY - box.top) * h) / box.height, time ? stem.t : stem.snap.params[own!]);
    if (time) {
      stem.pause();
      stem.seek(v);
    } else stem.set({ [own!]: range ? range(v) : v });
  };
  const onCopyCsv = () => {
    const csv = plotToCsv(c, stem.locale, stem.env, covered);
    if (!csv) return;
    void copyPlotText(csv).then((ok) => {
      if (!ok) return;
      clearTimeout(copyTimer.current);
      setCopiedCsv(true);
      copyTimer.current = setTimeout(() => setCopiedCsv(false), 1500);
    });
  };
  const onDownloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const out = serializePlotSvg(svg, w, h);
    const blob = new Blob([out], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${stem.block.doc.id}-${plot.id}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const zero = curves.y[0] < 0 && curves.y[1] > 0;
  const symTex = (n: string) => infoOf(stem.block.doc, n)?.tex;
  const titleRaw = rawPick(plot.raw.title, stem.locale);
  const title = plainMaths(titleRaw, symTex);
  const draw = (i: number) => {
    const s = plot.y[i];
    const size = sizeOf(s.as, s.width?.(env));
    const [xs, ys] = [curves.xss[i], curves.ys[i]];
    if (s.band || covered?.[i]) return null;
    if (s.as === "boxes") return <g ref={(el) => void (at.singles[i] = time ? el : null)} data-single="">{around(c, i, env, time)}</g>;
    if (s.as === "bars") {
      const real = [...ys.keys()].filter((n) => Number.isFinite(ys[n]) && Number.isFinite(xs[n]));
      return <g ref={(el) => void (at.singles[i] = time ? el : null)} data-single="">{bars(c, i, env).map(([x0, y0, x1, y1], n) => <rect key={n} data-at={time ? curves.run[real[n]] : undefined} x={x0} y={y0} width={Math.max(0.5, x1 - x0)} height={y1 - y0} data-bar="" />)}{around(c, i, env, time)}</g>;
    }
    if (s.as !== "line") return (
      <g ref={(el) => void (at.singles[i] = time ? el : null)} data-single="">
        {around(c, i, env, time)}
        {[...ys].map((v, n) => {
          const { foot, tip: [x, y] } = stemOf(c, i, n);
          const rest = restOf(c, i, n);
          if (rest === "gone") return null;
          return Number.isFinite(x + y) && <g key={n} data-at={time ? curves.run[n] : undefined} data-rest={rest}>{s.as === "stems" && !rest && <line x1={foot[0]} x2={x} y1={foot[1]} y2={y} strokeWidth={size} />}{Number.isFinite(spot(c, xs[n], v, i)[1]) && <circle cx={x} cy={y} r={dotOf(s.as, size, !!rest)} />}</g>;
        })}
      </g>
    );
    const { d } = traced(c, i);
    const cut = time && !roams(plot, i) ? `url(#${clip})` : undefined;
    const wide = s.width && { strokeWidth: size };
    return (
      <>
        {s.fill && <path d={areaOf(c, i, baseOf(c, i))} data-fill="" clipPath={cut} />}
        {s.inside && !shut && <path d={areaOf(c, i)} data-fill="" />}
        {time && !shut && !(pale && plot.y.length >= 2) && <path d={d} data-future="" data-dash={s.pattern ?? (s.dash || undefined)} style={wide} />}
        <path ref={(el) => void (at.lines[i] = el)} d={shut && roams(plot, i) ? "M0 0" : d} data-curve="" data-dash={s.pattern ?? (s.dash || undefined)} clipPath={cut} style={wide} />
        {plot.whole && !s.dash && xs.length <= 60 && [...xs].map((x, n) => {
          const p = spot(c, x, ys[n], i);
          return Number.isFinite(p[0] + p[1]) && <circle key={n} cx={p[0]} cy={p[1]} r={2.2} data-point="" />;
        })}
      </>
    );
  };
  /** With two axes the numbers have the colour of their curve, when it is the only one */
  const only = (right: boolean) => {
    const mine = plot.y.filter((s) => s.right === right && !s.band);
    return c.y2 && mine.length === 1 ? { "data-tone": mine[0].tone, "data-own": "", style: toned(stem.block.doc, mine[0].tone) } : {};
  };
  const onLeaveSvg = (e: PointerEvent<SVGSVGElement>) => {
    hideCross();
    svgLeave(e);
  };
  const picture = (
      <svg ref={svgRef} width={w * zoom} height={h * zoom} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title || plot.id} data-pulls={pulls || undefined} data-shut={shut || undefined} onPointerDown={pull} onPointerMove={pull} onPointerOver={svgOver} onPointerLeave={onLeaveSvg}>
        {time && <clipPath id={clip}><rect ref={(el) => void (at.past = el)} x={0} y={0} width={0} height={h} /></clipPath>}
        <g data-slot="stem-plot-grid">
          {c.yt.map((q) => <g key={q.v}><line x1={c.l} x2={c.r} y1={q.at} y2={q.at} data-zero={(zero && q.v === 0) || undefined} /><text x={c.l - 7} y={q.at} dy="0.34em" textAnchor="end" {...only(false)}>{q.s}</text></g>)}
          {c.round && <Round round={c.round} />}
          {c.y2?.ticks.map((q) => <text key={`r${q.v}`} x={c.r + 7} y={q.at} dy="0.34em" {...only(true)}>{q.s}</text>)}
          {c.xt.map((q) => <g key={q.v}>{(plot.log.x || !q.s) && <line x1={q.at} x2={q.at} y1={c.t} y2={c.b} />}<text x={q.at} y={h - 7} textAnchor={q.end ? "end" : "middle"}>{q.s}</text></g>)}
          {(c.small.x.length > 0 || c.small.y.length > 0 || c.y2) && <path data-small="" d={[...c.small.x.map((x) => `M${x.toFixed(1)} ${c.b}v-4`), ...c.small.y.map((y) => `M${c.l} ${y.toFixed(1)}h4`), ...(c.y2?.ticks ?? []).map((q) => `M${c.r} ${q.at.toFixed(1)}h-4`)].join("")} />}
          {c.yName && <text x={0} y={11} {...only(false)}>{c.yName}</text>}
          {c.y2?.name && <text x={w} y={11} textAnchor="end" {...only(true)}>{c.y2.name}</text>}
        </g>
        {plot.y.map((s, i) => isBand(c, i) && !covered?.[i] && !(shut && roams(plot, i)) && (
          <g key={`b${i}`} data-series={i} data-tone={s.tone} style={toned(stem.block.doc, s.tone)}>
            {time && !shut && <path d={bandPath(c, i)} data-band="ahead" />}
            <path d={bandPath(c, i)} data-band="" clipPath={time && !roams(plot, i) ? `url(#${clip})` : undefined} />
          </g>
        ))}
        <TrialCurves c={c} curves={timeCurves} pale={pale} covered={covered} shut={shut} />
        {runs.length > 0 && plot.y.map((s, i) => (
          <g key={`r${i}`} data-runs="" data-series={i} data-tone={s.tone} style={toned(stem.block.doc, s.tone)} clipPath={`url(#${clip})`}><path d={strands(plot, curves, runs, i).map((q) => traced({ ...c, curves: { ...q, x: curves.x, y: curves.y, y2: curves.y2 } }, i).d).join("")} /></g>
        ))}
        {pale && plot.y.map((s, i) => !s.band && s.as !== "boxes" && !(shut && (roams(plot, i) || s.as !== "line")) && !alike(c.curves, pale.curves, i) && (
          <g key={`p${i}`} data-pinned="" data-series={i} data-tone={s.tone} style={toned(stem.block.doc, s.tone)} clipPath={shut ? `url(#${clip})` : undefined}><path style={plot.y.length >= 2 ? { opacity: 0.5, strokeDasharray: "none" } : undefined} d={paleOf(pale, i, env)} data-as={s.as} /></g>
        ))}
        {plot.y.map((s, i) => <g key={i} data-series={i} data-tone={s.tone} style={toned(stem.block.doc, s.tone)}>{draw(i)}</g>)}
        {c.round && <g data-slot="stem-plot-grid" data-over="">{c.round.words.map((q) => <text key={q.s} x={q.x} y={q.y} textAnchor={q.anchor}>{q.s}</text>)}</g>}
        {!covered && plot.points.map(({ id }, i) => {
          const q = c.points.find((x) => x.id === id);
          return (q || plot.points.some((p) => p.moves)) && (
            <g key={id} ref={(el) => void (at.points[i] = el)} data-slot="stem-plot-point" data-series={q?.series}>
              <circle r={q?.annotation ? 0 : q?.on ?? 3.4} data-ring={q?.on ? "" : undefined} transform={q ? `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})` : AWAY} />
              <text transform={q ? `translate(${q.tx.toFixed(1)} ${q.ty.toFixed(1)})` : AWAY} textAnchor={q?.anchor ?? "middle"}>{q?.s ?? ""}</text>
            </g>
          );
        })}
        {pale && <g data-was="">{plot.y.map((s, i) => <circle key={i} data-series={i} ref={(el) => void (at.was[i] = el)} r={3.6} transform={AWAY} data-tone={s.tone} style={toned(stem.block.doc, s.tone)} />)}</g>}
        <g ref={(el) => void (at.mark = el)} data-now="">
          {!plot.y.some((s) => s.x) && !pathOf(plot) && <line ref={(el) => void (at.rule = el)} {...(c.round ? { x2: c.round.R } : { y1: c.t, y2: c.b })} />}
          {plot.y.map((s, i) => <circle key={i} data-series={i} ref={(el) => void (at.dots[i] = el)} r={ringOf(s, env) ?? (s.x ? 6 : 4)} data-ring={ringOf(s, env) ? "" : undefined} data-tone={s.tone} style={toned(stem.block.doc, s.tone)} />)}
        </g>
        <TrialDots c={c} dots={dots} shut={shut} />
        {!c.round && (
          <g ref={crossRef} data-slot="stem-plot-cross" visibility="hidden" pointerEvents="none" aria-hidden="true">
            <line ref={crossVRef} y1={c.t} y2={c.b} />
            <line ref={crossHRef} x1={c.l} x2={c.r} />
            <circle ref={crossDotRef} r={3.2} />
            <g ref={crossBoxRef}>
              <rect ref={crossBgRef} rx={3} ry={3} width={60} height={20} />
              <text ref={crossTextRef} x={6} y={13.5} />
            </g>
          </g>
        )}
      </svg>
  );
  return (
    <div data-slot="stem-plot" data-path={`plots.${plot.id}`} data-slim={c.slim ? "" : undefined} ref={plotRoot}>
      <div data-slot="stem-plot-head" data-axis={!c.round && (c.yName || c.y2?.name) ? "" : undefined}>
        {!shut && !asked && (
          <div data-slot="stem-plot-actions">
            <Button data-kind="quiet" popoverTarget={actions} aria-label={`${title || plot.id}. ${words.copyCsv}, ${words.downloadSvg}`}>•••</Button>
            <div id={actions} popover="auto" data-slot="stem-plot-menu" onToggle={(event) => {
              const menu = event.currentTarget;
              if (!menu.matches(":popover-open")) return;
              const button = menu.previousElementSibling!.getBoundingClientRect();
              // In the whole window the column is drawn larger, and lengths here are in its own pixels
              const k = zoomOf(menu);
              const [right, low, high] = [button.right / k, button.bottom / k, button.top / k];
              menu.style.left = `${Math.max(4, right - menu.offsetWidth)}px`;
              menu.style.top = `${low + menu.offsetHeight <= window.innerHeight / k ? low : high - menu.offsetHeight}px`;
            }}>
              <Button data-kind="quiet" onClick={onCopyCsv}>{copiedCsv ? words.copied : words.copyCsv}</Button>
              <Button data-kind="quiet" onClick={onDownloadSvg}>{words.downloadSvg}</Button>
            </div>
          </div>
        )}
        {titleRaw && <span data-slot="stem-plot-title"><Maths text={titleRaw} /></span>}
        {plot.kind !== "time" && (plot.now || plot.kind === "param") && plot.raw.x === undefined && plot.y.some((s) => s.mark && !s.x) && <span data-slot="stem-cursor" ref={(el) => void (at.cursor = el)} />}
        {plot.y.map((s, i) => {
          if (covered?.[i] && (asked!.guess as { curve: number }).curve !== i) return null;
          const labelRaw = rawPick(s.label, stem.locale);
          const labelPlain = plainMaths(labelRaw, symTex);
          return (
            <span key={i} data-slot="stem-plot-key" data-tone={s.tone} style={toned(stem.block.doc, s.tone)} {...keyProps(i)}>
              <i aria-hidden="true" data-dash={s.pattern ?? (s.dash || undefined)} data-as={s.band ? "band" : s.as === "line" ? undefined : s.as} />
              {s.label && (!s.tex || s.named) && !(plot.y.length === 1 && labelPlain === title) && <Named text={s.label} tex={s.tex} />} {(s.tex || !s.label) && <StemTex title={labelPlain}>{symbolOf(stem, s.src, s.tex)}</StemTex>} {s.mark && !flight(plot) && <b ref={(el) => void (at.vals[i] = el)} />}
            </span>
          );
        })}
      </div>
      {asked?.guess.kind === "sketch" && asked.guess.plot.id === plot.id ? <SketchPad c={c} asked={asked} curve={asked.guess.curve}>{picture}</SketchPad> : picture}
      <div data-slot="stem-plot-foot">
        {c.xName && <span data-slot="stem-plot-x"><Maths text={c.xNameRaw ?? c.xName} /></span>}
      </div>
    </div>
  );
}
const snapParam = (p?: Param) => (p?.step ? (v: number) => Math.round((v - (p.min ?? 0)) / p.step!) * p.step! + (p.min ?? 0) : null);
