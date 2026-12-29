/** A newer version of the app on Android: it looks by itself, downloads it, and the person installs it with one tap. */
import { MOBILE } from "@sulur/stemblocks-studio/app";
import { findNewest, Updater } from "@sulur/stemblocks-studio/updater";
import { getVersion } from "@tauri-apps/api/app";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { visit } from "./phone.ts";

const PAGE = "https://stemblocks.org/download/";
const call = <T,>(name: string, args?: Record<string, unknown>) => invoke<T>(`plugin:app-update|${name}`, args);
let made: Promise<Updater> | undefined;
/** One for as long as the app is open. The store of Apple brings new versions to an iPhone. */
const updater = () =>
  (made ??= getVersion().then((mine) => {
    const u = new Updater(mine, {
      wait: async () => (await call<{ metered: boolean }>("metered")).metered,
      load: (version, part) => {
        const onPart = new Channel<{ part: number }>();
        onPart.onmessage = (m) => part(m.part);
        return call("load", { version, onPart });
      },
      install: () => call("install"),
    }, (v) => findNewest(v, fetch, MOBILE));
    u.follow(() => true);
    return u;
  }));

export function Update({ say }: { say: (s: string) => void }) {
  const [u, set] = useState<Updater>();
  useEffect(() => {
    if (isTauri() && /Android/.test(navigator.userAgent)) updater().then(set, () => {});
  }, []);
  return u ? <Ready u={u} say={say} /> : null;
}
function Ready({ u, say }: { u: Updater; say: (s: string) => void }) {
  const now = useSyncExternalStore(u.subscribe, () => u.view);
  if (!("to" in now)) return null;
  const { version } = now.to;
  // Android asks once more in a window of its own. Who says no there finds the button again
  const install = () => call("install").catch(() => say("The installer did not open. Try again, or get the app from stemblocks.org/download"));
  return (
    <div className="m-update" role="status">
      <p>{now.s === "loading" ? `Version ${version}: ${Math.round(now.part * 100)} %` : now.s === "stuck" ? `Version ${version} could not be downloaded.` : `Version ${version} is ready.`}</p>
      {now.s === "ready" && <button type="button" className="m-button" onClick={() => void install()}>Update</button>}
      {now.s === "found" && <button type="button" className="m-button" onClick={() => void u.look()}>Download</button>}
      {now.s === "stuck" && <button type="button" className="m-button" onClick={() => visit(PAGE)}>Open the page</button>}
    </div>
  );
}
