/**
 * Keeps the block table under `## The blocks` in README.md in sync with `blocks/json/*.json`.
 *   node scripts/sync-readme.mjs           updates README.md in place
 *   node scripts/sync-readme.mjs --check   exits non-zero if README.md is out of sync
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inOrder } from "../packages/studio/src/catalog.ts";

const TABLE_HEADING = /^## The blocks[ \t]*$/m;
const TABLE_HEADER = /^\| Block \| Topic \|[ \t]*$/;
const TABLE_SEP = /^\| --- \| --- \|[ \t]*$/;
const ROW_RE = /^\| \[([^\]]+)\]\(blocks\/json\/([^)/\\]+)\.json\) \|(.*)\|$/;

/** Concise topic string for a newly added block row. */
export function formatTopics(topics) {
  if (!Array.isArray(topics) || topics.length === 0) return "";
  return topics
    .filter((t) => typeof t === "string" && t.trim())
    .slice(0, 2)
    .map((t) => t.trim().replace(/\\/g, "\\\\").replace(/\|/g, "\\|"))
    .join(", ");
}

/**
 * Synchronizes the `| Block | Topic |` table under `## The blocks`.
 * - Preserves existing row order and curated topic descriptions for blocks already listed.
 * - Updates changed titles in place (and fills blank topics from `doc.topics`).
 * - Removes rows for deleted blocks and collapses duplicate rows.
 * - Appends new blocks in deterministic order (`orderIds` first, then alphabetical by id).
 *
 * @param {string} readmeText
 * @param {Array<{ id: string; title: string; topics?: string[] }>} blocks
 * @param {(list: Array<{ id: string; title: string; topics?: string[] }>) => Array<{ id: string; title: string; topics?: string[] }>} [sortNew]
 */
export function syncReadmeTable(readmeText, blocks, sortNew = inOrder) {
  const eol = readmeText.includes("\r\n") ? "\r\n" : "\n";
  const lines = readmeText.split(/\r?\n/);

  const headingIdx = lines.findIndex((line) => TABLE_HEADING.test(line));
  if (headingIdx === -1) {
    throw new Error("Could not find `## The blocks` heading in README.md");
  }

  let headerIdx = -1;
  for (let i = headingIdx + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) break;
    if (TABLE_HEADER.test(lines[i]) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) {
    throw new Error("Could not find `| Block | Topic |` table under `## The blocks` in README.md");
  }

  const bodyStart = headerIdx + 2;
  let bodyEnd = bodyStart;
  while (bodyEnd < lines.length && lines[bodyEnd].startsWith("|")) {
    bodyEnd++;
  }

  const byId = new Map(blocks.map((b) => [b.id, b]));
  const existingRows = lines.slice(bodyStart, bodyEnd);
  const nextRows = [];
  const seen = new Set();
  const changes = [];

  for (const line of existingRows) {
    const match = line.match(ROW_RE);
    if (!match) {
      changes.push(`remove malformed row: ${line}`);
      continue;
    }
    const [, existingTitle, id, rawTopic] = match;
    const block = byId.get(id);
    if (!block) {
      changes.push(`remove deleted block: ${id}`);
      continue;
    }
    if (seen.has(id)) {
      changes.push(`remove duplicate row: ${id}`);
      continue;
    }
    seen.add(id);

    const existingTopic = rawTopic.trim();
    const topic = existingTopic || formatTopics(block.topics);
    const updatedRow = `| [${block.title}](blocks/json/${id}.json) | ${topic} |`;
    if (existingTitle !== block.title || updatedRow !== line) {
      changes.push(`update row: ${id} (${existingTitle} -> ${block.title})`);
    }
    nextRows.push(updatedRow);
  }

  const added = blocks
    .filter((b) => !seen.has(b.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  const orderedNew = sortNew(added);
  for (const block of orderedNew) {
    const topic = formatTopics(block.topics);
    const row = `| [${block.title}](blocks/json/${block.id}.json) | ${topic} |`;
    nextRows.push(row);
    changes.push(`add block: ${block.id}`);
  }

  const updatedLines = [
    ...lines.slice(0, bodyStart),
    ...nextRows,
    ...lines.slice(bodyEnd),
  ];
  const content = updatedLines.join(eol);
  return {
    content,
    changed: content !== readmeText,
    changes,
    count: nextRows.length,
  };
}

export function loadBlocks(rootDir) {
  const dir = join(rootDir, "blocks/json");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => {
      const id = file.slice(0, -5);
      const doc = JSON.parse(readFileSync(join(dir, file), "utf8"));
      return { id, title: doc.title ?? id, topics: doc.topics ?? [] };
    });
}

function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  const root = fileURLToPath(new URL("..", import.meta.url));
  const readmePath = join(root, "README.md");
  const readmeText = readFileSync(readmePath, "utf8");
  const blocks = loadBlocks(root);
  const result = syncReadmeTable(readmeText, blocks);

  if (checkOnly) {
    if (result.changed) {
      console.error("README.md block table is out of sync:");
      for (const c of result.changes) console.error(`  - ${c}`);
      console.error("Run: pnpm sync:blocks");
      process.exitCode = 1;
    } else {
      console.log(`README.md block table is in sync (${result.count} blocks).`);
    }
    return;
  }

  if (result.changed) {
    writeFileSync(readmePath, result.content, "utf8");
    console.log(`Updated README.md (${result.changes.length} change${result.changes.length === 1 ? "" : "s"}, ${result.count} blocks):`);
    for (const c of result.changes) console.log(`  - ${c}`);
  } else {
    console.log(`README.md is already up to date (${result.count} blocks).`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
