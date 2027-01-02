import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "../src/check.ts";
import { mend } from "../src/make.ts";
import type { StemDoc } from "../src/types.ts";

const said = (say: string, beat: object = {}) => {
  const doc = {
    stem: 1, id: "cooling", title: "A cup cools", about: "A cup of tea stands in a cool room and gives off its heat to the air.",
    params: { hot: { value: 90, min: 60, max: 95, label: "Tea at the start" } },
    states: { T: { init: "hot", rate: "0.5*(20 - T)", label: "Tea" } }, time: { duration: 12 },
    nodes: { cup: { type: "box", at: [0, 0, "T/100"], size: [1, 1, 1] } },
    checks: [{ about: "The tea never gets colder than the room", expr: "T >= 20" }],
    story: [{ id: "cool", title: "It cools", say, ...beat }],
  };
  return check(doc as unknown as StemDoc).issues.filter((i) => i.path.startsWith("story."));
};

test("a number that is named as an end and still moves gets a warning", () => {
  for (const say of ["The tea settles at {T:2} degrees.", "It cools from {hot:2} to a rest. Then it drops to {T:2}.", "It falls from {hot:2} degrees to {T:2}.", "It only reaches {T:2} degrees."]) {
    const found = said(say);
    assert.equal(found.length, 1, say);
    assert.equal(found[0].level, "warning");
    assert.equal(found[0].path, "story.0.say");
    assert.match(found[0].message, /\{T\} as an end/);
  }
});

test("a live value, a value of now and a real end value pass", () => {
  for (const say of [
    "The tea is at {T:2} degrees.", "It cools, now to {T:2} degrees.", "It settles at {20 + 0*T:2} degrees.",
    "It cools down. The tea has {T:2} degrees.", "The tea drops to {20 + (hot - 20)*exp(-6):2} degrees.",
  ]) assert.deepEqual(said(say), [], say);
  assert.deepEqual(said("The tea settles at {T:2} degrees.", { at: 12, play: false }), [], "a beat that stands still");
});

test("a step about the least of a value ends where it is least", () => {
  const doc = (title: string, at: number, until: number) => ({
    stem: 1, id: "arc", title: "How a throw slows down", about: "A ball flies.", params: { v0: { label: "Speed of the throw", value: 20, min: 10, max: 30, unit: "m/s" }, g: { value: 10, hidden: true, unit: "m/s^2" } },
    vars: { speed: { expr: "hypot(v0/2, v0 - g*t)", label: "Speed", unit: "m/s" }, x: { expr: "v0/2*t", unit: "m" }, y: { expr: "v0*t - g*t^2/2", unit: "m" } },
    time: { duration: 4 }, nodes: { ball: { type: "sphere", at: ["x", "y", 0], r: 0.5 } },
    story: [{ id: "slow", title, at, until, say: "The speed is {speed}." }],
  }) as unknown as StemDoc;
  const beat = (d: StemDoc) => (({ at, until }) => [at, until])(mend(d).doc.story![0]);
  assert.deepEqual(beat(doc("The speed is least at the top", 3.5, 3.9)), [1, 2]);
  assert.deepEqual(beat(doc("The ball is slowest at the top", 0.5, 3)), [0.5, 2]);
  for (const [title, at, until] of [["The speed is least at the top", 1, 2], ["The ball slows down", 1, 3]] as const) assert.deepEqual(beat(doc(title, at, until)), [at, until]);
});

test("ask.set vs beat.set contradiction is flagged when a held relation or parameter breaks", () => {
  const mk = (beatP: number, question: string) => ({
    stem: 1, id: "wrench", title: "Torque on a wrench", about: "A force pulls on a wrench.",
    params: {
      az: { label: "Force azimuth", value: 110, min: -180, max: 180, unit: "deg" },
      p: { label: "Wrench angle", value: 20, min: -180, max: 180, unit: "deg" },
    },
    nodes: { bar: { type: "box", at: [0, 0, 0], size: [1, 0.2, 0.2] } },
    story: [
      { id: "look", title: "First look", set: { az: 110, p: 20 }, say: "A wrench." },
      {
        id: "answer", title: "Answer", set: { az: 110, p: beatP },
        ask: {
          question,
          set: { az: 110, p: 20 },
          options: [{ text: "Stays the same", right: true, reply: "Yes." }, { text: "Shrinks", reply: "No." }],
        },
        say: "The angle stays at 90 degrees.",
      },
    ],
  }) as unknown as StemDoc;
  const bad = check(mk(90, "Keeping az − p = 90°, what happens to the torque?")).issues.filter((i) => i.path === "story.1.set");
  assert.equal(bad.length, 1);
  assert.match(bad[0].message, /az - p = 90/);
  const ok = check(mk(20, "Keeping az − p = 90°, what happens to the torque?")).issues.filter((i) => i.path === "story.1.set");
  assert.deepEqual(ok, []);
  const fixedBroken = check(mk(90, "Keeping p fixed, what happens?")).issues.filter((i) => i.path === "story.1.set");
  assert.equal(fixedBroken.length, 1);
  assert.match(fixedBroken[0].message, /holds "p" constant/);
});

test("a step starting before any focused part appears is flagged and repaired by mend", () => {
  const doc = {
    stem: 1, id: "late", title: "Late discs", about: "A solid sweeps out then slices into discs.",
    params: { n: { label: "Number of discs", value: 8, min: 2, max: 20, step: 1 } },
    time: { duration: 10 },
    nodes: {
      solid: { type: "box", at: ["t/10", 0, 0], size: [1, 1, 1], show: "t <= 6" },
      discs: { type: "cylinder", at: [0, 0, 0], r: 0.5, h: 1, show: "t > 6" },
    },
    story: [
      { id: "look", title: "First look", at: 0, until: 6, set: { n: 8 }, say: "The solid sweeps out." },
      { id: "discs", title: "Thinner discs", at: 0, until: 10, set: { n: 16 }, focus: ["discs"], say: "Thinner discs fit tightly." },
    ],
  } as unknown as StemDoc;
  const found = check(doc).issues.filter((i) => i.path === "story.1");
  assert.equal(found.length, 1);
  assert.match(found[0].message, /appear until t = 6/);
  const fixed = mend(doc).doc;
  assert.equal(fixed.story![1].at, 6);
  assert.equal(fixed.story![1].until, 10);
});

test("launch or release wording while standing still or starting mid-run is flagged", () => {
  const mk = (at: number, until: number, say: string) => ({
    stem: 1, id: "launch", title: "A ball launches", about: "A ball flies.",
    states: { x: { init: 0, rate: 5, unit: "m" } }, time: { duration: 4 },
    nodes: { ball: { type: "sphere", at: ["x", 0, 0], r: 0.2 } },
    story: [{ id: "look", title: "First look", at, until, say }],
  }) as unknown as StemDoc;
  assert.match(check(mk(1.2, 1.2, "Watch the ball launch from the origin.")).issues.map((i) => i.message).join("\n"), /stands still/);
  assert.match(check(mk(1.2, 2.5, "Release it and watch it go.")).issues.map((i) => i.message).join("\n"), /mid-run/);
  assert.deepEqual(check(mk(0, 1.2, "Watch the ball launch from the origin.")).issues.filter((i) => i.path.startsWith("story.")), []);
});

test("redundant fraction tautologies are flagged at the beat settings", () => {
  const mk = (a: number, b: number, c: number, d: number, say: string) => ({
    stem: 1, id: "frac", title: "Adding fractions", about: "Add two fractions.",
    params: {
      a: { value: a, min: 1, max: 5, step: 1, label: "First top" },
      b: { value: b, min: 2, max: 6, step: 1, label: "First bottom" },
      c: { value: c, min: 1, max: 5, step: 1, label: "Second top" },
      d: { value: d, min: 2, max: 6, step: 1, label: "Second bottom" },
    },
    vars: {
      parts: { expr: "b*d" },
      total: { expr: "a*d + c*b" },
      g: { expr: "(total % 2 == 0 && parts % 2 == 0) ? 2 : 1" },
      num: { expr: "total / g" },
      den: { expr: "parts / g" },
    },
    nodes: { bar: { type: "box", at: [0, 0, 0], size: [1, 1, 1] } },
    story: [{ id: "sum", title: "Sum", set: { a, b, c, d }, say }],
  }) as unknown as StemDoc;
  assert.match(check(mk(1, 2, 1, 3, "Together there are {total:0} equal parts of size 1/{parts:0}, which simplifies to {num:0}/{den:0}.")).issues.map((i) => i.message).join("\n"), /tautology/);
  assert.match(check(mk(1, 2, 1, 3, "The sum is {total:0}/{parts:0}, which simplifies to {num:0}/{den:0}.")).issues.map((i) => i.message).join("\n"), /tautology/);
  assert.deepEqual(check(mk(1, 2, 1, 6, "The sum is {total:0}/{parts:0}, which simplifies to {num:0}/{den:0}.")).issues.filter((i) => /tautology/.test(i.message)), []);
});
