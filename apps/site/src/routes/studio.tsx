import { Component, lazy, Suspense, type ReactNode } from "react";
import { head } from "../site.ts";
import { all } from "../needs.ts";
import { useHydrated } from "@sulur/stemblocks-studio/ui/hooks";
import { useSay, type Say } from "@sulur/stemblocks-studio/ui/words";
import type { MetaArgs } from "react-router";

/** It needs a browser, so the server only says that it is coming. */
const Studio = lazy(() => all().then(() => import("../studio.tsx")));

export const meta = (at: MetaArgs) => head(at, "Studio: build a physics simulation in the browser", "Build and edit a StemBlocks model in the browser, by hand or by writing what you want.");
export default function StudioPage() {
  const say = useSay();
  const here = useHydrated();
  const wait = <main id="main" className="page"><h1>Studio</h1><p>{say("Loading the studio.")}</p></main>;
  if (!here) return wait;
  return <Broken say={say}><Suspense fallback={wait}><Studio /></Suspense></Broken>;
}
class Broken extends Component<{ children: ReactNode; say: Say }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError = (error: Error) => ({ error });
  override render() {
    const { error } = this.state;
    const { say } = this.props;
    return error ? <main id="main" className="page"><h1>{say("The studio stopped")}</h1><p>{say("{error}. Load the page again to go on.", { error: error.message })}</p></main> : this.props.children;
  }
}
