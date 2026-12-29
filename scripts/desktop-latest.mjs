/**
 * Writes latest.json, from which the desktop app learns where its new version is and how it is signed.
 *   node scripts/desktop-latest.mjs <folder with installers and .sig files> desktop-v0.2.0 sulurdotdev/stemblocks
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// An app that came as a .deb cannot take an AppImage, so Linux has no entry for both
const KINDS = [
  [/-setup\.exe$/, ["windows-x86_64"]],
  [/\.app\.tar\.gz$/, ["darwin-x86_64", "darwin-aarch64"]],
  [/\.AppImage$/, ["linux-x86_64-appimage"]],
  [/\.deb$/, ["linux-x86_64-deb"]],
];
/** `files` are all names in the folder, `sig` reads the signature of one. */
export function latest(files, sig, tag, repo) {
  const platforms = {};
  for (const [end, keys] of KINDS) {
    const found = files.filter((f) => end.test(f));
    if (found.length !== 1) throw new Error(`Expected one file for ${keys.join(" and ")}, found ${found.length}`);
    if (!files.includes(`${found[0]}.sig`)) throw new Error(`${found[0]} is not signed`);
    for (const k of keys) platforms[k] = { url: `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(found[0])}`, signature: sig(`${found[0]}.sig`).trim() };
  }
  return { version: tag.replace(/^desktop-v/, ""), platforms };
}
if (import.meta.main) {
  const [folder, tag, repo] = process.argv.slice(2);
  try {
    const json = latest(readdirSync(folder), (f) => readFileSync(join(folder, f), "utf8"), tag, repo);
    writeFileSync(join(folder, "latest.json"), `${JSON.stringify(json, null, 2)}\n`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
