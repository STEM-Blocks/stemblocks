/** The first question of a block with its options, for a page that brings its own words around it. */
import type { Stem, StemDoc, Text } from "@sulur/stemblocks";
import { use, useState } from "react";
import { docOf } from "../blocks.ts";
import { useLang } from "../i18n/pack.ts";
import { useSay } from "@sulur/stemblocks-studio/ui/words";

type Question = { question: Text; set?: Record<string, number>; options: { text: Text; right?: boolean; reply: Text }[] };
export type Beat = { ask: Question; set?: Record<string, number>; until?: number };
/** Without the links that point into the scene */
export const plain = (t: Text) => (typeof t === "string" ? t : t.en).replace(/\[(.*?)\]\(.*?\)/g, "$1");
export const beatOf = (doc: StemDoc) => doc.story![0] as unknown as Beat;
export const useAsk = (id: string) => beatOf(use(docOf(id, useLang())));

export function Ask({ stem, ask: beat, until = beat.until, before }: { stem: Stem | null; ask: Beat; until?: number; /** Before the first answer */ before: string }) {
  const say = useSay();
  const [pick, setPick] = useState<number | null>(null);
  const { question, options } = beat.ask;
  const o = pick === null ? null : options[pick];
  const choose = (i: number) => {
    setPick(i);
    stem!.set(beat.set ?? {});
    stem!.seek(0);
    stem!.play(until);
  };
  return (
    <>
      <p>{plain(question)}</p>
      <div className="opts">{options.map((x, i) => <button key={i} type="button" disabled={!stem} aria-pressed={pick === i} onClick={() => choose(i)}>{plain(x.text)}</button>)}</div>
      <p className="note" role="status">{o ? `${o.right ? say("Right.") : say("Not this one.")} ${plain(o.reply)}` : before}</p>
    </>
  );
}
