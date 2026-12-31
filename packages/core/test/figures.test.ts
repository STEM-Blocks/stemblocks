import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "../src/check.ts";
import type { Env } from "../src/expr.ts";
import { markerOf } from "../src/plot.ts";
import { showIn, told } from "../src/shown.ts";
import { Stem } from "../src/stem.ts";
import { fmt, mark, plain } from "../src/text.ts";
import type { StemDoc } from "../src/types.ts";

test("a value has exactly the figures that it is given", () => {
  const table: [v: number, digits: number, s: string][] = [
    [1e-9, 3, "1.00×10⁻⁹"], [1.6e-19, 3, "1.60×10⁻¹⁹"], [-2.345e-6, 3, "−2.35×10⁻⁶"], [0.00099949, 3, "9.99×10⁻⁴"], [0.0009996, 3, "0.00100"],
    [0.0012, 3, "0.00120"], [0.0123456, 3, "0.0123"], [0.5, 3, "0.500"], [0.9996, 3, "1.00"], [1, 3, "1.00"], [7.2, 3, "7.20"], [-19.9, 3, "−19.9"], [9.994, 3, "9.99"], [9.996, 3, "10.0"],
    [45.3, 3, "45.3"], [99.96, 3, "100"], [118.4, 3, "118"], [999.4, 3, "999"], [999.6, 3, "1.00×10³"], [1000, 3, "1.00×10³"], [1234, 3, "1.23×10³"], [-123456, 3, "−1.23×10⁵"], [9.996e5, 3, "1.00×10⁶"], [1e9, 3, "1.00×10⁹"],
    [1234, 4, "1234"], [12345, 4, "1.235×10⁴"], [12345, 5, "12,345"], [0.0123456, 4, "0.01235"],
    // Fewer figures never hide the unit
    [7.24, 2, "7.2"], [118.4, 2, "118"], [1184, 2, "1.2×10³"], [0.26, 1, "0.3"], [24.6, 1, "25"],
    // Counted
    [25, 0, "25"], [0.4, 0, "0"], [-0.4, 0, "0"], [1234, 0, "1234"], [1234567, 0, "1,234,567"], [6.022e23, 0, "6.02×10²³"],
    [0, 3, "0"], [-0, 3, "0"], [NaN, 3, "–"], [Infinity, 3, "–"],
  ];
  for (const [v, digits, s] of table) assert.equal(fmt(v, digits), s, `${v} with ${digits}`);
  assert.equal(fmt(-7.2, 3, "id"), "−7,20");
  assert.equal(fmt(1234, 3, "id"), "1,23×10³");
  assert.equal(fmt(12345, 5, "id"), "12.345");
});

test("a swing keeps its last decimal below a tenth of the largest value, and never has more figures", () => {
  const at = (v: number) => fmt(v, 3, "en", 45.3);
  assert.deepEqual([45.3, 19.9, 7.2, 4.6, 0.123, 1.2e-4, -1.2e-4, -7.2].map(at), ["45.3", "19.9", "7.20", "4.60", "0.12", "0.00", "0.00", "−7.20"]);
  assert.equal(at(0), "0");
  // The power of ten stands still too
  assert.deepEqual([5e4, 6e3, 800].map((v) => fmt(v, 3, "en", 5e4)), ["5.00×10⁴", "6.00×10³", "0.80×10³"]);
  assert.deepEqual([5e-6, 3e-8].map((v) => fmt(v, 3, "en", 5e-6)), ["5.00×10⁻⁶", "0.30×10⁻⁷"]);
});

test("a round number has the decimals of its step", () => {
  assert.deepEqual([0, 0.5, 1].map((v) => mark(v, 0.5)), ["0", "0.5", "1.0"]);
  assert.deepEqual([0.25, 12.5].map((v) => mark(v, 0.25)), ["0.25", "12.50"]);
  assert.equal(mark(5e-7, 1e-8), "5.0×10⁻⁷");
  assert.equal(mark(1.5e6, 1e5), "1.5×10⁶");
});

test("in another unit a value keeps its figures, and a temperature the place of its last one", () => {
  const as = (v: number, digits: number, unit: string, to: string, more: object = {}) => {
    const e = new Float64Array(1);
    showIn(e, { now: { [unit === "degC" ? "°C" : unit]: to } });
    return told(v, digits, { unit, ...more }, e).replace(/\u202f/g, " ");
  };
  assert.equal(as(7.2, 3, "m/s", "km/h"), "25.9 km/h");
  assert.equal(as(100, 3, "kPa", "psi"), "14.5 psi");
  assert.equal(as(1230, 3, "Pa", "kPa"), "1.23 kPa");
  assert.equal(as(0, 3, "kPa", "psi"), "0 psi");
  const table: [v: number, digits: number, unit: string, to: string, s: string][] = [
    [20, 3, "degC", "K", "293.2 K"], [20, 3, "degC", "degF", "68.0 °F"], [-40, 3, "degC", "degF", "−40.0 °F"], [150, 3, "degC", "K", "423 K"], [293.15, 3, "K", "degC", "20 °C"], [273.15, 3, "K", "degC", "0 °C"],
    // One figure more at most, also near the zero of the first scale
    [0.0123, 3, "degC", "K", "273.2 K"], [0, 3, "degC", "K", "273.2 K"], [2000, 3, "degC", "K", "2.27×10³ K"], [20, 0, "degC", "K", "293 K"], [20, 0, "degC", "degF", "68 °F"],
  ];
  for (const [v, digits, unit, to, s] of table) assert.equal(as(v, digits, unit, to), s, `${v} ${unit} with ${digits}`);
  assert.equal(as(20, 3, "degC", "K", { gap: true }), "20.0 K", "a difference has no zero");
  // Whole only in its own unit
  assert.equal(as(5, 0, "m", "ft"), "16.4 ft");
  assert.equal(as(1234, 0, "m", "ft"), "4049 ft");
  assert.deepEqual([5, 6].map((v) => as(v, 3, "m", "ft", { step: 1 })), ["16.4 ft", "19.7 ft"]);
  assert.deepEqual([5, 6].map((v) => as(v, 3, "m/s", "km/h", { step: 1 })), ["18.0 km/h", "21.6 km/h"]);
});

const doc = (more: object = {}) => ({
  stem: 1, id: "f", title: "How a mass swings", about: "A mass swings on a spring and comes back again.",
  params: { m: { value: 2, min: 0.5, max: 5, step: 0.1, unit: "kg" }, N: { value: 25, min: 1, max: 40, step: 1 }, c: { value: 2.99792458e8, unit: "m/s", hidden: true } },
  vars: { F: { expr: "45.3*cos(t)*m/2", unit: "N" }, pairs: "N*(N - 1)/2", twice: "2*N" },
  time: { duration: 10 }, nodes: { a: { type: "sphere", r: "0.1*m", at: ["cos(t)", 0, 0] } }, ...more,
}) as unknown as StemDoc;
const flat = (s: string) => s.replace(/\u202f/g, " ");

test("the same quantity is written alike everywhere: a setting by its step, a count whole", () => {
  const s = new Stem(doc({ readouts: ["m", "N", "twice", "2*N + 1", "c", { expr: "F", digits: 2 }], plots: { p: { over: { N: [1, 40] }, y: ["twice"] } }, story: [{ id: "a", title: "A", say: "{m} {N} {twice} {2*N + 1} {c} {F} {F:3}" }] }));
  const all = ["2.0 kg", "25", "50", "51", "3.00×10⁸ m/s", "45 N"];
  assert.deepEqual(s.block.readouts.map((r) => flat(told(r.f(s.env), r.digits, r, s.env))), all);
  assert.equal(flat(plain(s.block.say[0].words[""], s.env)), [...all, "45.3 N"].join(" "));
  const [p] = s.block.plots;
  assert.deepEqual([told(25, p.xAs.digits, p.xAs, s.env), told(50, p.y[0].digits, p.y[0], s.env)], ["25", "50"]);
  // A value that the document sets between two steps is not rounded away
  s.set({ m: 2 });
  assert.equal(flat(told(0.25, 3, { unit: "kg", step: 0.1 }, s.env)), "0.25 kg");
});

test("only a value that plays holds its decimals", () => {
  const s = new Stem(doc({ readouts: ["F"] }));
  const [r] = s.block.readouts;
  const say = (v: number) => flat(told(v, r.digits, r, s.env));
  assert.deepEqual([say(45.3), say(0.0123)], ["45.3 N", "0.0123 N"]);
  s.play();
  assert.deepEqual([say(45.3), say(0.0123)], ["45.3 N", "0.01 N"]);
  s.set({ m: 1 });
  assert.equal(say(0.0123), "0.0123 N", "another setting is another run");
  s.pause();
  assert.equal(say(0.0123), "0.0123 N");
});

const said = (more: object) => check(doc(more)).issues.map((i) => `${i.level} ${i.path}: ${i.message} | ${i.hint ?? ""}`).join("\n");
const say = (text: string, more: object = {}) => said({ story: [{ id: "a", title: "A", say: text }], ...more });

test("the checker names a counted number with decimals", () => {
  assert.match(said({ readouts: [{ expr: "2*N", digits: 3 }] }), /error readouts\.0: 2\*N is counted, and a reader sees 50\.0 \| Write "digits": 0/);
  assert.match(say("There are {N:3}."), /error story\.0\.say: N is counted, and a reader sees 25\.0 \| Write \{N:0\}/);
  assert.match(said({ readouts: ["pairs"] }), /warning readouts\.0: pairs is a whole number in every setting/);
  for (const fine of ["{N}", "{N:0}", "{twice}", "{pairs:0}", "{N/7}"]) assert.doesNotMatch(say(`It is ${fine}.`), /counted/, fine);
});
test("the checker names a typed value that a slider gives", () => {
  assert.match(say("The 2 kg mass swings."), /warning story\.0\.say: "2 kg" is typed, and it is wrong as soon as the reader moves m \| Write \{m\}/);
  assert.match(said({ about: "A mass of 2 kg swings on a spring and comes back." }), /warning about: "2 kg" is typed/);
  for (const fine of ["The 3 kg mass swings.", "The mass goes from 0.5 to 2 kg.", "The {m} mass swings.", "It takes 2 m of rope."]) assert.doesNotMatch(say(fine), /is typed/, fine);
});
test("the checker names more figures than a model knows, but not those of a constant", () => {
  assert.match(say("It pulls with {F:6}."), /warning story\.0\.say: F is written with 6 figures.*\{F:3\|N\}/);
  assert.doesNotMatch(say("Light goes at {c:9}."), /figures, more/);
  assert.doesNotMatch(say("It lies at {1000.12 + 0.01*F/45.3:6}."), /figures, more/, "it only moves in its last figures");
});
test("the checker names a quantity that has other figures in another place, in one line", () => {
  const text = say("It pulls with {F:2}.", { readouts: ["F"] });
  assert.match(text, /warning story\.0\.say: The same quantity .*F is 45\.3 N?\s?in readouts\.0 and 45 in story\.0\.say/);
  assert.doesNotMatch(say("It pulls with {F}.", { readouts: [{ expr: "F", digits: 2 }] }), /The same quantity/, "a readout speaks for all places");
});
test("the checker offers the larger unit where a power of ten would stand", () => {
  const big = { vars: { W: { expr: "2000*m", unit: "J" } } };
  const doc = { params: { m: { value: 2, min: 1, max: 4, step: 0.1 } }, nodes: { a: { type: "sphere", r: "0.1*m" } }, ...big };
  assert.match(said({ ...doc, readouts: ["W"] }), /warning readouts\.0: W is written as 8\.00×10³.J, which is hard to read \| Give it in kJ: "expr": "W\/1000", "unit": "kJ", or all four figures with "digits": 4/);
  for (const fine of [{ expr: "W/1000", unit: "kJ" }, { expr: "W", digits: 4 }]) assert.doesNotMatch(said({ ...doc, readouts: [fine] }), /hard to read|error readouts/);
});

test("the mark on a curve reads 0 where only rounding is left", () => {
  const s = new Stem(doc({ fns: { sum9: { args: ["x"], expr: "sum(k, 0, 9, sin((2*k + 1)*x)/(2*k + 1))" } }, plots: { p: { over: { x: ["-pi", "pi"] }, now: "-pi", y: ["sum9(x)", "1e-19*cos(x)"] } } }));
  const [p] = s.block.plots;
  const at = s.env.slice() as Env;
  at[p.slot] = -Math.PI;
  assert.notEqual(p.y[0].f(at), 0);
  assert.deepEqual(markerOf(p, s.sim, s.env.slice() as Env)!.y, [0, -1e-19]);
});
