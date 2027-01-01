/**
 * The step between "the check passes" and "it is finished". An assistant has to look at each beat and say what is
 * missing. This remembers for each file which content was looked at, and opens after two reviews in any case, so that
 * nobody runs in circles.
 */
import type { StemDoc } from "@sulur/stemblocks";
import { TEXTS } from "@sulur/stemblocks/node";
import { createHash } from "node:crypto";

export type Answer = { beat: string; seen: string; missing: string; fix?: string };
type State = { /** Reviews that were answered in full */ rounds: number; /** The picture that was answered for without a fault */ good?: string; /** Shown, and not answered yet */ open?: { picture: string; whole: string; beats: string[] } };

const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
/** The words of a document, its conclusions and its checks do not change a picture. */
const bare = (v: unknown, top = false): unknown =>
  Array.isArray(v) ? v.map((x) => bare(x)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k, x]) => !(TEXTS.has(k) && (typeof x === "string" || k === "about" || k === "say")) && !(top && (k === "learn" || k === "checks"))).map(([k, x]) => [k, bare(x)])) : v;
export const pictureOf = (doc: StemDoc): string => hash(bare(doc, true));

/** "nothing", "-" and the like say that all is there. */
const NONE = /^\W*(?:none|nothing(?: is)?(?: missing)?|no|nil|n\/?a|ok(?:ay)?)?\W*$/i;
/** Enough for anybody: after so many the block is the author's own matter. */
const ROUNDS = 2;
/** The most files that are remembered. */
const FILES = 200;

export class Reviews {
  readonly #files = new Map<string, State>();
  #of(file: string): State {
    let s = this.#files.get(file);
    if (!s) {
      this.#files.set(file, (s = { rounds: 0 }));
      if (this.#files.size > FILES) this.#files.delete(this.#files.keys().next().value!);
    }
    return s;
  }
  /** Whether the content of now has been looked at. */
  done(file: string, doc: StemDoc): boolean {
    const s = this.#files.get(file);
    return !!s && (s.rounds >= ROUNDS || s.good === pictureOf(doc));
  }
  /** Whether it was reviewed before, in another state. */
  again(file: string): boolean {
    return (this.#files.get(file)?.rounds ?? 0) > 0;
  }
  show(file: string, doc: StemDoc, beats: string[]): void {
    this.#of(file).open = { picture: pictureOf(doc), whole: hash(doc), beats };
  }
  /** Takes the answers of a review. Throws with what is wrong with them. */
  answer(file: string, doc: StemDoc, answers: readonly Answer[], path: string): string {
    const s = this.#of(file);
    const { open } = s;
    const look = `stem_review with {"path": ${JSON.stringify(path)}}`;
    if (!open) throw new Error(`There is no open review of "${path}". Call ${look}, without answers, and look at its pictures first`);
    const given = new Map(answers.map((a) => [a.beat, a]));
    const strange = [...given.keys()].filter((b) => !open.beats.includes(b));
    const left = open.beats.filter((b) => !given.has(b));
    if (strange.length || left.length) throw new Error(`${strange.length ? `There is no beat ${strange.map((b) => `"${b}"`).join(", ")}. ` : ""}${left.length ? `No answer for ${left.map((b) => `"${b}"`).join(", ")}. ` : ""}Send one answer for each of ${open.beats.map((b) => `"${b}"`).join(", ")}`);
    const vague = open.beats.filter((b) => given.get(b)!.seen.trim().split(/\s+/).length < 4);
    if (vague.length) throw new Error(`\`seen\` of ${vague.map((b) => `"${b}"`).join(", ")} names nothing in the picture. Name the parts that you saw, and how they changed from the start to the end`);
    const faults = open.beats.filter((b) => !NONE.test(given.get(b)!.missing));
    const now = pictureOf(doc);
    s.rounds++;
    const list = faults.map((b) => `- ${b}: ${given.get(b)!.missing.trim()}`).join("\n");
    if (faults.length && hash(doc) === open.whole) {
      if (s.rounds >= ROUNDS) return `Not accepted for ${faults.map((b) => `"${b}"`).join(", ")}: you named what is missing, and the document is as it was. This was the last review that is asked for. Repair this, or tell the user that it is missing:\n${list}`;
      throw new Error(`Not accepted: you named what is missing, and the document has not changed since.\n${list}\nYour one next call: stem_patch with "path" and "save_to" ${JSON.stringify(path)} that repairs all of this. Then call ${look} again and look at the new pictures`);
    }
    delete s.open;
    if (now === open.picture) {
      s.good = now;
      return "The review is done. The block is finished, if the last stem_check passed. Report to the user what it shows.";
    }
    return s.rounds >= ROUNDS ? "The review is done, and no other one is asked for. Run stem_check once more if you have not done so since the last change, and then report to the user." : `Accepted. The picture has changed since you looked at it. Your one next call: ${look}, without answers, to see whether the repair shows.`;
  }
}
