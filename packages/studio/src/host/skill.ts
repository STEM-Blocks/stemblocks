/** The text of the skill for a host that Vite builds. It loads with the first question to the assistant. */
import { wholeSkill } from "../ai/guides.ts";

const guides = import.meta.glob<string>("../../../../skills/stemblocks/guides/*.md", { query: "?raw", import: "default" });
export async function skill(): Promise<string> {
  const [{ default: main }, ...files] = await Promise.all([
    import("../../../../skills/stemblocks/SKILL.md?raw"),
    ...Object.entries(guides).map(async ([path, load]) => [path, await load()] as const),
  ]);
  return wholeSkill(main, Object.fromEntries(files));
}
