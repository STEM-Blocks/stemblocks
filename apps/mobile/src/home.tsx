/** The first screen: search, topics, what was opened last, and all blocks. */
import { categoriesIn, categoriesOf, type Entry } from "@sulur/stemblocks-studio/catalog";
import { find } from "@sulur/stemblocks-studio/find";
import { ThemeSwitch, useTheme } from "@sulur/stemblocks-studio/ui/theme";
import { useDeferredValue, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { blocks, entry, known, still } from "./blocks.ts";
import { Icon } from "./icons.tsx";
import { kept, watch } from "./kept.ts";
import { target, type Target } from "./link.ts";
import { Update } from "./update.tsx";
import { canScan, readCode, stopCode } from "./phone.ts";

/** Coming back is coming back: the words, the topic and the place stay while a block is open. */
const memory = { query: "", topic: "", scroll: 0 };
const FAVOURITES = "Favourites";
const topics = categoriesIn(blocks);
const entries = (ids: string[]) => ids.flatMap((id) => entry(id) ?? []);

export function Home({ open, said, say }: { open: (t: Target) => void; said: string; say: (s: string) => void }) {
  const theme = useTheme();
  const { favourites, recent } = useSyncExternalStore(watch, kept);
  const [query, setQuery] = useState(memory.query);
  const [topic, setTopic] = useState(memory.topic);
  const [link, setLink] = useState<string | null>(null);
  const words = useDeferredValue(query);
  Object.assign(memory, { query, topic });
  const found = useMemo(() => find(topic === FAVOURITES ? entries(favourites) : blocks, words).filter((e) => !topic || topic === FAVOURITES || categoriesOf(e).includes(topic)), [words, topic, favourites]);
  useLayoutEffect(() => {
    scrollTo(0, memory.scroll);
    const keep = () => void (memory.scroll = scrollY);
    addEventListener("scroll", keep, { passive: true });
    return () => removeEventListener("scroll", keep);
  }, []);
  const go = (text: string) => {
    const t = target(text, known);
    if (typeof t === "string") say(t);
    else open(t);
  };
  const read = () => {
    say("");
    readCode().then((s) => s !== null && go(s), (e: Error) => say(e.message));
  };
  const shelf = (list: Entry[]) => (
    <ul className="m-shelf">
      {list.map((e) => (
        <li key={e.id}>
          <button type="button" onClick={() => open({ block: e.id })}>
            <img src={still(e.id, theme)} width={960} height={768} alt="" loading="lazy" decoding="async" />
            <strong>{e.title}</strong>
            <small>{categoriesOf(e).join(", ")}</small>
          </button>
        </li>
      ))}
    </ul>
  );
  const last = entries(recent);
  return (
    <main className="m-home">
      <header>
        <div className="m-line"><h1>What do you want to understand?</h1><ThemeSwitch /></div>
        <input type="search" aria-label="Search the blocks" placeholder="Search, for example: resonance" value={query} autoComplete="off" enterKeyHint="search" onChange={(e) => setQuery(e.target.value)} />
        <div className="m-ways">
          {canScan && <button type="button" className="m-button" onClick={read}><Icon name="code" />Scan a QR code</button>}
          <button type="button" className="m-button" aria-expanded={link !== null} onClick={() => (say(""), setLink(link === null ? "" : null))}>Open a link</button>
        </div>
        {link !== null && (
          <form className="m-link" onSubmit={(e) => (e.preventDefault(), go(link))}>
            <input type="text" inputMode="url" aria-label="Link to a block" placeholder="Paste the link from your teacher" value={link} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setLink(e.target.value)} />
            <button type="submit" className="m-button m-main" disabled={!link.trim()}>Open</button>
          </form>
        )}
        <Update say={say} />
        <p role="status" className="m-said">{said}</p>
      </header>
      {last.length > 0 && !words.trim() && !topic && <section aria-labelledby="last"><h2 id="last">Opened last</h2><div className="m-row">{shelf(last)}</div></section>}
      <section aria-labelledby="all">
        <div className="m-topics" role="group" aria-label="Topic">
          {["", FAVOURITES, ...topics].map((t) => <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t || "All"}</button>)}
        </div>
        <div className="m-line"><h2 id="all">{topic || "All blocks"}</h2><small role="status">{found.length} {found.length === 1 ? "block" : "blocks"}</small></div>
        {found.length ? shelf(found) : (
          <div className="m-none">
            <p>{topic === FAVOURITES && !favourites.length ? "You have no favourites yet. Open a block and tap the star." : `No block matches "${words.trim()}"${topic ? ` in ${topic}` : ""}.`}</p>
            <button type="button" className="m-button" onClick={() => (setQuery(""), setTopic(""))}>Show all blocks</button>
          </div>
        )}
      </section>
      {canScan && <div className="m-scan"><p>Hold the QR code in front of the camera.</p><button type="button" className="m-button" onClick={stopCode}>Stop</button></div>}
    </main>
  );
}
