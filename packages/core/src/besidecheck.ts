/** Words that call a case pale, though it stands in full colour in a picture of its own: see `settle` in `pin.ts`. */
import type { Block } from "./block.ts";
import { Stem } from "./stem.ts";
import { pick } from "./text.ts";
import type { Issue } from "./types.ts";

const SAID = /\bpale\b/i;
export function besideIssues(b: Block): Issue[] {
  const story = b.doc.story ?? [];
  const told = story.flatMap((beat, i) => (beat.pin && !beat.ask && beat.pin.scene !== false && SAID.test(pick(beat.say)) ? [{ beat, i }] : []));
  if (!told.length) return [];
  const s = new Stem(b.doc, { calm: true });
  return told.flatMap(({ beat, i }): Issue[] => {
    s.goto(beat.id);
    const items = s.items(true);
    s.comparison(items, s.camera(), true);
    if (!s.pinned?.separated) return [];
    const name = beat.pin!.label ? pick(beat.pin!.label) : "";
    return [{
      level: "warning", path: `story.${i}.say`,
      message: "The text calls the other case pale, but it stands beside the live one as a second picture in full colour, because many parts would cover each other",
      hint: `Call it by its name${name ? `, "${name}"` : ", and give the pin a `label`"}. Or keep both in one picture with "beside": false in the pin`,
    }];
  });
}
