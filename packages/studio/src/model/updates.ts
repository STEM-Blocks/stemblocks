/** Which version of the desktop app is newer, and which one to offer. */

/** What the list of releases on GitHub says about one of them */
export type Release = { tag_name?: unknown; html_url?: unknown; draft?: unknown };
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

/** The newest release of the app. The packages on npm have releases in the same list. Only someone who has a beta is offered another one. */
export function newestApp(releases: readonly Release[], mine: string): Update | undefined {
  let best: Update | undefined;
  for (const { tag_name: tag, html_url: url, draft } of releases) {
    if (draft || typeof tag !== "string" || typeof url !== "string" || !tag.startsWith("desktop-v")) continue;
    const version = tag.slice("desktop-v".length);
    if (!VERSION.test(version) || (version.includes("-") && !mine.includes("-"))) continue;
    if (!best || newer(version, best.version)) best = { version, url };
  }
  return best;
}
