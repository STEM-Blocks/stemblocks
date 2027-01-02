import assert from "node:assert/strict";
import test from "node:test";
import { afterRight } from "../src/reply.ts";

const say = (s: string, right = "Right.") => afterRight([{ t: "text", s }], right).map((p) => (p.t === "text" ? p.s : "")).join("");

test("a reply does not repeat the word that the page says before it", () => {
  assert.equal(say("Right. The root of four is two."), "The root of four is two.");
  assert.equal(say("Right, the root of four is two."), "The root of four is two.");
  assert.equal(say("Betul! Akar empat adalah dua.", "Benar."), "Akar empat adalah dua.");
  assert.equal(say("Benar.", "Benar."), "");
  assert.equal(say("Right-angled triangles do."), "Right-angled triangles do.");
  assert.equal(say("Right now it stands still."), "Right now it stands still.");
});
