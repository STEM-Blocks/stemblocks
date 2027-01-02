import assert from "node:assert/strict";
import { test } from "node:test";
import { inLocale } from "../src/block.ts";
import { written } from "../src/make.ts";
import { Stem } from "../src/stem.ts";
import { parseTex, texText } from "../src/text.ts";
import type { StemDoc } from "../src/types.ts";

const ball = {
  stem: 1, id: "ball", title: "How a ball falls", about: "A ball falls to the ground.",
  params: { h: { label: "Height", value: 5, min: 1, max: 10, step: 1, unit: "m" }, v0: { value: 1, hidden: true, unit: "m/s" }, g: { value: 9.81, hidden: true, unit: "m/s^2" } },
  states: { y: { init: "h", rate: "v", unit: "m" }, v: { init: 0, rate: "-g", unit: "m/s" }, hit: { init: 0, rate: 0, unit: "s" }, reach: { init: 0, rate: "2*v0", unit: "m" } },
  events: [{ when: "y", dir: "down", set: { hit: "t" } }],
  time: { duration: 2 },
  nodes: { ball: { type: "sphere", at: [0, "max(y, 0)", 0], r: 0.2 } },
  cases: [{ id: "high", label: "High", watch: "It starts at {h}.", set: { h: 9 } }],
  story: [{ id: "fall", title: "The fall", at: 0, until: 2, say: "The speed is {v} now. The time of the fall is {hit}. It lands after {reach}." }],
};

test("a sentence about what has not happened yet waits for it", () => {
  const s = new Stem(ball as unknown as StemDoc, { calm: true });
  const words = inLocale(s.block.say[0].words, "en");
  const values = words.filter((p) => p.t === "value");
  const of = (i: number) => [{ t: "text" as const, s: ["The speed is ", "The time is ", "It lands after "][i] }, values[i]];
  s.goto("fall");
  s.seek(0.5);
  s.sim.at(s.t);
  assert.deepEqual([0, 1, 2].map((i) => s.tooSoon(of(i))), [false, true, true]);
  s.seek(1.5);
  s.sim.at(s.t);
  assert.deepEqual([0, 1, 2].map((i) => s.tooSoon(of(i))), [false, false, true], "the event has come, the end of the step has not");
  s.seek(2);
  s.sim.at(s.t);
  assert.deepEqual([0, 1, 2].map((i) => s.tooSoon(of(i))), [false, false, false]);
});
test("what to watch in a case may hold values", () => {
  const s = new Stem(ball as unknown as StemDoc, { calm: true });
  assert.ok(inLocale(s.block.watch.get("high")!, "en").some((p) => p.t === "value"));
});
test("a fraction without braces takes one digit for each part", () => {
  assert.equal(texText("\\tfrac12 \\rho v^2"), texText("\\tfrac{1}{2} \\rho v^2"));
  assert.equal(texText("\\frac 34"), texText("\\frac{3}{4}"));
  assert.notEqual(parseTex("x^{10}"), undefined);
});

test("what is counted during a part of the run waits until it is counted", () => {
  const { events: _, cases: __, ...rest } = ball;
  const up = { ...rest, params: { g: { value: 10, hidden: true } }, time: { duration: 3 },
    states: { y: { init: 0, rate: "v" }, v: { init: 10, rate: "-g" }, top: { init: 0, rate: "v > 0 ? 3 : 0" }, all: { init: 0, rate: "3" } },
    story: [{ id: "fall", title: "The way up", at: 0, until: 2, say: "It went {top} forward while rising. So far it went {top}. It goes {all}." }] };
  const s = new Stem(up as unknown as StemDoc, { calm: true });
  const words = inLocale(s.block.say[0].words, "en");
  const of = (k: number, text: string) => [{ t: "text" as const, s: text }, words.filter((p) => p.t === "value")[k]];
  const all = () => [of(0, "It went "), of(1, "So far it went "), of(2, "It goes ")].map((x) => s.tooSoon(x));
  s.goto("fall");
  for (const [t, want] of [[0.5, [true, false, false]], [1.2, [false, false, false]]] as const) {
    s.seek(t);
    s.sim.at(s.t);
    assert.deepEqual(all(), want, `at ${t} s`);
  }
});
test("the change of a setting is still told after the answer", () => {
  const two = { ...ball, story: [{ id: "a", title: "A", at: 0, set: { h: 3 }, say: "One." }, { id: "b", title: "B", at: 0, set: { h: 7 }, say: "Two.", ask: { question: "Which?", set: { h: 7 }, options: [{ text: "x", right: true, reply: "Yes." }, { text: "y", reply: "No." }] } }] };
  const s = new Stem(two as unknown as StemDoc, { calm: true });
  s.goto("a");
  s.goto("b");
  s.answer(0);
  assert.deepEqual(s.snap.changes, [{ name: "h", from: 3, to: 7 }]);
});

const lesson = (predict: object, ideas: object[]) => ({
  stem: 1, id: "two", title: "How two waves add", about: "Two waves and their sum.",
  params: { n: { label: "Number of waves", value: 5, min: 1, max: 40, step: 1 }, a: { label: "Push", value: 0, min: -5, max: 5, step: 0.1 } },
  vars: { h: "1 + 1/n + a" }, nodes: { bar: { type: "box", at: [0, 0, 0], size: [1, "h", 1] } },
  lesson: { look: { say: "A bar." }, ideas, predict: { right: { text: "As high", reply: "The overshoot stays." }, wrong: [{ text: "It is gone", reply: "It only gets narrower." }], ...predict } },
});
const asks = (doc: object) => {
  const { doc: d } = written(doc as never) as unknown as { doc: StemDoc };
  return d.story!.find((b) => b.ask)!;
};
const ideas = [
  { idea: "Each wave adds detail.", say: "More detail.", because: "It is faster.", set: { n: 9 } },
  { idea: "The overshoot beside a jump stays.", say: "The overshoot stays as high.", because: "The last waves meet there.", set: { n: 39 } },
  { idea: "A smooth curve needs few waves.", say: "Few do.", because: "It has no corner.", set: { n: 5, a: 2 } },
];
test("a question goes to the idea that has its words, and its start setting is no answer", () => {
  const b = asks(lesson({ question: "With 40 waves instead of 5, how high is the overshoot?", set: { n: 5 } }, ideas));
  assert.match(String(b.title), /overshoot/i);
});
test("a question that names the setting of one idea is answered by that idea", () => {
  const b = asks(lesson({ question: "Take n = 5 and a = 2. How will it look?" }, ideas));
  assert.equal(b.set!.a, 2);
});

test("what has happened is told when it has, and not at the start of its step", () => {
  const { events: _, cases: __, states: ___, ...rest } = ball;
  const way = { ...rest, params: { L: { label: "Length", value: 8, min: 1, max: 9, unit: "m" }, v0: { value: 1, hidden: true, unit: "m/s" } }, vars: { x: { expr: "v0*t", unit: "m" } }, time: { duration: 10 },
    nodes: { ball: { type: "sphere", at: ["x", 0, 0], r: 0.2 } },
    story: [{ id: "meet", title: "They meet", at: 4, until: 10, say: "The layers met at {L}. The wheel has gone all the way round." }] };
  const s = new Stem(way as unknown as StemDoc, { calm: true });
  const words = inLocale(s.block.say[0].words, "en");
  const met = [{ t: "text" as const, s: "The layers met at " }, words.find((p) => p.t === "value")!];
  const all = [met, [{ t: "text" as const, s: "The wheel has gone all the way round." }], [{ t: "text" as const, s: "The layers meet at " }, met[1]]];
  s.goto("meet");
  for (const [t, want] of [[5, [true, true, false]], [8.1, [false, true, false]], [10, [false, false, false]]] as const) {
    s.seek(t);
    s.sim.at(s.t);
    assert.deepEqual(all.map((x) => s.tooSoon(x)), want, `at ${t} s`);
  }
});

test("where a ball comes down is told when it is down", () => {
  const { events: _, cases: __, ...rest } = ball;
  const fly = { ...rest, vars: { far: { expr: "9*v0*1", unit: "m/s" } }, states: { y: { init: "h", rate: "-v0", unit: "m" }, range: { init: 0, rate: "y > 0 ? v0 : 0", unit: "m" } }, params: { ...ball.params, h: { label: "Height", value: 2, min: 1, max: 9, unit: "m" } }, time: { duration: 3 },
    story: [{ id: "way", title: "The way", at: 0, until: 3, say: "The ball comes down after {range}. One without air comes down after {far}." }] };
  const s = new Stem(fly as unknown as StemDoc, { calm: true });
  const values = inLocale(s.block.say[0].words, "en").filter((p) => p.t === "value");
  const all = values.map((v) => [{ t: "text" as const, s: "It comes down after " }, v]);
  s.goto("way");
  for (const [t, want] of [[1, [true, false]], [2.2, [false, false]]] as const) {
    s.seek(t);
    s.sim.at(s.t);
    assert.deepEqual(all.map((x) => s.tooSoon(x)), want, `at ${t} s`);
  }
});

test("a change that goes on is told while it goes on, and one that has an end waits for it", () => {
  const { events: _, cases: __, states: ___, ...rest } = ball;
  const say = ["It drops to {E} while the path winds inward.", "It falls to {E}.", "It falls to {Q}.", "It settles at {E}.", "It drops to {Q}, as the air pulls."];
  const swing = { ...rest, params: { E0: { value: 5, hidden: true, unit: "J" } }, vars: { E: { expr: "E0*exp(-t/10)", unit: "J" }, Q: { expr: "max(E0 - t, 1)", unit: "J" } }, time: { duration: 10 }, nodes: { ball: { type: "sphere", at: ["E/(1 J)", 0, 0], r: 0.2 } },
    story: [{ id: "lose", title: "It loses energy", at: 0, until: 10, say: say.join(" ") }] };
  const s = new Stem(swing as unknown as StemDoc, { calm: true });
  const values = inLocale(s.block.say[0].words, "en").filter((p) => p.t === "value");
  const all = say.map((x, i) => {
    const [before, after] = x.split(/\{\w\}/);
    return [{ t: "text" as const, s: before }, values[i], { t: "text" as const, s: after }];
  });
  s.goto("lose");
  // E still changes when the step ends, and Q has come to rest at 1 J
  for (const t of [0, 3, 9]) {
    s.seek(t);
    s.sim.at(s.t);
    assert.deepEqual(all.map((x) => s.tooSoon(x)), [false, false, true, true, false], `at ${t} s`);
  }
  s.seek(10);
  s.sim.at(s.t);
  assert.ok(all.every((x) => !s.tooSoon(x)));
});
