import assert from "node:assert/strict";
import { test } from "node:test";
import { dockOf, fillOf, goesUnder, roomFor, tableFits, type Parts } from "../src/fill.ts";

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
  const tall = fillOf({ ...usual, aspect: 0.8, charts: true });
  assert.equal(tall.across, false);
  assert.equal(tall.width, 600);
});
test("many controls go beside the scene when it gets larger so, and the chart has room below it", () => {
  const many = { ...usual, dock: 320, charts: true };
  const f = fillOf(many);
  assert.ok(f.aside && f.width === 820 && goesUnder(f.spare, 0), JSON.stringify(f));
  assert.equal(fillOf({ ...many, aspect: 1.25 }).aside, false, "no room for the chart");
  assert.equal(fillOf({ ...many, stacked: true }).aside, false, "the story has its words there");
  assert.equal(fillOf({ ...many, dock: 480 }).aside, false, "the controls would not fit");
});
test("names grow with the drawing, not with its empty box", () => {
  assert.equal(fillOf({ ...usual, aspect: 0.8 }).letter, 1);
  assert.ok(fillOf({ ...usual, dock: 0 }).letter > 1.1);
});
test("charts go below the scene only where they can be read there", () => {
  const { spare } = fillOf({ ...usual, dock: 0 });
  assert.ok(goesUnder(spare, 0));
  assert.ok(!goesUnder(spare, dockOf(5, 0, false)));
});
test("the table of values is open where a large chart still fits above it", () => {
  assert.ok(tableFits({ room: 780, rows: 5, charts: 1 }));
  assert.ok(!tableFits({ room: 780, rows: 10, charts: 3 }));
});
