import "../styles/docs.css";
import "../styles/pages.css";
import { installers, systemOf, SYSTEMS, type Installer, type Release, type System } from "@stemblocks/studio/app";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { head, REPO } from "../site.ts";

export const meta = () => head("/download", "Desktop app", "The StemBlocks Studio for Windows, macOS and Linux: your own files, and an assistant that uses the Claude, ChatGPT or Google plan you already have.");

type Found = NonNullable<ReturnType<typeof installers>>;
/** `none`: nothing is published. `failed`: GitHub did not answer, so only it knows */
type State = "asking" | "none" | "failed" | Found;
const NAMES: Record<string, string> = { ".exe": "Windows 10 and 11", ".dmg": "All Macs, Apple and Intel", ".AppImage": "Most kinds of Linux", ".deb": "Debian and Ubuntu" };
/** The installers have no certificate of Microsoft or Apple yet, so both systems ask. */
const FIRST: Record<System, ReactNode> = {
  windows: <>Windows may say that it protected your PC, because it does not know the maker yet. Press <b>More info</b>, then <b>Run anyway</b>.</>,
  mac: <>Drag the app into Applications and open it. macOS says that it cannot check it. Open <b>System Settings</b>, then <b>Privacy &amp; Security</b>, and press <b>Open Anyway</b>.</>,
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
      .then((list) => setState(installers(list) ?? "none"))
      .catch(() => !stop.signal.aborted && setState("failed"));
    return () => stop.abort();
  }, []);
  const found = typeof state === "object" ? state : null;
  const best = found?.files.find((f) => f.system === mine);
  const systems = (Object.keys(SYSTEMS) as System[]).toSorted((a, b) => Number(b === mine) - Number(a === mine));
  return (
    <main id="main" className="page download" tabIndex={-1}>
      <div className="page-head">
        <h1>Desktop app</h1>
        <p>The Studio on your own computer. It keeps your blocks as files, and its assistant uses the Claude, ChatGPT or Google plan that you already have.</p>
      </div>
      <div className="download-now" aria-live="polite">
        {best && found ? <><a className="button main" href={best.url}>Download for {SYSTEMS[best.system]}</a><p>{say(best)}, version {found.version}. Free and open source.</p></>
          : found ? <p>Version {found.version}. The app runs on a computer with Windows, macOS or Linux. Choose yours below.</p>
          : state === "none" ? <p>There is no release to download yet. The <Link to="/studio">Studio in the browser</Link> has everything except files on the disk and an assistant with your plan.</p>
          : state === "failed" ? <p>GitHub did not answer. Look for the installers on the <a href={`${REPO}/releases`}>page of the releases</a>.</p>
          : <p>Looking for the newest version.</p>}
        <noscript><p>The installers are on the <a href={`${REPO}/releases`}>page of the releases</a>.</p></noscript>
      </div>
      {state !== "none" && <dl className="download-all">
        {systems.map((s) => {
          const files = found?.files.filter((f) => f.system === s) ?? [];
          return (
            <div key={s}>
              <dt>{SYSTEMS[s]}</dt>
              <dd>
                {files.length > 0 && <ul>{files.map((f) => <li key={f.kind}><a href={f.url}>{NAMES[f.kind]}</a> <small>{say(f)}</small></li>)}</ul>}
                <p>{FIRST[s]}</p>
              </dd>
            </div>
          );
        })}
      </dl>}
      <p className="after">
        {found?.version.includes("-") && <>This is a beta: it can have mistakes, so save a file of work that matters. </>}
        The app updates itself, and asks before it starts again. {found && <>The checksums and all versions are on <a href={found.url}>GitHub</a>. </>}How the assistant works in it is in the <Link to="/docs/reference/studio#the-assistant-in-the-app" viewTransition>docs</Link>.
      </p>
    </main>
  );
}
const say = (f: Installer) => `${f.kind}${f.bytes ? `, ${Math.max(1, Math.round(f.bytes / 1e6))} MB` : ""}`;
