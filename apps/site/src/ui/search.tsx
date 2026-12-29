import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandList } from "@ui-sdk/react/command";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { use, useMemo, useState, type RefObject } from "react";
import type { Lang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { keep } from "./keep.ts";
import { useNavigate } from "./link.tsx";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import type { Entry } from "../../build/content.ts";
import { DEMOS } from "../elements/demos.ts";
import { Search } from "./icons.tsx";
import { Still } from "./still.tsx";

/** Everything that can be found, in one language. Only that list is loaded */
const LISTS: Record<Lang, () => Promise<{ default: Entry[] }>> = { en: () => import("virtual:search"), id: () => import("virtual:search.id") };
const got = new Map<Lang, Promise<{ default: Entry[] }>>();
const listOf = (lang: Lang) => {
  const p = got.get(lang) ?? LISTS[lang]();
  got.set(lang, p);
  return keep(p);
};
const GROUPS: [Entry["kind"], string][] = [
  ["Page", word("Pages")],
  ["Docs", word("Docs")],
  ["Section", word("Parts of a page")],
  ["Block", word("Models")],
  ["Element", word("Elements")],
];

const stillOf = (e: Entry): string | null => {
  if (e.kind === "Block") return e.url.replace(/^\/blocks\//, "");
  if (e.kind === "Element" && DEMOS[e.title]) return `el-${e.title}`;
  return null;
};

/** Each word has to be somewhere. A title counts most, and more when it begins with the word. */
function rank(entries: readonly Entry[], q: string): Entry[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return [
      ...entries.filter((e) => e.kind === "Page"),
      ...entries.filter((e) => e.kind === "Block").slice(0, 4),
      ...entries.filter((e) => e.kind === "Element" && DEMOS[e.title]).slice(0, 4),
    ];
  }
  const scored = entries.flatMap((e) => {
    const [title, note, rest] = [e.title, e.note, e.words].map((s) => s.toLowerCase());
    let n = 0;
    for (const w of words) {
      const k = title === w ? 12 : title.startsWith(w) ? 9 : title.includes(` ${w}`) ? 7 : title.includes(w) ? 5 : note.includes(w) ? 3 : rest.includes(w) ? 1 : 0;
      if (!k) return [];
      n += k;
    }
    return [{ e, n: n - (e.kind === "Section" ? 1.5 : 0) }];
  });
  const best = scored.sort((a, b) => b.n - a.n);
  const count = new Map<string, number>();
  return best.filter(({ e }) => {
    const c = (count.get(e.kind) ?? 0) + 1;
    count.set(e.kind, c);
    return c <= 6;
  }).map(({ e }) => e);
}

export default function Palette({ open, onOpenChange, back }: { open: boolean; onOpenChange: (o: boolean) => void; back: RefObject<HTMLButtonElement | null> }) {
  const say = useSay();
  const { default: entries } = use(listOf(useLang()));
  const go = useNavigate();
  const [q, setQ] = useState("");
  const found = useMemo(() => rank(entries, q), [entries, q]);
  // Pages and docs stay separate from blocks and elements
  const groups = GROUPS.map(([k, name]) => ({ kind: k, name, list: found.filter((e) => e.kind === k) })).filter((g) => g.list.length);
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (o) setQ(""); }}>
      <DialogBackdrop className="shade" />
      <DialogContent className="palette" finalFocus={() => back.current}>
        <DialogTitle className="said">{say("Search")}</DialogTitle>
        <Command filter={false} query={q} onQueryChange={(v) => setQ(v)} onAction={(v) => { onOpenChange(false); void go(String(v), { viewTransition: true }); }}>
          <label className="palette-in"><Search /><CommandInput aria-label={say("Search pages, models and elements")} placeholder={say("Search pages, models and elements")} /><kbd>Esc</kbd></label>
          <CommandEmpty>{say("Nothing found for “{q}”. Try the name of a part, such as spring, or a topic, such as heat.", { q })}</CommandEmpty>
          <CommandList>
            {groups.map((g) => (
              <CommandGroup key={g.name} data-kind={g.kind}>
                <CommandGroupLabel>{say(g.name)}</CommandGroupLabel>
                {g.list.map((e) => {
                  const thumb = stillOf(e);
                  return (
                    <CommandItem key={e.url} value={e.url} label={e.title} data-visual={thumb ? "" : undefined}>
                      {thumb && <Still name={thumb} aspect={1.6} className="palette-thumb" />}
                      <span className="palette-text"><b>{e.title}</b><small>{e.note}</small></span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
