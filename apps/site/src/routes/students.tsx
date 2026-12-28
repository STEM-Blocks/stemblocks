import { lazy, Suspense } from "react";
import { head } from "../site.ts";

const Study = lazy(() => import("../front/study.tsx"));
export const meta = () => head("/students", "For students", "Change a number and watch what the formula does. Check an answer, collect data for a lab report, and find the topic you are stuck on. Free and without an account.");
export default function Students() {
  return <Suspense><Study /></Suspense>;
}
