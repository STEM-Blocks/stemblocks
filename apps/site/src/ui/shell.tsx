import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@ui-sdk/react/drawer";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link as Plain, useLocation } from "react-router";
import { roleOf, useRole } from "../front/roles.ts";
import { bare, choose, inLang, LANGS, langs, type Lang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";
import { word } from "../i18n/word.ts";
import { Link, NavLink } from "./link.tsx";
import { useSay } from "@stemblocks/studio/ui/words";
import { REPO, SPONSOR } from "../site.ts";
import { Mark } from "../mark.tsx";
import { Bars, Cross, GitHub, Search } from "./icons.tsx";
import { ThemeSwitch } from "@stemblocks/studio/ui/theme";

/** Who gets a page in the menu, by first letters: s, t and d. Without an answer it stands there for everybody, and the footer always has all of them. */
const NAV = [["/docs", word("Docs"), "d"], ["/blocks", word("Models"), "std"], ["/elements", word("Elements"), "d"], ["/studio", "Studio", "std"], ["/download", word("Get the app"), "t"], ["/changelog", word("Changelog"), "d"]] as const;
const Palette = lazy(() => import("./search.tsx"));

export function Header() {
  const { pathname } = useLocation();
  const say = useSay();
  const role = useRole();
  // On a front page the name leads back to the question. The way there is a movement of its own (front/morph.tsx)
  const asks = bare(pathname) === "/", front = asks || !!roleOf(pathname);
  return (
    <header className="bar" data-front={asks ? "ask" : front ? "role" : undefined}>
      <Link className="mark" to={front || !role ? "/" : `/${role}`} viewTransition={!front} title={front && !asks ? say("Back to the question") : undefined}><Mark />StemBlocks</Link>
      <Nav />
      <div className="end">
        {asks && <Link className="just" to="/blocks" viewTransition><span>{say("Just show me the models")}</span><span>{say("Models")}</span></Link>}
        <SearchButton />
        <Stars />
        <Languages />
        <ThemeSwitch />
        <Small />
      </div>
    </header>
  );
}
/**
 * The languages that make sense for this reader: those of the device, of the place and of the page. With only English among them there
 * is no switch. `first` in langs.ts finds them before the first paint. The footer has all languages for everyone.
 */
function Languages() {
  const say = useSay();
  return <div className="langs" role="group" aria-label={say("Language")}>{langs.map((l) => <Speak key={l} lang={l}>{l.toUpperCase()}</Speak>)}</div>;
}
/** The same page in another language, at the same place. */
function Speak({ lang, children }: { lang: Lang; children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const now = useLang();
  const keep = () => choose(lang);
  // The page for unknown addresses is one file without a router, and has no other language
  const to = bare(pathname).startsWith("/404") ? inLang("/", lang) : inLang(pathname, lang) + search + hash;
  return <Plain to={to} lang={lang} hrefLang={lang} aria-current={lang === now || undefined} aria-label={children === LANGS[lang].name ? undefined : LANGS[lang].name} preventScrollReset onClick={keep} onAuxClick={keep}>{children}</Plain>;
}
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** The line under the open page slides to the next one. */
function Nav() {
  const say = useSay();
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
    <nav aria-label={say("Site")} ref={nav}>
      {NAV.map(([to, name, who]) => <NavLink key={to} to={to} data-who={who} viewTransition prefetch="intent">{say(name)}</NavLink>)}
    </nav>
  );
}

function SearchButton() {
  const say = useSay();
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
        <Search /><span>{say("Search")}</span><kbd>{mac ? "⌘" : "Ctrl"} K</kbd>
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
  const say = useSay();
  const n = useStars();
  return <a className="tool" href={REPO} aria-label={!n ? say("StemBlocks on GitHub") : say("StemBlocks on GitHub, {n} stars", { n })}><GitHub />{!!n && <span className="stars">{short(n)}</span>}</a>;
}

const MOBILE_GROUPS: [string, [string, string][]][] = [
  [word("Models"), [[word("All models"), "/blocks"], ["Studio", "/studio"], [word("Get the app"), "/download"]]],
  [word("Start pages"), [[word("I’m studying"), "/students"], [word("I teach"), "/teachers"], [word("I’m a developer"), "/developers"]]],
  [word("For developers"), [[word("Docs"), "/docs"], [word("Elements"), "/elements"], [word("Agent skill"), "/skills"], [word("Changelog"), "/changelog"]]],
  [word("Project"), [["GitHub", REPO], [word("Report a problem"), `${REPO}/issues`], [word("Sponsor"), SPONSOR], [word("Licence"), `${REPO}/blob/main/LICENSE`]]],
];
function Small() {
  const say = useSay();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <Drawer side="right" open={open} onOpenChange={setOpen}>
      <DrawerTrigger className="tool small" aria-label={say("Menu")}><Bars /></DrawerTrigger>
      <DrawerBackdrop className="shade" />
      <DrawerContent className="sheet">
        <div className="sheet-head"><DrawerTitle>{say("Menu")}</DrawerTitle><DrawerClose className="tool" aria-label={say("Close")}><Cross /></DrawerClose></div>
        <div className="sheet-groups">
          {MOBILE_GROUPS.map(([group, links]) => (
            <nav key={group} aria-label={say(group)}>
              <h3>{say(group)}</h3>
              <ul>
                {links.map(([name, to]) => (
                  <li key={to}>{to[0] === "/" ? <NavLink to={to}>{say(name)}</NavLink> : <a href={to}>{say(name)}</a>}</li>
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
  [word("Models"), [[word("All models"), "/blocks"], ["Studio", "/studio"], [word("Get the app"), "/download"], [word("For students"), "/students"], [word("For teachers"), "/teachers"]]],
  [word("For developers"), [[word("Start here"), "/developers"], [word("Docs"), "/docs"], [word("Elements"), "/elements"], [word("Agent skill"), "/skills"], [word("Changelog"), "/changelog"]]],
  [word("Project"), [["GitHub", REPO], [word("Report a problem"), `${REPO}/issues`], [word("Sponsor"), SPONSOR], [word("Licence"), `${REPO}/blob/main/LICENSE`]]],
];
export function Footer() {
  const say = useSay();
  return (
    <footer className="foot">
      <div className="foot-mark"><Mark /><p>{say("Running models for physics, engineering and maths. Open source, free to use and to change under the MIT licence.")}</p><p className="tongues">{langs.map((l) => <Speak key={l} lang={l}>{LANGS[l].name}</Speak>)}</p></div>
      {FOOT.map(([name, links]) => (
        <nav key={name} aria-label={say(name)}>
          <h2>{say(name)}</h2>
          <ul>{links.map(([n, to]) => <li key={to}>{to[0] === "/" ? <Link to={to} viewTransition>{say(n)}</Link> : <a href={to}>{say(n)}</a>}</li>)}</ul>
        </nav>
      ))}
    </footer>
  );
}
