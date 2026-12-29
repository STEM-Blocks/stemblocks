/** Everything that runs a model. Load it with lazy(), so that a page without a model stays small. */
import "@sulur/stemblocks-react/styles.css";
import "../styles/live.css";
import { StemBlock, StemDock, StemPlayer, StemPlots, StemReadouts, StemRoot, StemStage, StemUnits, StemViews, useStem, type StemBlockProps, type StemDoc } from "@sulur/stemblocks-react";
import { use, useEffect, useMemo } from "react";
import { docOf, entryOf, levelOf } from "../blocks.ts";
import { stillAt } from "../levels.ts";
import { needs } from "../needs.ts";
import { startOf, STILL } from "../stills.ts";
import { behind } from "./still.tsx";
import { useLang } from "../i18n/pack.ts";

/** One of the blocks of the library, with all its parts or without some of them. */
export function LiveBlock({ id, level, lead, doc, still, ...props }: { id?: string; /** The setting that stands before the others */ lead?: string; /** A school level. Its own by default */ level?: string; doc?: StemDoc; /** The picture of a document that is not in the library */ still?: string } & Omit<StemBlockProps, "doc" | "id">) {
  const lang = useLang();
  if (id) return <Named id={id} level={level} lead={lead} {...props} />;
  use(needs(doc));
  return <StemBlock doc={doc!} style={still ? behind(still, lang) : undefined} {...props} />;
}
function Named({ id, level, lead, style, ...props }: { id: string; level?: string; lead?: string } & Omit<StemBlockProps, "doc" | "id">) {
  const lang = useLang();
  const plain = use(docOf(id, lang, level));
  const doc = useMemo(() => (lead && plain.params?.[lead] ? { ...plain, params: { [lead]: plain.params[lead], ...plain.params } } : plain), [plain, lead]);
  // Another level may show other parts, and has no picture of its start
  const own = levelOf(id, level) === entryOf(id)?.own;
  return <StemBlock doc={doc} style={{ ...(own && behind(startOf(id), lang)), ...style }} {...props} />;
}
/** Only the scene, playing from the moment that its picture shows. */
export function LiveScene({ id, level }: { id: string; level?: string }) {
  const lang = useLang();
  return (
    <StemRoot doc={use(docOf(id, lang, level))}>
      <figure data-slot="stem" data-preview="" style={behind(stillAt(entryOf(id)!, level), lang)}><StemStage /></figure>
      <From t={STILL[id] ?? 0} />
    </StemRoot>
  );
}
export function From({ t }: { t: number }) {
  const stem = useStem();
  useEffect(() => {
    stem.seek(t);
    if (!stem.calm) stem.play();
  }, [stem, t]);
  return null;
}
/** A scene with its controls below, for a document that stands in the page. */
export function LiveDoc({ doc, still }: { doc: StemDoc; still?: string }) {
  use(needs(doc));
  const lang = useLang();
  return (
    <StemRoot doc={doc}>
      <figure data-slot="stem" data-stem={doc.id} style={still ? behind(still, lang) : undefined}>
        <StemStage />
        {doc.time && <StemPlayer />}
        <StemViews />
        <StemDock parts={["controls", "legend"]} />
        <StemPlots />
        <StemReadouts />
        {doc.units && <StemUnits />}
      </figure>
    </StemRoot>
  );
}
