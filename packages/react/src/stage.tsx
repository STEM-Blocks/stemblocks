"use client";
import { mountStage } from "@sulur/stemblocks";
import { aspectOf, phoneAspect } from "@sulur/stemblocks/internal";
import { still } from "@sulur/stemblocks/still";
import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { nearBlock, said, useBlock, useSnap } from "./root.tsx";

/** The scene. Drag to turn it, click a part to name it, take a handle to move it. */
export function StemStage({ eager = false, children, style, ...props }: ComponentProps<"div"> & { /** Draws at once, for a scene that is always in sight. Otherwise it waits until the reader comes near */ eager?: boolean }) {
  const { stem, tex, words } = useBlock();
  const host = useRef<HTMLDivElement>(null);
  const help = useId();
  const doc = useSnap(stem, (s) => s.doc);
  const flat = useSnap(stem, (s) => s.mode === "2d");
  // The server sends a picture; the browser only makes one when it has to
  const [first] = useState(() => (typeof window === "undefined" ? still(stem) : ""));
  // A block far down the page is solved and drawn when the reader comes near it
  const [due, setDue] = useState(eager);
  // Before anything asks for it, so that the scene is measured once for the width it has
  useEffect(() => stem.expect(host.current!.clientWidth), [stem]);
  useEffect(() => (due ? undefined : nearBlock(stem, host.current!, (on) => on && setDue(true))), [stem, due]);
  useEffect(() => {
    if (!due) return undefined;
    let off: (() => void) | undefined;
    const forget = stem.warm(() => {
      off = mountStage(stem, host.current!, { tex, handleLabel: () => words.drag, tipWords: { arrow: words.arrow, limit: words.limit, right: words.arrowRight, left: words.arrowLeft, up: words.arrowUp, down: words.arrowDown, near: words.arrowNear, away: words.arrowAway, and: words.and, above: words.above, below: words.below, long: words.long }, cutWords: { cut: words.cut, open: words.cutOpen, limit: words.limit }, loupeWords: { lens: words.lens, limit: words.limit }, measureWords: { arrow: words.arrow, limit: words.limit, right: words.arrowRight, left: words.arrowLeft, up: words.arrowUp, down: words.arrowDown, near: words.arrowNear, away: words.arrowAway, and: words.and, above: words.above, below: words.below, long: words.long, ruler: words.ruler, protractor: words.protractor, rulerStart: words.rulerStart, rulerEnd: words.rulerEnd, protractorVertex: words.protractorVertex, protractorArmA: words.protractorArmA, protractorArmB: words.protractorArmB, planeXY: words.planeXY, planeXZ: words.planeXZ, planeYZ: words.planeYZ, snappedTo: words.snappedTo }, markLabel: () => ({ name: words.mark, help: words.markHow, at: words.markAt }) });
    });
    return () => {
      forget();
      off?.();
    };
  }, [due, stem, tex, words]);
  return (
    <div data-slot="stem-stage" style={{ "--stem-aspect": aspectOf(doc, false), "--stem-phone": phoneAspect(doc), ...style } as CSSProperties} {...props}>
      <div ref={host} data-slot="stem-scene" data-flat={flat || undefined} role="group" aria-roledescription="interactive scene" tabIndex={0} aria-label={said(stem, doc.title)} aria-describedby={help}>
        <div data-slot="stem-still" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: first }} />
      </div>
      <span id={help} data-slot="stem-said">{stem.about} {words.keys}</span>
      {children}
    </div>
  );
}
