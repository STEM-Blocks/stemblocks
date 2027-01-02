import assert from "node:assert/strict";
import { test } from "node:test";
import { asideOf, dockOf, fillOf, GAP, MIN_PLOT_HIGH, MIN_SUBPLOT_HIGH, minPlotHigh, placesFor, placesIn, plotShare, readoutsHeight, readoutsOpen, roomFor, rowOnly, sideRoomFor, tableFits, textHeight, TIGHT, UNDER, type Parts } from "../src/fill.ts";

test("a block alone on a page gets the height of the window", () => {
  assert.equal(roomFor({ window: 900, top: 16, after: 16, width: 1200 }), 868);
  assert.equal(roomFor({ window: 1080, top: 120, after: 40, width: 1200 }), 920);
});
test("in an article, in a narrow column and in a low window nothing changes", () => {
  assert.equal(roomFor({ window: 900, top: 16, after: 1400, width: 1200 }), 0, "text below it");
  assert.equal(roomFor({ window: 900, top: 2200, after: 0, width: 1200 }), 0, "far down on the page");
  assert.equal(roomFor({ window: 900, top: 16, after: 16, width: 720 }), 0, "a column");
  assert.equal(roomFor({ window: 800, top: 0, after: 0, width: 390 }), 0, "a phone");
  assert.equal(roomFor({ window: 420, top: 0, after: 0, width: 1200 }), 0, "a strip");
});

const usual: Parts = { width: 1200, room: 780, aspect: 1.6, player: 40, dock: 250, words: 350, stacked: false };
test("the scene and what stands below it fit into the window", () => {
  for (const aspect of [0.7, 1, 1.35, 1.6, 2, 3, 5]) for (const dock of [0, 120, 250, 340]) for (const width of [900, 1200, 1800]) for (const stacked of [false, true]) {
    const f = fillOf({ ...usual, aspect, dock, width, stacked });
    const below = f.aside ? 0 : f.across ? (stacked ? usual.words + dock : Math.max(usual.words, dock)) : dock;
    if (f.height > 280) assert.ok(f.height + usual.player + below <= usual.room + 1, JSON.stringify({ aspect, dock, width, f }));
    assert.ok(f.across ? f.width === width : f.width >= width * 0.5 - 1 && f.width <= width - 330, JSON.stringify({ aspect, width, f }));
    assert.ok(f.letter >= 1 && f.letter <= 1.25);
  }
});
test("a long low drawing has the whole width, and a tall one leaves it to the words and charts", () => {
  assert.equal(fillOf({ ...usual, aspect: 4 }).across, true);
  const tall = fillOf({ ...usual, aspect: 0.8, charts: [1] });
  assert.equal(tall.across, false);
  assert.ok(tall.width <= 660, String(tall.width));
});
test("controls go beside the scene when it gets larger so, or the chart below it higher", () => {
  const many = { ...usual, dock: 300, charts: [1] };
  const f = fillOf(many);
  assert.ok(f.aside && f.under && f.width === 820, JSON.stringify(f));
  assert.equal(fillOf({ ...many, dock: 480 }).aside, false, "the controls would not fit");
  assert.equal(fillOf({ ...many, column: 500 }).aside, false, "nor beside long words");
});
test("the scene gives up a little height so that two charts are in the window", () => {
  for (const room of [650, 780, 960]) for (const dock of [0, 120, 200, 300]) for (const aspect of [1, 1.4, 1.8, 2.4]) {
    const f = fillOf({ ...usual, room, dock, aspect, charts: [1, 1] });
    const alone = fillOf({ ...usual, room, dock, aspect });
    assert.ok(f.height >= 280 && Math.min(f.width, f.height * aspect) > 0.6 * Math.min(alone.width, alone.height * aspect), JSON.stringify({ room, dock, aspect, f, alone }));
    if (f.under) assert.ok(f.spare - (f.aside ? 0 : dock) >= 180, JSON.stringify({ room, dock, aspect, f }));
  }
});
test("names grow with the drawing, not with its empty box", () => {
  assert.equal(fillOf({ ...usual, aspect: 0.8 }).letter, 1);
  assert.ok(fillOf({ ...usual, dock: 0 }).letter > 1.1);
});
test("every chart has one place, in the order of the document, and the first is beside the scene where it can be", () => {
  for (const charts of [[1], [1, 1], [2, 1], [1, 1, 1, 1], [3], [1, 2, 1]]) for (const height of [0, 100, 200, 240, 460]) for (const width of [600, 820, 1250]) for (const side of [-50, 100, 200, 420, 900]) {
    const p = placesFor(charts, height ? { width, height } : undefined, side);
    assert.deepEqual([...p.under, ...p.side, ...p.low], charts.map((_, i) => i));
    assert.ok(p.under.length + p.side.length > 0 || side < 130);
    assert.ok(p.columns === 1 || (width - 24 * (p.columns - 1)) / p.columns >= 299);
  }
});
test("charts stand side by side below the scene, then in the free column, and then below the window", () => {
  const four = [1, 1, 1, 1];
  assert.deepEqual(placesFor(four, { width: 820, height: 230 }, 210), { under: [0, 1], side: [2], low: [3], columns: 2 });
  assert.deepEqual(placesFor(four, { width: 820, height: 460 }, 0), { under: [0, 1, 2, 3], side: [], low: [], columns: 2 });
  assert.deepEqual(placesFor([1, 1], { width: 820, height: 185 }, 0), { under: [0], side: [], low: [1], columns: 1 }, "too low for narrow charts, whose names take more lines");
  assert.deepEqual(placesFor([2, 1], { width: 820, height: 230 }, 0).under, [], "two charts on one axis need two rows");
});
test("what is left over goes below the scene where a step has few controls, and a wide scene has one row", () => {
  assert.deepEqual(placesIn([1, 1, 1], undefined, 210, { width: 820, height: 230 }), { under: [1, 2], side: [0], low: [], columns: 2 });
  assert.deepEqual(placesIn([1, 1], undefined, 210, { width: 820, height: 100 }), { under: [], side: [0], low: [1], columns: 1 });
  assert.deepEqual(rowOnly([1, 1, 1], { width: 648, height: 230 }, 900), { under: [], side: [0, 1], low: [2], columns: 2 });
  assert.deepEqual(rowOnly([1, 1], undefined, 210), { under: [], side: [0], low: [1], columns: 1 });
});
test("the table of values is open where the charts beside it keep their height", () => {
  assert.ok(tableFits(560, 5, 1));
  assert.ok(tableFits(450, 5, 1), "compact rows fit in tighter columns");
  assert.ok(tableFits(300, 5, 0));
  assert.ok(!tableFits(560, 10, 1));
  assert.ok(!tableFits(560, 5, 2));
});
test("the values panel opens by default on the main explore view unless explicitly folded", () => {
  assert.equal(readoutsOpen(undefined), true);
  assert.equal(readoutsOpen(true), true);
  assert.equal(readoutsOpen(false), false);
});
test("the height of a text follows its length, and a formula counts as what is seen of it", () => {
  assert.ok(textHeight("word ".repeat(60), 350) > textHeight("word ".repeat(20), 350));
  assert.equal(textHeight("{a very long formula that nobody sees}", 350), textHeight("12 mm", 350));
  assert.ok(dockOf(3, 2, false) > dockOf(1, 2, false));
});
test("stacked charts and single charts never squash below their readable minimum height", () => {
  assert.ok(MIN_PLOT_HIGH >= 172, "primary plot SVG height keeps >= 140 px plot field");
  assert.ok(MIN_SUBPLOT_HIGH >= 162, "secondary stacked subplot keeps >= 130 px plot field");
  assert.equal(minPlotHigh(0), MIN_PLOT_HIGH);
  assert.equal(minPlotHigh(1), MIN_SUBPLOT_HIGH);
  assert.equal(minPlotHigh(0, true), 112);

  // Stacked pair (e.g. cooling temps + rates) clamped even under aggressive Desk shrink (share = 0.28)
  const stacked = [
    { high: MIN_PLOT_HIGH, raw: {} },
    { high: MIN_SUBPLOT_HIGH, raw: {} },
  ];
  assert.equal(plotShare(stacked, 0.28), 1);
  assert.equal(plotShare(stacked, 0.66), 1);
  assert.equal(plotShare(stacked, 1.35), 1.35, "growing into free room is preserved");
  assert.equal(plotShare(stacked, undefined), undefined);

  // Large story plot (260 px) can shrink gently down to MIN_PLOT_HIGH, never to 65 px
  const largeSingle = [{ high: 260, raw: {} }];
  const clamped = plotShare(largeSingle, 0.28)!;
  assert.ok(Math.round(260 * clamped) >= MIN_PLOT_HIGH, String(Math.round(260 * clamped)));
  assert.equal(plotShare(largeSingle, 0.8), 0.8, "gentle shrink above floor stays proportional");

  // Explicit small author height is respected without being squashed further
  const authorSmall = [{ high: 110, raw: { high: 110 } }];
  assert.equal(plotShare(authorSmall, 0.28), 1);

  // Explicit larger author height (e.g. 190 px) shrinks at most to MIN_PLOT_HIGH
  const authorTall = [{ high: 190, raw: { high: 190 } }];
  assert.ok(Math.round(190 * plotShare(authorTall, 0.28)!) >= MIN_PLOT_HIGH);

  // Polar charts keep their round minimum (190 px)
  const polar = [{ high: 260, polar: { zero: 0, turn: 1, angles: "degrees" }, raw: {} }];
  assert.ok(Math.round(260 * plotShare(polar, 0.28)!) >= 190);
});
test("open Values height is accounted for without pushing the primary chart below the fold", () => {
  assert.equal(readoutsHeight(0), 0);
  assert.equal(readoutsHeight(5), 186);
  assert.equal(readoutsHeight(6), 216);
  assert.equal(readoutsHeight(6, true), 126);

  // Open Values sits below Plots, so even when room after Values is tight the primary chart stays in side
  assert.equal(sideRoomFor(416, true, 562), 416);
  assert.equal(sideRoomFor(40, true, 300), 130);
  assert.equal(sideRoomFor(40, false, 300), 40);
  assert.equal(sideRoomFor(40, true, 80), 80);

  // 35-cooling-d shape (units=[2], 5 readouts, 6 controls + 2 legend, 1280x900 and 1366x768)
  for (const [vw, vh] of [[1280, 900], [1366, 768]]) {
    const width = Math.min(vw - 48, 1280);
    const room = roomFor({ window: vh, top: 24, after: 24, width }) - 88;
    const dock = dockOf(6, 2, false);
    const valuesH = readoutsHeight(5);
    const aboutCol = textHeight("Two cups of coffee cool in a room by Newton's law of cooling. Cup A gets cold milk at the start; Cup B waits until minute w. Play, and compare their temperatures and heat-loss rates.", 350) + 90;
    const f = fillOf({ width, room, aspect: 1.6, player: 68, dock, words: 350, column: aboutCol + valuesH, stacked: false, charts: [2] });
    const colW = width - f.width - GAP;
    const aboutActual = textHeight("Two cups of coffee cool in a room by Newton's law of cooling. Cup A gets cold milk at the start; Cup B waits until minute w. Play, and compare their temperatures and heat-loss rates.", colW) + 90;
    const colRaw = room - (f.aside ? asideOf(dock) : 0) - aboutActual - valuesH;
    const colAbove = room - (f.aside ? asideOf(dock) : 0) - aboutActual - 40;
    const sideRoom = sideRoomFor(colRaw, true, colAbove);
    const strap = f.aside ? 0 : dock;
    const wideRow = !f.across && (f.under || colRaw < 2 * TIGHT) ? { width: f.width, height: f.spare - strap - UNDER } : undefined;
    const places = placesIn([2], wideRow, sideRoom, f.under ? undefined : { width: f.width, height: f.spare - strap - UNDER });
    assert.equal(f.across, false);
    assert.equal(f.aside, false);
    assert.deepEqual(places.side, [0], `cooling stacked plot stays visible in side at ${vw}x${vh}`);
    assert.deepEqual(places.low, [], `cooling stacked plot is not kicked to further at ${vw}x${vh}`);
  }

  // 31-compound-d shape (units=[2], 8 readouts, 4 controls): accounting for open Values keeps controls below scene instead of crowding the side column
  const compoundRoom = roomFor({ window: 900, top: 24, after: 24, width: 1232 }) - 88;
  const compoundFill = fillOf({ width: 1232, room: compoundRoom, aspect: 1.4, player: 68, dock: dockOf(4, 0, false), words: 350, column: 186 + readoutsHeight(8), stacked: false, charts: [2] });
  assert.equal(compoundFill.aside, false, "open Values prevents cramming controls + stacked plots + 8 readouts into one narrow column");

  // 36-catenary-d story shape (across wide scene at 1280x900): reserving realistic story words height frees room for answered prediction beat
  const catRoom = roomFor({ window: 900, top: 24, after: 24, width: 1232 }) - 88;
  const catStory = fillOf({ width: 1232, room: catRoom, aspect: 3.53, player: 0, dock: 109, strap: 109, words: 460, column: 316, stacked: true, charts: [1] });
  assert.equal(catStory.across, true);
  assert.equal(catStory.height, 280, "wide story scene yields extra empty height to the answered prediction step");
  assert.ok(catStory.spare >= 480, `spare ${catStory.spare} leaves room for the answered prediction step`);
});
