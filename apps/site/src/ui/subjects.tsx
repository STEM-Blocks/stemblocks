import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { SUBJECTS } from "../subjects.ts";
import { Link } from "./link.tsx";

/** Links to the pages of the subjects, without the one that is open. */
export function SubjectLinks({ title, not }: { title: string; not?: string }) {
  const say = useSay();
  return (
    <nav className="by-subject" aria-labelledby="by-subject">
      <h2 id="by-subject">{title}</h2>
      <ul>{SUBJECTS.filter((s) => s.slug !== not).map((s) => <li key={s.slug}><Link to={`/subjects/${s.slug}`} viewTransition>{say(s.title)}</Link></li>)}</ul>
    </nav>
  );
}
