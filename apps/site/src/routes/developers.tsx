import "../styles/home.css";
import { lazy, Suspense } from "react";
import type { MetaArgs } from "react-router";
import { head } from "../site.ts";

const Build = lazy(() => import("../front/build.tsx"));
export const meta = (at: MetaArgs) => head(at, "For developers", "StemBlocks is an open source React 19 library for physics models. One JSON document holds the equations, the 3D scene, the plots and the story.");
export default function Developers() {
  return <Suspense><Build /></Suspense>;
}
