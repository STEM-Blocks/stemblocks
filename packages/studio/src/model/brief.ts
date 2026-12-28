import { word } from "../say.ts";

/** What a teacher asks of every new block, chosen once with clicks. It goes with the request, so nobody has to write it down each time. */
export const GOALS = {
  why: { label: word("Why it matters"), say: word("good and bad effects"), ask: "Show why this matters outside the classroom: one place where the effect is useful or wanted, and one where it does harm." },
  calculate: { label: word("How to calculate it"), say: word("the formula, with the numbers of the scene"), ask: "Show how to calculate it: the main formula with the symbols of the course, and the numbers of this very scene put into it." },
  prevent: { label: word("What an engineer does about it"), say: word("choose a design that works"), ask: "Let the students do the work of the engineer: a step where they change the design until it meets a clear target, and see at once whether it does." },
  misread: { label: word("A mistake that students make"), say: word("they guess first, then see"), ask: "Ask a question about the mistake that students most often make with this topic. They guess first, and the scene then shows what is true." },
} as const;
export const LEVELS = {
  course: { label: word("In the course"), ask: "The students take this course now. Use its usual terms and symbols, and explain each one when it first comes." },
  first: { label: word("First year"), ask: "The students are in their first year. Use everyday words before each new term, and no more than one formula at a time." },
  school: { label: word("School"), ask: "The students are at secondary school. Keep to plain words, and to formulas without calculus." },
} as const;
export type Goal = keyof typeof GOALS;
export type Level = keyof typeof LEVELS;
/** "": the language of the request */
export const LANGUAGES = ["", "English", "Indonesian"];
/** For whom new blocks are made */
export type Class = { goals: Goal[]; level: Level; language: string };
export const CLASS: Class = { goals: ["why", "calculate", "misread"], level: "course", language: "" };
export const allGoals = Object.keys(GOALS) as Goal[];

export function readClass(v: unknown): Class {
  const c = (typeof v === "object" && v ? v : {}) as Partial<Record<keyof Class, unknown>>;
  return {
    goals: Array.isArray(c.goals) ? allGoals.filter((g) => (c.goals as unknown[]).includes(g)) : CLASS.goals,
    level: typeof c.level === "string" && Object.hasOwn(LEVELS, c.level) ? (c.level as Level) : CLASS.level,
    language: LANGUAGES.includes(c.language as string) ? (c.language as string) : "",
  };
}
export const briefOf = (c: Class): string => [
  "Show the topic with something that students know from daily life or from work in industry, and draw that thing itself, so that they recognise it.",
  "Start the steps with what happens and a question about it. Then explain the cause.",
  ...allGoals.filter((g) => c.goals.includes(g)).map((g) => GOALS[g].ask),
  "End with a step that gives students a task to try with the controls.",
  LEVELS[c.level].ask,
  "Use realistic numbers.",
  c.language && `Write every word that students read in ${c.language}.`,
].filter(Boolean).join("\n");
