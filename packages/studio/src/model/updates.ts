/** Which version of the desktop app is newer, and which one to offer. */

/** What the list of releases on GitHub says about one of them */
export type Release = { tag_name?: unknown; html_url?: unknown; draft?: unknown; assets?: unknown };
export type Update = { version: string; url: string };

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/;
// A finished version comes after all of its betas
const parts = (v: string) => VERSION.exec(v)?.slice(1).map((n) => (n === undefined ? Infinity : Number(n)));

/** "0.10.0" is newer than "0.9.2", and "0.2.0" is newer than "0.2.0-beta.3" */
export function newer(a: string, b: string): boolean {
  const x = parts(a), y = parts(b);
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i]! > y[i]!;
}

export const DESKTOP = "desktop-v", MOBILE = "mobile-v";

/** The newest release of the app. The packages on npm have releases in the same list. Only someone who has a beta is offered another one. */
export function newestApp(releases: readonly Release[], mine: string, start = DESKTOP): Update | undefined {
  let best: Update | undefined;
  for (const { tag_name: tag, html_url: url, draft } of releases) {
    if (draft || typeof tag !== "string" || typeof url !== "string" || !tag.startsWith(start)) continue;
    const version = tag.slice(start.length);
    if (!VERSION.test(version) || (version.includes("-") && !mine.includes("-"))) continue;
    if (!best || newer(version, best.version)) best = { version, url };
  }
  return best;
}

export const SYSTEMS = { windows: "Windows", mac: "macOS", linux: "Linux", android: "Android" } as const;
export type System = keyof typeof SYSTEMS;
/** `kind` is the end of the name, such as ".deb". */
export type Installer = { system: System; kind: string; url: string; bytes: number };
const KINDS: [string, System][] = [["-setup.exe", "windows"], [".dmg", "mac"], [".AppImage", "linux"], [".deb", "linux"], [".apk", "android"]];

/** The installers of the release that somebody new should take: the newest finished one, or else the newest beta. */
export function installers(releases: readonly Release[], start = DESKTOP): (Update & { files: Installer[] }) | undefined {
  const to = newestApp(releases, "0.0.0", start) ?? newestApp(releases, "0.0.0-beta.0", start);
  const assets = releases.find((r) => to && r.html_url === to.url)?.assets;
  if (!to || !Array.isArray(assets)) return undefined;
  const files = KINDS.flatMap(([end, system]): Installer[] => {
    const a = (assets as { name?: unknown; browser_download_url?: unknown; size?: unknown }[]).find((x) => typeof x?.name === "string" && x.name.endsWith(end));
    return typeof a?.browser_download_url === "string" && a.browser_download_url.startsWith("https://") ? [{ system, kind: end.replace("-setup", ""), url: a.browser_download_url, bytes: Number(a.size) || 0 }] : [];
  });
  return files.length ? { ...to, files } : undefined;
}

/** What the visitor sits at, from what the browser says. Undefined on a device that no app runs on. */
export function systemOf(agent: string, touch = 0): System | undefined {
  if (/Android/.test(agent)) return "android";
  if (/iPhone|iPad|iPod|CrOS/.test(agent)) return undefined;
  if (/Windows/.test(agent)) return "windows";
  // An iPad says that it is a Mac, but no Mac has a touch screen
  if (/Macintosh/.test(agent)) return touch > 1 ? undefined : "mac";
  return /Linux/.test(agent) ? "linux" : undefined;
}
