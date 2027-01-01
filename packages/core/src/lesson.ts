// What a document still lacks as a lesson. A model that is right, with sliders, leaves a student alone: nobody says where
// to look, asks for a guess or says why. The checker does not ask for this, because a figure in a page may stand without a
// story. The tools for assistants do, since they write for a reader who has nothing else.
import type { StemDoc } from "./types.ts";

/** Gaps in the lesson, each with what to write. Empty when the story leads from a first look to a rule. */
export function lessonGaps(doc: StemDoc): string[] {
  const nodes = Object.keys(doc.nodes ?? {});
  if (!nodes.length) return [];
  const story = doc.story ?? [], out: string[] = [];
  const open = Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden);
  if (!story.length) return ['There is no "story", so nothing leads the reader. Write five beats as the skill says under "The lesson": look, predict (`ask`), why, compare (`pin`), rule'];
  if (story.length < 4) out.push(`The story has ${story.length} ${story.length === 1 ? "beat" : "beats"}. A lesson needs four to six: look, predict, why, compare, rule`);
  if (!story.some((b) => b.ask)) out.push("No beat asks for a guess. Give the beat with the decisive moment an `ask`: one question about what people get wrong, two or three options, a `reply` for each that says why");
  if (open.length && !story.some((b) => b.pin || b.ensemble)) {
    const [name, p] = open[0];
    out.push(`No beat puts two cases beside each other. Change one parameter in \`set\` and keep the other case in \`pin\`, such as "set": { "${name}": ${p.max ?? p.value} }, "pin": { "set": { "${name}": ${p.value} }, "label": "Before" }`);
  }
  const beside = (doc.plots && Object.keys(doc.plots).length) || (doc.equations && Object.keys(doc.equations).length);
  if (beside && !story.some((b) => b.show?.length)) out.push("No beat has `show`, so no chart or equation stands beside the words. Name in `show` the one that the beat is about");
  return out;
}
