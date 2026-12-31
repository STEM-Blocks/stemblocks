"use client";
import type { Mode } from "@sulur/stemblocks";
import { changeOf, told, unitText, type CLegend } from "@sulur/stemblocks/internal";
import { Button } from "@ui-sdk/react/button";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { Toggle } from "@ui-sdk/react/toggle";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import { Icon } from "./icons.tsx";
import { useLegendLink } from "./links.tsx";
import { StemSides } from "./mini.tsx";
import { MomentBar, MomentMarks, onMomentKey, SlowNote } from "./moments.tsx";
import { inLocale, orWait, useBlock, useLive, useSnap } from "./root.tsx";
import { Difference } from "./panels.tsx";
import { light, Named, Rich, StemTex, toned, unlight } from "./words.tsx";

export { StemStage } from "./stage.tsx";

/** What the colours in the scene mean. */
export function StemKeys(props: ComponentProps<"div">) {
  const { stem } = useBlock();
  useSnap(stem, (s) => s.version);
  const { keys } = stem.block;
  if (!keys.length) return null;
  return (
    <div data-slot="stem-keys" {...props}>
      {keys.map((k) => (
        <span key={k.id} data-slot="stem-key">
          <Rich parts={inLocale(k.ends[0], stem.locale)} /><i aria-hidden="true" style={{ background: k.paint }} /><Rich parts={inLocale(k.ends[1], stem.locale)} />
        </span>
      ))}
    </div>
  );
}

/** What the arrows and parts stand for, with their values now. Point at a row to find it in the scene. */
export function StemLegend(props: ComponentProps<"dl">) {
  const { stem } = useBlock();
  useSnap(stem, (s) => s.version);
  if (!stem.block.legend.length) return null;
  return (
    <dl data-slot="stem-legend" {...props}>
      {stem.block.legend.map((r, i) => <LegendRow key={`${r.node}${i}`} row={r} />)}
    </dl>
  );
}
function LegendRow({ row }: { row: CLegend }) {
  const { stem, words } = useBlock();
  // Decimals follow the largest value so far, so that the number does not jump about
  const top = useRef(0);
  const text = () => {
    if (stem.asking || row.bare) return "";
    const v = row.f(stem.env);
    top.current = Math.max(Number.isFinite(v) ? Math.abs(v) : 0, top.current);
    return orWait(stem, words, v, (row.most?.now ? "≤ " : "") + told(v, top.current || !Number.isFinite(v) ? row.digits : 1, row, stem.env, stem.locale, top.current));
  };
  const rowEl = useRef<HTMLDivElement>(null);
  useLegendLink(stem, row.node, rowEl);
  const liveRef = useLive<HTMLDivElement>(stem, (el) => {
    const s = text();
    const value = el.querySelector("dd:not([data-slot])")!;
    if (value.textContent !== s) value.textContent = s;
    // While a question lies ahead, a part that is not in the picture has no name yet. Its place stays free
    const { seen, away, last, gone } = stem.rowState(row);
    el.toggleAttribute("data-off", !seen);
    el.toggleAttribute("data-away", away);
    el.toggleAttribute("data-last", last);
    el.toggleAttribute("data-gone", gone);
  }, 100);
  const ref = (el: HTMLDivElement | null) => {
    rowEl.current = el;
    return liveRef(el);
  };
  const { seen, away, last, gone } = stem.rowState(row);
  return (
    <div ref={ref} onPointerEnter={(e) => row.node && e.pointerType === "mouse" && light(stem, row.node)} onPointerLeave={() => unlight(stem)} data-off={seen ? undefined : ""} data-away={away ? "" : undefined} data-last={last ? "" : undefined} data-gone={gone ? "" : undefined} suppressHydrationWarning data-tone={row.tone} style={toned(stem.block.doc, row.tone)}>
      <dt><i aria-hidden="true" data-sign={row.sign} /><Named text={row.label} tex={row.tex} />{row.tex && <> <StemTex>{row.tex}</StemTex></>}</dt>
      <dd suppressHydrationWarning>{text()}</dd>
      {!row.most && !row.bare && <Difference f={row.f} digits={row.digits} unit={row.unit} top={top} />}
    </div>
  );
}

/** Switches between the flat drawing, the isometric view and the full scene, and takes the model apart. Closed, it is a box and the name of the look. "Take apart" shows while there is something to take apart in the picture. */
export function StemViews(props: ComponentProps<"div">) {
  const { stem, words } = useBlock();
  const doc = useSnap(stem, (s) => s.doc);
  const mode = useSnap(stem, (s) => s.mode);
  const face = useSnap(stem, (s) => s.face);
  const apart = useSnap(stem, (s) => s.explode > 0);
  const [divides, setDivides] = useState(() => stem.divides);
  const live = useLive<HTMLDivElement>(stem, (_, s) => setDivides(s.divides), 100);
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const both = useCallback((el: HTMLDivElement | null) => {
    host.current = el;
    return live(el);
  }, [live]);
  const button = useRef<HTMLButtonElement>(null);
  // The looks stand before the button that opens them, so the focus goes to the first of them
  useEffect(() => {
    if (open) host.current?.querySelector<HTMLElement>("[data-slot=toggle], [data-slot=button]:not([data-kind=views]), [role=radio][aria-checked=true]")?.focus({ preventScroll: true });
  }, [open]);
  const quit = (e: KeyboardEvent) => {
    if (!open || e.key !== "Escape") return;
    e.stopPropagation();
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  const modes = doc.view?.modes ?? [];
  const name: Record<Mode, string> = { "2d": words.flat, iso: words.iso, "3d": words.deep };
  if (modes.length < 2 && mode === "2d" && !stem.block.scene.explodes) return null;
  const icon = mode === "2d" ? "flat" : (face ?? "box");
  return (
    <div data-slot="stem-views" data-open={open || undefined} onKeyDown={quit} {...props} ref={both}>
      {open && (
        <>
          <StemSides />
          {modes.length > 1 && (
            <SegmentedControl aria-label={words.view} value={mode} onValueChange={(v) => v && stem.look(v as Mode)}>
              <SegmentedControlIndicator />
              {modes.map((m) => <SegmentedControlItem key={m} value={m}>{name[m]}</SegmentedControlItem>)}
            </SegmentedControl>
          )}
        </>
      )}
      {(modes.length > 1 || mode !== "2d") && (
        <Button
          ref={button}
          data-kind="views"
          aria-expanded={open}
          aria-label={open ? `${words.close}: ${words.view}` : `${words.view}: ${name[mode]}`}
          title={open ? words.close : words.view}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name={open ? "close" : icon} />
          {!open && <span>{name[mode]}</span>}
        </Button>
      )}
      {divides && (
        <Toggle pressed={apart} onPressedChange={(on: boolean) => stem.explode(on ? 1 : 0)}>{apart ? words.together : words.apart}</Toggle>
      )}
    </div>
  );
}

/** The way back once a hand has moved the picture. It lies on the scene, so nothing around it makes room for it. */
export function StemHome(props: ComponentProps<typeof Button>) {
  const { stem, words } = useBlock();
  const moved = useSnap(stem, (s) => s.turned);
  if (!moved) return null;
  return <Button data-slot="button" data-kind="home" aria-label={words.home} title={words.home} onClick={() => stem.look(stem.snap.mode)} {...props}><Icon name="home" /></Button>;
}

const SPEEDS = [1, 0.5, 0.25];
/** Plays, pauses, and goes to any moment, in both directions. */
export function StemPlayer(props: ComponentProps<"div">) {
  const { stem, words } = useBlock();
  const time = useSnap(stem, (s) => s.doc.time);
  const on = useSnap(stem, (s) => s.playing);
  const speed = useSnap(stem, (s) => s.speed);
  if (!time) return null;
  return (
    <div data-slot="stem-player" {...props}>
      <Button data-kind="round" aria-label={on ? words.pause : words.play} onClick={() => stem.toggle()}><Icon name={on ? "pause" : "play"} /></Button>
      <TimeSlider />
      <SlowNote />
      <Button data-kind="quiet" aria-label={`${words.speed} ${speed}`} onClick={() => stem.setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1)}>{`${speed}×`}</Button>
      <Button data-kind="round" aria-label={words.restart} onClick={() => { stem.seek(0); stem.play(); }}><Icon name="restart" /></Button>
      <MomentBar />
    </div>
  );
}
/** Follows the clock without a render: the browser's own slider, written to when its value changes. */
function TimeSlider() {
  const { stem, words } = useBlock();
  // While a question waits there is no later moment to go to
  const waits = useSnap(stem, () => !!stem.asking);
  // A setting can make the run longer
  const d = useSnap(stem, () => stem.duration);
  const own = stem.block.doc.time?.unit ?? "s";
  useSnap(stem, (s) => s.units);
  const c = changeOf({ unit: own }, stem.spell);
  const unit = own === "1" ? "" : `\u202f${unitText(c?.unit ?? own)}`;
  const k = c?.k ?? 1;
  const digits = d * k < 2 ? 3 : d * k < 20 ? 2 : d * k < 200 ? 1 : 0;
  const { locale } = stem;
  const num = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }), [locale, digits]);
  const text = () => `${num.format(stem.t * k)}${unit}`;
  const slider = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLOutputElement>(null);
  const was = useRef({ step: -1, text: "", stuck: false });
  const root = useLive<HTMLDivElement>(stem, () => {
    const step = Math.round((stem.t / stem.duration) * STEPS);
    if (step !== was.current.step) {
      was.current.step = step;
      slider.current!.value = String(step);
      slider.current!.style.setProperty("--at", String(step / STEPS));
    }
    const now = text();
    const { stuck } = stem;
    if (now === was.current.text && stuck === was.current.stuck) return;
    was.current.text = now;
    was.current.stuck = stuck;
    clock.current!.textContent = now;
    slider.current!.toggleAttribute("data-stuck", stuck);
    slider.current!.setAttribute("aria-valuetext", stuck ? `${now}, ${words.counting}` : now);
  }, 30);
  return (
    <div data-slot="stem-time" ref={root}>
      <div data-slot="stem-track">
        <MomentMarks />
        <input ref={slider} type="range" data-slot="stem-range" min={0} max={STEPS} step={1} defaultValue={0} disabled={waits} aria-label={words.time} onKeyDown={(e) => onMomentKey(e, stem)} onChange={(e) => { stem.pause(); stem.seek((+e.currentTarget.value / STEPS) * stem.duration); }} />
      </div>
      <output ref={clock} data-slot="stem-clock" aria-live="off" suppressHydrationWarning>{text()}</output>
    </div>
  );
}
const STEPS = 500;
