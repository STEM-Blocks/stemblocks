/** Small pictures of blocks: the finished ones have a file, and a block of the person is drawn here. */
import { dark, light, Stem } from "@sulur/stemblocks";
import { toSvg } from "@sulur/stemblocks/svg";
import { useEffect, useState } from "react";
import type { Host } from "./host/host.ts";
import { tooLarge, type StemDoc } from "./model/core.ts";
import type { Lesson } from "./model/lesson.ts";
import { isObj } from "./model/paths.ts";
import { useTheme } from "./ui/theme.tsx";

export function Still({ id, host }: { id: string; host: Host }) {
  const theme = useTheme();
  const src = host.still(id, theme);
  const [bad, setBad] = useState("");
  // Not every model has a picture. An empty place is calmer than a broken one
  return bad === src ? <span className="st-lesson-art" /> : <img className="st-lesson-art" src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBad(src)} />;
}
const drawn = new WeakMap<StemDoc, Partial<Record<"light" | "dark", string>>>();
/** The picture of a copy is drawn once, after the page has come. */
export function Copied({ doc }: { doc: StemDoc }) {
  const theme = useTheme();
  const [src, setSrc] = useState(() => drawn.get(doc)?.[theme] ?? "");
  useEffect(() => {
    const t = setTimeout(() => {
      const own = drawn.get(doc) ?? {};
      drawn.set(doc, own);
      if (own[theme] === undefined) {
        try {
          const s = new Stem(doc, { calm: true });
          s.sim.at(s.t);
          own[theme] = `data:image/svg+xml,${encodeURIComponent(toSvg(s.items(true), s.camera(), { env: s.env, width: 240, theme: theme === "dark" ? dark : light }))}`;
        } catch {
          own[theme] = "";
        }
      }
      setSrc(own[theme]!);
    });
    return () => clearTimeout(t);
  }, [doc, theme]);
  return src ? <img className="st-lesson-art" src={src} alt="" draggable={false} /> : <span className="st-lesson-art" />;
}


/** What a lesson starts with. */
export function LessonPicture({ lesson, host }: { lesson: Lesson; host: Host }) {
  const x = lesson.items[0];
  return !x ? <span className="st-lesson-art" /> : "block" in x ? <Still id={x.block} host={host} /> : <Copied doc={x.doc} />;
}

/** The last few texts that were read, so that coming back to the page draws nothing again */
const known = new Map<string, StemDoc | null>();
const docOf = (key: string, text: () => string | null): StemDoc | null => {
  let doc = known.get(key);
  if (doc === undefined) {
    try {
      const v = JSON.parse(text() ?? "null") as unknown;
      doc = isObj(v) && isObj(v.nodes) && Object.keys(v.nodes).length && !tooLarge(v) ? (v as unknown as StemDoc) : null;
    } catch {
      doc = null;
    }
    known.set(key, doc);
    if (known.size > 40) known.delete(known.keys().next().value!);
  }
  return doc;
};
/** The block of a project. `version` changes when the text does. A copy of a finished block has the picture of that block. */
export function OwnPicture({ version, text, host }: { version: string; text: () => string | null; host: Host }) {
  const doc = docOf(version, text);
  return !doc ? <span className="st-lesson-art" /> : host.blocks.some((b) => b.id === doc.id) ? <Still id={doc.id} host={host} /> : <Copied doc={doc} />;
}
