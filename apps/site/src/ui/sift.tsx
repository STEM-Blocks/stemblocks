import type { ReactNode } from "react";
import { Search } from "./icons.tsx";

export type Choice = { value: string; name: string; count: number };

/** What a reader looks for, in one box: words first, then the choices. */
export function Sift({ label, text, onText, children }: { /** What is searched */ label: string; text: string; onText: (text: string) => void; children?: ReactNode }) {
  return (
    <search className="sift">
      <label className="sift-find"><Search /><span className="said">{label}</span><input type="search" value={text} onChange={(e) => onText(e.target.value)} placeholder={label} /></label>
      {children}
    </search>
  );
}
/** One choice of many. The menu of the device itself: every reader knows it, and it takes one line on a phone. */
export function Pick({ label, now, all, pick }: { label: string; now: string; all: Choice[]; pick: (value: string) => void }) {
  return (
    <label className="sift-pick">
      <span>{label}</span>
      <select value={now} onChange={(e) => pick(e.target.value)}>{all.map((c) => <option key={c.value} value={c.value}>{c.value ? `${c.name} (${c.count})` : c.name}</option>)}</select>
    </label>
  );
}
