/** What a tool on Node needs next to the library: pictures as PNG, and the format in words. */
export { check, type Report } from "./check.ts";
export { lessonGaps } from "./lesson.ts";
export { proofInWords, prove, type Proof } from "./proof.ts";
export { formatList, formatOf, NODE_TYPES, noFormat, SECTIONS } from "./format.ts";
export { aim, draw, png, type Aim, type Picture, type Shot, type Drawn } from "./render.ts";
export { docSchema } from "./spec.ts";
export { moreErrors } from "./repair.ts";
export { partOf, tooLarge } from "./patch.ts";
