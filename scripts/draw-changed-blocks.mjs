/**
 * Checks and draws the blocks that differ from a commit: node scripts/draw-changed-blocks.mjs main out
 * Writes one PNG for each block, a page with all of them, and a size-bounded Markdown report (`report.md`).
 * In GitHub Actions it also writes the step summary.
 */
import { execFile, execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { classifyTranslationResult } from "./check-block.mjs";

// Names and messages come from a pull request. They are text, never markup.
const esc = (s) => String(s).replace(/[&<>"'`|]/g, (c) => `&#${c.charCodeAt(0)};`);
const safeFence = (s) => String(s).replace(/```/g, "`\u200b``");

const MAX_DETAIL_CHARS = 1500;
const MAX_REPORT_CHARS = 12000;

function trimText(text, max) {
  if (!text || text.length <= max) return text;
  return `${text.slice(0, max)}\n... (truncated, see workflow summary for full output)`;
}

function statusBadge(status) {
  if (status === "pass") return "pass";
  if (status === "warn") return "warn";
  if (status === "fail") return "**fail**";
  return "not yet added";
}

/**
 * Builds a clean, size-bounded Markdown report for PR comments.
 *
 * @param {Array<{
 *   name: string;
 *   ok: boolean;
 *   coreOk?: boolean;
 *   notes: string;
 *   levels?: { status: "pass" | "fail" | "missing"; text: string };
 *   translations?: { status: "pass" | "warn" | "fail" | "missing"; text: string };
 * }>} seen
 * @param {{ maxChars?: number }} [options]
 */
export function buildReport(seen, { maxChars = MAX_REPORT_CHARS } = {}) {
  if (!seen.length) {
    return "No changed blocks to check.\n";
  }

  const passed = seen.filter((item) => item.ok).length;
  const failed = seen.length - passed;
  const lines = [
    `Checked **${seen.length}** changed block${seen.length === 1 ? "" : "s"}: **${passed}** passed, **${failed}** failed.`,
    "",
    "| Block | Core & render | School levels | Indonesian |",
    "| --- | --- | --- | --- |",
  ];

  for (const item of seen) {
    const coreStatus = (item.coreOk ?? item.ok) ? "pass" : "**fail**";
    const levelStatus = statusBadge(item.levels?.status ?? "missing");
    const transStatus = statusBadge(item.translations?.status ?? "missing");
    lines.push(`| \`${esc(item.name)}\` | ${coreStatus} | ${levelStatus} | ${transStatus} |`);
  }

  const missingLevels = seen.filter((i) => i.levels?.status === "missing").map((i) => i.name);
  const missingTrans = seen.filter((i) => i.translations?.status === "missing").map((i) => i.name);
  const warnTrans = seen.filter((i) => i.translations?.status === "warn");
  if (missingLevels.length || missingTrans.length || warnTrans.length) {
    lines.push("");
    if (missingLevels.length) {
      lines.push(`- School levels missing for: ${missingLevels.map((n) => `\`${esc(n)}\``).join(", ")} (see \`docs/LEVELS.md\`).`);
    }
    if (missingTrans.length) {
      lines.push(`- Indonesian translation missing for: ${missingTrans.map((n) => `\`${esc(n)}\``).join(", ")} (optional for English-only drafts; see \`docs/TRANSLATING.md\`).`);
    }
    if (warnTrans.length) {
      lines.push(`- Indonesian translation warnings (untranslated or stale entries, non-blocking) for: ${warnTrans.map((i) => `\`${esc(i.name)}\``).join(", ")}.`);
    }
  }

  const failedItems = seen.filter((item) => !item.ok);
  if (failedItems.length) {
    lines.push("");
    for (const item of failedItems) {
      const detail = trimText(safeFence(item.notes || "Check failed."), MAX_DETAIL_CHARS);
      lines.push(`<details><summary>Details for ${esc(item.name)}</summary>`, "", "```text", detail, "```", "</details>", "");
    }
  }

  const warnOnlyTrans = warnTrans.filter((item) => item.ok && item.translations?.text);
  if (warnOnlyTrans.length) {
    lines.push("");
    for (const item of warnOnlyTrans) {
      const detail = trimText(safeFence(item.translations.text), MAX_DETAIL_CHARS);
      lines.push(`<details><summary>Indonesian translation warnings for ${esc(item.name)}</summary>`, "", "```text", detail, "```", "</details>", "");
    }
  }

  let report = `${lines.join("\n").trimEnd()}\n`;
  if (report.length > maxChars) {
    const suffix = "\n\n_(Report truncated to fit comment limit; see the workflow run summary for complete output.)_\n";
    report = `${report.slice(0, Math.max(0, maxChars - suffix.length)).trimEnd()}${suffix}`;
  }
  return report;
}

function runNode(root, args) {
  return new Promise((done) => {
    execFile(process.execPath, args, { cwd: root, timeout: 120_000 }, (e, stdout, stderr) => {
      done({ ok: !e, text: `${stdout}${stderr}`.trim() || (e?.message ?? "") });
    });
  });
}

async function main() {
  const [base = "main", folder = "pictures"] = process.argv.slice(2);
  const out = resolve(folder);
  const root = fileURLToPath(new URL("..", import.meta.url));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  const changed = git("diff", "--name-only", "--diff-filter=d", "-z", base, "--", "blocks/json/*.json");
  const fresh = git("ls-files", "--others", "--exclude-standard", "-z", "--", "blocks/json/*.json");

  const stem = (...args) => runNode(root, ["packages/core/src/cli.ts", ...args]);

  mkdirSync(out, { recursive: true });
  const page = [];
  const summary = ["## Changed blocks", ""];
  let bad = false;

  async function look(file) {
    const name = basename(file, ".json");
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
      return {
        name: file,
        ok: false,
        coreOk: false,
        notes: "A file name has small letters, digits and hyphens only",
        levels: { status: "missing", text: "" },
        translations: { status: "missing", text: "" },
      };
    }
    const picture = join(out, `${name}.png`);
    let story = false;
    try {
      story = JSON.parse(readFileSync(join(root, file), "utf8")).story?.length > 0;
    } catch { /* The check says what is wrong */ }

    const check = await stem("check", file);
    const draw = await stem("render", file, ...(story ? ["--beats"] : []), "-o", picture);
    const coreOk = check.ok && draw.ok;

    let levels = { status: "missing", text: `No blocks/levels/${name}.json yet` };
    if (existsSync(join(root, "blocks/levels", `${name}.json`))) {
      const res = await runNode(root, ["scripts/levels.ts", name]);
      levels = { status: res.ok ? "pass" : "fail", text: res.text };
    }

    let translations = { status: "missing", text: `No blocks/id/${name}.id.json yet (optional for English-only drafts)` };
    if (existsSync(join(root, "blocks/id", `${name}.id.json`))) {
      const res = await runNode(root, ["scripts/translations.ts", "blocks", name]);
      const classified = classifyTranslationResult(res.ok, res.text);
      translations = { status: classified.status, text: classified.text };
    }

    const ok = coreOk && levels.status !== "fail" && translations.status !== "fail";
    const noteParts = [check.text, draw.text];
    if (levels.status === "fail") noteParts.push(`[levels]\n${levels.text}`);
    else if (levels.status === "missing") noteParts.push(`[levels] ${levels.text}`);
    if (translations.status === "fail") noteParts.push(`[translations]\n${translations.text}`);
    else if (translations.status === "warn") noteParts.push(`[translations] (warnings)\n${translations.text}`);
    else if (translations.status === "missing") noteParts.push(`[translations] ${translations.text}`);

    return {
      name,
      picture,
      ok,
      coreOk,
      levels,
      translations,
      notes: noteParts.filter(Boolean).join("\n"),
    };
  }

  const files = [...new Set([...changed, ...fresh])];
  const seen = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, availableParallelism()) }, async () => {
    while (next < files.length) {
      const i = next++;
      seen[i] = await look(files[i]);
    }
  }));

  for (const { name, picture, ok, notes } of seen) {
    bad ||= !ok;
    console.log(notes);
    summary.push(`### ${esc(name)}: ${ok ? "passes" : "fails"}`, "", `<pre>${esc(notes)}</pre>`, "");
    page.push(`<h2>${esc(name)}</h2><pre>${esc(notes)}</pre>`);
    if (picture && existsSync(picture)) page.push(`<img alt="Every beat of ${name}" src="data:image/png;base64,${readFileSync(picture, "base64")}">`);
  }

  if (!page.length) {
    summary.push("No block to draw.");
  } else {
    writeFileSync(join(out, "blocks.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Changed blocks</title><style>body{font:16px/1.5 system-ui;margin:2rem;color:#1c2123;background:#fff}img{max-width:100%}pre{white-space:pre-wrap;color:#566066}</style><h1>Changed blocks</h1>${page.join("\n")}</html>\n`);
    writeFileSync(join(out, "report.md"), buildReport(seen), "utf8");
  }

  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary.join("\n")}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `drawn=${page.length > 0}\n`);
  if (bad) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
