import { lazy, Suspense } from "react";
import type { MetaArgs } from "react-router";
import { head } from "../site.ts";

const Teach = lazy(() => import("../front/teach.tsx"));
export const meta = (at: MetaArgs) => head(at, "Interactive physics simulations for teachers", "Open the lecture with a question, show a running model in the hall, and build a lesson from several models. Free for teaching.");
export default function Teachers() {
  return <Suspense><Teach /></Suspense>;
}
