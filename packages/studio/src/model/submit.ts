import { REPO } from "../host/host.ts";
import { say } from "../say.ts";
import type { StemDoc } from "./core.ts";
import { isObj } from "./paths.ts";
import { LONG } from "./share.ts";
import { wordsOf } from "./simple.ts";

/** Safe upper bound for pre-filled GitHub issue URLs across browsers and GitHub. */
export const MAX_SUBMISSION_URL = 6000;

const VALID_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_HTTP_URL = /^https?:\/\/\S+$/;

export type Readiness = {
  /** Valid lowercase-hyphen slug, derived from doc.id or doc.title with "block" fallback. */
  blockId: string;
  /** True when all recommended library pieces are present. */
  ready: boolean;
  /** Human-readable hints for missing recommended pieces. */
  hints: string[];
};

const clean = (s: string): string => {
  let out = "";
  const normalized = s.replace(/\r\n?/g, "\n");
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code === 9 || code === 10 || (code >= 32 && code !== 127)) out += normalized[i];
  }
  return out.trim();
};

const oneLine = (s: string): string => clean(s).replace(/\s+/g, " ");

const exprText = (v: unknown): string => {
  if (typeof v === "string") return oneLine(v);
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
};

/** Escapes Markdown syntax that can inject links, HTML or formatting in inline text. */
const escapeMdInline = (s: string): string =>
  s.replace(/[\\`*_[\]<>~|]/g, "\\$&");

/** Escapes Markdown in multi-line text while keeping plain prose readable. */
const escapeMdBlock = (s: string): string =>
  s
    .split("\n")
    .map((line) => escapeMdInline(line).replace(/^(\s*)(#{1,6}\s|>|[-+*]\s|\d+\.\s)/, "$1\\$2"))
    .join("\n");

const clip = (s: string, max: number): string => {
  if (max <= 0) return "";
  const chars = Array.from(s);
  if (chars.length <= max) return s;
  if (max <= 3) return chars.slice(0, max).join("");
  return `${chars.slice(0, max - 3).join("").trimEnd()}...`;
};

const safeLinkOf = (link?: string | null): string | null => {
  if (typeof link !== "string") return null;
  const trimmed = clean(link);
  if (!trimmed || trimmed.length > LONG || !SAFE_HTTP_URL.test(trimmed)) return null;
  return trimmed;
};

/** Valid lowercase-hyphen slug for a block, suitable for `blocks/json/<id>.json`. */
export function slugOf(doc: StemDoc): string {
  const raw = isObj(doc) && typeof doc.id === "string" ? doc.id : "";
  if (VALID_ID.test(raw)) return raw;
  const from = raw.trim() || wordsOf(isObj(doc) ? doc.title : "");
  const slug = from
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/, "");
  return slug || "block";
}

/** Library file name ready for `blocks/json/`, using a valid slug fallback. */
export const libraryFileName = (doc: StemDoc): string => `${slugOf(doc)}.json`;

const paramCount = (doc: StemDoc): number =>
  isObj(doc) && isObj(doc.params) ? Object.keys(doc.params).length : 0;

const hasCheckContent = (item: unknown): boolean => {
  if (!isObj(item)) return false;
  if (typeof item.about === "string" && oneLine(item.about).length > 0) return true;
  if (exprText(item.expr).length > 0) return true;
  if (exprText(item.equals).length > 0) return true;
  return item.constant === true;
};

const hasStoryContent = (item: unknown): boolean => {
  if (!isObj(item)) return false;
  if (oneLine(wordsOf(item.title)).length > 0) return true;
  if (clean(wordsOf(item.say)).length > 0) return true;
  if (isObj(item.ask)) {
    if (clean(wordsOf(item.ask.question)).length > 0) return true;
    if (Array.isArray(item.ask.options) && item.ask.options.length > 0) return true;
    if (isObj(item.ask.sketch) || isObj(item.ask.place)) return true;
  }
  return false;
};

const checkLines = (doc: StemDoc): string[] => {
  if (!isObj(doc) || !Array.isArray(doc.checks)) return [];
  const out: string[] = [];
  for (const item of doc.checks) {
    if (!isObj(item)) continue;
    const about = typeof item.about === "string" ? oneLine(item.about) : "";
    if (about) {
      out.push(about);
      continue;
    }
    const expr = exprText(item.expr);
    const equals = exprText(item.equals);
    if (expr && equals) out.push(`${expr} = ${equals}`);
    else if (expr) out.push(expr);
  }
  return out;
};

/** Checks whether a document has the recommended pieces for the StemBlocks library. */
export function checkReadiness(doc: StemDoc): Readiness {
  const blockId = slugOf(doc);
  const hints: string[] = [];
  const rawId = isObj(doc) && typeof doc.id === "string" ? doc.id : "";
  if (!VALID_ID.test(rawId)) {
    hints.push(say("Give the block a lowercase id with hyphens, such as \"spring-mass\"."));
  }
  const title = oneLine(wordsOf(isObj(doc) ? doc.title : ""));
  if (!title) {
    hints.push(say("Add a plain title that names the mechanism."));
  }
  const about = clean(wordsOf(isObj(doc) ? doc.about : ""));
  if (!about) {
    hints.push(say("Add a short description in \"about\"."));
  }
  const checks = isObj(doc) && Array.isArray(doc.checks) ? doc.checks.filter(hasCheckContent) : [];
  if (checks.length === 0) {
    hints.push(say("Add at least one physics check in \"checks\"."));
  }
  const story = isObj(doc) && Array.isArray(doc.story) ? doc.story.filter(hasStoryContent) : [];
  if (story.length === 0) {
    hints.push(say("Add at least one step to the story."));
  }
  return { blockId, ready: hints.length === 0, hints };
}

/** Concise plain-Markdown summary for pasting into a GitHub submission issue. */
export function submissionSummary(doc: StemDoc, link?: string | null): string {
  const blockId = slugOf(doc);
  const title = oneLine(wordsOf(isObj(doc) ? doc.title : "")) || blockId;
  const about = clean(wordsOf(isObj(doc) ? doc.about : ""));
  const params = paramCount(doc);
  const checks = checkLines(doc);
  const safeLink = safeLinkOf(link);

  const lines: string[] = [
    `### ${escapeMdInline(title)}`,
    "",
    `- **Block id:** \`${blockId}\``,
    `- **Parameters:** ${params}`,
  ];
  if (about) {
    lines.push("", escapeMdBlock(about));
  }
  if (checks.length > 0) {
    lines.push("", "**Checks**", ...checks.map((c) => `- ${escapeMdInline(c)}`));
  } else {
    lines.push("", "**Checks:** none yet");
  }
  if (safeLink) {
    lines.push("", `- **Studio link:** ${safeLink}`);
  }
  return lines.join("\n");
}

type IssueFields = { title: string; object: string; law: string; sources: string };

const buildIssueUrl = (fields: IssueFields): string => {
  const url = new URL(`${REPO}/issues/new`);
  url.searchParams.set("template", "3-block.yml");
  url.searchParams.set("title", fields.title);
  if (fields.object) url.searchParams.set("object", fields.object);
  if (fields.law) url.searchParams.set("law", fields.law);
  if (fields.sources) url.searchParams.set("sources", fields.sources);
  return url.href;
};

/** Pre-filled GitHub new-issue URL for submitting a block, safely bounded in length. */
export function submissionUrl(doc: StemDoc, link?: string | null): string {
  const blockId = slugOf(doc);
  const titleText = oneLine(wordsOf(isObj(doc) ? doc.title : "")) || blockId;
  const about = clean(wordsOf(isObj(doc) ? doc.about : ""));
  const params = paramCount(doc);
  const checks = checkLines(doc);
  const safeLink = safeLinkOf(link);

  const baseSources = `Block file: blocks/json/${blockId}.json (attach ${blockId}.json to this issue).`;
  const fields: IssueFields = {
    title: `New block: ${titleText}`,
    object: about
      ? `${about}\n\nParameters: ${params}`
      : `${titleText} (${params} ${params === 1 ? "parameter" : "parameters"})`,
    law: checks.map((c) => `- ${c}`).join("\n"),
    sources: safeLink ? `${baseSources}\nStudio link: ${safeLink}` : baseSources,
  };

  let href = buildIssueUrl(fields);
  if (href.length <= MAX_SUBMISSION_URL) return href;

  // Drop the share link first so it is never truncated mid-URL.
  if (safeLink) {
    fields.sources = baseSources;
    href = buildIssueUrl(fields);
    if (href.length <= MAX_SUBMISSION_URL) return href;
  }

  // Progressively trim fields until the encoded URL fits within MAX_SUBMISSION_URL.
  const order: (keyof IssueFields)[] = ["object", "law", "sources", "title"];
  for (const key of order) {
    while (href.length > MAX_SUBMISSION_URL && fields[key].length > 0) {
      const over = href.length - MAX_SUBMISSION_URL;
      const current = Array.from(fields[key]).length;
      const cut = Math.max(1, Math.min(current, Math.ceil(over / 2)));
      const nextLen = Math.max(0, current - cut);
      fields[key] = nextLen <= 12 ? (key === "title" ? clip(fields[key], Math.max(1, nextLen)) : "") : clip(fields[key], nextLen);
      href = buildIssueUrl(fields);
    }
    if (href.length <= MAX_SUBMISSION_URL) break;
  }
  return href;
}
