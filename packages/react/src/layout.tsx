"use client";
import type { Beat, Stem, Text, Ui, UiBox, UiPart, UiPlace } from "@sulur/stemblocks";
import { aspectOf, hasPlayback, rawPick, roomFinder, stacks, uiOf, UI } from "@sulur/stemblocks/internal";
import { Button } from "@ui-sdk/react/button";
import { useEffect, useId, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { asideOf, dockOf, GAP, placesIn, readoutsHeight, readoutsOpen, rowOnly, sideRoomFor, tableFits, textHeight, TIGHT, UNDER, WIDE } from "./fill.ts";
import { Desk, Larger, useFill } from "./fit.tsx";
import { StemFold } from "./fold.tsx";
import { Icon } from "./icons.tsx";
import { StemControls, StemEquations, StemPin, StemPinned, StemPlots, StemReadouts, StemReset, StemSave } from "./panels.tsx";
import { StemMini } from "./mini.tsx";
import { StemMeasure } from "./measure.tsx";
import { StemTrials } from "./trials.tsx";
import { inLocale, nearBlock, said, useBlock, useSnap } from "./root.tsx";
import { StemHome, StemKeys, StemLegend, StemPlayer, StemStage, StemViews } from "./scene.tsx";
import { Tools, useSeat } from "./seat.tsx";
import { StemUnits } from "./units.tsx";
import { Named, StemStory } from "./words.tsx";

/** Parts with a name and a button that folds them. The others are only what they are. */
const FOLDS = ["controls", "legend", "trials", "readouts", "plots", "equations", "units"] as const;
type Folding = (typeof FOLDS)[number];
const folds = (p: UiPart): p is Folding => (FOLDS as readonly string[]).includes(p);
/** What a beat of the story picks from. A legend belongs to the picture and stays whole. */
type Only = Partial<Record<Folding, readonly string[]>>;

function filled(stem: Stem, part: Folding, only?: readonly string[]): boolean {
  const { doc, legend, readouts } = stem.block;
  const some = (names: readonly string[]) => names.some((n) => !only || only.includes(n));
  if (part === "units") return stem.units().length > 0;
  if (part === "legend") return legend.length > 0;
  if (part === "readouts") return some(readouts.map((r) => r.id));
  if (part === "controls") return (!only && !!doc.cases) || some(Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden).map(([n]) => n));
  if (part === "trials") {
    const params = doc.params ?? {};
    if (!Object.keys(params).length) return false;
    if (only) return only.length > 0 || stem.trials.length > 0;
    return Object.values(params).some((p) => !p.hidden);
  }
  return some(Object.keys(doc[part] ?? {}));
}
function inside(part: Folding, only?: readonly string[], large = false): ReactNode {
  if (part === "controls") return <StemControls only={only} />;
  if (part === "legend") return <StemLegend />;
  if (part === "trials") return <StemTrials />;
  if (part === "readouts") return <StemReadouts only={only} />;
  if (part === "units") return <StemUnits />;
  if (part === "plots") return <StemPlots only={only} large={large} />;
  return <StemEquations only={only} />;
}
const sized = ({ width, height, columns, x, y }: UiBox) => {
  const out: Record<string, string> = {};
  if (width) out["--stem-w"] = `${width}px`;
  if (height) out["--stem-h"] = `${height}px`;
  if (columns) out["--stem-cols"] = String(Math.max(1, Math.round(columns)));
  if (x !== undefined) out.left = `${x * 100}%`;
  if (y !== undefined) out.top = `${y * 100}%`;
  return out as CSSProperties;
};

/**
 * One part of the interface with its name, at the place and size you give it. Put it anywhere inside
 * StemRoot. With `place="over"` inside StemStage it floats on the scene, and readers can drag it.
 */
export function StemPanel({ part, only, runs, place, at, x, y, width, height, size, columns, order: _, open, fold = true, move = true, style, ...props }: { part: Folding; only?: readonly string[]; /** The page also has the table of saved runs: the controls then save a run in place of pinning a setting */ runs?: boolean } & UiBox & Omit<ComponentProps<"div">, "part">) {
  const { stem, words } = useBlock();
  useSnap(stem, (s) => s.doc);
  const own = useSnap(stem, (s) => s.folds[part]);
  const waits = useSnap(stem, () => !!stem.asking);
  const trialCount = useSnap(stem, () => (part === "trials" ? stem.trials.length : 0));
  // What stands here could answer the question. The legend leaves its values out, and keeps the page still
  if ((waits && part !== "legend") || !filled(stem, part, only)) return null;
  const body = <>{inside(part, only)}{part === "controls" && place !== "box" && <><StemReset />{runs && filled(stem, "trials") ? <StemSave /> : <StemPin />}</>}</>;
  const word = part === "readouts" ? words.values : words[part];
  const name = word[0].toLocaleUpperCase(stem.locale) + word.slice(1);
  return (
    <div data-slot="stem-box" data-part={part} data-place={place} data-size={size} data-columns={columns ? Math.max(1, Math.round(columns)) : undefined} style={{ ...sized({ width, height, columns, x, y }), ...style }} {...props}>
      {fold ? (
        <StemFold open={own ?? open ?? (part !== "trials")} onOpenChange={(on) => stem.fold(part, on)} trigger={<><Icon name="more" />{name}{trialCount > 0 && <span data-slot="stem-trials-badge">({trialCount})</span>}</>} triggerProps={{ "data-kind": "more" }}>{body}</StemFold>
      ) : body}
      {place === "over" && move && <Grip name={name} />}
    </div>
  );
}
/** Drags a panel over the scene, by mouse, thumb or arrow keys, and never out of it. */
function Grip({ name }: { name: string }) {
  const { words } = useBlock();
  const at = useRef({ x: 0, y: 0, px: 0, py: 0 });
  const to = (el: HTMLElement, dx: number, dy: number) => {
    const box = el.closest<HTMLElement>("[data-slot=stem-box]")!;
    const [b, s] = [box.getBoundingClientRect(), box.closest("[data-slot=stem-stage]")!.getBoundingClientRect()];
    const keep = (d: number, low: number, high: number) => Math.min(Math.max(d, Math.min(low, 0)), Math.max(high, 0));
    at.current.x += keep(dx, s.left - b.left, s.right - b.right);
    at.current.y += keep(dy, s.top - b.top, s.bottom - b.bottom);
    box.style.translate = `${at.current.x}px ${at.current.y}px`;
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    [at.current.px, at.current.py] = [e.clientX, e.clientY];
  };
  const drag = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    to(e.currentTarget, e.clientX - at.current.px, e.clientY - at.current.py);
    [at.current.px, at.current.py] = [e.clientX, e.clientY];
  };
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    to(e.currentTarget, d[0], d[1]);
  };
  return <Button data-kind="grip" aria-label={`${name}. ${words.move}`} onPointerDown={down} onPointerMove={drag} onKeyDown={key}><i aria-hidden="true" /></Button>;
}

/** A strip of parts under a picture. The names stand in one row, and what is open stands below it. */
export function StemDock({ parts, only, page, runs = parts.includes("trials"), ...props }: { parts: readonly Folding[]; only?: Only; page?: Ui; /** The table of saved runs is on the page, here or elsewhere */ runs?: boolean } & ComponentProps<"div">) {
  const { stem } = useBlock();
  const doc = useSnap(stem, (s) => s.doc);
  const waits = useSnap(stem, () => !!stem.asking);
  const all = parts.filter((p) => (!waits || p === "legend") && filled(stem, p, only?.[p]));
  // A pin of the document has its name here, also in a beat without controls
  const pinned = useSnap(stem, () => !!stem.pinned || !!stem.ensemble);
  if (!all.length && !pinned) return null;
  return (
    <div data-slot="stem-dock" {...props}>
      {all.map((p) => {
        const { free: _, ...box } = uiOf(doc, p, page);
        return <StemPanel key={p} part={p} only={only?.[p]} {...box} place="box" />;
      })}
      {all.includes("controls") && (
        <div data-slot="stem-dock-actions">
          <StemReset />
          {runs && filled(stem, "trials") ? <StemSave /> : <StemPin />}
        </div>
      )}
      <StemPinned />
    </div>
  );
}

type LayoutProps = { ui?: Ui; hide: readonly UiPart[]; heading?: 1 | 2 | 3 | 4 | 5 | 6; hint?: ReactNode } & ComponentProps<"figure">;
/** The whole block, with each part at its place. */
export function Layout({ ui, hide, heading, hint, style, ...props }: LayoutProps) {
  const { stem } = useBlock();
  const doc = useSnap(stem, (s) => s.doc);
  const beat = useSnap(stem, (s) => s.beat);
  const waits = useSnap(stem, () => !!stem.asking);
  const title = useId();
  const Title = heading ? (`h${heading}` as const) : "div";
  const body = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width >= WIDE));
    observer.observe(body.current!);
    return () => observer.disconnect();
  }, []);
  // Folding the plots leaves the width of the scene alone.
  const many = useMemo(() => stacks(stem.block.plots).length >= 3, [stem.block]);
  const playback = useMemo(() => hasPlayback(stem.block), [stem.block]);
  const scene = doc.ui?.scene || ui?.scene ? { ...doc.ui?.scene, ...ui?.scene } : undefined;
  const seat = useSeat({ full: scene?.full !== false, float: scene?.float !== false });
  /** The whole window, with a column beside the scene */
  const wall = seat.at === "full" && innerWidth >= WIDE;
  const at = Object.fromEntries(UI.map((p) => [p, hide.includes(p) || (p === "player" && !playback) ? { place: "none" as const, free: false } : uiOf(doc, p, ui, (room || wall) && beat === null)])) as Record<UiPart, ReturnType<typeof uiOf>>;
  const parts = (place: UiPlace) => UI.filter((p) => at[p].place === place).sort((a, b) => (at[a].order ?? 0) - (at[b].order ?? 0));
  // What the story shows now. Without its words there is nothing to follow, so everything stays
  const now = at.story.place !== "none" && beat !== null ? stem.block.say.find((x) => x.beat.id === beat)?.show : undefined;
  // A chart that the reader draws in stands with its question
  const ask = now && stem.block.say.find((x) => x.beat.id === beat)?.ask;
  const drawn = ask?.guess?.kind === "sketch" ? ask.guess.plot.id : undefined;
  const only: Only = now ? { controls: now.params, trials: now.params, readouts: now.readouts, plots: now.plots.filter((p) => p !== drawn), equations: now.equations } : {};
  const runs = at.trials.place !== "none";
  const put = (p: UiPart): ReactNode => {
    if (folds(p)) {
      const { free: _, ...box } = at[p];
      return <StemPanel key={p} part={p} only={only[p]} runs={runs} {...box} {...(p === "plots" && places && { only: idsOf(places.side) })} {...(p === "readouts" && !now && { open: readoutsOpen(box.open) })} />;
    }
    const part = {
      title: <Title id={title} data-slot="stem-title"><Named text={doc.title} /></Title>,
      views: <StemViews />, mini: <StemMini />, keys: <StemKeys />, player: <StemPlayer />, story: <StemStory />,
    }[p];
    const { place, size, ...box } = at[p];
    if (place !== "over" && !size && !box.width && !box.height) return <Bare key={p}>{part}</Bare>;
    return <div key={p} data-slot="stem-box" data-part={p} data-place={place} data-size={size} data-bare="" style={sized(box)}>{part}</div>;
  };
  // Title and views share a line, other parts above the scene have a row of their own
  const above = parts("above");
  const mini = useSnap(stem, () => !!stem.mini);
  // Panels on the scene wait below its place while the scene is in a corner
  const over = parts("over").filter((p) => p !== "mini" || mini);
  // Where the scene is full a panel stands below it
  const [low, setLow] = useState<readonly UiPart[]>([]);
  const boxed = parts("box");
  // Open charts can sit below the introduction when the rest of
  // that column is unused. Leave ordered, sized and page-placed panels alone.
  const charts = at.plots;
  if (room && beat === null && charts.place === "below" && ui?.plots === undefined &&
      charts.fold === false && !charts.height && charts.order === undefined && !charts.columns && !charts.width &&
      parts("beside").every((p) => p === "story" || (p === "readouts" && at[p].free) || (folds(p) && !filled(stem, p)))) {
    charts.place = "beside";
  }
  // The host may have put controls here to keep them in the first screen.
  if (charts.free && charts.place === "beside") charts.order ??= (at.controls.order ?? 0) + 1;
  if (at.readouts.free && at.readouts.place === "beside") at.readouts.order ??= Math.max(at.controls.order ?? 0, charts.order ?? 0) + 1;
  const beside = parts("beside");
  const side = now && !waits ? (["plots", "equations", "readouts"] as const).filter((p) => at[p].free) : [];
  const away = seat.at === "float";
  const automatic = room && !!now && !scene && at.story.free;
  const shape = useMemo(() => automatic ? stem.storyAspect : undefined, [automatic, stem, doc]);
  // A wide stage loses the empty bands above and below. Only a very long one goes over the words: beside them it would be a strip
  const long = shape !== undefined && shape > 1.7;
  const across = long && shape > 2.6;
  // At rest a low picture gets more of the width, or it would be a strip
  const strip = !now && !scene && aspectOf(doc, false) > 2;
  // Alone on a page, a block has the height of the window for the scene and its charts. A size from the author or the page goes first
  const told = useMemo(() => storyNeeds(stem), [stem.block, stem.locale]);
  const piles = stacks(stem.block.plots.filter((p) => !now || only.plots!.includes(p.id)));
  const units = piles.map((pile) => pile.length);
  const placed = at.plots.free && beside.includes("plots");
  const aboutIn = (width: number) => textHeight(rawPick(doc.about, stem.locale), width) + 90;
  const valuesOpen = !now && beside.includes("readouts") && filled(stem, "readouts") && readoutsOpen(at.readouts.open);
  const valuesH = valuesOpen ? readoutsHeight(stem.block.readouts.length) : FOLD;
  const fill = useFill(body, {
    on: room && seat.at === "page" && !scene?.height && !scene?.share && beside.length > 0,
    aspect: shape ?? (now ? stem.storyAspect : aspectOf(doc, false)), dock: now ? told.dock : undefined, strap: now ? told.strap : undefined, words: now ? told.words : 350, column: (now ? told.column : aboutIn(350)) + (now ? FOLD : valuesH), charts: !at.plots.free ? NONE : now ? told.charts : placed ? units : NONE,
    of: `${doc.id} ${stem.snap.version} ${!!now}`,
  });
  const aside = !!fill?.aside;
  /** On a wall the controls stay in sight above the charts, which scroll */
  const inDesk = aside || (wall && !now);
  /** The strip with the controls in this step, and its height where it stands below the scene */
  const bar = !fill ? 0 : now ? dockOf(at.controls.place === "box" ? now.params.length : 0, legendOf(stem), !!stem.pinned) : fill.dock;
  const strap = aside ? 0 : bar;
  // Each chart has its place, and none is folded. What finds no room in the window goes on below it
  const shows = !!fill && at.plots.free && (now ? side.includes("plots") : beside.includes("plots")) && piles.length > 0;
  /** Below a wide scene, at rest: the controls, the words and the charts stand in three columns */
  const trio = !!fill?.across && !now && shows && fill.width >= 1100;
  const about = fill ? aboutIn(fill.across ? 350 : fill.all - fill.width - GAP) : 0;
  const columnAbove = !fill ? 0 : fill.across ? fill.spare - UNDER - about : fill.room - (aside ? asideOf(bar) : 0) - (now ? told.of(beat!, fill.all - fill.width - GAP) + 70 * now.equations.length : about) - FOLD;
  const column = !fill ? 0 : fill.across ? fill.spare - UNDER - about - (valuesOpen && !trio ? valuesH : 0) : fill.room - (aside ? asideOf(bar) : 0) - (now ? told.of(beat!, fill.all - fill.width - GAP) + 70 * now.equations.length : about) - (now ? FOLD : valuesH);
  const firstNeed = (units[0] ?? 1) * TIGHT;
  const wideRow = !fill ? undefined
    // Long words or open values leave the column no room for a chart. Then it goes below the scene, if this step has few controls
    : !fill.across && (fill.under || column < firstNeed) ? { width: fill.width, height: fill.spare - strap - UNDER }
    : fill.across && (now || trio) ? { width: fill.width * (now ? 0.54 : 0.4), height: fill.spare - UNDER - (now ? strap : 0) } : undefined;
  const sideRoom = sideRoomFor(column, valuesOpen, columnAbove);
  // In steps with fewer controls charts that are left over may have room below the scene
  const places = !shows ? undefined : fill.across ? rowOnly(units, wideRow, sideRoom) : placesIn(units, wideRow, sideRoom, fill.under ? undefined : { width: fill.width, height: fill.spare - strap - UNDER });
  const under = !fill?.across && !!places?.under.length;
  // Below a wide scene the row of charts is beside the words, and there is no other column
  if (places && fill!.across) {
    if (wideRow) places.low = [...places.side.splice(places.under.length ? 0 : 1), ...places.low];
    places.side = [...places.under.splice(0), ...places.side];
  }
  const idsOf = (which: readonly number[]) => which.flatMap((i) => piles[i].map((p) => p.id));
  /** In a step the values are named, but a chart comes first */
  const shut = !!places && !!now && places.side.length > 0 && !fill!.across && (places.low.length > 0 || !tableFits(column, now.readouts.length, places.side.reduce((n, i) => n + units[i], 0)));
  const wider = fill ? fill.across : across;
  const right = places ? side.filter((p) => p !== "plots" || places.side.length > 0) : side;
  const letter = fill ? Math.min(fill.letter, 1.2) : 1;
  const top = above.filter((p) => !folds(p));
  const wide = scene?.share ? Math.min(Math.max(scene.share, 0.3), 0.85) : undefined;
  const more = now ? parts("more").filter((p) => p === "units" || !at[p].free) : parts("more");
  const dock = <StemDock parts={boxed.filter(folds)} only={only} page={ui} runs={runs} />;
  return (
    <figure
      data-slot="stem" data-stem={doc.id} id={doc.id} aria-labelledby={at.title.place === "none" ? undefined : title}
      style={{ ...(wide && { "--stem-share": `${wide}fr`, "--stem-rest": `${1 - wide}fr` }), ...(scene?.height && { "--stem-high": `${scene.height}px` }), ...style } as CSSProperties} {...props} {...seat.figure}
    >
      {(top.length > 0 || seat.buttons) && (
        <div data-slot="stem-top">
          {top.map((p) => (p === "views" ? <Tools key={p}>{put(p)}<StemMeasure />{seat.buttons}</Tools> : put(p)))}
          {!top.includes("views") && <Tools><StemMeasure />{seat.buttons}</Tools>}
        </div>
      )}
      {hint && beat === null && <p data-slot="stem-hint">{hint}</p>}
      {above.filter(folds).map(put)}
      <div ref={body} data-slot="stem-body" data-many={many && !charts.columns && (charts.free || charts.place === "beside") || undefined} data-story={now ? "" : undefined} data-across={(wider && !!now) || undefined} data-fill={fill ? (fill.across ? "across" : fill.under || under ? "under" : "beside") : undefined} data-trio={trio || undefined} data-long={long || undefined} data-low-scene={strip || undefined} style={{ ...(shape && { "--stem-story-aspect": shape }), ...(fill && { "--stem-fill-w": `${fill.width}px`, "--stem-fill-h": `${fill.height}px`, "--stem-letter": fill.letter, ...(((now && fill.across) || !!places?.low.length) && { "--stem-fill-all": `${fill.room}px` }) }) } as CSSProperties} data-turned={scene?.side === "right" || undefined}>
        <div data-slot="stem-show" data-frame={scene?.frame === false ? "none" : undefined}>
          {seat.place}
          <div data-slot="stem-screen" ref={seat.screen} {...seat.box}>
            {seat.bar}
            <StemStage data-wide-story={long && seat.at === "page" || undefined} data-high={scene?.height ? "" : undefined}>
              {over.length > 0 && !away && <Over parts={over} at={at} put={put} low={low} setLow={setLow} />}
              <StemHome />
            </StemStage>
            {boxed.filter((p) => !folds(p)).map(put)}
          </div>
          {over.some((p) => away || low.includes(p)) && (
            <div data-slot="stem-low">
              {over.filter((p) => away || low.includes(p)).map((p) => {
                const { free: _, ...box } = at[p];
                return folds(p) ? <StemPanel key={p} part={p} only={only[p]} runs={runs} {...box} place="below" /> : put(p);
              })}
            </div>
          )}
          {!inDesk && dock}
        </div>
        {under && (
          <Desk key={`under ${beat}`} on fill={fill!.below + (strap && strap + 8)} letter={letter} under columns={places!.columns}>{inside("plots", idsOf(places!.under), true)}</Desk>
        )}
        {beside.length + side.length > 0 && (
          <Desk on={room && (beat === null || !!fill) && seat.at !== "full"} fill={fill ? fill.below + (fill.across && now ? strap : 0) : undefined} letter={letter} of={`${beat} ${!!fill} ${under}`} columns={places && fill?.across ? Math.min(2, places.side.length) : undefined}>
            {beside.filter((p) => p === "story").map(put)}
            {inDesk && dock}
            {beside.filter((p) => p !== "story" && !(p === "plots" && places && !places.side.length)).map(put)}
            {right.length > 0 && (
              <div key={beat} data-slot="stem-side">{right.map((p) => (p === "readouts" && shut ? <StemPanel key={p} part={p} only={only[p]} place="beside" open={false} /> : <Bare key={p}>{inside(p, p === "plots" && places ? idsOf(places.side) : only[p], room && !wider)}</Bare>))}</div>
            )}
            {places && places.low.length > 0 && <Further names={places.low.flatMap((i) => piles[i].map((p) => said(stem, p.raw.title) || p.id))} />}
          </Desk>
        )}
      </div>
      {parts("below").map(put)}
      <More parts={more} put={put} />
      {places && places.low.length > 0 && <Larger letter={letter}><div key={beat} data-slot="stem-further">{inside("plots", idsOf(places.low), true)}</div></Larger>}
    </figure>
  );
}
const legendOf = (stem: Stem) => stem.block.legend.length;
/** Height of a folded part in the column, such as the values */
const FOLD = 40;
const NONE: readonly number[] = [];
/** What the story needs in any of its steps, so that the scene and the charts keep their place from the first one on. */
function storyNeeds(stem: Stem): { /** The highest strip of controls, and the highest one that stands with charts */ dock: number; strap: number; /** The charts of the step that has most */ charts: readonly number[]; /** Height of the words and equations in the fullest step with charts */ column: number; /** Height of the words in the fullest step below a wide scene */ words: number; of: (beat: string, width: number) => number } {
  const { say, plots, learn } = stem.block;
  // The steps, the title and the words, and what a question brings with its answer
  const last = say.at(-1)?.beat;
  const needs = (beat: Beat<number>, width = 350) => {
    const { title, say: words, ask } = beat;
    const text = (x: Text | undefined, less = 0) => (x === undefined ? 0 : textHeight(rawPick(x, stem.locale), width - less));
    // The last step sums up what was learned
    const short = beat === last ? learn.reduce((n, l) => n + 12 + textHeight(inLocale(l.idea, stem.locale).map((q) => (typeof q === "string" ? q : "xxxxx")).join(""), width), 40) : 0;
    return 60 + short + text(title) + text(words)
    + (ask ? 30 + text(ask.question) + (ask.options ?? []).reduce((n, o) => n + text(o.text, 30) + 26, 0) + Math.max(0, ...[...(ask.options ?? []).map((o) => text(o.reply)), ...(ask.replies ?? []).map((o) => text(o.text))]) : 0);
  };
  const steps = say.map(({ beat, show }) => ({ dock: dockOf(show.params.length, legendOf(stem), !!beat.pin), charts: stacks(plots.filter((p) => show.plots.includes(p.id))).map((pile) => pile.length), column: needs(beat) + 70 * show.equations.length, words: needs(beat, 500) + 70 * show.equations.length }));
  const drawn = steps.filter((s) => s.charts.length);
  const most = (list: readonly { dock: number }[]) => Math.max(0, ...list.map((s) => s.dock));
  return { dock: most(steps), strap: most(drawn), charts: drawn.reduce((a, s) => (s.charts.length > a.length ? s.charts : a), NONE), column: Math.max(200, ...(drawn.length ? drawn : steps).map((s) => s.column)), words: Math.min(460, Math.max(320, ...steps.map((s) => s.words))), of: (id, width) => needs(say.find((x) => x.beat.id === id)!.beat, width) };
}
/** Names the charts that stand below the window, and leads there. */
function Further({ names }: { names: readonly string[] }) {
  return <Button data-kind="more" data-of="further" onClick={(e) => e.currentTarget.closest("[data-slot=stem]")!.querySelector("[data-slot=stem-further]")?.scrollIntoView({ block: "nearest" })}><Icon name="more" /><span>{names.join(", ")}</span></Button>;
}
const Bare = ({ children }: { children: ReactNode }) => children;

/** What floats on the scene. Parts at the same corner stand under each other. */
function Over({ parts, at, put, low, setLow }: { parts: readonly UiPart[]; at: Record<UiPart, UiBox>; put: (p: UiPart) => ReactNode; low: readonly UiPart[]; setLow: (f: (was: readonly UiPart[]) => readonly UiPart[]) => void }) {
  const free = (p: UiPart) => at[p].x !== undefined || at[p].y !== undefined;
  const corner = (p: UiPart) => (free(p) ? undefined : (at[p].at ?? "auto"));
  const auto = parts.filter((p) => corner(p) === "auto");
  const corners = [...new Set(parts.map(corner).filter((c) => c !== undefined && c !== "auto"))];
  const root = useRooms(auto, low, setLow);
  return (
    <div ref={root} data-slot="stem-over">
      {corners.map((c) => <div key={c} data-slot="stem-corner" data-at={c}>{parts.filter((p) => corner(p) === c).map(put)}</div>)}
      {parts.filter(free).map(put)}
      {auto.filter((p) => !low.includes(p)).map((p) => <div key={p} data-slot="stem-float" data-of={p}>{put(p)}</div>)}
    </div>
  );
}
/**
 * Puts panels where the scene is empty. It looks again when a size, a setting, the view or the beat has
 * changed and come to rest, and a panel only moves when another place is clearly better.
 */
function useRooms(auto: readonly UiPart[], low: readonly UiPart[], setLow: (f: (was: readonly UiPart[]) => readonly UiPart[]) => void) {
  const { stem } = useBlock();
  const root = useRef<HTMLDivElement>(null);
  const sizes = useRef(new Map<UiPart, { w: number; h: number }>());
  const names = auto.join();
  const gone = low.join();
  useEffect(() => {
    const el = root.current;
    if (!el || !names) return undefined;
    const all = names.split(",") as UiPart[];
    const floats = () => new Map([...el.querySelectorAll<HTMLElement>(":scope > [data-slot=stem-float]")].map((f) => [f.dataset.of as UiPart, f]));
    let late: ReturnType<typeof setTimeout> | undefined;
    let seen = false;
    let off = false;
    let key = "";
    const state = () => {
      const s = stem.snap;
      return [Object.values(s.params).join(), s.mode, s.face, s.beat, s.version, s.explode, !!stem.asking].join("|");
    };
    const place = async () => {
      const { roomFor, CROWDED } = await roomFinder();
      const [w, h] = [el.clientWidth, el.clientHeight];
      const boxes = floats();
      // On a phone they stand below the scene by themselves
      if (off || !w || !h || [...boxes.values()].some((f) => getComputedStyle(f).position === "static")) return;
      for (const [p, f] of boxes) if (f.offsetWidth && f.offsetHeight) sizes.current.set(p, { w: f.offsetWidth, h: f.offsetHeight });
      // Where a reader has put one, it stays
      const held = (p: UiPart) => !!boxes.get(p)?.querySelector<HTMLElement>("[data-slot=stem-box]")?.style.translate;
      const list = all.filter((p) => sizes.current.has(p) && !held(p) && (!boxes.has(p) || boxes.get(p)!.offsetWidth > 0));
      const rooms = roomFor(stem, list.map((p) => {
        const f = boxes.get(p);
        return { ...sizes.current.get(p)!, ...(f?.dataset.ready !== undefined && { was: { x: f.offsetLeft, y: f.offsetTop } }) };
      }), w, h);
      const down = list.filter((p, i) => rooms[i].covers > (boxes.has(p) ? CROWDED : CROWDED / 2));
      list.forEach((p, i) => {
        const f = boxes.get(p);
        if (!f || down.includes(p)) return;
        f.style.left = `${rooms[i].x}px`;
        f.style.top = `${rooms[i].y}px`;
        // The first time it appears there, later it glides
        if (f.dataset.ready === undefined) requestAnimationFrame(() => (f.dataset.ready = ""));
      });
      setLow((was) => (was.length === down.length && was.every((p) => down.includes(p)) ? was : down));
    };
    const soon = (ms: number) => {
      clearTimeout(late);
      if (seen) late = setTimeout(place, ms);
    };
    const sized = new ResizeObserver(() => soon(80));
    sized.observe(el);
    floats().forEach((f) => sized.observe(f));
    const stop = stem.subscribe(() => {
      const now = state();
      if (now === key) return;
      key = now;
      soon(350);
    });
    const leave = nearBlock(stem, el, (on) => {
      seen = on;
      if (on) soon(0);
    });
    return () => {
      off = true;
      clearTimeout(late);
      sized.disconnect();
      stop();
      leave();
    };
  }, [stem, names, gone, setLow]);
  return root;
}
/** Values, plots and equations, one click away. */
function More({ parts, put }: { parts: readonly UiPart[]; put: (p: UiPart) => ReactNode }) {
  const { stem, words } = useBlock();
  const [open, setOpen] = useState(false);
  const plain = parts.filter(folds).filter((p) => filled(stem, p));
  const rest = parts.filter((p) => !folds(p));
  if (!plain.length && !rest.length) return null;
  const names = new Intl.ListFormat(stem.locale === "en" ? "en-GB" : stem.locale).format(plain.map((p) => (p === "controls" || p === "legend" || p === "trials" || p === "units" ? words[p].toLocaleLowerCase(stem.locale) : p === "readouts" ? words.values : words[p])));
  return (
    <div data-slot="stem-more">
      <StemFold open={open} onOpenChange={setOpen} trigger={<><Icon name="more" />{open ? words.less : words.more} {names}</>} triggerProps={{ "data-kind": "more" }}>
        <div data-slot="stem-rest">
          {(["plots", "equations", "readouts", "controls", "legend", "trials", "units"] as const).filter((p) => plain.includes(p)).map((p) => <Bare key={p}>{inside(p)}</Bare>)}
          {rest.map(put)}
        </div>
      </StemFold>
    </div>
  );
}
