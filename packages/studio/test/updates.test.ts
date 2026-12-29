import assert from "node:assert/strict";
import { test } from "node:test";
import { Updater } from "../src/model/updater.ts";
import { installers, MOBILE, newer, newestApp, systemOf } from "../src/model/updates.ts";
// @ts-expect-error A script of the workflow, without types
import { latest } from "../../../scripts/desktop-latest.mjs";

test("versions are compared by number, and a beta comes before its version", () => {
  for (const [a, b] of [["0.10.0", "0.9.2"], ["0.2.0", "0.1.9"], ["0.2.0", "0.2.0-beta.3"], ["0.2.0-beta.10", "0.2.0-beta.9"], ["0.2.1-beta.1", "0.2.0"]] as const) {
    assert.ok(newer(a, b), `${a} after ${b}`);
    assert.ok(!newer(b, a), `${b} not after ${a}`);
  }
  assert.ok(!newer("0.1.0", "0.1.0"));
  assert.ok(!newer("0.2.0-beta.1", "0.2.0-beta.1"));
  assert.ok(!newer("nonsense", "0.1.0"));
});

test("only the app is offered, and a beta only to someone who has one", () => {
  const release = (tag_name: string, draft = false) => ({ tag_name, draft, html_url: `https://example.org/${tag_name}` });
  const list = [release("@sulur/stemblocks@9.0.0"), release("desktop-v0.4.0", true), release("desktop-v0.3.0-beta.1"), release("desktop-v0.1.0"), release("desktop-v0.2.0")];
  assert.deepEqual(newestApp(list, "0.1.0"), { version: "0.2.0", url: "https://example.org/desktop-v0.2.0" });
  assert.equal(newestApp(list, "0.2.0-beta.1")?.version, "0.3.0-beta.1");
  assert.equal(newestApp([...list, release("desktop-v0.3.0")], "0.3.0-beta.1")?.version, "0.3.0");
  assert.equal(newestApp([release("@sulur/stemblocks@9.0.0"), {}], "0.1.0"), undefined);
});

const to = { version: "0.2.0", url: "https://example.org/desktop-v0.2.0" };
const app = (o: { load?: () => Promise<void>; install?: () => Promise<void> } = {}) => {
  const did: string[] = [];
  return { did, load: async (v: string, part: (p: number) => void) => (did.push(`load ${v}`), part(0.5), o.load?.()), install: async () => (did.push("install"), o.install?.()) };
};
test("a new version is downloaded by itself, and put in place only when the person says so", async () => {
  const a = app();
  const u = new Updater("0.1.0", a, async () => to);
  const seen: string[] = [];
  u.subscribe(() => seen.push(u.view.s));
  await u.look(true);
  assert.deepEqual([a.did, u.view.s, seen], [["load 0.2.0"], "ready", ["loading", "loading", "ready"]]);
  await u.look();
  assert.deepEqual(a.did, ["load 0.2.0"]);
  await u.install(async () => a.did.push("keep"));
  assert.deepEqual(a.did, ["load 0.2.0", "keep", "install"]);
});
test("a quiet look that finds nothing or fails says nothing, and an asked one does", async () => {
  const no = new Updater("0.1.0", app(), () => Promise.reject(new Error("offline")));
  await no.look(true);
  assert.equal(no.view.s, "idle");
  await no.look();
  assert.equal(no.view.s, "failed");
  const same = new Updater("0.2.0", app(), async () => to);
  await same.look(true);
  assert.equal(same.view.s, "idle");
  await same.look();
  assert.equal(same.view.s, "same");
});
test("what cannot be installed leaves the way by hand, and is not loaded again and again", async () => {
  const a = app({ load: () => Promise.reject(new Error("no signature")) });
  const u = new Updater("0.1.0", a, async () => to);
  await u.look(true);
  await u.look(true);
  assert.deepEqual([u.view, a.did.length], [{ s: "stuck", to }, 1]);
  await u.look();
  assert.equal(a.did.length, 2);
  // Without a way to install, as in a browser, it only says that there is one
  const web = new Updater("0.1.0", undefined, async () => to);
  await web.look();
  assert.deepEqual(web.view, { s: "found", to });
});
test("an update that cannot be put in place says so, and leads to the download", async () => {
  const u = new Updater("0.1.0", app({ install: () => Promise.reject(new Error("no rights")) }), async () => to);
  await u.look(true);
  await u.install(async () => {});
  assert.deepEqual(u.view, { s: "stuck", to });
});
test("the list of a release names each installer once, with its signature", () => {
  const files = ["S_0.2.0_x64-setup.exe", "S.app.tar.gz", "S_0.2.0_universal.dmg", "S_0.2.0_amd64.AppImage", "S_0.2.0_amd64.deb"];
  const all = [...files, ...files.filter((f) => !f.endsWith(".dmg")).map((f) => `${f}.sig`)];
  const json = latest(all, (f: string) => `sig of ${f}\n`, "desktop-v0.2.0", "a/b");
  assert.equal(json.version, "0.2.0");
  assert.deepEqual(Object.keys(json.platforms).toSorted(), ["darwin-aarch64", "darwin-x86_64", "linux-x86_64-appimage", "linux-x86_64-deb", "windows-x86_64"]);
  assert.deepEqual(json.platforms["linux-x86_64-deb"], { url: "https://github.com/a/b/releases/download/desktop-v0.2.0/S_0.2.0_amd64.deb", signature: "sig of S_0.2.0_amd64.deb.sig" });
  assert.throws(() => latest(all.filter((f) => f !== "S.app.tar.gz.sig"), () => "", "desktop-v0.2.0", "a/b"), /not signed/);
  assert.throws(() => latest(all.filter((f) => !f.includes(".deb")), () => "", "desktop-v0.2.0", "a/b"), /found 0/);
});

test("somebody new gets the newest finished app, or a beta while there is no other", () => {
  const release = (v: string, draft = false) => ({
    tag_name: `desktop-v${v}`, draft, html_url: `https://example.org/${v}`,
    assets: [`StemBlocks.Studio_${v}_x64-setup.exe`, `StemBlocks.Studio_${v}_universal.dmg`, `StemBlocks.Studio_${v}_amd64.deb`, `StemBlocks.Studio_${v}_amd64.AppImage`, `StemBlocks.Studio_${v}_amd64.AppImage.sig`, "SHA256SUMS.txt"].map((name) => ({ name, size: 5, browser_download_url: `https://example.org/${name}` })),
  });
  assert.equal(installers([release("0.1.0-beta.1", true)]), undefined);
  assert.equal(installers([release("0.2.0-beta.1"), release("0.1.0")])?.version, "0.1.0");
  const beta = installers([release("0.1.0-beta.1"), release("0.1.0-beta.2")])!;
  assert.equal(beta.version, "0.1.0-beta.2");
  assert.deepEqual(beta.files.map((f) => [f.system, f.kind]), [["windows", ".exe"], ["mac", ".dmg"], ["linux", ".AppImage"], ["linux", ".deb"]]);
  assert.ok(beta.files.every((f) => f.url.endsWith(f.kind)));
  assert.equal(installers([{ ...release("0.1.0"), assets: [{ name: "a.dmg", browser_download_url: "javascript:alert(1)" }] }]), undefined);
});
test("each device is offered the app that runs on it", () => {
  assert.equal(systemOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "windows");
  assert.equal(systemOf("Mozilla/5.0 (X11; Linux x86_64)"), "linux");
  assert.equal(systemOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"), "mac");
  assert.equal(systemOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), undefined);
  assert.equal(systemOf("Mozilla/5.0 (Linux; Android 15)"), "android");
  assert.equal(systemOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), undefined);
});
test("the app for Android and the one for computers never take each other's version", () => {
  const release = (tag_name: string, name: string) => ({ tag_name, draft: false, html_url: `https://example.org/${tag_name}`, assets: [{ name, size: 5, browser_download_url: `https://example.org/${name}` }] });
  const list = [release("mobile-v0.9.0-beta.1", "StemBlocks_0.9.0-beta.1.apk"), release("desktop-v0.2.0", "S_0.2.0_amd64.deb")];
  assert.equal(newestApp(list, "0.1.0-beta.1")?.version, "0.2.0");
  assert.equal(newestApp(list, "0.1.0-beta.1", MOBILE)?.version, "0.9.0-beta.1");
  assert.deepEqual(installers(list, MOBILE)?.files.map((f) => [f.system, f.kind]), [["android", ".apk"]]);
});
test("where each megabyte costs money, the download waits for the person", async () => {
  const a = app();
  const u = new Updater("0.1.0", { ...a, wait: async () => true }, async () => to);
  await u.look(true);
  assert.deepEqual([a.did, u.view.s], [[], "found"]);
  await u.look();
  assert.deepEqual([a.did, u.view.s], [["load 0.2.0"], "ready"]);
});
