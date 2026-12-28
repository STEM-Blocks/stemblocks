import "../styles/docs.css";
import "../styles/pages.css";
import { installers, MOBILE, systemOf, SYSTEMS, type Installer, type Release, type System } from "@stemblocks/studio/app";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { head, REPO } from "../site.ts";

export const meta = () => head("/download", "Get the app", "The StemBlocks Studio for Windows, macOS and Linux, and an app for Android to use the blocks.");

type Found = NonNullable<ReturnType<typeof installers>>[];
/** `none`: nothing is published. `failed`: GitHub did not answer, so only it knows */
type State = "asking" | "none" | "failed" | Found;
const NAMES: Record<string, string> = { ".exe": "Windows 10 and 11", ".dmg": "All Macs, Apple and Intel", ".AppImage": "Most kinds of Linux", ".deb": "Debian and Ubuntu", ".apk": "Android 7 and later" };
/** The installers have no certificate of Microsoft or Apple yet, so both systems ask. */
const FIRST: Record<System, ReactNode> = {
  windows: <>Windows may say that it protected your PC, because it does not know the maker yet. Press <b>More info</b>, then <b>Run anyway</b>.</>,
  mac: <>Drag the app into Applications and open it. macOS says that it cannot check it. Open <b>System Settings</b>, then <b>Privacy &amp; Security</b>, and press <b>Open Anyway</b>.</>,
  android: <>To use the blocks, not to make them. Open the file on your phone. Android asks once whether your browser may install apps: allow it, then press <b>Install</b>.</>,
  linux: <>Install the .deb with your package manager. An AppImage needs no installation: allow it to run as a program in its properties, then open it.</>,
};

export default function Download() {
  const [state, setState] = useState<State>("asking");
  const [mine, setMine] = useState<System>();
  useEffect(() => {
    const stop = new AbortController();
    setMine(systemOf(navigator.userAgent, navigator.maxTouchPoints));
    fetch(`${REPO.replace("https://github.com", "https://api.github.com/repos")}/releases?per_page=100`, { headers: { accept: "application/vnd.github+json" }, signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Release[]>) : Promise.reject(new Error(String(r.status)))))
      .then((list) => {
        // Two apps with versions of their own
        const both = [installers(list), installers(list, MOBILE)].filter((x) => x !== undefined);
        setState(both.length ? both : "none");
      })
      .catch(() => !stop.signal.aborted && setState("failed"));
    return () => stop.abort();
  }, []);
  const found = typeof state === "object" ? state : null;
  const files = (s?: System) => found?.flatMap((r) => r.files.filter((f) => f.system === s).map((f) => ({ ...f, version: r.version }))) ?? [];
  const best = files(mine)[0];
  const systems = (Object.keys(SYSTEMS) as System[]).toSorted((a, b) => Number(b === mine) - Number(a === mine));
  return (
    <main id="main" className="page download" tabIndex={-1}>
      <div className="page-head">
        <h1>Get the app</h1>
        <p>On a computer you get the whole Studio. It keeps your blocks as files, and its assistant uses the Claude, ChatGPT or Google plan that you already have. On a phone you find a block and play with it, also without a network.</p>
      </div>
      <div className="download-now" aria-live="polite">
        {best ? <><a className="button main" href={best.url}>Download for {SYSTEMS[best.system]}</a><p>{say(best)}, version {best.version}. Free and open source.</p></>
          : found ? <p>There is no app for this device yet, but <Link to="/blocks">every block</Link> opens in its browser. The apps for other devices are below.</p>
          : state === "none" ? <p>There is no release to download yet. The <Link to="/studio">Studio in the browser</Link> has everything except files on the disk and an assistant with your plan.</p>
          : state === "failed" ? <p>GitHub did not answer. Look for the installers on the <a href={`${REPO}/releases`}>page of the releases</a>.</p>
          : <p>Looking for the newest version.</p>}
        <noscript><p>The installers are on the <a href={`${REPO}/releases`}>page of the releases</a>.</p></noscript>
      </div>
      {state !== "none" && <dl className="download-all">
        {systems.map((s) => {
          const own = files(s);
          return (
            <div key={s}>
              <dt>{SYSTEMS[s]}</dt>
              <dd>
                {own.length > 0 && <ul>{own.map((f) => <li key={f.kind}><a href={f.url}>{NAMES[f.kind]}</a> <small>{say(f)}, version {f.version}</small></li>)}</ul>}
                <p>{FIRST[s]}</p>
              </dd>
            </div>
          );
        })}
      </dl>}
      <p className="after">
        {found?.some((r) => r.version.includes("-")) && <>These are betas: they can have mistakes, so save a file of work that matters. </>}
        Each app looks for a newer version by itself, downloads it, and asks before it puts it in place. The checksums and all versions are on <a href={`${REPO}/releases`}>GitHub</a>. How the assistant works is in the <Link to="/docs/reference/studio#the-assistant-in-the-app" viewTransition>docs</Link>.
      </p>
    </main>
  );
}
const say = (f: Installer) => `${f.kind}${f.bytes ? `, ${Math.max(1, Math.round(f.bytes / 1e6))} MB` : ""}`;
