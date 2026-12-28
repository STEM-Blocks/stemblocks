import type { MetaArgs } from "react-router";
import { head } from "../site.ts";

export const meta = (at: MetaArgs) => head(at, "StemBlocks: running models for physics, engineering and maths", "Turn a machine, change its numbers and see what the formula does. Free models for students and lecturers, and a React library for developers.");
/** The question itself is the first screen of front.tsx. */
export default function Ask() {
  return null;
}
