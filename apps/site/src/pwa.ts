/** Registers the service worker and warms the offline cache after first paint. */

const sent = new Set<string>();
let started = false;

const idle = (fn: () => void) => {
  if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout: 2000 });
  else setTimeout(fn, 150);
};

const keyOf = (raw: string): string => {
  try {
    const u = new URL(raw, location.origin);
    u.hash = "";
    if (!/\/[^/]+\.[^/]+$/.test(u.pathname)) {
      u.search = "";
      if (!u.pathname.endsWith("/")) u.pathname += "/";
    }
    return u.href;
  } catch {
    return raw;
  }
};

const post = async (urls: string[]) => {
  const pending: string[] = [];
  const keys: string[] = [];
  for (const u of urls) {
    const k = keyOf(u);
    if (sent.has(k)) continue;
    keys.push(k);
    pending.push(k);
  }
  if (!pending.length) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const target = navigator.serviceWorker.controller ?? reg.active;
    if (!target) return;
    for (const k of keys) sent.add(k);
    target.postMessage({ type: "CACHE_URLS", urls: pending });
  } catch {
    // Ignore when service worker or storage is unavailable
  }
};

const loadedResources = (base: string): string[] => {
  const origin = location.origin;
  const urls = [location.href];
  if (typeof performance === "undefined" || !performance.getEntriesByType) return urls;
  for (const entry of performance.getEntriesByType("resource")) {
    try {
      const u = new URL(entry.name, origin);
      if (u.origin !== origin) continue;
      if (u.protocol !== "http:" && u.protocol !== "https:") continue;
      if (!u.pathname.startsWith(base) || u.pathname === `${base}sw.js`) continue;
      urls.push(u.href);
    } catch {
      // Ignore malformed entry names
    }
  }
  return urls;
};

export function bootPwa(base: string): void {
  if (started) return;
  started = true;
  const alreadyControlled = Boolean(navigator.serviceWorker.controller);
  if (alreadyControlled) sent.add(keyOf(location.href));
  void navigator.serviceWorker
    .register(`${base}sw.js`, { scope: base })
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      if (!alreadyControlled) idle(() => void post(loadedResources(base)));
    })
    .catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => idle(() => void post(loadedResources(base))), { once: true });
}

export function cachePage(): void {
  const href = location.href;
  idle(() => void post([href]));
}
