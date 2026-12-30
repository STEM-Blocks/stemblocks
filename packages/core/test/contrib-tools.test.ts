import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { test } from "node:test";
// @ts-expect-error — .mjs scripts have no declaration files
import { formatTopics, syncReadmeTable } from "../../../scripts/sync-readme.mjs";
// @ts-expect-error — .mjs scripts have no declaration files
import { checkRegistration, classifyTranslationResult, resolveBlockTarget } from "../../../scripts/check-block.mjs";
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

test("syncReadmeTable preserves CRLF line endings and escapes backslashes and pipes in topics", () => {
  const crlf = SAMPLE_README.replace(/\n/g, "\r\n");
  const blocks = [
    { id: "rc-circuit", title: "How a capacitor charges", topics: ["electric circuits", "capacitor"] },
    { id: "beam-deflection", title: "How a beam bends", topics: ["mechanics of materials", "bending"] },
  ];
  const res = syncReadmeTable(crlf, blocks);
  assert.equal(res.changed, false);
  assert.equal(res.content, crlf);
  assert.equal(formatTopics(["a \\ b | c", "d", "e"]), "a \\\\ b \\| c, d");
});

test("resolveBlockTarget accepts bare ids and paths inside blocks/json, and rejects external paths", () => {
  const root = resolve("fake-repo-root");
  const blocksDir = join(root, "blocks", "json");

  const bare = resolveBlockTarget("rc-circuit", root, root);
  assert.equal(bare.ok, true);
  assert.equal(bare.id, "rc-circuit");
  assert.equal(bare.relPath, "blocks/json/rc-circuit.json");

  const posixRel = resolveBlockTarget("blocks/json/rc-circuit.json", root, root);
  assert.equal(posixRel.ok, true);
  assert.equal(posixRel.id, "rc-circuit");

  const winRel = resolveBlockTarget("blocks\\json\\rc-circuit.json", root, root);
  assert.equal(winRel.ok, true);
  assert.equal(winRel.id, "rc-circuit");

  const fromBlocksDir = resolveBlockTarget("rc-circuit.json", root, blocksDir);
  assert.equal(fromBlocksDir.ok, true);
  assert.equal(fromBlocksDir.id, "rc-circuit");

  const absInside = resolveBlockTarget(join(blocksDir, "rc-circuit.json"), root, root);
  assert.equal(absInside.ok, true);
  assert.equal(absInside.id, "rc-circuit");

  // External paths must be rejected instead of silently checking blocks/json/<basename>.json
  assert.equal(resolveBlockTarget("/tmp/rc-circuit.json", root, root).ok, false);
  assert.equal(resolveBlockTarget("C:\\tmp\\rc-circuit.json", root, root).ok, false);
  assert.equal(resolveBlockTarget("../outside.json", root, root).ok, false);
  assert.equal(resolveBlockTarget("rc-circuit.json", root, root).ok, false);
  assert.equal(resolveBlockTarget("", root, root).ok, false);
  assert.equal(resolveBlockTarget("Bad_Name", root, root).ok, false);
});

test("checkRegistration requires both FIRST order and CATEGORIES membership for studio catalog", () => {
  const sources = {
    catalogSrc: 'const FIRST = ["rc-circuit", "order-only"];',
    listedIds: ["rc-circuit", "category-only"],
    tryMap: { "rc-circuit": { say: "Try this", patch: {} } },
    namesMap: {
      "rc-circuit": { en: "RC circuit", id: "rangkaian RC" },
      "order-only": { en: "Order only", id: "urutan saja" },
      "partial-block": { en: "Partial only" },
    },
    readmeText: SAMPLE_README,
  };

  const ready = checkRegistration("rc-circuit", "How a capacitor charges", sources);
  assert.deepEqual(ready, {
    inCatalog: true,
    inCatalogOrder: true,
    inCatalogCategory: true,
    inTry: true,
    inNames: true,
    hasEnName: true,
    hasIdName: true,
    inReadme: true,
  });

  // In FIRST only, missing from CATEGORIES (would fail packages/studio/test/plan.test.ts)
  const orderOnly = checkRegistration("order-only", "Order only", sources);
  assert.equal(orderOnly.inCatalogOrder, true);
  assert.equal(orderOnly.inCatalogCategory, false);
  assert.equal(orderOnly.inCatalog, false);

  // In CATEGORIES only, missing from FIRST
  const catOnly = checkRegistration("category-only", "Category only", sources);
  assert.equal(catOnly.inCatalogOrder, false);
  assert.equal(catOnly.inCatalogCategory, true);
  assert.equal(catOnly.inCatalog, false);

  const missing = checkRegistration("partial-block", "Partial block", sources);
  assert.deepEqual(missing, {
    inCatalog: false,
    inCatalogOrder: false,
    inCatalogCategory: false,
    inTry: false,
    inNames: false,
    hasEnName: true,
    hasIdName: false,
    inReadme: false,
  });
});

test("classifyTranslationResult distinguishes clean pass, non-blocking warnings, and hard failures", () => {
  const clean = classifyTranslationResult(true, "0 problems");
  assert.equal(clean.status, "pass");
  assert.deepEqual(clean.warnings, []);

  const warned = classifyTranslationResult(
    true,
    "rc-circuit: not translated: How a capacitor charges\nrc-circuit: not in the block any more: Old text\n2 problems",
  );
  assert.equal(warned.status, "warn");
  assert.equal(warned.warnings.length, 2);

  const failed = classifyTranslationResult(false, "rc-circuit: values, links or maths differ\n1 problems");
  assert.equal(failed.status, "fail");
});

test("buildReport renders status table, surfaces translation warnings, escapes text, and enforces size limit", () => {
  const report = buildReport([
    {
      name: "rc-circuit",
      ok: true,
      coreOk: true,
      notes: "ok",
      levels: { status: "pass", text: "0 problems" },
      translations: { status: "warn", text: "rc-circuit: not translated: New beat\n1 problems" },
    },
    {
      name: "draft-block",
      ok: true,
      coreOk: true,
      notes: "ok",
      levels: { status: "missing", text: "not found" },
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

  assert.match(report, /Checked \*\*3\*\* changed blocks: \*\*2\*\* passed, \*\*1\*\* failed\./);
  assert.match(report, /\| `rc-circuit` \| pass \| pass \| warn \|/);
  assert.match(report, /\| `draft-block` \| pass \| not yet added \| not yet added \|/);
  assert.match(report, /\| `bad&#124;block` \| \*\*fail\*\* \| \*\*fail\*\* \| pass \|/);
  assert.match(report, /Indonesian translation warnings \(untranslated or stale entries, non-blocking\) for: `rc-circuit`\./);
  assert.match(report, /<summary>Indonesian translation warnings for rc-circuit<\/summary>/);
  assert.match(report, /rc-circuit: not translated: New beat/);
  assert.match(report, /Indonesian translation missing for: `draft-block`/);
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
