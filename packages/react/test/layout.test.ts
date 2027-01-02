import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readoutsOpen, tableFits } from "../src/fill.ts";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/layout.tsx", import.meta.url), "utf8");
const panels = readFileSync(new URL("../src/panels.tsx", import.meta.url), "utf8");

test("Values panel opens by default on the main explore view unless explicitly folded", () => {
  assert.equal(readoutsOpen(undefined), true);
  assert.equal(readoutsOpen(true), true);
  assert.equal(readoutsOpen(false), false);

  // Layout delegates main-view readouts openness to readoutsOpen(box.open) without forcing closed for fill/wall/low charts
  assert.match(layout, /p === "readouts" && !now && \{ open: readoutsOpen\(box\.open\) \}/);
  assert.doesNotMatch(layout, /wall\s*&&\s*!now\s*&&\s*at\.readouts\.free/);
  assert.doesNotMatch(layout, /const table = !!fill && !places\?\.low\.length/);

  // StemPanel still hides readouts while a question beat is waiting
  assert.match(layout, /if \(\(waits && part !== "legend"\) \|\| !filled\(stem, part, only\)\) return null;/);
});

test("compact readout height fits tighter columns while still respecting chart space", () => {
  assert.ok(tableFits(450, 5, 1), "5 compact rows fit alongside 1 chart in 450 px");
  assert.ok(!tableFits(450, 8, 1), "8 rows still need more than 450 px beside 1 chart");
});

test("StemDock groups Reset and Save/Pin inside a dedicated actions wrapper with non-overlapping flex layout", () => {
  assert.match(layout, /<div data-slot="stem-dock-actions">\s*<StemReset \/>\s*\{runs && filled\(stem, "trials"\) \? <StemSave \/> : <StemPin \/>\}\s*<\/div>/);

  // Dock uses wrapping flexbox + dedicated actions wrapper instead of colliding 8-column grid tracks
  assert.match(css, /\[data-slot="stem-dock"\]\s*\{[^}]*display:\s*flex;\s*flex-wrap:\s*wrap;/);
  assert.match(css, /\[data-slot="stem-dock-actions"\]\s*\{[^}]*margin-left:\s*auto;[^}]*display:\s*inline-flex;/);
  assert.match(css, /\[data-slot="stem"\] \[data-slot="stem-dock"\] > \[data-slot="stem-dock-actions"\] > \[data-slot="button"\]\s*\{[^}]*margin:\s*0;[^}]*white-space:\s*nowrap;/);
  assert.doesNotMatch(css, /\[data-slot="stem-dock"\][^}]*grid-column:\s*[78]/);
  assert.doesNotMatch(css, /margin:\s*0\s+7\.5rem\s+0\s+0/);

  // Save this run button never wraps or spills outside its box, and keeps its text colour
  assert.match(css, /\[data-slot="button"\]\[data-kind="run"\]\s*\{[^}]*padding:\s*0\s+0\.75rem;[^}]*white-space:\s*nowrap;/);
  assert.doesNotMatch(css, /\[data-slot="button"\]:is\(\[data-kind="pin"\],\s*\[data-kind="run"\]\)/);

  // Aside / desk dock places actions cleanly below controls in a full-width flex row
  assert.match(css, /\[data-slot="stem-desk"\] > \[data-slot="stem-dock"\] > \[data-slot="stem-dock-actions"\]\s*\{[^}]*order:\s*12;[^}]*flex:\s*1\s+0\s+100%;[^}]*justify-content:\s*space-between;/);
});

test("readouts are compact, auto-fit two columns for 4+ items, and never clip at the bottom of story steps", () => {
  assert.match(css, /\[data-slot="stem-readouts"\]\s*\{[^}]*padding-bottom:\s*0\.25rem;[^}]*font-size:\s*0\.875rem;/);
  assert.match(css, /\[data-slot="stem-readouts"\]:has\(>\s*:nth-child\(4\)\)\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(min\(max\(11rem,\s*34%\),\s*100%\),\s*1fr\)\);/);
  assert.match(css, /\[data-slot="stem-readouts"\]\s*>\s*div\s*\{[^}]*padding:\s*0\.25rem\s+0;/);
  assert.match(css, /\[data-slot="stem-side"\]\s*\{[^}]*overflow:\s*visible;\s*padding-bottom:\s*0\.25rem;/);
  assert.match(css, /\[data-slot="stem-box"\]:not\(\[data-place="box"\],\s*\[data-place="over"\]\)\s*\[data-slot="stem-fold-inner"\]\s*\{[^}]*padding-bottom:\s*0\.25rem;/);
});

test("intro text at rest never clips during initial layout and tight story steps compact cleanly", () => {
  assert.match(css, /\[data-slot="stem-body"\]:not\(\[data-story\]\)\s*\[data-slot="stem-story-stage"\]\s*\{[^}]*height:\s*auto\s*!important;[^}]*overflow:\s*visible;[^}]*transition:\s*none;/);
  assert.match(css, /\[data-slot="stem-panel"\]\s*\{[^}]*padding-bottom:\s*0\.25rem;/);
  assert.match(css, /\[data-slot="stem-desk"\]\[data-tight\]\s*\[data-slot="stem-story"\]\s*\{[^}]*gap:\s*0\.5rem;/);
  assert.match(css, /\[data-slot="stem-desk"\]\[data-tight\]\s*\[data-slot="stem-option"\]\s*\{[^}]*min-height:\s*2\.25rem;/);
  assert.match(css, /@media\s*\(pointer:\s*coarse\)\s*\{[\s\S]*\[data-slot="stem-option"\],\s*\[data-slot="stem-desk"\]\[data-tight\]\s*\[data-slot="stem-option"\]\s*\{[^}]*min-height:\s*3rem;/);
});

test("layout accounts for open Values and story words height, and PlotStack clamps chart share safely", () => {
  assert.match(layout, /const valuesOpen\s*=/);
  assert.match(layout, /readoutsHeight\(stem\.block\.readouts\.length\)/);
  assert.match(layout, /sideRoomFor\(column,\s*valuesOpen,\s*columnAbove\)/);
  assert.match(layout, /words:\s*now\s*\?\s*told\.words\s*:\s*350/);
  assert.match(panels, /const share = plotShare\(plots,\s*useShare\(\),\s*compact\);/);
  assert.match(panels, /minPlotHigh\(i,\s*compact\)/);
  assert.match(panels, /q\?\.guess\.kind === "sketch" \? q\.guess\.plot\.id : null/);
  assert.match(panels, /plots\.some\(\(p\)\s*=>\s*p\.id === id\)/);
  assert.match(panels, /asked\.guess\.plot\.id === plot\.id/);
});
