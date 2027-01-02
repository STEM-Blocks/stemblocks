import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { describe } from "../src/agent.ts";
import { realTex } from "../src/apart.ts";
import { compileBlock, compiled, validateDoc, type Block } from "../src/block.ts";
import { READ_MS, Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";

const doc = (extra: Partial<StemDoc> = {}): StemDoc => ({
  stem: 1,
  id: "readout-test",
  title: "Readout test",
  about: "A small block for testing readouts.",
  params: { a: { value: 2, min: 0, max: 10, step: 1, label: "Amplitude", tex: "A", unit: "m" } },
  vars: {
    y: { expr: "a*cos(2*pi*t)", unit: "m", label: "Height", tex: "y" },
    err: { expr: "abs(y)", unit: "m", label: "Error", tex: "\\text{err}" },
    errRm: { expr: "abs(y)", unit: "m", label: "Error", tex: "\\mathrm{err}" },
    uc: { expr: "2*a", unit: "m", label: "Middle speed" },
    ucSym: { expr: "2*a", unit: "m", label: "Middle speed", tex: "u_c" },
  },
  time: { duration: 10, loop: false },
  nodes: {
    ball: { type: "sphere", at: [0, "y", 0], r: 0.2, label: "y = {y}" },
  },
  ...extra,
});

const block = (d: StemDoc): Block => {
  const b = compileBlock(d);
  assert.ok(compiled(b), JSON.stringify(b.issues));
  return b;
};

test("onRead and reading stay in step across frames while playing, and refresh immediately on pause or seek", () => {
  const s = new Stem(doc({ readouts: ["y"] }), { calm: true });
  s.show(true);
  const frameReadings: { t: number; reading: number; y: number }[] = [];
  const readEvents: { t: number; reading: number; y: number }[] = [];
  s.onFrame((t) => frameReadings.push({ t, reading: s.readTick, y: s.env[s.block.program.scope.find("y")!] }));
  s.onRead((t) => readEvents.push({ t, reading: s.readTick, y: s.env[s.block.program.scope.find("y")!] }));

  s.play();
  // First step while playing triggers a shared reading tick
  s.step(0.016);
  assert.equal(readEvents.length, 1);
  assert.equal(frameReadings.at(-1)!.reading, readEvents.at(-1)!.reading);
  assert.equal(frameReadings.at(-1)!.t, readEvents.at(-1)!.t);
  assert.equal(frameReadings.at(-1)!.y, readEvents.at(-1)!.y);

  // Immediately stepping again (< READ_MS later) moves the frame but holds the reading tick steady
  const tick1 = s.readTick;
  s.step(0.016);
  assert.equal(frameReadings.length, 2);
  assert.equal(s.readTick, tick1);
  assert.equal(readEvents.length, 1);

  // Pausing refreshes immediately on the very next step with the exact paused time
  s.pause();
  s.step(0);
  assert.equal(s.readTick, tick1 + 1);
  assert.equal(readEvents.length, 2);
  assert.equal(readEvents.at(-1)!.t, s.t);
  assert.equal(frameReadings.at(-1)!.t, s.t);

  // Seeking while playing refreshes immediately too
  s.play();
  s.step(0.016);
  const beforeSeek = readEvents.length;
  s.seek(3.5);
  s.step(0);
  assert.equal(readEvents.length, beforeSeek + 1);
  assert.ok(Math.abs(readEvents.at(-1)!.t - 3.5) < 1e-6);

  // Reaching the end of a non-looping run pauses and refreshes immediately at the final moment
  s.seek(9.99);
  s.step(0);
  const beforeEnd = readEvents.length;
  s.step(0.05);
  assert.equal(s.snap.playing, false);
  assert.equal(readEvents.length, beforeEnd + 1);
  assert.equal(readEvents.at(-1)!.t, 10);
  assert.ok(READ_MS >= 50);
});

test("readout and curve-key show formulas validate, compile, evaluate and appear in schema and describe", () => {
  const d = doc({
    readouts: [
      { expr: "y", label: "Height" },
      { expr: "uc", label: "Answer", show: "t >= 8" },
    ],
    plots: {
      p: {
        title: "Motion",
        y: [
          { expr: "y", label: "Height", show: "t >= 4" },
        ],
      },
    },
  });
  assert.deepEqual(validateDoc(d), []);
  const b = block(d);
  const s = new Stem(d, { calm: true });
  assert.equal(b.readouts[0].show, undefined);
  assert.ok(b.readouts[1].show);
  assert.ok(b.plots[0].y[0].show);

  s.seek(2);
  s.sim.at(s.t);
  assert.equal(b.readouts[1].show!(s.env) > 0, false);
  assert.equal(b.plots[0].y[0].show!(s.env) > 0, false);

  s.seek(5);
  s.sim.at(s.t);
  assert.equal(b.readouts[1].show!(s.env) > 0, false);
  assert.equal(b.plots[0].y[0].show!(s.env) > 0, true);

  s.seek(8);
  s.sim.at(s.t);
  assert.equal(b.readouts[1].show!(s.env) > 0, true);

  // Invalid show formulas are caught by validation
  const bad = compileBlock(doc({
    readouts: [{ expr: "y", show: "no_such_var >= 1" }],
    plots: { p: { y: [{ expr: "y", show: "missing_var > 0" }] } },
  }));
  assert.equal(compiled(bad), false);
  assert.ok(bad.issues.some((i) => i.path === "readouts.0.show"));
  assert.ok(bad.issues.some((i) => i.path === "plots.p.y.0.show"));

  // describe (stem_describe) names readouts and their show conditions
  const text = describe(b);
  assert.match(text, /Readouts:/);
  assert.match(text, /uc in m \(Answer\), shown when t >= 8/);
  assert.match(text, /y \(key shown when t >= 4\)/);

  // schema.json includes show on readouts and plot series
  const schema = JSON.parse(readFileSync(new URL("../schema.json", import.meta.url), "utf8"));
  assert.ok(schema.properties.readouts.items.anyOf[0].properties.show);
  assert.ok(schema.properties.plots.additionalProperties.properties.y.items.anyOf[0].properties.show);
});

test("internal variable names are not printed as maths beside a label", () => {
  assert.equal(realTex("err", "\\text{err}", "Error"), undefined);
  assert.equal(realTex("err", "\\mathrm{err}", "Error"), undefined);
  assert.equal(realTex("err", "err", "Error"), undefined);
  assert.equal(realTex("uc", "uc", "Middle speed"), undefined);
  assert.equal(realTex("uc", "u_c", "Middle speed"), "u_c");
  assert.equal(realTex("x", "x", "Position"), "x");
  assert.equal(realTex("Re", "\\mathrm{Re}", "Reynolds number"), "\\mathrm{Re}");
  assert.equal(realTex("err", "\\text{err}", undefined), "\\text{err}");

  const b = block(doc({
    readouts: ["err", "errRm", "uc", "ucSym", "y"],
    plots: { p: { y: ["err", "uc", "ucSym"] } },
  }));
  assert.deepEqual(
    b.readouts.map((r) => ({ src: r.src, label: r.label, tex: r.tex })),
    [
      { src: "err", label: "Error", tex: undefined },
      { src: "errRm", label: "Error", tex: undefined },
      { src: "uc", label: "Middle speed", tex: undefined },
      { src: "ucSym", label: "Middle speed", tex: "u_c" },
      { src: "y", label: "Height", tex: "y" },
    ],
  );
  assert.deepEqual(
    b.plots[0].y.map((s) => ({ src: s.src, label: s.label, tex: s.tex })),
    [
      { src: "err", label: "Error", tex: undefined },
      { src: "uc", label: "Middle speed", tex: undefined },
      { src: "ucSym", label: "Middle speed", tex: "u_c" },
    ],
  );
});

test("numbers of a fast motion are written more often than those of a slow one", (t) => {
  let clock = 1000;
  t.mock.method(performance, "now", () => clock);
  const count = (w: number) => {
    const s = new Stem(doc({ vars: { y: { expr: `1 + sin(${w}*t)`, label: "Height", unit: "m" } } }), { calm: true });
    s.show(true);
    let n = 0;
    s.onRead(() => n++);
    s.play();
    // A clock of its own: on a busy computer the real one would skip frames
    for (let k = 0; k < 32; k++) {
      clock += 8;
      s.step(0.008);
    }
    return n;
  };
  const [slow, fast] = [count(0.05), count(12)];
  assert.ok(slow <= 4, `${slow}`);
  assert.ok(fast >= 5, `${fast}`);
});
