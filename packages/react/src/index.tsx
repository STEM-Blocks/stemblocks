"use client";
import type { Ui, UiPart } from "@sulur/stemblocks";
import { Suspense, type ComponentProps, type ReactNode } from "react";
import { Layout } from "./layout.tsx";
import { StemRoot, type StemRootProps } from "./root.tsx";

export type StemPart = UiPart;
export type StemBlockProps = Omit<StemRootProps, "children"> & {
  /** Where each part stands and how large it is: `{ legend: "over", controls: { place: "beside", width: 280 } }`. It goes before the `ui` of the document */
  ui?: Ui;
  /** Leaves parts out, for a figure in the middle of a text. The same as the place "none" */
  hide?: readonly StemPart[];
  /** Makes the title a heading of this level, for a page or a section that is about this block */
  heading?: 1 | 2 | 3 | 4 | 5 | 6;
  /** One line under the title that says what to do first. It goes while the story runs */
  hint?: ReactNode;
} & Omit<ComponentProps<"figure">, "children">;

/** A whole block: scene, player, story, controls, plots and equations, from one document. */
export function StemBlock({ doc, locale, strings, onAsk, onDocChange, renderTex, fallback, ui, hide = [], heading, hint, ...props }: StemBlockProps) {
  return (
    // A boundary of its own: on a page from a server each block wakes up by itself, the one that is touched first
    <Suspense>
      <StemRoot {...{ doc, locale, strings, onAsk, onDocChange, renderTex, fallback }}>
        <Layout ui={ui} hide={hide} heading={heading} hint={hint} {...props} />
      </StemRoot>
    </Suspense>
  );
}

export { StemDock, StemPanel } from "./layout.tsx";
export { StemMini } from "./mini.tsx";
export { StemMeasure } from "./measure.tsx";
export { StemControls, StemEquations, StemPin, StemPinned, StemPlots, StemReadouts, StemReset, StemSave } from "./panels.tsx";
export { StemTrials } from "./trials.tsx";
export { StemUnits } from "./units.tsx";
export { askOf, StemIssues, StemRoot, strings, useLive, useSnap, useStem, type Ask, type StemRootProps, type Strings } from "./root.tsx";
export { indonesian, StemLocale, type StemLocaleProps } from "./locale.tsx";
export { StemHome, StemKeys, StemLegend, StemPlayer, StemStage, StemViews } from "./scene.tsx";
export { StemLink, StemRef, StemStory, StemTex, StemValue } from "./words.tsx";
export type { AnyDoc, StemDoc, Ui, UiBox, UiPart } from "@sulur/stemblocks";
export { translate, type Dictionary } from "@sulur/stemblocks";
