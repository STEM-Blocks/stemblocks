/**
 * Single-command readiness checklist for one block.
 *   pnpm check:block <block-id-or-path>
 *
 * Examples:
 *   pnpm check:block rc-circuit
 *   pnpm check:block blocks/json/rc-circuit.json
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TRY } from "../apps/site/src/try.ts";

/** Extracts a block id from either a bare id (`rc-circuit`) or a path (`blocks/json/rc-circuit.json`). */
export function parseBlockId(input) {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/\\/g, "/");
  if (normalized.split("/").includes("..")) return null;
  const name = basename(normalized, ".json");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) return null;
  return name;
}

/**
 * Checks whether a block is registered in the site, studio catalog, search names, and README table.
 *
 * @param {string} id
 * @param {string} title
 * @param {{ catalogSrc: string; tryMap: Record<string, unknown>; namesMap: Record<string, { en?: string; id?: string }>; readmeText: string }} sources
 */
export function checkRegistration(id, title, { catalogSrc, tryMap, namesMap, readmeText }) {
  const firstMatch = catalogSrc.match(/const\s+FIRST\s*=\s*\[([\s\S]*?)\];/);
  const inCatalog = firstMatch ? firstMatch[1].includes(`"${id}"`) : catalogSrc.includes(`"${id}"`);
  const inTry = Object.hasOwn(tryMap, id);
  const nameEntry = namesMap[id];
  const hasEnName = Boolean(nameEntry?.en?.trim());
  const hasIdName = Boolean(nameEntry?.id?.trim());
  const inNames = hasEnName && hasIdName;
  const inReadme = readmeText.includes(`[${title}](blocks/json/${id}.json)`);

  return {
    inCatalog,
    inTry,
    inNames,
    hasEnName,
    hasIdName,
    inReadme,
  };
}

function runNode(root, args) {
  const res = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: "utf8",
    timeout: 120_000,
  });
  const output = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();
  return { ok: res.status === 0, status: res.status ?? 1, output };
}

function printIndented(text) {
  if (!text) return;
  for (const line of text.split(/\r?\n/)) {
    console.log(`    ${line}`);
  }
}

function main() {
  const arg = process.argv[2];
  if (!arg || arg === "--help" || arg === "-h") {
    console.log("Usage: pnpm check:block <block-id-or-path>");
    console.log("Examples:");
    console.log("  pnpm check:block rc-circuit");
    console.log("  pnpm check:block blocks/json/rc-circuit.json");
    if (!arg) process.exitCode = 1;
    return;
  }

  const root = fileURLToPath(new URL("..", import.meta.url));
  const id = parseBlockId(arg);
  if (!id) {
    console.error(`Invalid block id or path: ${arg}`);
    console.error("Block ids use lowercase letters, digits, and hyphens only (e.g. rc-circuit).");
    process.exitCode = 1;
    return;
  }

  const relPath = `blocks/json/${id}.json`;
  const absPath = join(root, relPath);
  if (!existsSync(absPath)) {
    console.error(`Block not found: ${relPath}`);
    process.exitCode = 1;
    return;
  }

  let title = id;
  try {
    const doc = JSON.parse(readFileSync(absPath, "utf8"));
    if (typeof doc.title === "string" && doc.title.trim()) title = doc.title;
  } catch {
    // Core check below will report the exact JSON syntax error.
  }

  console.log(`Checking block: ${id} (${relPath})`);
  console.log("");

  let failed = false;
  const nextSteps = [];

  // 1. Core physics, units, and layout check
  const core = runNode(root, ["packages/core/src/cli.ts", "check", relPath]);
  if (core.ok) {
    console.log("[PASS] Core check (names, units, physics, layout)");
  } else {
    failed = true;
    console.log("[FAIL] Core check (names, units, physics, layout)");
    printIndented(core.output);
    nextSteps.push(`Fix the core issues above and re-run: pnpm check:block ${id}`);
  }

  // 2. School levels check
  const levelPath = join(root, "blocks/levels", `${id}.json`);
  if (existsSync(levelPath)) {
    const levels = runNode(root, ["scripts/levels.ts", id]);
    if (levels.ok) {
      console.log(`[PASS] School levels (blocks/levels/${id}.json)`);
    } else {
      failed = true;
      console.log(`[FAIL] School levels (blocks/levels/${id}.json)`);
      printIndented(levels.output);
      nextSteps.push(`Fix school level issues in blocks/levels/${id}.json (see docs/LEVELS.md)`);
    }
  } else {
    console.log(`[INFO] School levels: blocks/levels/${id}.json not found yet`);
    nextSteps.push(`Add school levels in blocks/levels/${id}.json (see docs/LEVELS.md)`);
  }

  // 3. Indonesian translation check
  const transPath = join(root, "blocks/id", `${id}.id.json`);
  if (existsSync(transPath)) {
    const trans = runNode(root, ["scripts/translations.ts", "blocks", id]);
    if (trans.ok) {
      console.log(`[PASS] Indonesian translation (blocks/id/${id}.id.json)`);
    } else {
      failed = true;
      console.log(`[FAIL] Indonesian translation (blocks/id/${id}.id.json)`);
      printIndented(trans.output);
      nextSteps.push(`Fix broken Indonesian entries in blocks/id/${id}.id.json (see docs/TRANSLATING.md)`);
    }
  } else {
    console.log(`[INFO] Indonesian translation: blocks/id/${id}.id.json not found (optional for English-only drafts)`);
    nextSteps.push(`Optional: add Indonesian translation in blocks/id/${id}.id.json (run: node scripts/translations.ts todo ${id})`);
  }

  // 4. Site and documentation registration checks
  const reg = checkRegistration(id, title, {
    catalogSrc: readFileSync(join(root, "packages/studio/src/catalog.ts"), "utf8"),
    tryMap: TRY,
    namesMap: JSON.parse(readFileSync(join(root, "apps/site/src/i18n/names.json"), "utf8")),
    readmeText: readFileSync(join(root, "README.md"), "utf8"),
  });

  const regItems = [
    {
      ok: reg.inCatalog,
      label: "Studio catalog (packages/studio/src/catalog.ts)",
      todo: `Add "${id}" to FIRST (and its categories) in packages/studio/src/catalog.ts`,
    },
    {
      ok: reg.inTry,
      label: "Try suggestion (apps/site/src/try.ts)",
      todo: `Add a change worth trying for "${id}" in apps/site/src/try.ts`,
    },
    {
      ok: reg.inNames,
      label: "Search names (apps/site/src/i18n/names.json)",
      todo: `Add English and Indonesian search names for "${id}" in apps/site/src/i18n/names.json`,
    },
    {
      ok: reg.inReadme,
      label: "README table (README.md)",
      todo: "Sync the README block table: pnpm sync:blocks",
    },
  ];

  for (const item of regItems) {
    if (item.ok) {
      console.log(`[PASS] ${item.label}`);
    } else {
      console.log(`[INFO] ${item.label}: not registered yet`);
      nextSteps.push(item.todo);
    }
  }

  console.log("");
  if (failed) {
    console.log("Result: FAILED (fix the [FAIL] items above).");
    process.exitCode = 1;
  } else if (nextSteps.length > 0) {
    console.log("Result: PASSED required checks. Remaining optional / registration items:");
  } else {
    console.log("Result: READY (all checks and registrations passed).");
  }

  if (nextSteps.length > 0) {
    console.log("");
    console.log("Next steps:");
    for (const step of nextSteps) {
      console.log(`  - ${step}`);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
