import type { Level } from "../../../packages/core/src/levels.ts";

export const CREDIT_ROLES = ["authors", "reviewers", "levels", "translators"] as const;
export type CreditRole = (typeof CREDIT_ROLES)[number];

export const CREDIT_LEVELS: readonly Level[] = ["sd", "smp", "sma", "s1", "s2"] as const;

export type CreditPerson = {
  name: string;
  affiliation?: string;
  github?: string;
  reviewedAt?: string;
  levels?: Level[];
};

export type BlockCredit = Partial<Record<CreditRole, CreditPerson[]>>;
export type CreditsMap = Record<string, BlockCredit>;

export type ContributorSummary = {
  name: string;
  affiliation?: string;
  github?: string;
  roles: CreditRole[];
  blocks: string[];
};

const VALID_ROLES = new Set<string>(CREDIT_ROLES);
const VALID_LEVELS = new Set<string>(CREDIT_LEVELS);
const VALID_PERSON_KEYS = new Set(["name", "affiliation", "github", "reviewedAt", "levels"]);
// Consecutive hyphens are allowed because some older GitHub accounts have them.
const GITHUB_HANDLE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

function describeValue(value: unknown): string {
  try {
    const json = JSON.stringify(value);
    if (json !== undefined) return json;
  } catch {
    // Fall through for unserializable values (e.g. circular references, BigInt).
  }
  return typeof value;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isValidDate(value: string): boolean {
  if (!DATE_FORMAT.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Validates blocks/credits.json against known block IDs and strict field constraints. */
export function validateCredits(credits: unknown, validBlockIds: Iterable<string>): string[] {
  const errors: string[] = [];
  if (!isPlainObject(credits)) return ["blocks/credits.json: root must be a JSON object"];

  const valid = new Set(validBlockIds);
  for (const [blockId, entry] of Object.entries(credits)) {
    if (!valid.has(blockId)) errors.push(`blocks/credits.json: unknown block "${blockId}"`);
    if (!isPlainObject(entry)) {
      errors.push(`blocks/credits.json: ${blockId}: entry must be an object`);
      continue;
    }
    for (const [role, people] of Object.entries(entry)) {
      if (!VALID_ROLES.has(role)) {
        errors.push(`blocks/credits.json: ${blockId}: invalid role "${role}" (expected one of ${CREDIT_ROLES.join(", ")})`);
        continue;
      }
      if (!Array.isArray(people)) {
        errors.push(`blocks/credits.json: ${blockId}.${role}: must be an array`);
        continue;
      }
      for (let i = 0; i < people.length; i++) {
        const person = people[i];
        const at = `blocks/credits.json: ${blockId}.${role}[${i}]`;
        if (!isPlainObject(person)) {
          errors.push(`${at}: person must be an object`);
          continue;
        }
        for (const key of Object.keys(person)) {
          if (!VALID_PERSON_KEYS.has(key)) errors.push(`${at}: unknown field "${key}"`);
        }
        if (typeof person.name !== "string" || !person.name.trim()) {
          errors.push(`${at}.name: must be a non-empty string`);
        } else if (person.name.length > 120) {
          errors.push(`${at}.name: must be at most 120 characters`);
        }
        if (person.affiliation !== undefined) {
          if (typeof person.affiliation !== "string" || !person.affiliation.trim()) {
            errors.push(`${at}.affiliation: must be a non-empty string`);
          } else if (person.affiliation.length > 160) {
            errors.push(`${at}.affiliation: must be at most 160 characters`);
          }
        }
        if (person.github !== undefined) {
          if (typeof person.github !== "string" || !GITHUB_HANDLE.test(person.github)) {
            errors.push(`${at}.github: ${describeValue(person.github)} is not a valid GitHub username`);
          }
        }
        if (person.reviewedAt !== undefined) {
          if (typeof person.reviewedAt !== "string" || !isValidDate(person.reviewedAt)) {
            errors.push(`${at}.reviewedAt: ${describeValue(person.reviewedAt)} must be a valid YYYY-MM-DD date`);
          }
        }
        if (person.levels !== undefined) {
          if (!Array.isArray(person.levels) || person.levels.length === 0) {
            errors.push(`${at}.levels: must be a non-empty array of school levels`);
          } else {
            for (const level of person.levels) {
              if (typeof level !== "string" || !VALID_LEVELS.has(level)) {
                errors.push(`${at}.levels: invalid level ${describeValue(level)} (expected one of ${CREDIT_LEVELS.join(", ")})`);
              }
            }
          }
        }
      }
    }
  }
  return errors;
}

/** Merges contributions by person (GitHub handle if present, else name + affiliation) across all blocks. */
export function aggregateContributors(credits: CreditsMap): ContributorSummary[] {
  type Acc = { name: string; affiliation?: string; github?: string; roles: Set<CreditRole>; blocks: Set<string> };
  const nameKeyOf = (person: CreditPerson) =>
    JSON.stringify([person.name.trim().toLowerCase(), (person.affiliation ?? "").trim().toLowerCase()]);

  const byHandle = new Map<string, Acc>();
  const handlesByName = new Map<string, Set<string>>();
  const withoutHandle: Array<{ blockId: string; role: CreditRole; person: CreditPerson }> = [];

  for (const [blockId, entry] of Object.entries(credits)) {
    for (const role of CREDIT_ROLES) {
      const list = entry[role];
      if (!list) continue;
      for (const person of list) {
        if (!person.github) {
          withoutHandle.push({ blockId, role, person });
          continue;
        }
        const ghKey = person.github.toLowerCase();
        let item = byHandle.get(ghKey);
        if (!item) {
          item = {
            name: person.name.trim(),
            affiliation: person.affiliation?.trim() || undefined,
            github: person.github,
            roles: new Set<CreditRole>(),
            blocks: new Set<string>(),
          };
          byHandle.set(ghKey, item);
        } else if (!item.affiliation && person.affiliation?.trim()) {
          item.affiliation = person.affiliation.trim();
        }
        item.roles.add(role);
        item.blocks.add(blockId);

        const nKey = nameKeyOf(person);
        let handles = handlesByName.get(nKey);
        if (!handles) {
          handles = new Set<string>();
          handlesByName.set(nKey, handles);
        }
        handles.add(ghKey);
      }
    }
  }

  const byNameOnly = new Map<string, Acc>();
  for (const { blockId, role, person } of withoutHandle) {
    const nKey = nameKeyOf(person);
    const matches = handlesByName.get(nKey);
    if (matches && matches.size === 1) {
      const ghKey = [...matches][0];
      const item = byHandle.get(ghKey)!;
      item.roles.add(role);
      item.blocks.add(blockId);
      continue;
    }
    let item = byNameOnly.get(nKey);
    if (!item) {
      item = {
        name: person.name.trim(),
        affiliation: person.affiliation?.trim() || undefined,
        roles: new Set<CreditRole>(),
        blocks: new Set<string>(),
      };
      byNameOnly.set(nKey, item);
    }
    item.roles.add(role);
    item.blocks.add(blockId);
  }

  return [...byHandle.values(), ...byNameOnly.values()]
    .map((item): ContributorSummary => ({
      name: item.name,
      ...(item.affiliation ? { affiliation: item.affiliation } : {}),
      ...(item.github ? { github: item.github } : {}),
      roles: CREDIT_ROLES.filter((r) => item.roles.has(r)),
      blocks: [...item.blocks].sort(),
    }))
    .sort((a, b) => b.blocks.length - a.blocks.length || a.name.localeCompare(b.name));
}

/** Builds a prefilled GitHub Issue URL for the block review form. */
export function reviewIssueUrl(repo: string, blockId: string, level?: string): string {
  const params = new URLSearchParams({ template: "6-review.yml", block: blockId });
  if (level) params.set("level", level);
  return `${repo.replace(/\/+$/, "")}/issues/new?${params.toString()}`;
}
