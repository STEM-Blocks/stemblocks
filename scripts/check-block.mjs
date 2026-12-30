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
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TRY } from "../apps/site/src/try.ts";
import { listed } from "../packages/studio/src/catalog.ts";

const BLOCK_ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const WINDOWS_ABS_RE = /^[A-Za-z]:[\\/]/;

/**
 * Resolves a CLI argument (either a bare block id or a path to `blocks/json/<id>.json`)
 * and rejects paths that resolve outside `<rootDir>/blocks/json/`.
 *
 * @param {string} input
 * @param {string} rootDir
 * @param {string} [cwd]
 */
export function resolveBlockTarget(input, rootDir, cwd = process.cwd()) {
  if (!input || typeof input !== "string") {
    return { ok: false, error: "Missing block id or path." };
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: "Missing block id or path." };
  }

  const looksLikePath =
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.startsWith(".") ||
    trimmed.endsWith(".json") ||
    WINDOWS_ABS_RE.test(trimmed);

  const blocksDir = resolve(rootDir, "blocks", "json");

  if (!looksLikePath) {
    if (!BLOCK_ID_RE.test(trimmed)) {
      return {
        ok: false,
        error: `Invalid block id: ${trimmed}. Block ids use lowercase letters, digits, and hyphens only (e.g. rc-circuit).`,
      };
    }
    return {
      ok: true,
      id: trimmed,
      relPath: `blocks/json/${trimmed}.json`,
      absPath: join(blocksDir, `${trimmed}.json`),
    };
  }

  // On POSIX hosts, treat Windows drive paths (e.g. C:\tmp\rc-circuit.json) as external paths.
  if (WINDOWS_ABS_RE.test(trimmed) && !isAbsolute(trimmed)) {
    return {
      ok: false,
      error: `Path "${trimmed}" is outside blocks/json/. Pass a block id or a path inside blocks/json/<id>.json.`,
    };
  }

  const candidate = resolve(cwd, trimmed.replace(/\\/g, "/"));
  const rel = relative(blocksDir, candidate).replace(/\\/g, "/");
  if (!rel || rel.startsWith("..") || rel.includes("/") || isAbsolute(rel) || !rel.endsWith(".json")) {
    return {
      ok: false,
      error: `Path "${trimmed}" is outside blocks/json/. Pass a block id or a path inside blocks/json/<id>.json.`,
    };
  }

  const id = rel.slice(0, -5);
  if (!BLOCK_ID_RE.test(id)) {
    return {
      ok: false,
      error: `Invalid block file name: ${rel}. Block ids use lowercase letters, digits, and hyphens only.`,
    };
  }

  return {
    ok: true,
    id,
    relPath: `blocks/json/${id}.json`,
    absPath: candidate,
  };
}

/**
 * Classifies output from `node scripts/translations.ts blocks <id>`.
 * `translations.ts` exits 0 for untranslated/stale entries and non-zero for broken ones.
 *
 * @param {boolean} ok
 * @param {string} output
 */
export function classifyTranslationResult(ok, output) {
  const text = (output ?? "").trim();
  if (!ok) {
    return { status: "fail", warnings: [], text };
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const warnings = lines.filter((l) => !/^\d+\s+problems?$/.test(l));
  const hasProblemsCount = /^([1-9]\d*)\s+problems?$/m.test(text);
  if (warnings.length > 0 || hasProblemsCount) {
    return { status: "warn", warnings, text };
  }
  return { status: "pass", warnings: [], text };
}

/**
 * Checks whether a block is registered in the site, studio catalog (`FIRST` and `CATEGORIES`),
 * search names, and README table.
 *
 * @param {string} id
 * @param {string} title
 * @param {{
 *   catalogSrc: string;
 *   listedIds?: Iterable<string>;
 *   tryMap: Record<string, unknown>;
 *   namesMap: Record<string, { en?: string; id?: string }>;
 *   readmeText: string;
 * }} sources
 */
export function checkRegistration(id, title, { catalogSrc, listedIds, tryMap, namesMap, readmeText }) {
  const firstMatch = catalogSrc.match(/const\s+FIRST\s*=\s*\[([\s\S]*?)\];/);
  const inCatalogOrder = firstMatch ? firstMatch[1].includes(`"${id}"`) : catalogSrc.includes(`"${id}"`);

  let inCatalogCategory = false;
  if (listedIds) {
    const set = listedIds instanceof Set ? listedIds : new Set(listedIds);
    inCatalogCategory = set.has(id);
  } else {
    const catMatch = catalogSrc.match(/const\s+CATEGORIES[\s\S]*?=\s*\[([\s\S]*?)\];/);
    inCatalogCategory = catMatch ? new RegExp(`["\\s]${id}["\\s]`).test(catMatch[1]) : false;
  }

  const inCatalog = inCatalogOrder && inCatalogCategory;
  const inTry = Object.hasOwn(tryMap, id);
  const nameEntry = namesMap[id];
  const hasEnName = Boolean(nameEntry?.en?.trim());
  const hasIdName = Boolean(nameEntry?.id?.trim());
  const inNames = hasEnName && hasIdName;
  const inReadme = readmeText.includes(`[${title}](blocks/json/${id}.json)`);

  return {
    inCatalog,
    inCatalogOrder,
    inCatalogCategory,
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
  const target = resolveBlockTarget(arg, root, process.cwd());
  if (!target.ok) {
    console.error(target.error);
    process.exitCode = 1;
    return;
  }

  const { id, relPath, absPath } = target;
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
    const rawTrans = runNode(root, ["scripts/translations.ts", "blocks", id]);
    const trans = classifyTranslationResult(rawTrans.ok, rawTrans.output);
    if (trans.status === "pass") {
      console.log(`[PASS] Indonesian translation (blocks/id/${id}.id.json)`);
    } else if (trans.status === "warn") {
      console.log(`[WARN] Indonesian translation (blocks/id/${id}.id.json): untranslated or stale entries (non-blocking)`);
      printIndented(trans.text);
      nextSteps.push(`Update Indonesian entries in blocks/id/${id}.id.json (run: node scripts/translations.ts todo ${id})`);
    } else {
      failed = true;
      console.log(`[FAIL] Indonesian translation (blocks/id/${id}.id.json)`);
      printIndented(trans.text);
      nextSteps.push(`Fix broken Indonesian entries in blocks/id/${id}.id.json (see docs/TRANSLATING.md)`);
    }
  } else {
    console.log(`[INFO] Indonesian translation: blocks/id/${id}.id.json not found (optional for English-only drafts)`);
    nextSteps.push(`Optional: add Indonesian translation in blocks/id/${id}.id.json (run: node scripts/translations.ts todo ${id})`);
  }

  // 4. Site and documentation registration checks
  const reg = checkRegistration(id, title, {
    catalogSrc: readFileSync(join(root, "packages/studio/src/catalog.ts"), "utf8"),
    listedIds: listed(),
    tryMap: TRY,
    namesMap: JSON.parse(readFileSync(join(root, "apps/site/src/i18n/names.json"), "utf8")),
    readmeText: readFileSync(join(root, "README.md"), "utf8"),
  });

  if (reg.inCatalog) {
    console.log("[PASS] Studio catalog (packages/studio/src/catalog.ts)");
  } else if (reg.inCatalogOrder && !reg.inCatalogCategory) {
    console.log("[INFO] Studio catalog (packages/studio/src/catalog.ts): in FIRST, but missing from CATEGORIES");
    nextSteps.push(`Add "${id}" to a category in CATEGORIES in packages/studio/src/catalog.ts`);
  } else if (!reg.inCatalogOrder && reg.inCatalogCategory) {
    console.log("[INFO] Studio catalog (packages/studio/src/catalog.ts): in CATEGORIES, but missing from FIRST");
    nextSteps.push(`Add "${id}" to FIRST in packages/studio/src/catalog.ts`);
  } else {
    console.log("[INFO] Studio catalog (packages/studio/src/catalog.ts): not registered yet");
    nextSteps.push(`Add "${id}" to FIRST and CATEGORIES in packages/studio/src/catalog.ts`);
  }

  const regItems = [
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
