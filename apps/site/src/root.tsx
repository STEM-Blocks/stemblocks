import "@ui-sdk/core/layer.css";
import "@sulur/stemblocks-studio/base.css";
import "@sulur/stemblocks-studio/controls.css";
import "./styles/shell.css";
import "./styles/code.css";
import regular from "@fontsource/b612/files/b612-latin-400-normal.woff2?url";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { FIRST_ROLE } from "./front/roles.ts";
import { literal } from "./literal.ts";
import { url } from "./site.ts";
import { glide } from "./ui/glide.ts";
import { first, langOf, SHOW } from "./i18n/langs.ts";
import { FIRST_PAINT } from "@sulur/stemblocks-studio/ui/theme";

/** Old addresses had the block in the query: /?b=gyroscope */
const OLD_LINKS = `(function(){var b=new URLSearchParams(location.search).get("b");if(b&&/^[a-z0-9-]+$/.test(b))location.replace(${literal(url("/blocks/"))}+b+"/"+location.hash)})()`;

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <html lang={langOf(pathname)} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script dangerouslySetInnerHTML={{ __html: OLD_LINKS + ";" + first(url("/")) + ";" + FIRST_ROLE + ";" + FIRST_PAINT }} />
        <style dangerouslySetInnerHTML={{ __html: SHOW }} />
        <link rel="icon" type="image/svg+xml" href={url("/favicon.svg")} />
        <link rel="manifest" href={url("/manifest.webmanifest")} />
        <link rel="apple-touch-icon" href={url("/icon-192.png")} />
        <meta name="theme-color" content="#f6f6f6" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#1b1b1c" media="(prefers-color-scheme: dark)" />
        <link rel="preload" as="font" type="font/woff2" href={regular} crossOrigin="anonymous" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
export default function Root() {
  const { pathname } = useLocation();
  // Says when the page can be used, for tests and for styles that must not run before
  useEffect(() => void (document.documentElement.dataset.ready = ""), []);
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    let alive = true;
    const start = () => alive && void import("./pwa.ts").then((m) => m.bootPwa(url("/"))).catch(() => {});
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      alive = false;
      window.removeEventListener("load", start);
    };
  }, []);
  const seen = useRef(pathname);
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator) || seen.current === pathname) return;
    seen.current = pathname;
    void import("./pwa.ts").then((m) => m.cachePage()).catch(() => {});
  }, [pathname]);
  // The style of the first page is in its HTML, see scripts/finish.ts. It goes when the page is left
  useLayoutEffect(() => {
    for (const s of document.querySelectorAll<HTMLElement>("style[data-for]")) if (!document.querySelector(`link[rel="stylesheet"][href*="/${s.dataset.for}"]`)) s.remove();
  }, [pathname]);
  const navigate = useNavigate();
  const go = useRef(navigate);
  useEffect(() => void (go.current = navigate));
  useEffect(() => glide((hash) => void go.current({ search: location.search, hash })), []);
  return <Outlet />;
}
