/** Who the site is for. The name is also the address of the front page and what the browser remembers. */
import { useSyncExternalStore } from "react";
import { literal } from "../literal.ts";
import { url } from "../site.ts";

export type Role = "students" | "teachers" | "developers";
export const ROLES: { id: Role; name: string; say: string }[] = [
  { id: "students", name: "I’m studying", say: "Understand a formula, check an answer, collect data for a lab report" },
  { id: "teachers", name: "I teach", say: "Open with a question, show a model in the lecture hall, build a lesson" },
  { id: "developers", name: "I’m a developer", say: "Put a model in your app and move it from your code or with an agent" },
];
export type Use = { id: string; /** The headline while it is open */ title: string; name: string; say: string; field?: string; /** The block on the stage */ block: string };
/** What people come for. The first one is open when the page opens. */
export const USES: Record<Role, Use[]> = {
  students: [
    { id: "formula", title: "Change a number and watch what the formula does", name: "I don’t get this formula", field: "Mechanics", say: "Move a value. The machine, the formula and the result change together.", block: "coupled-carts" },
    { id: "answer", title: "Check your answer before you hand it in", name: "I want to check my answer", field: "Electricity", say: "Set the numbers of your exercise and compare your result with the model.", block: "rc-circuit" },
    { id: "data", title: "Collect data for your lab report", name: "I need data for my lab report", field: "Medicine", say: "Save a run for each setting. The table is ready to copy.", block: "pharmacokinetics-two-compartment-dosing" },
  ],
  teachers: [
    { id: "ask", title: "Let the class guess first, then let it run", name: "Open the lecture with a question", field: "Chemistry", say: "The model waits until the class has chosen. Then it shows what happens.", block: "galvanic-cell" },
    { id: "hall", title: "Show the whole hall a beating heart", name: "Show a model in the lecture hall", field: "Biology", say: "Dark ground, large names, and nothing on the wall that students do not need.", block: "cardiac-cycle-pressure-valves" },
    { id: "lesson", title: "Lead the class from one model to the next", name: "Build a lesson from several models", field: "Mechanics", say: "Put models in order in the Studio, with a note to yourself for each.", block: "coupled-carts" },
  ],
  developers: [
    { id: "react", title: "Put a working machine in your app", name: "Show a model in React", say: "One component and one JSON document. MIT licence.", block: "coupled-carts" },
    { id: "code", title: "Drive the machine from your own code", name: "Move it from my own code", say: "Press a line. It runs on the model here.", block: "coupled-carts" },
    { id: "patch", title: "Let an agent change it, and keep the physics right", name: "Let an agent change it", say: "An agent writes a small patch. Its tool tests units and laws before the model changes.", block: "coupled-carts" },
  ],
};
/** The block behind the question, which the first page goes on with. */
export const FIRST = "coupled-carts";
export const roleOf = (pathname: string): Role | "" => ROLES.find((r) => pathname.replace(/\/$/, "").endsWith(`/${r.id}`) && pathname.split("/").filter(Boolean).length === 1)?.id ?? "";

/**
 * Before the first paint. Who answered before does not get the question again: `/` leads to their page. Links to a model or to the
 * docs are left alone. The answer also stands on the page itself, where the menu reads it (shell.css).
 */
export const FIRST_ROLE = `(function(d){var b=${literal(url("/"))},p=location.pathname,m=/^(students|teachers|developers)\\/?$/.exec(p.slice(b.length)),r=m&&m[1];try{r=r||localStorage.getItem("for")}catch(e){}if(!/^(students|teachers|developers)$/.test(r))return;d.dataset.for=r;if(p===b&&!/[?&]b=/.test(location.search))location.replace(b+r+"/")})(document.documentElement)`;

const all = new Set<() => void>();
/** Keeps the answer. An empty one means: ask again. */
export function remember(role: Role | "") {
  const d = document.documentElement;
  if (role) d.dataset.for = role;
  else delete d.dataset.for;
  try {
    if (role) localStorage.setItem("for", role);
    else localStorage.removeItem("for");
  } catch {
    // Asked again next time
  }
  all.forEach((f) => f());
}
const now = () => (document.documentElement.dataset.for ?? "") as Role | "";
export const useRole = () => useSyncExternalStore((f) => (all.add(f), () => void all.delete(f)), now, () => "" as const);
