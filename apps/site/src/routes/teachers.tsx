import { lazy, Suspense } from "react";
import { head } from "../site.ts";

const Teach = lazy(() => import("../front/teach.tsx"));
export const meta = () => head("/teachers", "For lecturers and teachers", "Open the lecture with a question, show a running model in the hall, and build a lesson from several models. Free for teaching.");
export default function Teachers() {
  return <Suspense><Teach /></Suspense>;
}
