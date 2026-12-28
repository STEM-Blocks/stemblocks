/**
 * The version of the Android app stands in four files. This writes all of them, or checks them against a tag.
 *   node scripts/mobile-version.mjs 0.2.0-beta.1
 *   node scripts/mobile-version.mjs --check mobile-v0.2.0-beta.1
 */
import { readFileSync, writeFileSync } from "node:fs";

const app = new URL("../apps/mobile/", import.meta.url);
const check = process.argv[2] === "--check";
const given = process.argv[check ? 3 : 2] ?? "";
const fail = (s) => {
  console.error(s);
  process.exit(1);
};
const version = check ? given.replace(/^mobile-v/, "") : given;
const parts = /^(\d+)\.(\d{1,2})\.(\d{1,2})(?:-beta\.([1-9]\d?))?$/.exec(version);
if (!parts || parts[4] === "99" || (check && version === given)) fail(`"${given}" is not a version of the app. Write ${check ? "mobile-v" : ""}0.2.0 or ${check ? "mobile-v" : ""}0.2.0-beta.1`);
// Android compares this number only. The finished version comes after its betas
const [, major, minor, patch, beta = 99] = parts.map((n) => (n === undefined ? undefined : Number(n)));
const code = ((major * 100 + minor) * 100 + patch) * 100 + beta;

for (const [file, pattern, value] of [
  ["package.json", /^(  "version": ")([^"]+)/m, version],
  ["src-tauri/Cargo.toml", /^(name = "stemblocks-mobile"\r?\nversion = ")([^"]+)/m, version],
  ["src-tauri/Cargo.lock", /^(name = "stemblocks-mobile"\r?\nversion = ")([^"]+)/m, version],
  // Without this one the APK calls itself 1.0, and no app takes it for an update
  ["src-tauri/tauri.conf.json", /^(  "version": ")([^"]+)/m, version],
  ["src-tauri/tauri.conf.json", /("versionCode": )(\d+)/, String(code)],
]) {
  const url = new URL(file, app);
  const text = readFileSync(url, "utf8");
  const found = pattern.exec(text)?.[2];
  if (!found) fail(`apps/mobile/${file} has no version`);
  if (!check) writeFileSync(url, text.replace(pattern, (_, before) => before + value));
  else if (found !== value) fail(`The tag says ${value}, and apps/mobile/${file} says ${found}. Run: node scripts/mobile-version.mjs ${version}`);
}
console.log(version);
