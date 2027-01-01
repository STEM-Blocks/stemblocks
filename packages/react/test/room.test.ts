import assert from "node:assert/strict";
import { test } from "node:test";
import { LEAST, nextShare } from "../src/room.ts";

/** A column with fixed words, and charts that follow their share down to a lowest height. */
const settle = (room: number, words: number, tall: readonly number[], least = 92) => {
  let share: number | undefined;
  for (let n = 0; n < 12; n++) {
    const charts = tall.reduce((sum, h) => sum + Math.round(Math.max(least, h * (share ?? 1))), 0);
    const next = nextShare({ height: words + charts, room, charts, share });
    if (next === null) return { share: share ?? 1, height: words + charts };
    share = next;
  }
  throw new Error("It never comes to rest");
};
test("charts share the height that is left, and stand as they like where there is enough", () => {
  assert.equal(settle(900, 300, [148, 148]).share, 1);
  const { share, height } = settle(700, 420, [300, 148]);
  assert.ok(share < 1 && height <= 700 && height > 650, `${share} ${height}`);
});
test("where even the lowest charts do not fit, they stay readable and the search ends", () => {
  const { share, height } = settle(400, 420, [148, 148]);
  assert.equal(share, LEAST);
  assert.equal(height, 420 + 2 * 92);
});
test("a little free room moves nothing, and a lot is given back", () => {
  assert.equal(nextShare({ height: 690, room: 700, charts: 300, share: 0.6 }), null);
  assert.ok(nextShare({ height: 500, room: 700, charts: 300, share: 0.6 })! > 0.6);
  assert.equal(nextShare({ height: 500, room: 700, charts: 0 }), null);
});
test("a chart whose names go beside it when it gets narrow does not chase its own height", () => {
  const column = (share: number) => 420 + Math.round(300 * share) + Math.round(148 * share) + (share < 0.75 ? 0 : 60);
  let [share, high] = [1, Infinity];
  for (let n = 0; ; n++) {
    assert.ok(n < 16, "It never comes to rest");
    const height = column(share);
    if (height > 750) high = Math.min(high, share);
    const next = nextShare({ height, room: 750, charts: Math.round(300 * share) + Math.round(148 * share), share, high });
    if (next === null) break;
    share = next;
  }
  assert.ok(column(share) <= 750, `${share} ${column(share)}`);
});
test("in a block that fills the window charts grow into the free height, and stop at their highest share", () => {
  const next = nextShare({ height: 500, room: 700, charts: 200, most: 2 });
  assert.ok(next! > 1.9 && next! <= 2, String(next));
  assert.equal(nextShare({ height: 600, room: 900, charts: 300, share: 2, most: 2 }), null);
  assert.equal(nextShare({ height: 800, room: 700, charts: 200, share: 0.66, least: 0.66 }), null);
});
