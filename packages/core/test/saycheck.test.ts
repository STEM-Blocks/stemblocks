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
