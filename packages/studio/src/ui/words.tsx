import { createContext, use, type ReactNode } from "react";
import { sayer, type Say } from "../say.ts";

export { sayer, word, type Dictionary, type Say } from "../say.ts";

const Words = createContext<Say>(sayer());
export const WordsProvider = ({ say, children }: { say: Say; children: ReactNode }) => <Words value={say}>{children}</Words>;
export const useSay = (): Say => use(Words);

type Marks = Readonly<Record<string, (inner: string) => ReactNode>>;
/** A sentence with links or code in it: <Said of='Read the <a>docs</a>.' with={{ a: (t) => <Link to="/docs">{t}</Link> }} />. The marks may change places. */
export function Said({ of, with: marks, values }: { of: string; with: Marks; values?: Readonly<Record<string, string | number>> }) {
  const text = useSay()(of, values);
  return text.split(/(<\w+>.*?<\/\w+>|<\w+\/>)/).map((part, i) => {
    const m = /^<(\w+)(?:\/>|>(.*)<\/\1>$)/.exec(part);
    return m && marks[m[1]] ? <span key={i} style={{ display: "contents" }}>{marks[m[1]](m[2] ?? "")}</span> : part;
  });
}
