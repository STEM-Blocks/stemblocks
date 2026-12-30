import assert from "node:assert/strict";
import { test } from "node:test";
import { REPO } from "../src/host/host.ts";
import type { StemDoc } from "../src/model/core.ts";
import { LONG } from "../src/model/share.ts";
import { checkReadiness, libraryFileName, MAX_SUBMISSION_URL, slugOf, submissionSummary, submissionUrl } from "../src/model/submit.ts";

const readyDoc: StemDoc = {
  stem: 1,
  id: "spring-mass",
  title: "How a mass oscillates on a spring",
  about: "A stiffer spring pulls the mass back faster. Drag the stiffness slider to see the period shrink.",
  params: {
    m: { value: 1, min: 0.5, max: 5, label: "Mass", unit: "kg" },
    k: { value: 40, min: 10, max: 160, label: "Stiffness", unit: "N/m" },
  },
  nodes: { block: { type: "box", size: [1, 1, 1] } },
  checks: [
    { about: "Total mechanical energy stays constant", expr: "E", constant: true },
    { about: "", expr: "omega", equals: "sqrt(k/m)" },
  ],
  story: [
    { id: "start", title: "Start", say: "Watch the mass move to and fro." },
  ],
};

test("checkReadiness reports ready for a complete library block", () => {
  const r = checkReadiness(readyDoc);
  assert.equal(r.blockId, "spring-mass");
  assert.equal(r.ready, true);
  assert.deepEqual(r.hints, []);
  assert.equal(libraryFileName(readyDoc), "spring-mass.json");
});

test("checkReadiness flags missing recommended library pieces and normalizes slugs", () => {
  const bare: StemDoc = {
    stem: 1,
    id: "My_Block 01!",
    title: "",
    about: "   ",
    nodes: {},
  };
  const r = checkReadiness(bare);
  assert.equal(r.blockId, "my-block-01");
  assert.equal(r.ready, false);
  assert.equal(r.hints.length, 5);
  assert.equal(libraryFileName(bare), "my-block-01.json");

  const fromTitle: StemDoc = {
    stem: 1,
    id: "   ",
    title: { en: "Rangkaian RC Café", id: "Rangkaian RC" },
    about: "Charges over time.",
    nodes: {},
    checks: [{ about: "Kirchhoff loop law", expr: "V - Vr - Vc", equals: 0 }],
    story: [{ id: "s1", title: "One", say: "Look." }],
  };
  const r2 = checkReadiness(fromTitle);
  assert.equal(r2.blockId, "rangkaian-rc-cafe");
  assert.equal(r2.ready, false);
  assert.equal(r2.hints.length, 1);

  const emptySlug: StemDoc = { stem: 1, id: "!!!", title: "???", about: "", nodes: {} };
  assert.equal(slugOf(emptySlug), "block");
  assert.equal(libraryFileName(emptySlug), "block.json");
});

test("checkReadiness rejects whitespace-padded ids while keeping a clean filename slug", () => {
  const padded: StemDoc = { ...readyDoc, id: " spring-mass " };
  const r = checkReadiness(padded);
  assert.equal(r.ready, false);
  assert.equal(r.hints.length, 1);
  assert.match(r.hints[0], /lowercase id/);
  assert.equal(r.blockId, "spring-mass");
  assert.equal(libraryFileName(padded), "spring-mass.json");

  const valid = checkReadiness({ ...readyDoc, id: "spring-mass" });
  assert.equal(valid.ready, true);
  assert.deepEqual(valid.hints, []);
});

test("checkReadiness ignores empty objects in checks and story", () => {
  const emptyEntries = {
    ...readyDoc,
    checks: [{}, { about: "   " }],
    story: [{}, { title: "   ", say: "" }],
  } as unknown as StemDoc;
  const r = checkReadiness(emptyEntries);
  assert.equal(r.ready, false);
  assert.equal(r.hints.length, 2);
});

test("submit helpers ignore non-primitive expr and equals objects without throwing", () => {
  const badCheckDoc = {
    ...readyDoc,
    checks: [
      { expr: { toString: 0 } },
      { expr: "E", equals: { toString: 0 } },
      { equals: { toString: 0 } },
      { expr: Number.NaN, equals: Number.POSITIVE_INFINITY },
    ],
  } as unknown as StemDoc;
  assert.doesNotThrow(() => checkReadiness(badCheckDoc));
  const summary = submissionSummary(badCheckDoc);
  assert.match(summary, /- E$/m);
  const url = submissionUrl(badCheckDoc);
  assert.match(new URL(url).searchParams.get("law") ?? "", /^- E$/m);
});

test("submissionSummary escapes Markdown metacharacters in document text", () => {
  const tricky: StemDoc = {
    ...readyDoc,
    title: "Click [here](https://evil.example) `code` <script>",
    about: "# Heading\n> Quote\nUse *bold* and [link](https://evil.example).",
    checks: [{ about: "Check `x` and [y](https://evil.example) <tag>", expr: "x", equals: 1 }],
  };
  const md = submissionSummary(tricky);
  assert.match(md, /^### Click \\\[here\\\]\(https:\/\/evil\.example\) \\`code\\` \\<script\\>/m);
  assert.match(md, /^\\# Heading$/m);
  assert.match(md, /^\\> Quote$/m);
  assert.match(md, /Use \\\*bold\\\* and \\\[link\\\]\(https:\/\/evil\.example\)\./);
  assert.match(md, /- Check \\`x\\` and \\\[y\\\]\(https:\/\/evil\.example\) \\<tag\\>/);
});

test("submit helpers do not throw on malformed documents", () => {
  const odd = [null, undefined, {}, { id: 123, title: 45, about: null, params: "bad", checks: [null, 1], story: "nope" }] as unknown as StemDoc[];
  for (const doc of odd) {
    assert.doesNotThrow(() => checkReadiness(doc));
    assert.doesNotThrow(() => submissionSummary(doc));
    assert.doesNotThrow(() => submissionUrl(doc));
  }
});

test("submissionSummary builds concise plain Markdown with optional short link", () => {
  const shortLink = "https://stemblocks.org/studio/#doc=1.abc123";
  const md = submissionSummary(readyDoc, shortLink);
  assert.match(md, /^### How a mass oscillates on a spring/m);
  assert.match(md, /- \*\*Block id:\*\* `spring-mass`/);
  assert.match(md, /- \*\*Parameters:\*\* 2/);
  assert.match(md, /A stiffer spring pulls the mass back faster\./);
  assert.match(md, /- Total mechanical energy stays constant/);
  assert.match(md, /- omega = sqrt\(k\/m\)/);
  assert.match(md, new RegExp(`- \\*\\*Studio link:\\*\\* ${shortLink.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));

  // Link longer than LONG is omitted
  const longLink = `https://stemblocks.org/studio/#doc=1.${"a".repeat(LONG)}`;
  assert.doesNotMatch(submissionSummary(readyDoc, longLink), /Studio link/);

  // Non-http(s) links are ignored
  assert.doesNotMatch(submissionSummary(readyDoc, "javascript:alert(1)"), /Studio link/);

  // Missing checks are noted cleanly
  const noChecks: StemDoc = { ...readyDoc, checks: [] };
  assert.match(submissionSummary(noChecks), /\*\*Checks:\*\* none yet/);
});

test("submissionUrl builds a pre-filled GitHub issue URL with proper escaping", () => {
  const tricky: StemDoc = {
    ...readyDoc,
    title: "RC & RL circuits?\nNow = 100%\u0007",
    about: "Shows V = I*R & current decay #1.",
  };
  const shortLink = "https://stemblocks.org/studio/#doc=1.xyz";
  const href = submissionUrl(tricky, shortLink);
  const url = new URL(href);
  assert.equal(`${url.origin}${url.pathname}`, `${REPO}/issues/new`);
  assert.equal(url.searchParams.get("template"), "3-block.yml");
  assert.equal(url.searchParams.get("title"), "New block: RC & RL circuits? Now = 100%");
  assert.match(url.searchParams.get("object") ?? "", /Shows V = I\*R & current decay #1\./);
  assert.match(url.searchParams.get("object") ?? "", /Parameters: 2/);
  assert.match(url.searchParams.get("law") ?? "", /Total mechanical energy stays constant/);
  assert.match(url.searchParams.get("sources") ?? "", /blocks\/json\/spring-mass\.json/);
  assert.match(url.searchParams.get("sources") ?? "", /https:\/\/stemblocks\.org\/studio\/#doc=1\.xyz/);
  assert.ok(href.length <= MAX_SUBMISSION_URL);
});

test("submissionUrl drops oversized share links and bounds huge documents under MAX_SUBMISSION_URL", () => {
  // Share link <= LONG (8000) but too large for the 6000-char URL budget is dropped intact, never half-truncated
  const mediumLink = `https://stemblocks.org/studio/#doc=1.${"x".repeat(5800)}`;
  assert.ok(mediumLink.length <= LONG);
  const hrefWithDroppedLink = submissionUrl(readyDoc, mediumLink);
  assert.ok(hrefWithDroppedLink.length <= MAX_SUBMISSION_URL);
  assert.doesNotMatch(new URL(hrefWithDroppedLink).searchParams.get("sources") ?? "", /Studio link/);

  // Huge multi-byte Unicode content in every field stays within MAX_SUBMISSION_URL
  const huge: StemDoc = {
    ...readyDoc,
    title: "Osilasi pegas teredam ".repeat(400),
    about: "Penjelasan sangat panjang dengan simbol α β γ δ ε — dan huruf lain. ".repeat(400),
    checks: Array.from({ length: 100 }, (_, i) => ({
      about: `Hukum kekekalan energi ke-${i + 1}: E = ½mv² + ½kx² harus selalu tetap`,
      expr: "E",
      constant: true,
    })),
  };
  const href = submissionUrl(huge, "https://stemblocks.org/studio/#doc=1.short");
  assert.ok(href.length <= MAX_SUBMISSION_URL, `expected <= ${MAX_SUBMISSION_URL}, got ${href.length}`);
  const parsed = new URL(href);
  assert.equal(parsed.searchParams.get("template"), "3-block.yml");
  assert.ok((parsed.searchParams.get("title") ?? "").startsWith("New block: "));
});
