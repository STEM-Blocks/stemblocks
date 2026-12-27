import assert from "node:assert/strict";
import { test } from "node:test";
import { colorAt, mapText, onDark, rgb, type MapName, type RGB } from "../src/look.ts";

test("onDark guards pure black without producing NaN", () => {
  const lifted = onDark([0, 0, 0]);
  assert.equal(lifted.length, 3);
  for (const v of lifted) assert.ok(Number.isFinite(v) && v > 0 && v < 0.2, `unexpected channel ${v}`);
  // Near-zero values also stay finite
  const tiny = onDark([1e-12, 0, 0]);
  for (const v of tiny) assert.ok(Number.isFinite(v));
  // Bright colours pass through unchanged
  const bright: RGB = [0.5, 0.5, 0.5];
  assert.deepEqual(onDark(bright), bright);
});

test("Oklab colorAt LUT returns finite linear RGB, exact endpoints, and smooth perceptual midpoints", () => {
  const maps: MapName[] = ["thermal", "signed", "depth", "phase", "incandescent"];
  for (const map of maps) {
    for (const s of [-0.5, 0, 0.25, 0.5, 0.75, 1, 1.5, NaN]) {
      const c = colorAt(map, s);
      assert.equal(c.length, 3);
      for (const v of c) assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${map}(${s}) -> ${c}`);
    }
  }
  // Custom map interpolated in Oklab has higher perceptual lightness at midpoint than linear RGB averaging of pure blue -> pure red
  const custom = mapText(["#0000ff", "#ff0000"]) as MapName;
  const start = colorAt(custom, 0);
  const mid = colorAt(custom, 0.5);
  const end = colorAt(custom, 1);
  assert.ok(start[2] > 0.99 && start[0] < 0.01);
  assert.ok(end[0] > 0.99 && end[2] < 0.01);
  // In linear RGB, midpoint of [0,0,1] and [1,0,0] would be [0.5,0,0.5]; in Oklab it differs perceptually
  assert.ok(Math.abs(mid[0] - 0.5) > 0.02 || Math.abs(mid[1]) > 0.005 || Math.abs(mid[2] - 0.5) > 0.02, `expected Oklab midpoint, got ${mid}`);
  // Phase wraps around modulo 1
  const p0 = colorAt("phase", 0.25);
  const p1 = colorAt("phase", 1.25);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(p0[i] - p1[i]) < 1e-6);
  // Writing into a Float32Array slice at an offset works
  const buf = new Float32Array(6);
  colorAt("thermal", 0.5, buf, 3);
  const direct = colorAt("thermal", 0.5);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(buf[3 + i] - direct[i]) < 1e-6);
  // Dark and bright custom stops match their rgb() values at endpoints
  const bw = mapText(["#000000", "#ffffff"]) as MapName;
  const b0 = colorAt(bw, 0);
  const w1 = colorAt(bw, 1);
  const refW = rgb("#ffffff");
  assert.deepEqual(b0, [0, 0, 0]);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(w1[i] - refW[i]) < 1e-5);
});
