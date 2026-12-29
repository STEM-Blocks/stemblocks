import type { Stem } from "@sulur/stemblocks";
import { useState } from "react";
import { needs } from "../needs.ts";
import { Fold } from "@sulur/stemblocks-studio/ui/fold";
import { useLang } from "../i18n/pack.ts";
import { useSay } from "@sulur/stemblocks-studio/ui/words";

export type Answer = { ok: boolean; text: string };
/** An edit may bring in elements of a field that is not loaded yet. */
export const toolOf = (stem: Stem, name: string) => async (args: Record<string, unknown>) => {
  const [{ stemTools }] = await Promise.all([import("@sulur/stemblocks/agent"), needs(args)]);
  return stemTools(() => [stem]).find((t) => t.name === name)!.execute(args);
};
export const accepted = (text: string) => !/^(Nothing changed|Failed)/.test(text);

/** Edits go through the same tool an agent has, so the answers here are the ones an agent gets. */
export function useEdit(stem: Stem) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const run = async (args: Record<string, unknown>) => {
    // Only this block: another one on the page may show the same document
    const text = await toolOf(stem, "stem_patch")(args);
    const a = { ok: accepted(text), text };
    setAnswer(a);
    return a;
  };
  return { answer, clear: () => setAnswer(null), apply: (patch: unknown) => run({ patch }), undo: () => run({ undo: true }) };
}
/** What came of an edit, in plain words first. The text an agent gets stays one click away. */
export function Outcome({ answer, said }: { answer: Answer | null; said?: string }) {
  const say = useSay();
  // The checks of a block are written in English, for authors and agents
  const english = useLang() === "en";
  const laws = [...(answer?.text ?? "").matchAll(/Does not hold: (.+?)\. At t/g)].map((m) => m[1]);
  const words = !answer ? "" : answer.ok ? (said ?? say("Accepted. The block has changed.")) : (said ?? (!laws.length ? say("Refused. The block is unchanged.") : english ? `Refused. This would no longer hold: ${laws.join(", ")}. The block is unchanged.` : say("Refused, because a law of the model would no longer hold. The block is unchanged.")));
  return (
    <>
      <p className="answer" role="status" data-ok={answer?.ok}>{words}</p>
      {answer && !answer.ok && (
        <Fold className="raw" defaultOpen={!said && !laws.length} summary={say("Show the answer an AI assistant gets")}>
          <pre><code>{answer.text}</code></pre>
        </Fold>
      )}
    </>
  );
}
