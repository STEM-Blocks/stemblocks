/** The way of the desktop app to a newer version: look, download, and start again. A person decides about the last step only. */
import { REPO, type AppUpdate } from "../host/host.ts";
import { DESKTOP, newer, newestApp, type Release, type Update } from "./updates.ts";

export type Stand =
  | { s: "idle" | "asking" | "same" | "none" | "failed" }
  /** `stuck`: this computer could not download or install it, so the person does it by hand */
  | { s: "found" | "ready" | "installing" | "stuck"; to: Update }
  | { s: "loading"; to: Update; /** From 0 to 1 */ part: number };

/** The newest version on GitHub that this app may have. Undefined when there is none at all */
export async function findNewest(mine: string, get: typeof fetch = fetch, start = DESKTOP): Promise<Update | undefined> {
  // The newest come first. The packages on npm are in the same list, so the app can be on a later page
  for (let page = 1; page <= 5; page++) {
    const r = await get(`https://api.github.com/repos/${new URL(REPO).pathname.slice(1)}/releases?per_page=100&page=${page}`, { headers: { accept: "application/vnd.github+json" } });
    if (!r.ok) throw new Error(String(r.status));
    const list = (await r.json()) as Release[];
    const found = newestApp(list, mine, start);
    if (found || list.length < 100) return found;
  }
  return undefined;
}

const OFTEN = 6 * 3600_000;
export class Updater {
  view: Stand = { s: "idle" };
  private readonly mine: string | undefined;
  private readonly app: AppUpdate | undefined;
  private readonly find: (mine: string) => Promise<Update | undefined>;
  private readonly heard = new Set<() => void>();
  constructor(mine: string | undefined, app: AppUpdate | undefined, find: (mine: string) => Promise<Update | undefined> = findNewest) {
    this.mine = mine;
    this.app = app;
    this.find = find;
  }
  subscribe = (f: () => void): (() => void) => {
    this.heard.add(f);
    return () => void this.heard.delete(f);
  };
  private set(v: Stand): void {
    this.view = v;
    this.heard.forEach((f) => f());
  }
  private get busy(): boolean {
    return ["asking", "loading", "ready", "installing"].includes(this.view.s);
  }
  /** Looks for a newer version and downloads it, where the app can. `quiet` is for a look that nobody asked for: it says nothing when it fails. */
  async look(quiet = false): Promise<void> {
    if (!this.mine || this.busy) return;
    const was = this.view;
    if (!quiet) this.set({ s: "asking" });
    let to: Update | undefined;
    try {
      to = await this.find(this.mine);
    } catch {
      return this.set(quiet ? was : { s: "failed" });
    }
    // A person may have asked in the meantime
    if (quiet && this.busy) return;
    if (!to || !newer(to.version, this.mine)) return this.set(quiet ? was : { s: to ? "same" : "none" });
    if (!this.app) return this.set({ s: "found", to });
    // What could not be installed is not downloaded again and again by itself
    if (quiet && was.s === "stuck" && was.to.version === to.version) return;
    // On a network that costs money the person starts the download
    if (quiet && (await this.app.wait?.())) return this.set({ s: "found", to });
    const found = to;
    this.set({ s: "loading", to: found, part: 0 });
    try {
      await this.app.load(found.version, (part) => this.view.s === "loading" && this.set({ s: "loading", to: found, part }));
      this.set({ s: "ready", to: found });
    } catch {
      this.set({ s: "stuck", to: found });
    }
  }
  /** Puts the new version in place and starts the app again. `keep` writes what is still open. */
  async install(keep: () => Promise<unknown>): Promise<void> {
    if (this.view.s !== "ready" || !this.app) return;
    const { to } = this.view;
    this.set({ s: "installing", to });
    try {
      await keep();
      await this.app.install();
    } catch {
      this.set({ s: "stuck", to });
    }
  }
  /** Looks now and every few hours, while `wanted` says so. */
  follow(wanted: () => boolean): () => void {
    if (!this.app) return () => {};
    const go = () => void (wanted() && this.look(true));
    go();
    const every = setInterval(go, OFTEN);
    return () => clearInterval(every);
  }
}
