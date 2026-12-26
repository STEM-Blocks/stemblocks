/**
 * The version of the desktop app stands in three files. This writes all of them, or checks them against a tag.
 *   node scripts/desktop-version.mjs 0.2.0-beta.1
 *   node scripts/desktop-version.mjs --check desktop-v0.2.0-beta.1
 */
import { readFileSync, writeFileSync } from "node:fs";

const app = new URL("../apps/desktop/", import.meta.url);
const places = [
  ["package.json", /^(  "version": ")([^"]+)/m],
  ["src-tauri/Cargo.toml", /^(name = "stemblocks-studio"\r?\nversion = ")([^"]+)/m],
  ["src-tauri/Cargo.lock", /^(name = "stemblocks-studio"\r?\nversion = ")([^"]+)/m],
];
const fail = (s) => {
  console.error(s);
  process.exit(1);
};

const check = process.argv[2] === "--check";
const given = process.argv[check ? 3 : 2] ?? "";
const version = check ? given.replace(/^desktop-v/, "") : given;
if (!/^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(version) || (check && version === given)) fail(`"${given}" is not a version of the app. Write ${check ? "desktop-v" : ""}0.2.0 or ${check ? "desktop-v" : ""}0.2.0-beta.1`);

for (const [file, pattern] of places) {
  const url = new URL(file, app);
  const text = readFileSync(url, "utf8");
  const found = pattern.exec(text)?.[2];
  if (!found) fail(`apps/desktop/${file} has no version`);
  if (!check) writeFileSync(url, text.replace(pattern, (_, before) => before + version));
  else if (found !== version) fail(`The tag says ${version}, and apps/desktop/${file} says ${found}. Run: node scripts/desktop-version.mjs ${version}`);
}
console.log(version);
