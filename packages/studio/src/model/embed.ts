const DOC_KEY = "doc";

export type EmbedTheme = "light" | "dark";

export type EmbedOptions = {
  block?: string;
  level?: string;
  lang?: string;
  theme?: EmbedTheme;
  packed?: string;
  base?: string;
};

/** Leaf routes matched first so a base path containing a route name (e.g. /docs/studio/ or /blocks/studio/) is preserved. */
const LEAF_TAIL = /\/(?:(id)\/)?(?:studio|embed|students|teachers|developers|download|changelog|skills|404)\/?$/;
const ITEM_TAIL = /\/(?:(id)\/)?(?:(?:blocks|elements)(?:\/[^/]+)?|subjects\/[^/]+)\/?$/;
const LANG_TAIL = /\/(id)\/?$/;

const normalizeBase = (raw: string): string => {
  const trimmed = raw.split("/").filter(Boolean).join("/");
  return trimmed ? `/${trimmed}/` : "/";
};

/** Base path of the site from any page address on it, always starting and ending with "/". */
function siteBase(pathname: string): { base: string; detectedLang?: string } {
  const m = LEAF_TAIL.exec(pathname) ?? ITEM_TAIL.exec(pathname) ?? LANG_TAIL.exec(pathname);
  const raw = m ? pathname.slice(0, m.index) : pathname;
  return {
    base: normalizeBase(raw),
    detectedLang: m?.[1],
  };
}

/** Canonical `/embed/` (or `/id/embed/`) address for a library block or a packed Studio document. */
export function embedUrl(originPage: string, options: EmbedOptions): string {
  const url = new URL(originPage);
  const detected = siteBase(url.pathname);
  const base = options.base !== undefined ? normalizeBase(options.base) : detected.base;
  const lang = options.lang ?? detected.detectedLang ?? "en";
  const prefix = lang && lang !== "en" && /^[a-z]{2}$/.test(lang) ? `${lang}/` : "";
  url.pathname = `${base}${prefix}embed/`;
  url.search = "";
  url.hash = "";

  const block = options.block?.trim();
  const level = options.level?.trim();
  if (block) url.searchParams.set("block", block);
  if (level) url.searchParams.set("level", level);
  if (options.theme === "light" || options.theme === "dark") url.searchParams.set("theme", options.theme);
  if (options.packed) url.hash = `${DOC_KEY}=${options.packed}`;

  return url.href;
}

const escapeAttr = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Responsive iframe HTML snippet with escaped attributes. */
export function embedSnippet(url: string, title: string, height = 560): string {
  const h = Number.isFinite(height) && height > 0 ? Math.round(height) : 560;
  return `<iframe src="${escapeAttr(url)}" title="${escapeAttr(title)}" width="100%" height="${h}" style="border:0;border-radius:6px" loading="lazy" allowfullscreen></iframe>`;
}
