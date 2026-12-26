import { compileBlock } from "../../../core/src/block.ts";
import { check, checkBlock, type Report } from "../../../core/src/check.ts";
import type { Shot } from "../ai/tools.ts";
import type { Drawing } from "./engine.ts";
import type { StemDoc } from "./core.ts";

type Entry = { block: ReturnType<typeof compileBlock>; report?: Report; picture?: { shot: Shot; drawing: Drawing } };

// Messages are private structured clones. Order matters for nodes and parameters,
// and JSON.stringify would conflate -0 with 0 and omit undefined properties.
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (!Array.isArray(a) && Object.getPrototypeOf(a) !== Object.prototype) return false;
  if (Array.isArray(a) && a.length !== (b as unknown[]).length) return false;
  const keys = Object.keys(a), other = Object.keys(b);
  return keys.length === other.length && keys.every((k, i) =>
    k === other[i] && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Only the latest document stays alive. Each job still gets its own player. */
export class Snapshot {
  private last?: Entry;
  for(doc: StemDoc, checking = false): Entry {
    // A compute or look may have recorded out-of-range table reads. Always
    // start the first check from a pristine compilation.
    if (this.last && (!checking || this.last.report) && same(this.last.block.doc, doc)) return this.last;
    return this.last = { block: compileBlock(doc) };
  }
}

/** The report of a document. One that is too large to compile gets a report as well, and no exception. */
export function reportOf(snapshot: Snapshot, doc: StemDoc): Report {
  let entry: Entry;
  try {
    entry = snapshot.for(doc, true);
  } catch {
    return check(doc);
  }
  return (entry.report ??= checkBlock(entry.block));
}

/** A second request for the same shot needs neither rasterisation nor PNG encoding. */
export async function picture(entry: Entry, shot: Shot, draw: () => Promise<Drawing>): Promise<Drawing> {
  if (entry.picture && same(entry.picture.shot, shot)) return entry.picture.drawing;
  const drawing = await draw();
  entry.picture = { shot, drawing };
  return drawing;
}
