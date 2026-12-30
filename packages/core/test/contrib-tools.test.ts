import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error — .mjs scripts have no declaration files
import { formatTopics, syncReadmeTable } from "../../../scripts/sync-readme.mjs";
// @ts-expect-error — .mjs scripts have no declaration files
import { checkRegistration, parseBlockId } from "../../../scripts/check-block.mjs";
// @ts-expect-error — .mjs scripts have no declaration files
import { buildReport } from "../../../scripts/draw-changed-blocks.mjs";

const SAMPLE_README = [
  "# StemBlocks",
  "",
  "## The blocks",
  "",
  "Intro paragraph.",
  "",
  "| Block | Topic |",
  "| --- | --- |",
  "| [How a capacitor charges](blocks/json/rc-circuit.json) | electric circuits, capacitor |",
  "| [How a beam bends](blocks/json/beam-deflection.json) | mechanics of materials, bending |",
  "",
  "Footer text.",
  "",
].join("\n");

test("syncReadmeTable preserves order and curated topics when already in sync", () => {
  const blocks = [
    { id: "beam-deflection", title: "How a beam bends", topics: ["mechanics of materials", "civil engineering", "bending"] },
    { id: "rc-circuit", title: "How a capacitor charges", topics: ["electric circuits", "capacitor", "RC time constant"] },
  ];
  const res = syncReadmeTable(SAMPLE_README, blocks);
  assert.equal(res.changed, false);
  assert.equal(res.content, SAMPLE_README);
  assert.deepEqual(res.changes, []);
  assert.equal(res.count, 2);
});

test("syncReadmeTable updates changed titles, removes deleted blocks, and appends new blocks deterministically", () => {
  const blocks = [
    { id: "rc-circuit", title: "How a capacitor charges and discharges", topics: ["electric circuits", "capacitor"] },
    { id: "zebra-block", title: "How a zebra runs", topics: ["biology", "motion", "extra"] },
    { id: "alpha-block", title: "How alpha works", topics: ["physics", "waves"] },
    { id: "gyroscope", title: "How a gyroscope stays up: precession", topics: ["dynamics", "gyroscope", "angular momentum"] },
  ];
  const res = syncReadmeTable(SAMPLE_README, blocks);
  assert.equal(res.changed, true);
  assert.equal(res.count, 4);

  const tableLines = res.content.split("\n").filter((l: string) => l.startsWith("| "));
  assert.deepEqual(tableLines, [
    "| Block | Topic |",
    "| --- | --- |",
    "| [How a capacitor charges and discharges](blocks/json/rc-circuit.json) | electric circuits, capacitor |",
    // gyroscope is in catalog.ts FIRST, so it precedes unlisted alpha-block and zebra-block (alphabetical)
    "| [How a gyroscope stays up: precession](blocks/json/gyroscope.json) | dynamics, gyroscope |",
    "| [How alpha works](blocks/json/alpha-block.json) | physics, waves |",
    "| [How a zebra runs](blocks/json/zebra-block.json) | biology, motion |",
  ]);
  assert.ok(res.changes.some((c: string) => c.includes("remove deleted block: beam-deflection")));
  assert.ok(res.changes.some((c: string) => c.includes("update row: rc-circuit")));
  assert.ok(res.changes.some((c: string) => c.includes("add block: alpha-block")));
});

test("syncReadmeTable preserves CRLF line endings and formats topics safely", () => {
  const crlf = SAMPLE_README.replace(/\n/g, "\r\n");
  const blocks = [
    { id: "rc-circuit", title: "How a capacitor charges", topics: ["electric circuits", "capacitor"] },
    { id: "beam-deflection", title: "How a beam bends", topics: ["mechanics of materials", "bending"] },
  ];
  const res = syncReadmeTable(crlf, blocks);
  assert.equal(res.changed, false);
  assert.equal(res.content, crlf);
  assert.equal(formatTopics(["a | b", "c", "d"]), "a \\| b, c");
});

test("parseBlockId accepts ids and file paths and rejects invalid names", () => {
  assert.equal(parseBlockId("rc-circuit"), "rc-circuit");
  assert.equal(parseBlockId("blocks/json/rc-circuit.json"), "rc-circuit");
  assert.equal(parseBlockId("blocks\\json\\rc-circuit.json"), "rc-circuit");
  assert.equal(parseBlockId(""), null);
  assert.equal(parseBlockId("Bad_Name"), null);
  assert.equal(parseBlockId("../outside"), null);
});

test("checkRegistration reports presence across catalog, try, names, and README", () => {
  const sources = {
    catalogSrc: 'const FIRST = ["rc-circuit", "gyroscope"];',
    tryMap: { "rc-circuit": { say: "Try this", patch: {} } },
    namesMap: {
      "rc-circuit": { en: "RC circuit", id: "rangkaian RC" },
      "partial-block": { en: "Partial only" },
    },
    readmeText: SAMPLE_README,
  };

  const ready = checkRegistration("rc-circuit", "How a capacitor charges", sources);
  assert.deepEqual(ready, {
    inCatalog: true,
    inTry: true,
    inNames: true,
    hasEnName: true,
    hasIdName: true,
    inReadme: true,
  });

  const missing = checkRegistration("partial-block", "Partial block", sources);
  assert.deepEqual(missing, {
    inCatalog: false,
    inTry: false,
    inNames: false,
    hasEnName: true,
    hasIdName: false,
    inReadme: false,
  });
});

test("buildReport renders status table, escapes untrusted text, and enforces size limit", () => {
  const report = buildReport([
    {
      name: "rc-circuit",
      ok: true,
      coreOk: true,
      notes: "ok",
      levels: { status: "pass", text: "0 problems" },
      translations: { status: "missing", text: "not found" },
    },
    {
      name: "bad|block",
      ok: false,
      coreOk: false,
      notes: "error with ```fence``` and <script>",
      levels: { status: "fail", text: "1 problem" },
      translations: { status: "pass", text: "0 problems" },
    },
  ]);

  assert.match(report, /Checked \*\*2\*\* changed blocks: \*\*1\*\* passed, \*\*1\*\* failed\./);
  assert.match(report, /\| `rc-circuit` \| pass \| pass \| not yet added \|/);
  assert.match(report, /\| `bad&#124;block` \| \*\*fail\*\* \| \*\*fail\*\* \| pass \|/);
  assert.match(report, /Indonesian translation missing for: `rc-circuit`/);
  assert.doesNotMatch(report, /```fence```/);

  const bounded = buildReport(
    [
      {
        name: "huge-block",
        ok: false,
        coreOk: false,
        notes: "x".repeat(5000),
        levels: { status: "fail", text: "fail" },
        translations: { status: "missing", text: "" },
      },
    ],
    { maxChars: 600 },
  );
  assert.ok(bounded.length <= 600, `Expected bounded report <= 600 chars, got ${bounded.length}`);
  assert.match(bounded, /Report truncated/);
});
