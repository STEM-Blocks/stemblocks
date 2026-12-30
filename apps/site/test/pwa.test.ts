import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { buildManifest, buildServiceWorker, cacheVersion, writePwa } from "../scripts/pwa.ts";

describe("buildManifest", () => {
  it("produces valid manifest JSON for root base path", () => {
    const manifest = buildManifest("/");
    const parsed = JSON.parse(JSON.stringify(manifest));
    assert.equal(parsed.name, "StemBlocks");
    assert.equal(parsed.short_name, "StemBlocks");
    assert.equal(parsed.description, "Interactive physics, engineering and maths simulations that run in the browser.");
    assert.equal(parsed.start_url, "/");
    assert.equal(parsed.scope, "/");
    assert.equal(parsed.display, "standalone");
    assert.equal(parsed.background_color, "#f6f6f6");
    assert.equal(parsed.theme_color, "#f6f6f6");
    assert.deepEqual(
      parsed.icons.map((i: { src: string }) => i.src),
      ["/favicon.svg", "/icon-192.png", "/icon-512.png", "/icon-512-maskable.png"],
    );
    assert.equal(parsed.icons[3].purpose, "maskable");
  });

  it("prefixes start_url, scope and icon paths for a subpath base", () => {
    const manifest = buildManifest("/stemblocks/");
    assert.equal(manifest.start_url, "/stemblocks/");
    assert.equal(manifest.scope, "/stemblocks/");
    assert.deepEqual(
      manifest.icons.map((i) => i.src),
      ["/stemblocks/favicon.svg", "/stemblocks/icon-192.png", "/stemblocks/icon-512.png", "/stemblocks/icon-512-maskable.png"],
    );
  });
});

describe("cacheVersion", () => {
  it("is deterministic, order-independent, and sensitive to asset hash changes", () => {
    const a = cacheVersion(["entry-1111aaaa.js", "chunk-2222bbbb.js", "style-3333cccc.css"]);
    const b = cacheVersion(["style-3333cccc.css", "entry-1111aaaa.js", "chunk-2222bbbb.js"]);
    const c = cacheVersion(["entry-1111aaaa.js", "chunk-9999zzzz.js", "style-3333cccc.css"]);
    assert.match(a, /^stemblocks-[0-9a-f]{12}$/);
    assert.equal(a, b);
    assert.notEqual(a, c);
  });
});

describe("buildServiceWorker", () => {
  it("generates syntactically valid JS with version, base scope, GET/same-origin guards and sw.js exclusion", () => {
    const version = "stemblocks-0123456789ab";
    const base = "/stemblocks/";
    const precache = [base, `${base}manifest.webmanifest`, `${base}favicon.svg`, `${base}icon-192.png`, `${base}404.html`];
    const sw = buildServiceWorker({ version, base, precache });

    assert.doesNotThrow(() => new Function(sw));
    assert.ok(sw.includes(JSON.stringify(version)));
    assert.ok(sw.includes(JSON.stringify(base)));
    assert.ok(sw.includes('req.method !== "GET"'));
    assert.ok(sw.includes("url.origin !== self.location.origin"));
    assert.ok(sw.includes('url.pathname === BASE + "sw.js"'));
    assert.ok(sw.includes('BASE + "assets/"'));
    assert.ok(sw.includes('BASE + "stills/"'));
    assert.ok(sw.includes("self.skipWaiting()"));
    assert.ok(sw.includes("self.clients.claim()"));
  });
});

describe("writePwa", () => {
  it("writes manifest, service worker, and correctly sized PNG icons into dist", async () => {
    const dir = mkdtempSync(join(tmpdir(), "stemblocks-pwa-"));
    try {
      const assetsDir = join(dir, "assets");
      mkdirSync(assetsDir, { recursive: true });
      writeFileSync(join(assetsDir, "entry-abcd1234.js"), "");
      writeFileSync(join(assetsDir, "style-efgh5678.css"), "");

      const distUrl = pathToFileURL(`${dir}/`);
      const rootUrl = new URL("../", import.meta.url);
      await writePwa(distUrl, "/", rootUrl);

      for (const name of ["manifest.webmanifest", "sw.js", "icon-192.png", "icon-512.png", "icon-512-maskable.png"]) {
        assert.ok(existsSync(join(dir, name)), `expected ${name} to exist`);
      }

      const manifest = JSON.parse(readFileSync(join(dir, "manifest.webmanifest"), "utf8"));
      assert.equal(manifest.start_url, "/");

      const sw = readFileSync(join(dir, "sw.js"), "utf8");
      assert.doesNotThrow(() => new Function(sw));
      assert.ok(sw.includes(cacheVersion(["entry-abcd1234.js", "style-efgh5678.css"])));

      const [m192, m512, mMask] = await Promise.all([
        sharp(join(dir, "icon-192.png")).metadata(),
        sharp(join(dir, "icon-512.png")).metadata(),
        sharp(join(dir, "icon-512-maskable.png")).metadata(),
      ]);
      assert.equal(m192.format, "png");
      assert.equal(m192.width, 192);
      assert.equal(m192.height, 192);
      assert.equal(m512.format, "png");
      assert.equal(m512.width, 512);
      assert.equal(m512.height, 512);
      assert.equal(mMask.format, "png");
      assert.equal(mMask.width, 512);
      assert.equal(mMask.height, 512);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
