/** Internal helpers shared by `@sulur/stemblocks-react`, `@sulur/stemblocks-mcp` and workspace apps. For the library itself; can change without notice. */
export { compiled, infoOf, inLocale, type CReadout, type Info, type Words } from "./block.ts";
export type { CLegend, Sign } from "./legend.ts";
export { markerOf, samplePlot, stacks, ticks, ticksAcross, type CPlot, type Curves } from "./plot.ts";
export { bars, baseOf, edges, inside, layout, open, pathOf, pointsNow, seen, spot, under, sizeOf, stretches, type Chart, type PointName } from "./chart.ts";
export { bandOf, isBand, marksOf, stemOf, type ChartMark } from "./marking.ts";
export type { Side } from "./side.ts";
export { askedOf, bend, coveredIn, knotsOf, lift, lineIn, shownTo, shutIn, STEPS, stroke, valueAt, valueOf, whole, windowOf, type Asked, type Drawn, type Guess, type Span } from "./guess.ts";
export { replyOf, type CAsk, type Shown } from "./story.ts";
export { miniLabels, mountMini, type MiniLabel } from "./mini.ts";
export type { TipWords } from "./tiphands.ts";
export type { CutWords } from "./cuthands.ts";
export type { LoupeWords } from "./loupehands.ts";
export { type CEnsemble, type Ensemble, spread, strands } from "./ensemble.ts";
export type { MeasureWords } from "./measurehands.ts";
export { nearest } from "./expr.ts";
export { activePlaneOf, defaultPoints, defaultProtractor, hitPlane, measureIssues, measureItems, nearestSnap, planeBasis, projectToPlane, protractorReading, rulerReading, scaleOf, snapPointsOf, type ActivePlane, type MeasurePoints, type SceneScale, type SnapPoint } from "./measure.ts";
export { alike, wide, type Pin, type Pinned } from "./pin.ts";
export { describeTrials, formatTrialCell, formatTrialParam, MAX_TRIALS, plotParam, trialCellValue, trialColumns, trialCurveAlike, trialDots, trialLayout, trialTimeCurves, trialUsesTime, withTrialRange, type CLogCol, type Trial, type TrialColumn, type TrialCurve, type TrialDot, type TrialLayout, type TrialPoint } from "./trials.ts";
export { eventLabel, hasAutoSlow, momentsOf, slowAt, stepMoment, visibleMoments, type EventHit, type Moment, type SlowState } from "./moments.ts";
export { describeLinks, linkFocus, sameTarget, seriesKey, termReadings, type CEquation, type CTerm, type LinkGraph, type LinkSet, type LinkSummary, type LinkTarget, type TermReading } from "./links.ts";
export { toneCss } from "./style.ts";
export { esc, fmt, math, mathSpans, partText, plain, plainMaths, rawPick, texNow, texText, unitless, unitText, withUnit, type MathOptions, type Part } from "./text.ts";
export { UI, uiOf, hasPlayback } from "./ui.ts";
export { aspectOf, phoneAspect } from "./layout.ts";
export type { Panel, Room } from "./float.ts";
/** Room for panels on the scene. It comes when it is asked for, because few blocks need it. */
export const roomFinder = () => import("./float.ts");
export { changeOf, decimals, figures, isGap, told, toldStep, topOf, typed, unitNow, type Quantity, type ShownUnits, type UnitRow } from "./shown.ts";
