import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@ui-sdk/react/drawer";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { roleOf, useRole } from "../front/roles.ts";
import { REPO, SPONSOR } from "../site.ts";
import { Mark } from "../mark.tsx";
import { Bars, Cross, GitHub, Search } from "./icons.tsx";
import { ThemeSwitch } from "@stemblocks/studio/ui/theme";

/** Who gets a page in the menu, by first letters: s, t and d. Without an answer it stands there for everybody, and the footer always has all of them. */
const NAV = [["/docs", "Docs", "d"], ["/blocks", "Models", "std"], ["/elements", "Elements", "d"], ["/studio", "Studio", "std"], ["/download", "Get the app", "t"], ["/changelog", "Changelog", "d"]] as const;
const Palette = lazy(() => import("./search.tsx"));

export function Header() {
  const { pathname } = useLocation();
  const role = useRole();
  // On a front page the name leads back to the question. The way there is a movement of its own (front/morph.tsx)
  const asks = pathname === "/", front = asks || !!roleOf(pathname);
  return (
    <header className="bar" data-front={asks ? "ask" : front ? "role" : undefined}>
      <Link className="mark" to={front || !role ? "/" : `/${role}`} viewTransition={!front} title={front && !asks ? "Back to the question" : undefined}><Mark />StemBlocks</Link>
      <Nav />
      <div className="end">
        {asks && <Link className="just" to="/blocks" viewTransition>Just show me the models</Link>}
        <SearchButton />
        <Stars />
        <ThemeSwitch />
        <Small />
      </div>
    </header>
  );
}
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** The line under the open page slides to the next one. */
function Nav() {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  const role = useRole();
  useIso(() => {
    const el = nav.current!;
    const place = () => {
      const a = el.querySelector<HTMLElement>("[aria-current]");
      el.style.setProperty("--x", `${a?.offsetLeft ?? 0}px`);
      el.style.setProperty("--w", a ? String(a.offsetWidth) : "0");
    };
    place();
    void document.fonts?.ready.then(place);
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [pathname, role]);
  return (
    <nav aria-label="Site" ref={nav}>
      {NAV.map(([to, name, who]) => <NavLink key={to} to={to} data-who={who} viewTransition prefetch="intent">{name}</NavLink>)}
    </nav>
  );
}

function SearchButton() {
  const [open, setOpen] = useState(false);
  const [met, setMet] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [mac, setMac] = useState(false);
  useEffect(() => {
    setMac(/Mac|iP(hone|ad)/.test(navigator.platform));
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      setMet(true);
      setOpen((o) => !o);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <button ref={button} type="button" className="find" aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts="Control+K Meta+K" onPointerEnter={() => setMet(true)} onFocus={() => setMet(true)} onClick={() => { setMet(true); setOpen(true); }}>
        <Search /><span>Search</span><kbd>{mac ? "⌘" : "Ctrl"} K</kbd>
      </button>
      {met && <Suspense><Palette open={open} onOpenChange={setOpen} back={button} /></Suspense>}
    </>
  );
}

/** Stars of the repository. Without an answer from GitHub there is only the link. */
export function useStars(): number | null {
  const [n, set] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    try {
      const kept = sessionStorage.getItem("stars");
      if (kept) return set(+kept);
    } catch {
      // Asked again on the next page
    }
    fetch(REPO.replace("https://github.com", "https://api.github.com/repos")).then((r) => (r.ok ? r.json() : null)).then((r) => {
      const v = r?.stargazers_count;
      if (!on || typeof v !== "number") return;
      set(v);
      try {
        sessionStorage.setItem("stars", String(v));
      } catch {
        // As above
      }
    }).catch(() => {});
    return () => void (on = false);
  }, []);
  return n;
}
const short = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k`);
function Stars() {
  const n = useStars();
  return <a className="tool" href={REPO} aria-label={!n ? "StemBlocks on GitHub" : `StemBlocks on GitHub, ${n} stars`}><GitHub />{!!n && <span className="stars">{short(n)}</span>}</a>;
}

const MOBILE_GROUPS: [string, [string, string][]][] = [
  ["Models", [["All models", "/blocks"], ["Studio", "/studio"], ["Get the app", "/download"]]],
  ["Start pages", [["I’m studying", "/students"], ["I teach", "/teachers"], ["I’m a developer", "/developers"]]],
  ["For developers", [["Docs", "/docs"], ["Elements", "/elements"], ["Agent skill", "/skills"], ["Changelog", "/changelog"]]],
  ["Project", [["GitHub", REPO], ["Report a problem", `${REPO}/issues`], ["Sponsor", SPONSOR], ["Licence", `${REPO}/blob/main/LICENSE`]]],
];
function Small() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <Drawer side="right" open={open} onOpenChange={setOpen}>
      <DrawerTrigger className="tool small" aria-label="Menu"><Bars /></DrawerTrigger>
      <DrawerBackdrop className="shade" />
      <DrawerContent className="sheet">
        <div className="sheet-head"><DrawerTitle>Menu</DrawerTitle><DrawerClose className="tool" aria-label="Close"><Cross /></DrawerClose></div>
        <div className="sheet-groups">
          {MOBILE_GROUPS.map(([group, links]) => (
            <nav key={group} aria-label={group}>
              <h3>{group}</h3>
              <ul>
                {links.map(([name, to]) => (
                  <li key={to}>{to[0] === "/" ? <NavLink to={to}>{name}</NavLink> : <a href={to}>{name}</a>}</li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

const FOOT: [string, [string, string][]][] = [
  ["Models", [["All models", "/blocks"], ["Studio", "/studio"], ["Get the app", "/download"], ["For students", "/students"], ["For teachers", "/teachers"]]],
  ["For developers", [["Start here", "/developers"], ["Docs", "/docs"], ["Elements", "/elements"], ["Agent skill", "/skills"], ["Changelog", "/changelog"]]],
  ["Project", [["GitHub", REPO], ["Report a problem", `${REPO}/issues`], ["Sponsor", SPONSOR], ["Licence", `${REPO}/blob/main/LICENSE`]]],
];
export function Footer() {
  return (
    <footer className="foot">
      <div className="foot-mark"><Mark /><p>Running models for physics, engineering and maths. Open source, free to use and to change under the MIT licence.</p></div>
      {FOOT.map(([name, links]) => (
        <nav key={name} aria-label={name}>
          <h2>{name}</h2>
          <ul>{links.map(([n, to]) => <li key={to}>{to[0] === "/" ? <Link to={to} viewTransition>{n}</Link> : <a href={to}>{n}</a>}</li>)}</ul>
        </nav>
      ))}
    </footer>
  );
}
