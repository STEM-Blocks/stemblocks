import "@ui-sdk/core/layer.css";
import "@sulur/stemblocks-studio/base.css";
import "@sulur/stemblocks-studio/controls.css";
import "./mobile.css";
import { lazy, StrictMode, Suspense, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { known } from "./blocks.ts";
import { Home } from "./home.tsx";
import { keep, opened } from "./kept.ts";
import { target, type Target } from "./link.ts";
import { onBack, onLink, visit } from "./phone.ts";

// The engine comes with the first block, so that the list is there at once
const Player = lazy(() => import("./player.tsx"));
type State = { of: Target } | null;

function App() {
  // The history of the page holds the open block, so the back button of the phone closes it
  const [of, setOf] = useState<Target | null>(() => (history.state as State)?.of ?? null);
  const [said, say] = useState("");
  const open = useCallback((t: Target) => {
    say("");
    if ("block" in t) keep((k) => opened(k, t.block));
    if (history.state) history.replaceState({ of: t }, "");
    else history.pushState({ of: t }, "");
    setOf(t);
  }, []);
  useEffect(() => {
    const move = (e: PopStateEvent) => setOf((e.state as State)?.of ?? null);
    addEventListener("popstate", move);
    return () => removeEventListener("popstate", move);
  }, []);
  const inside = of !== null;
  // On the list it does what it always does, which is to leave the app
  useEffect(() => (inside ? onBack(() => history.back()) : undefined), [inside]);
  useEffect(() => onLink((url) => {
    const t = target(url, known);
    if (typeof t !== "string") return open(t);
    if (history.state) history.back();
    say(t);
  }), [open]);
  // A page outside belongs in the browser, not in this window
  useEffect(() => {
    const out = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (!a || a.origin === location.origin || !/^https:$/.test(a.protocol)) return;
      e.preventDefault();
      visit(a.href);
    };
    addEventListener("click", out);
    return () => removeEventListener("click", out);
  }, []);
  if (!of) return <Home open={open} said={said} say={say} />;
  return <Suspense><Player key={"block" in of ? of.block : of.doc} of={of} back={() => history.back()} /></Suspense>;
}

document.documentElement.dataset.ready = "";
const root = document.getElementById("root")!;
// Android updates its WebView on its own, so an old one can meet this app. It would show no colours at all
if (CSS.supports("color", "light-dark(red, red)")) createRoot(root).render(<StrictMode><App /></StrictMode>);
else root.textContent = "StemBlocks needs a newer Android System WebView. Update it in the Play Store, then open the app again.";
