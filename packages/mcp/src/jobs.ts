/** The work of the tools, all of it by the core. It runs in a worker, so a hard document stops nothing else. */
import { applyPatch, Stem, type Patch, type StemDoc } from "@sulur/stemblocks";
import { compute, describe, type Question } from "@sulur/stemblocks/agent";
import { aim, check, draw, moreErrors, png, prove, review, reviewInWords, type Drawn, type Proof, type Report, type Shot } from "@sulur/stemblocks/node";

const open = (doc: StemDoc) => new Stem(doc, { calm: true });
/** With all its errors, also those that a first one hides */
const whole = (doc: StemDoc): Report => {
  const r = check(doc);
  return r.ok ? r : { ...r, issues: [...r.issues, ...moreErrors(doc, r.issues)] };
};
const JOBS = {
  check: ({ doc }: { doc: StemDoc }): Report => whole(doc),
  prove: ({ doc, seconds }: { doc: StemDoc; seconds: number }): Proof => prove(doc, seconds),
  describe: ({ doc }: { doc: StemDoc }): string => describe(open(doc).block),
  compute: ({ doc, ask }: { doc: StemDoc; ask: Question }): ReturnType<typeof compute> => {
    const names = Object.keys(doc.params ?? {});
    const s = open(doc);
    const unknown = Object.keys(ask.set ?? {}).filter((n) => !names.includes(n));
    if (unknown.length) throw new Error(`No parameter ${unknown.join(", ")}. There is ${names.join(", ") || "none"}`);
    return compute(s, { ...ask, t: ask.t ?? 0 });
  },
  render: ({ doc, shot }: { doc: StemDoc; shot: Shot }): Omit<Drawn, "picture"> & { png: Uint8Array; width: number; height: number; address: string } => {
    const s = open(doc);
    aim(s, shot);
    const { picture, ...rest } = draw(s, shot);
    return { ...rest, png: png(picture), width: picture.width, height: picture.height, address: s.cite() };
  },
  review: ({ doc }: { doc: StemDoc }): { text: string; beats: string[]; sheets: { png: Uint8Array; width: number; height: number }[] } => {
    const r = review(open(doc));
    return { text: reviewInWords(r), beats: r.beats.map((b) => b.id), sheets: r.sheets.map((p) => ({ png: png(p), width: p.width, height: p.height })) };
  },
  patch: ({ doc, patch }: { doc: StemDoc; patch: Patch }): { doc: StemDoc; report: Report } => {
    const next = applyPatch(doc, patch);
    return { doc: next, report: whole(next) };
  },
};
export type Jobs = { [K in keyof typeof JOBS]: { ask: Parameters<(typeof JOBS)[K]>[0]; answer: ReturnType<(typeof JOBS)[K]> } };
export const work = <K extends keyof Jobs>(name: K, ask: Jobs[K]["ask"]): Jobs[K]["answer"] => (JOBS[name] as (a: Jobs[K]["ask"]) => Jobs[K]["answer"])(ask);
