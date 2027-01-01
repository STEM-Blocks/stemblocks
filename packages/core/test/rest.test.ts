import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { framesOf } from "../src/frame.ts";
import { forget, Pace } from "../src/pace.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

/** Plays for `s` seconds on a screen with `hz` frames a second, where at most 60 pictures a second are drawn. */
function play(p: Pace, hz: number, s: number, from = 0): number {
  let due = 0;
  for (let k = 0; k < hz * s; k++) {
    const t = from + (k * 1000) / hz;
    if (t + 0.5 < due) continue;
    due = Math.max(due, t - 8) + 1000 / 60;
    p.drawn(t, true);
  }
  return from + s * 1000;
}
test("a picture gets sharp again on every fast screen, and stays rough on a slow device", () => {
  for (const hz of [60, 75, 90, 120, 144, 165]) {
    forget();
    const p = new Pace();
    const t = play(p, 15, 10);
    assert.equal(p.quality, 0.5, `${hz} Hz`);
    play(p, hz, 25, t);
    assert.equal(p.quality, 1, `${hz} Hz`);
  }
  for (const hz of [30, 40]) {
    forget();
    const p = new Pace();
    play(p, hz, 25, play(p, 15, 10));
    assert.ok(p.quality < 1, `${hz} Hz`);
  }
  forget();
});

const doc = JSON.parse(readFileSync(new URL("../../../blocks/json/slider-crank.json", import.meta.url), "utf8")) as StemDoc;
const pause = (ms: number) => new Promise((f) => setTimeout(f, ms));
test("the camera steps back once a hand has let go, and for the last value only", async () => {
  // Long rods need a wider picture
  const long = structuredClone(doc);
  long.params!.l = { ...long.params!.l, max: 2 };
  const s = new Stem(long);
  s.show(true);
  s.fit(900);
  const { width } = s.pose;
  s.set({ l: 1 });
  await pause(160);
  s.step(0.016);
  // The hand goes on while the first value is still measured, or has just been
  s.set({ l: 2 });
  await pause(160);
  for (let k = 0; k < 400; k++) s.step(0.016);
  const want = framesOf(s.block, false, { ...s.snap.params }, false)[s.snap.mode].width;
  assert.ok(want > width * 2, `${want} ${width}`);
  // By whole steps of 1.4, so never closer than it needs and never much wider
  assert.ok(s.pose.width > want * 0.95 && s.pose.width < want * 1.4, `${s.pose.width} ${want}`);
  const steps = Math.log(s.pose.width / width) / Math.log(1.4);
  assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, `${steps}`);
});
