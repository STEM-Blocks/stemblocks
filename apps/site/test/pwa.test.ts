import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import sharp from "sharp";
import { buildManifest, buildServiceWorker, shellVersion, writePwa } from "../scripts/pwa.ts";

class FakeResponse {
  body: string;
  status: number;
  type: string;
  headers: Map<string, string>;

  constructor(body = "", init: { status?: number; type?: string; headers?: Record<string, string> } = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.type = init.type ?? "basic";
    this.headers = new Map(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  }

  get ok() {
    return this.status >= 200 && this.status < 300;
  }

  clone() {
    return new FakeResponse(this.body, {
      status: this.status,
      type: this.type,
      headers: Object.fromEntries(this.headers),
    });
  }

  async text() {
    return this.body;
  }

  static error() {
    return new FakeResponse("", { status: 0, type: "error" });
  }
}

class FakeCache {
  entries = new Map<string, FakeResponse>();
  failMatch = false;
  failPut = false;

  private keyOf(req: string | { url: string }) {
    return typeof req === "string" ? req : req.url;
  }

  async match(req: string | { url: string }) {
    if (this.failMatch) throw new Error("cache match failed");
    const hit = this.entries.get(this.keyOf(req));
    return hit ? hit.clone() : undefined;
  }

  async put(req: string | { url: string }, res: FakeResponse) {
    if (this.failPut) throw new Error("cache put failed");
    this.entries.set(this.keyOf(req), res.clone());
  }

  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }));
  }

  async delete(req: string | { url: string }) {
    return this.entries.delete(this.keyOf(req));
  }
}

class FakeCacheStorage {
  stores = new Map<string, FakeCache>();
  failOpen = false;
  failPut = false;
  failMatch = false;
  globalMatchCalled = false;

  async open(name: string) {
    if (this.failOpen) throw new Error("storage unavailable");
    let c = this.stores.get(name);
    if (!c) {
      c = new FakeCache();
      this.stores.set(name, c);
    }
    c.failPut = this.failPut;
    c.failMatch = this.failMatch;
    return c;
  }

  async keys() {
    if (this.failOpen) throw new Error("storage unavailable");
    return [...this.stores.keys()];
  }

  async delete(name: string) {
    return this.stores.delete(name);
  }

  async match() {
    this.globalMatchCalled = true;
    throw new Error("global caches.match must not be called");
  }
}

type FetchHandler = (input: string | { url: string }) => Promise<FakeResponse>;

function createWorker(opts: {
  version: string;
  base: string;
  precache?: string[];
  maxPages?: number;
  maxStills?: number;
  maxAssets?: number;
  origin?: string;
  caches?: FakeCacheStorage;
  fetchImpl: FetchHandler;
}) {
  const origin = opts.origin ?? "https://stemblocks.org";
  const precache = opts.precache ?? [
    opts.base,
    `${opts.base}manifest.webmanifest`,
    `${opts.base}favicon.svg`,
    `${opts.base}icon-192.png`,
    `${opts.base}404.html`,
  ];
  const code = buildServiceWorker({
    version: opts.version,
    base: opts.base,
    precache,
    maxPages: opts.maxPages,
    maxStills: opts.maxStills,
    maxAssets: opts.maxAssets,
  });

  const caches = opts.caches ?? new FakeCacheStorage();
  const listeners = new Map<string, Array<(e: Record<string, unknown>) => void>>();
  let skipWaitingCalled = false;
  let claimCalled = false;

  const selfObj: Record<string, unknown> = {
    location: new URL(`${opts.base}sw.js`, origin),
    addEventListener(type: string, fn: (e: Record<string, unknown>) => void) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    skipWaiting() {
      skipWaitingCalled = true;
      return Promise.resolve();
    },
    clients: {
      claim() {
        claimCalled = true;
        return Promise.resolve();
      },
    },
  };

  const sandbox = {
    self: selfObj,
    caches,
    fetch: (input: string | { url: string }) => opts.fetchImpl(input),
    Response: FakeResponse,
    URL,
  };
  vm.runInNewContext(code, sandbox);

  const dispatchExtendable = async (type: string, extra: Record<string, unknown> = {}) => {
    const waits: Promise<unknown>[] = [];
    const event = { ...extra, waitUntil: (p: Promise<unknown>) => waits.push(Promise.resolve(p)) };
    for (const fn of listeners.get(type) ?? []) fn(event);
    await Promise.all(waits);
    return waits;
  };

  const dispatchFetch = async (url: string, init: { method?: string; mode?: string } = {}) => {
    const waits: Promise<unknown>[] = [];
    let responsePromise: Promise<FakeResponse> | undefined;
    const event = {
      request: { url, method: init.method ?? "GET", mode: init.mode ?? "cors" },
      respondWith: (p: Promise<FakeResponse> | FakeResponse) => {
        responsePromise = Promise.resolve(p);
      },
      waitUntil: (p: Promise<unknown>) => waits.push(Promise.resolve(p)),
    };
    for (const fn of listeners.get("fetch") ?? []) fn(event);
    const response = responsePromise ? await responsePromise : undefined;
    return { response, waits, settle: () => Promise.all(waits) };
  };

  return {
    caches,
    install: () => dispatchExtendable("install"),
    activate: () => dispatchExtendable("activate"),
    message: (data: unknown) => dispatchExtendable("message", { data }),
    fetch: dispatchFetch,
    get skipWaitingCalled() {
      return skipWaitingCalled;
    },
    get claimCalled() {
      return claimCalled;
    },
  };
}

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

describe("shellVersion", () => {
  it("is deterministic, order-independent, and changes on content-only edits", () => {
    const a = shellVersion([
      { path: "/", content: "<html>v1</html>" },
      { path: "/favicon.svg", content: "<svg/>" },
    ]);
    const b = shellVersion([
      { path: "/favicon.svg", content: "<svg/>" },
      { path: "/", content: "<html>v1</html>" },
    ]);
    const c = shellVersion([
      { path: "/", content: "<html>v2</html>" },
      { path: "/favicon.svg", content: "<svg/>" },
    ]);
    assert.match(a, /^[0-9a-f]{12}$/);
    assert.equal(a, b);
    assert.notEqual(a, c);
  });
});

describe("service worker behaviour", () => {
  it("caches first-visit document, loaded resources, and later-loaded files for offline use", async () => {
    let online = true;
    const files: Record<string, FakeResponse> = {
      "https://stemblocks.org/": new FakeResponse("<h1>Home</h1>"),
      "https://stemblocks.org/manifest.webmanifest": new FakeResponse("{}"),
      "https://stemblocks.org/favicon.svg": new FakeResponse("<svg/>"),
      "https://stemblocks.org/icon-192.png": new FakeResponse("png"),
      "https://stemblocks.org/404.html": new FakeResponse("<h1>404</h1>"),
      "https://stemblocks.org/blocks/pendulum/": new FakeResponse("<h1>Pendulum</h1>"),
      "https://stemblocks.org/assets/pendulum-1111aaaa.js": new FakeResponse("export const p = 1;"),
      "https://stemblocks.org/blocks/pendulum.json": new FakeResponse('{"id":"pendulum"}'),
    };
    const worker = createWorker({
      version: "aaaaaaaaaaaa",
      base: "/",
      fetchImpl: async (req) => {
        if (!online) throw new TypeError("offline");
        const url = typeof req === "string" ? req : req.url;
        return files[url]?.clone() ?? new FakeResponse("not found", { status: 404 });
      },
    });

    await worker.install();
    await worker.activate();
    assert.equal(worker.skipWaitingCalled, false);
    assert.equal(worker.claimCalled, true);

    await worker.message({
      type: "CACHE_URLS",
      urls: [
        "https://stemblocks.org/blocks/pendulum?level=smp#intro",
        "https://stemblocks.org/assets/pendulum-1111aaaa.js",
      ],
    });

    const jsonOnline = await worker.fetch("https://stemblocks.org/blocks/pendulum.json");
    assert.equal(jsonOnline.response?.status, 200);
    assert.ok(jsonOnline.waits.length > 0);
    await jsonOnline.settle();

    online = false;
    const docOff = await worker.fetch("https://stemblocks.org/blocks/pendulum/", { mode: "navigate" });
    assert.equal(docOff.response?.status, 200);
    assert.equal(await docOff.response?.text(), "<h1>Pendulum</h1>");

    const assetOff = await worker.fetch("https://stemblocks.org/assets/pendulum-1111aaaa.js");
    assert.equal(assetOff.response?.status, 200);
    assert.equal(await assetOff.response?.text(), "export const p = 1;");

    const jsonOff = await worker.fetch("https://stemblocks.org/blocks/pendulum.json");
    assert.equal(jsonOff.response?.status, 200);
    assert.equal(await jsonOff.response?.text(), '{"id":"pendulum"}');
    assert.equal(worker.caches.globalMatchCalled, false);
  });

  it("normalizes slash, query, and hash variants and refreshes documents after a deploy on client-side revisit", async () => {
    let online = true;
    let htmlVersion = "<h1>Spring v1</h1>";
    let status = 200;
    let inflightFetches = 0;
    const sharedCaches = new FakeCacheStorage();

    const makeWorker = (version: string) =>
      createWorker({
        version,
        base: "/",
        caches: sharedCaches,
        fetchImpl: async (req) => {
          if (!online) throw new TypeError("offline");
          const url = typeof req === "string" ? req : req.url;
          if (url === "https://stemblocks.org/blocks/spring/") {
            inflightFetches++;
            return new FakeResponse(htmlVersion, { status });
          }
          return new FakeResponse("ok");
        },
      });

    // Initial deploy v1: visit via client-side navigation (with query & hash, no trailing slash)
    const w1 = makeWorker("111111111111");
    await w1.install();
    await w1.activate();
    await w1.message({
      type: "CACHE_URLS",
      urls: ["https://stemblocks.org/blocks/spring?level=sma#beat-2"],
    });
    assert.deepEqual([...(sharedCaches.stores.get("stemblocks:/:pages")?.entries.keys() ?? [])], [
      "https://stemblocks.org/blocks/spring/",
    ]);

    // Deploy v2: new worker activates, server now serves v2 HTML
    htmlVersion = "<h1>Spring v2</h1>";
    const w2 = makeWorker("222222222222");
    await w2.install();
    await w2.activate();

    // Concurrent client-side messages for the same route coalesce into one network request
    inflightFetches = 0;
    await Promise.all([
      w2.message({ type: "CACHE_URLS", urls: ["https://stemblocks.org/blocks/spring?level=s1"] }),
      w2.message({ type: "CACHE_URLS", urls: ["https://stemblocks.org/blocks/spring/?level=s2#top"] }),
    ]);
    assert.equal(inflightFetches, 1);

    // Server error during a later refresh must keep the stored v2 copy intact
    status = 500;
    htmlVersion = "server error";
    await w2.message({ type: "CACHE_URLS", urls: ["https://stemblocks.org/blocks/spring/"] });

    // Offline reload works for /x, /x/, and /x?query with refreshed v2 HTML
    online = false;
    for (const variant of [
      "https://stemblocks.org/blocks/spring",
      "https://stemblocks.org/blocks/spring/",
      "https://stemblocks.org/blocks/spring?level=sd",
    ]) {
      const res = await w2.fetch(variant, { mode: "navigate" });
      assert.equal(res.response?.status, 200);
      assert.equal(await res.response?.text(), "<h1>Spring v2</h1>");
    }
  });

  it("isolates stills in their own bounded cache so many stills never evict visited pages or assets", async () => {
    let online = true;
    const worker = createWorker({
      version: "333333333333",
      base: "/",
      maxPages: 5,
      maxStills: 3,
      maxAssets: 5,
      fetchImpl: async (req) => {
        if (!online) throw new TypeError("offline");
        const url = typeof req === "string" ? req : req.url;
        return new FakeResponse(`body:${url}`);
      },
    });

    await worker.install();
    await worker.activate();

    const page = await worker.fetch("https://stemblocks.org/blocks/pendulum/", { mode: "navigate" });
    await page.settle();
    const asset = await worker.fetch("https://stemblocks.org/assets/shared-aaaa.js");
    await asset.settle();

    // Load many stills (more than maxStills and more than maxPages)
    for (let i = 0; i < 10; i++) {
      const s = await worker.fetch(`https://stemblocks.org/stills/block-${i}-light.webp`);
      await s.settle();
    }

    assert.equal(worker.caches.stores.get("stemblocks:/:stills")?.entries.size, 3);

    // Offline: the visited page and shared asset are still cached and never evicted by stills
    online = false;
    const pageOff = await worker.fetch("https://stemblocks.org/blocks/pendulum/", { mode: "navigate" });
    assert.equal(pageOff.response?.status, 200);
    assert.equal(await pageOff.response?.text(), "body:https://stemblocks.org/blocks/pendulum/");

    const assetOff = await worker.fetch("https://stemblocks.org/assets/shared-aaaa.js");
    assert.equal(assetOff.response?.status, 200);
    assert.equal(await assetOff.response?.text(), "body:https://stemblocks.org/assets/shared-aaaa.js");

    const recentStill = await worker.fetch("https://stemblocks.org/stills/block-9-light.webp");
    assert.equal(recentStill.response?.status, 200);
  });

  it("evicts least-recently-used assets so shared scripts stay cached after many other assets", async () => {
    let online = true;
    const worker = createWorker({
      version: "444444444444",
      base: "/",
      maxAssets: 3,
      fetchImpl: async (req) => {
        if (!online) throw new TypeError("offline");
        const url = typeof req === "string" ? req : req.url;
        return new FakeResponse(`asset:${url}`);
      },
    });

    await worker.install();
    await worker.activate();

    // First visit loads shared runtime script plus two page-specific scripts
    for (const a of ["/assets/shared-1111.js", "/assets/page1-aaaa.js", "/assets/page1-bbbb.js"]) {
      const r = await worker.fetch(`https://stemblocks.org${a}`);
      await r.settle();
    }

    // Subsequent pages keep using shared-1111.js while loading many new assets
    for (let i = 2; i <= 6; i++) {
      const hit = await worker.fetch("https://stemblocks.org/assets/shared-1111.js");
      await hit.settle();
      const fresh = await worker.fetch(`https://stemblocks.org/assets/page${i}-cccc.js`);
      await fresh.settle();
    }

    const assetKeys = [...(worker.caches.stores.get("stemblocks:/:assets")?.entries.keys() ?? [])];
    assert.equal(assetKeys.length, 3);
    assert.ok(assetKeys.includes("https://stemblocks.org/assets/shared-1111.js"));

    online = false;
    const sharedOff = await worker.fetch("https://stemblocks.org/assets/shared-1111.js");
    assert.equal(sharedOff.response?.status, 200);
    assert.equal(await sharedOff.response?.text(), "asset:https://stemblocks.org/assets/shared-1111.js");
  });

  it("returns 503 offline HTML in English and Indonesian for unvisited pages, never another page with 200", async () => {
    let online = true;
    const worker = createWorker({
      version: "cccccccccccc",
      base: "/stemblocks/",
      fetchImpl: async () => {
        if (!online) throw new TypeError("offline");
        return new FakeResponse("<h1>Home</h1>");
      },
    });

    await worker.install();
    await worker.activate();
    online = false;

    const en = await worker.fetch("https://stemblocks.org/stemblocks/blocks/unvisited/", { mode: "navigate" });
    assert.equal(en.response?.status, 503);
    const enHtml = await en.response?.text();
    assert.ok(enHtml?.includes('lang="en"'));
    assert.ok(enHtml?.includes('href="/stemblocks/"'));
    assert.ok(!enHtml?.includes("<h1>Home</h1>"));

    const id = await worker.fetch("https://stemblocks.org/stemblocks/id/blocks/unvisited/", { mode: "navigate" });
    assert.equal(id.response?.status, 503);
    const idHtml = await id.response?.text();
    assert.ok(idHtml?.includes('lang="id"'));
    assert.ok(idHtml?.includes('href="/stemblocks/id/"'));
  });

  it("serves stills network-first so updated stills replace cached ones, while hashed assets are cache-first", async () => {
    let online = true;
    let stillBody = "still-v1";
    let assetFetches = 0;
    const worker = createWorker({
      version: "dddddddddddd",
      base: "/",
      fetchImpl: async (req) => {
        if (!online) throw new TypeError("offline");
        const url = typeof req === "string" ? req : req.url;
        if (url.includes("/stills/")) return new FakeResponse(stillBody);
        if (url.includes("/assets/")) {
          assetFetches++;
          return new FakeResponse(`asset-${assetFetches}`);
        }
        return new FakeResponse("ok");
      },
    });

    await worker.install();
    await worker.activate();

    const s1 = await worker.fetch("https://stemblocks.org/stills/pendulum-light.webp");
    await s1.settle();
    assert.equal(await s1.response?.text(), "still-v1");

    stillBody = "still-v2";
    const s2 = await worker.fetch("https://stemblocks.org/stills/pendulum-light.webp");
    await s2.settle();
    assert.equal(await s2.response?.text(), "still-v2");

    const a1 = await worker.fetch("https://stemblocks.org/assets/chunk-1234abcd.js");
    await a1.settle();
    const a2 = await worker.fetch("https://stemblocks.org/assets/chunk-1234abcd.js");
    await a2.settle();
    assert.equal(assetFetches, 1);
    assert.equal(await a2.response?.text(), "asset-1");

    online = false;
    const sOff = await worker.fetch("https://stemblocks.org/stills/pendulum-light.webp");
    assert.equal(await sOff.response?.text(), "still-v2");
  });

  it("updates without skipWaiting, cleans old shell & legacy caches, preserves assets/stills/pages and foreign caches", async () => {
    const sharedCaches = new FakeCacheStorage();
    await (await sharedCaches.open("stemblocks:/:shell-old000000000")).put("https://stemblocks.org/", new FakeResponse("old"));
    await (await sharedCaches.open("stemblocks-0123456789ab")).put("https://stemblocks.org/", new FakeResponse("legacy"));
    await (await sharedCaches.open("stemblocks:/:assets")).put("https://stemblocks.org/assets/a-1111.js", new FakeResponse("a"));
    await (await sharedCaches.open("stemblocks:/:stills")).put("https://stemblocks.org/stills/p-light.webp", new FakeResponse("s"));
    await (await sharedCaches.open("stemblocks:/:pages")).put("https://stemblocks.org/blocks/p/", new FakeResponse("p"));
    await (await sharedCaches.open("stemblocks:/other/:shell-999999999999")).put("https://stemblocks.org/other/", new FakeResponse("other"));
    await (await sharedCaches.open("unrelated-app-v1")).put("https://stemblocks.org/blocks/p/", new FakeResponse("foreign"));

    const worker = createWorker({
      version: "new111111111",
      base: "/",
      caches: sharedCaches,
      fetchImpl: async () => new FakeResponse("new"),
    });

    await worker.install();
    assert.equal(worker.skipWaitingCalled, false);
    assert.ok(sharedCaches.stores.has("stemblocks:/:shell-old000000000"));

    await worker.activate();
    const names = new Set(sharedCaches.stores.keys());
    assert.ok(names.has("stemblocks:/:shell-new111111111"));
    assert.ok(!names.has("stemblocks:/:shell-old000000000"));
    assert.ok(!names.has("stemblocks-0123456789ab"));
    assert.ok(names.has("stemblocks:/:assets"));
    assert.ok(names.has("stemblocks:/:stills"));
    assert.ok(names.has("stemblocks:/:pages"));
    assert.ok(names.has("stemblocks:/other/:shell-999999999999"));
    assert.ok(names.has("unrelated-app-v1"));
  });

  it("precaches each shell file independently when one file is missing", async () => {
    const worker = createWorker({
      version: "eeeeeeeeeeee",
      base: "/",
      fetchImpl: async (req) => {
        const url = typeof req === "string" ? req : req.url;
        if (url.endsWith("404.html")) return new FakeResponse("missing", { status: 404 });
        return new FakeResponse(`ok:${url}`);
      },
    });

    await worker.install();
    const shell = worker.caches.stores.get("stemblocks:/:shell-eeeeeeeeeeee");
    assert.ok(shell?.entries.has("https://stemblocks.org/"));
    assert.ok(shell?.entries.has("https://stemblocks.org/manifest.webmanifest"));
    assert.ok(shell?.entries.has("https://stemblocks.org/favicon.svg"));
    assert.ok(shell?.entries.has("https://stemblocks.org/icon-192.png"));
    assert.ok(!shell?.entries.has("https://stemblocks.org/404.html"));
  });

  it("never rejects when Cache Storage fails and ignores non-GET, cross-origin, and sw.js", async () => {
    let online = true;
    const broken = new FakeCacheStorage();
    broken.failOpen = true;
    const worker = createWorker({
      version: "1234567890ab",
      base: "/",
      caches: broken,
      fetchImpl: async () => {
        if (!online) throw new TypeError("offline");
        return new FakeResponse("network-ok");
      },
    });

    await worker.install();
    await worker.activate();

    assert.equal((await worker.fetch("https://stemblocks.org/sw.js")).response, undefined);
    assert.equal((await worker.fetch("https://stemblocks.org/blocks/a/", { method: "POST" })).response, undefined);
    assert.equal((await worker.fetch("https://example.com/script.js")).response, undefined);

    const assetOn = await worker.fetch("https://stemblocks.org/assets/a-1111.js");
    assert.equal(assetOn.response?.status, 200);
    await assetOn.settle();

    const pageOn = await worker.fetch("https://stemblocks.org/blocks/a/", { mode: "navigate" });
    assert.equal(pageOn.response?.status, 200);
    await pageOn.settle();

    online = false;
    const assetOff = await worker.fetch("https://stemblocks.org/assets/a-1111.js");
    assert.equal(assetOff.response?.type, "error");

    const pageOff = await worker.fetch("https://stemblocks.org/blocks/a/", { mode: "navigate" });
    assert.equal(pageOff.response?.status, 503);
    assert.equal(broken.globalMatchCalled, false);
  });
});

describe("writePwa", () => {
  it("writes manifest, service worker, and correctly sized PNG icons, and updates shell version on content-only change", async () => {
    const dir = mkdtempSync(join(tmpdir(), "stemblocks-pwa-"));
    try {
      writeFileSync(join(dir, "index.html"), "<html>v1</html>");
      writeFileSync(join(dir, "favicon.svg"), "<svg/>");
      writeFileSync(join(dir, "404.html"), "<html>404</html>");
      mkdirSync(join(dir, "assets"), { recursive: true });
      writeFileSync(join(dir, "assets", "entry-abcd1234.js"), "");

      const distUrl = pathToFileURL(`${dir}/`);
      const rootUrl = new URL("../", import.meta.url);
      await writePwa(distUrl, "/", rootUrl);

      for (const name of ["manifest.webmanifest", "sw.js", "icon-192.png", "icon-512.png", "icon-512-maskable.png"]) {
        assert.ok(existsSync(join(dir, name)), `expected ${name} to exist`);
      }

      const manifest = JSON.parse(readFileSync(join(dir, "manifest.webmanifest"), "utf8"));
      assert.equal(manifest.start_url, "/");

      const sw1 = readFileSync(join(dir, "sw.js"), "utf8");
      assert.doesNotThrow(() => new vm.Script(sw1));

      writeFileSync(join(dir, "index.html"), "<html>v2</html>");
      await writePwa(distUrl, "/", rootUrl);
      const sw2 = readFileSync(join(dir, "sw.js"), "utf8");
      assert.notEqual(sw1, sw2);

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
