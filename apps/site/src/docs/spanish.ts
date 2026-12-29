/** The scene of the tutorial with a second language, for the page about translation. */
import { applyPatch, type StemDoc } from "@sulur/stemblocks";
import { firstBlock } from "./first-block.ts";

export function spanish(): StemDoc {
  const { story: _, ...doc } = applyPatch(firstBlock(4), {
    id: "docs-spanish",
    title: { en: "How a spring makes a block swing", es: "Cómo un resorte hace oscilar un bloque" },
    about: { en: "A block slides on a smooth table. One swing takes {T:2}.", es: "Un bloque se desliza sobre una mesa lisa. Una oscilación dura {T:2}." },
    params: { m: { label: { en: "Mass", es: "Masa" } }, k: { label: { en: "Stiffness", es: "Rigidez del resorte" } }, A: { label: { en: "Start", es: "Posición inicial" } } },
    nodes: { force: { label: { en: "force", es: "fuerza" } } },
  });
  return doc as StemDoc;
}
