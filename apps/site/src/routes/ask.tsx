import type { MetaArgs } from "react-router";
import { langs } from "../i18n/langs.ts";
import { facts, full, head, REPO } from "../site.ts";

export const meta = (at: MetaArgs) => [
  ...head(at, "StemBlocks: interactive physics and engineering simulations", "Free interactive 3D simulations for physics, engineering and maths. Change the numbers and see what the formula does, or put a model in your React app."),
  facts({ "@type": "WebSite", name: "StemBlocks", url: full("/"), inLanguage: langs, publisher: { "@type": "Organization", name: "StemBlocks", url: full("/"), logo: full("/favicon.svg"), sameAs: [REPO] } }),
];
/** The question itself is the first screen of front.tsx. */
export default function Ask() {
  return null;
}
