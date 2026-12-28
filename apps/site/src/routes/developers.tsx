import "../styles/home.css";
import { lazy, Suspense } from "react";
import type { MetaArgs } from "react-router";
import { facts, full, head, REPO } from "../site.ts";

const Build = lazy(() => import("../front/build.tsx"));
export const meta = (at: MetaArgs) => [
  ...head(at, "React library for interactive 3D physics simulations", "StemBlocks is an open source React 19 library for physics models. One JSON document holds the equations, the 3D scene, the plots and the story."),
  facts({ "@type": "SoftwareSourceCode", name: "StemBlocks", codeRepository: REPO, programmingLanguage: "TypeScript", runtimePlatform: "React 19", license: `${REPO}/blob/main/LICENSE`, url: full("/developers") }),
];
export default function Developers() {
  return <Suspense><Build /></Suspense>;
}
