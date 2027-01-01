/**
 * Marks that would answer a question before it is asked. "Where does the torque point?" is no question while the arrow of
 * the torque stands beside it. The document can name them in `ask.hide`, and an empty list hides nothing. Without it only
 * what is certain is held back: an arrow whose direction is asked for, and a still mark when the question is what happens to it.
 * It reads English only, like the other readers of words.
 */
import type { SceneProgram } from "./scene.ts";
import { pick, plainMaths } from "./text.ts";
import type { Beat, StemDoc } from "./types.ts";

const LINKS = /\[([^\]]*)\]\([^)]*\)/g;
const clean = (s: string) => plainMaths(s.replace(LINKS, "$1")).replace(/[{}]/g, " ");
const WAY = /\b(?:where|which way|(?:which|what) direction)\b.*?\b(?:does|do|will|did)\s+(?:the |its |this )?(.+?)\s+points?\b/i;
const FATE = /\bwhat (?:happens|will happen) to\s+(?:the |its |these )?(.+?)(?=\s+(?:at|in|on|of|when|while|as|if|after|along|between|near)\b|[?,.;:]|$)/i;
const STILL = new Set(["line", "surface", "angle", "dimension"]);
const root = (w: string) => w.toLowerCase().replace(/(?:es|s)$/, "");
const wordsOf = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2).map(root);

/** What a beat names: its focus, the node that it looks at, and the links in its words. */
const named = (b: Beat): string[] => [...(b.focus ?? []), ...(b.view?.at ? [b.view.at] : []), ...[pick(b.say), pick(b.ask?.question)].flatMap((s) => [...s.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]))];

export type Hidden = { /** While the question waits */ asked: string[]; /** In the beats before it. Nothing when one of them names any of it: half of a pair would be a riddle */ before: string[] };
const NOTHING: Hidden = { asked: [], before: [] };
export function hiddenIn(doc: StemDoc, at: number, scene: SceneProgram): Hidden {
  const story = doc.story!;
  const { ask, set } = story[at];
  if (!ask) return NOTHING;
  const before = new Set(story.slice(0, at).flatMap(named));
  let asked = ask.hide;
  if (!asked && ask.options) {
    const question = clean(pick(ask.question));
    const [way, fate] = [WAY.exec(question)?.[1], FATE.exec(question)?.[1]];
    const said = new Set(wordsOf(way ?? fate ?? ""));
    if (said.size) {
      // A mark that moves, or that the answer changes, is another one while the question waits
      const changed = Object.keys({ ...ask.set, ...set });
      const still = (id: string) => {
        const n = scene.byId.get(id)!;
        const slots = changed.flatMap((c) => n.scope.find(c) ?? []);
        return !n.moves && !n.deps.some((d) => slots.includes(d));
      };
      asked = scene.nodes.filter((n) => !n.id.includes("/") && n.raw.show === undefined && (way !== undefined ? n.type === "arrow" : STILL.has(n.type) && still(n.id))
        && [...wordsOf(n.id.replace(/[_-]/g, " ")), ...wordsOf(clean(pick(n.raw.label as string | undefined)))].some((w) => said.has(w))).map((n) => n.id);
    }
  }
  return asked?.length ? { asked, before: asked.some((id) => before.has(id)) ? [] : asked } : NOTHING;
}
