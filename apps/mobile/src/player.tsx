/** One block over the whole screen, with its story, its controls and its views. */
import "@sulur/stemblocks-react/styles.css";
import { StemBlock } from "@sulur/stemblocks-react";
import { Component, Suspense, use, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { docOf, entry } from "./blocks.ts";
import { Icon } from "./icons.tsx";
import { keep, kept, turned, watch } from "./kept.ts";
import type { Target } from "./link.ts";

export default function Player({ of, back }: { of: Target; back: () => void }) {
  const { favourites } = useSyncExternalStore(watch, kept);
  const id = "block" in of ? of.block : null;
  const mine = id !== null && favourites.includes(id);
  useLayoutEffect(() => {
    scrollTo(0, 0);
  }, []);
  return (
    <main className="m-player">
      <nav aria-label="This block">
        <button type="button" className="m-tool" onClick={back}><Icon name="back" />Blocks</button>
        {id !== null && <button type="button" className="m-tool" aria-pressed={mine} aria-label="Favourite" onClick={() => keep((k) => turned(k, id))}><Icon name="star" full={mine} /></button>}
      </nav>
      <Caught>
        <Suspense fallback={<p className="m-none">Opening {id === null ? "the block" : entry(id)?.title}</p>}><Block of={of} /></Suspense>
      </Caught>
    </main>
  );
}
function Block({ of }: { of: Target }) {
  return <StemBlock doc={use(docOf(of))} heading={1} fallback={(issues) => <p className="m-none">This block cannot run. {issues[0]?.message}</p>} />;
}
/** A link can be cut or damaged, and then unpacking it says so. */
class Caught extends Component<{ children: ReactNode }, { why: string | null }> {
  state = { why: null };
  static getDerivedStateFromError = (e: unknown) => ({ why: e instanceof Error ? e.message : String(e) });
  render() {
    return this.state.why === null ? this.props.children : <p className="m-none" role="alert">{this.state.why}</p>;
  }
}
