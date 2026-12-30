/** Everything the site knows about its pages, read from the repository while it is built. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { COMMON, DOC, MAPS, MATERIALS, NODES, TONES, type Field, type Fields } from "../../../packages/core/src/spec.ts";
import { Stem } from "../../../packages/core/src/stem.ts";
import { atLevel, levelsIn, type Level, type LevelFile } from "../../../packages/core/src/levels.ts";
import { wholeSkill } from "../../../packages/studio/src/ai/guides.ts";
import { translate } from "../../../packages/core/src/translate.ts";
import { GROUPS } from "../src/elements/groups.ts";
import { validateCredits, type CreditsMap } from "../src/credits.ts";
import { inLang, langs, type Lang } from "../src/i18n/langs.ts";
import { SUBJECTS } from "../src/subjects.ts";
import { BASE, ORIGIN, REPO, ROOT } from "./site.ts";

export type Heading = { id: string; text: string; level: number };
export type DocMeta = { path: string; file: string; title: string; description: string; order: number; group: string; toc: Heading[]; /** There is a page in this language, and not only the English one */ own?: boolean };
export type FieldRow = { name: string; type: string; doc: string; req: boolean; values?: string[]; fields?: FieldRow[] };
export type ElementMeta = { type: string; doc: string; group: string; fields: FieldRow[] };
export type BlockMeta = { id: string; /** What people call the topic and search for. The title says what is explained */ name: string; title: string; about: string; topics: string[]; aspect: number; nodes: string[]; /** The school levels it is made for, youngest first, and the one that its document is written for */ levels: Level[]; own: Level };
/** What the levels of the blocks call them, besides their own level */
export type LevelTitles = Record<string, Partial<Record<Level, { title: string; about: string }>>>;
export type Entry = { kind: "Page" | "Docs" | "Section" | "Block" | "Element"; title: string; note: string; url: string; words: string };

const read = (u: URL) => readFileSync(u, "utf8");
const DOCS = new URL("content/docs/", ROOT);
const BLOCKS = new URL("blocks/json/", REPO);
const CREDITS = new URL("blocks/credits.json", REPO);
export const credits = (): CreditsMap => {
  if (!existsSync(CREDITS)) return {};
  const parsed: unknown = JSON.parse(read(CREDITS));
  const validIds = existsSync(BLOCKS) ? readdirSync(BLOCKS).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)) : [];
  const errors = validateCredits(parsed, validIds);
  if (errors.length) throw new Error(errors.join("\n"));
  return parsed as CreditsMap;
};
const levelFile = (id: string): LevelFile | undefined => { const u = new URL(`blocks/levels/${id}.json`, REPO); return existsSync(u) ? JSON.parse(read(u)) : undefined; };
/** The pages of the docs in this language. They have the names of the English ones. */
const docsIn = (lang: Lang) => (lang === "en" ? DOCS : new URL(`content/${lang}/docs/`, ROOT));
const list = (u: URL): Record<string, string> => (existsSync(u) ? JSON.parse(read(u)) : {});
export const blockWords = (id: string, lang: Lang) => (lang === "en" ? {} : list(new URL(`blocks/${lang}/${id}.${lang}.json`, REPO)));
/** The words of the site itself. `elements` has those of the elements and their fields. */
export const siteWords = (lang: Lang) => (lang === "en" ? {} : { ...list(new URL(`src/i18n/${lang}-elements.json`, ROOT)), ...list(new URL(`src/i18n/${lang}.json`, ROOT)) });

/** The name of the topic of each block, in each language. It stands in the title of the page and above the model. */
export const names = (): Record<string, Partial<Record<Lang, string>>> => JSON.parse(read(new URL("src/i18n/names.json", ROOT)));

export const slug = (s: string) => s.toLowerCase().replace(/`/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
const bare = (s: string) => s.replace(/`([^`]*)`/g, "$1").replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim();
/** Headings with an address of their own each, also when two have the same words. */
export function headings(src: string): Heading[] {
  const seen = new Map<string, number>();
  const body = src.replace(/^---[\s\S]*?\n---/, "").replace(/^(`{3,})[\s\S]*?^\1\s*$/gm, "");
  return [...body.matchAll(/^(#{2,3})\s+(.+?)\s*$/gm)].map((m) => {
    const id = slug(bare(m[2])) || "section";
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return { id: n ? `${id}-${n}` : id, text: bare(m[2]), level: m[1].length };
  });
}
const front = (src: string): Record<string, string> => Object.fromEntries([...(/^---\n([\s\S]*?)\n---/.exec(src)?.[1] ?? "").matchAll(/^(\w+):\s*(.*?)\s*$/gm)].map((m) => [m[1], m[2].replace(/^(["'])(.*)\1$/, "$2")]));

/** Groups of the docs in the order of their first page. */
export function docs(lang: Lang = "en"): DocMeta[] {
  if (!existsSync(DOCS)) return [];
  if (lang !== "en") {
    // The order and the addresses of the headings are the English ones, so a link leads to the same place in each language
    const words = siteWords(lang);
    return docs().map((d) => {
      const file = new URL(d.file, docsIn(lang));
      const group = words[d.group] ?? d.group;
      if (!existsSync(file)) return { ...d, group };
      const m = front(read(file));
      return { ...d, group, title: m.title ?? d.title, description: m.description ?? d.description, toc: headings(read(file)).map((h, i) => ({ ...h, id: d.toc[i]?.id ?? h.id })), own: true };
    });
  }
  const all = readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith(".mdx")).map((file): DocMeta => {
    const src = read(new URL(file, DOCS));
    const m = front(src);
    const path = file.replace(/\.mdx$/, "").replace(/(^|\/)index$/, "");
    return { path, file, title: m.title ?? path, description: m.description ?? "", order: Number(m.order ?? 999), group: m.group ?? "More", toc: headings(src) };
  });
  const first = new Map<string, number>();
  for (const d of all) first.set(d.group, Math.min(first.get(d.group) ?? Infinity, d.order));
  return all.sort((a, b) => first.get(a.group)! - first.get(b.group)! || a.group.localeCompare(b.group) || a.order - b.order || a.title.localeCompare(b.title));
}

export function blocks(lang: Lang = "en"): BlockMeta[] {
  const called = names();
  return readdirSync(BLOCKS).filter((f) => f.endsWith(".json")).map((f) => {
    const en = JSON.parse(read(new URL(f, BLOCKS)));
    const d = lang === "en" ? en : (translate(en, blockWords(en.id, lang)) as typeof en);
    return { id: d.id, name: called[d.id]?.[lang] ?? called[d.id]?.en ?? d.title, title: d.title, about: aboutOf(d, lang), topics: d.topics ?? [], aspect: d.view?.aspect ?? 1.6, nodes: [...new Set(Object.values(d.nodes as Record<string, { type: string }>).map((n) => n.type))].sort(), levels: levelsOf(d.id).levels, own: levelsOf(d.id).own };
  });
}
const aboutOf = (d: { about: string }, lang: Lang): string => (d.about.includes("{") ? new Stem(d as never, { calm: true, locale: lang }).about : d.about);
/** Until a block has a file of levels, it counts as a block for a first year at university */
const levelsOf = (id: string): { levels: Level[]; own: Level } => { const f = levelFile(id); return f ? { levels: levelsIn(f), own: f.own } : { levels: ["s1"], own: "s1" }; };
export const levelTitles = (lang: Lang = "en"): LevelTitles => Object.fromEntries(blocks().flatMap(({ id, own, levels }) => {
  const f = levelFile(id);
  if (!f || levels.length < 2) return [];
  const en = JSON.parse(read(new URL(`${id}.json`, BLOCKS)));
  return [[id, Object.fromEntries(levels.filter((l) => l !== own).map((l) => {
    const d = translate(atLevel(en, f, l), blockWords(id, lang)) as unknown as { title: string; about: string };
    return [l, { title: d.title, about: aboutOf(d, lang) }];
  }))]];
}));

const NAMES: Record<Field["t"], string> = { expr: "number or formula", vec: "[x, y, z]", point: "[x, y]", span: "[from, to]", text: "text", string: "name", number: "number", bool: "true or false", enum: "one of", list: "list", map: "names and values", object: "object", any: "any" };
const typeOf = (x: Field): string => {
  const own = x.t === "list" && x.of ? `list of ${x.of.t === "expr" ? "numbers or formulas" : x.of.t === "enum" ? "words" : NAMES[x.of.t]}` : x.t === "map" && x.of ? `names, each with ${NAMES[x.of.t]}` : NAMES[x.t];
  return x.or ? `${own}, or ${typeOf(x.or)}` : own;
};
const NAMED: [readonly string[], string][] = [[MATERIALS, "material"], [TONES, "tone"], [MAPS, "colour map"]];
const inner = (x: Field): Fields | undefined => x.fields ?? (x.of && inner(x.of));
export const rows = (x: Fields): FieldRow[] => Object.entries(x).map(([name, v]) => {
  const values = v.values ?? v.of?.values;
  const named = NAMED.find(([l]) => l === values)?.[1];
  const sub = inner(v);
  return { name, type: named && v.t === "enum" ? `a ${named}` : typeOf(v), doc: v.doc ?? "", req: !!v.req, ...(values && { values: [...values] }), ...(sub && { fields: rows(sub) }) };
});
/** One entry for each type in the format, so a new type gets its page by itself. */
export function elements(): ElementMeta[] {
  const place = (t: string) => GROUPS.find((g) => g.types.includes(t))?.name ?? "More";
  const order = [...GROUPS.flatMap((g) => g.types), ...Object.keys(NODES)];
  return Object.entries(NODES).map(([type, n]) => ({ type, doc: n.doc, group: place(type), fields: rows(n.fields) })).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}
export const common = () => rows(COMMON);
export const sections = () => rows(DOC).filter((r) => r.name !== "$schema");

/** CHANGELOG.md in its months, with the notes of each kind below it. scripts/changelog.ts writes it. */
export type Month = { /** "december-2026" */ id: string; /** "2026-12" */ month: string; kinds: { kind: string; text: string }[] };
export const changelog = (): Month[] => read(new URL("CHANGELOG.md", REPO)).split(/^## /m).slice(1).map((part) => {
  const [name, ...kinds] = part.split(/\n+### /);
  return { id: slug(name), month: new Date(`1 ${name.trim()} UTC`).toISOString().slice(0, 7), kinds: kinds.map((k) => ({ kind: k.slice(0, k.indexOf("\n")), text: k.slice(k.indexOf("\n")).trim() })) };
});
/** The skill with its guides behind it, as one text to copy. A folder in a project keeps them apart. */
export const skill = () => {
  const guides = new URL("skills/stemblocks/guides/", REPO);
  return wholeSkill(read(new URL("skills/stemblocks/SKILL.md", REPO)), Object.fromEntries(readdirSync(guides).map((f) => [f, read(new URL(f, guides))])));
};

export const PAGES: [string, string, string][] = [
  ["/students", "For students", "Understand a formula, check an answer, collect data"], ["/teachers", "For teachers", "Questions, lessons and models for the lecture hall"], ["/developers", "For developers", "Models in your own app"], ["/docs", "Docs", "Install, write and publish a block"], ["/blocks", "Models", "Models that are ready to use"], ["/elements", "Elements", "Every part a scene can hold"],
  ["/studio", "Studio", "Edit a block in the browser"], ["/download", "Get the app", "For Windows, macOS, Linux and Android"], ["/skills", "Agent skill", "Teach a coding agent to write blocks"], ["/changelog", "Changelog", "What changed, month by month"], ["/contributors", "Contributors", "People who review, adapt, translate and build models"],
];
export function search(lang: Lang = "en"): Entry[] {
  const words = siteWords(lang);
  const say = (s: string) => words[s] ?? s;
  const at = (p: string) => `/docs${p ? `/${p}` : ""}`;
  return [
    ...PAGES.map(([url, title, note]): Entry => ({ kind: "Page", title: say(title), note: say(note), url, words: "" })),
    ...docs(lang).flatMap((d): Entry[] => [
      { kind: "Docs", title: d.title, note: d.description, url: at(d.path), words: d.group },
      ...d.toc.map((h): Entry => ({ kind: "Section", title: h.text, note: d.title, url: `${at(d.path)}#${h.id}`, words: "" })),
    ]),
    ...SUBJECTS.map((s): Entry => ({ kind: "Page", title: say(s.title), note: say(s.field), url: `/subjects/${s.slug}`, words: "" })),
    ...blocks(lang).map((b): Entry => ({ kind: "Block", title: b.title, note: b.topics.join(", "), url: `/blocks/${b.id}`, words: `${b.id} ${b.name} ${b.about} ${b.topics.join(" ")}` })),
    ...elements().map((e): Entry => ({ kind: "Element", title: e.type, note: say(e.doc), url: `/elements/${e.type}`, words: `${say(e.group)} ${e.fields.map((f) => f.name).join(" ")}` })),
  ];
}
/** How much there is, for the pages that say so. */
const counts = () => {
  const all = readdirSync(BLOCKS).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(read(new URL(f, BLOCKS))) as { checks?: unknown[]; story?: { ask?: unknown }[] });
  return { laws: all.reduce((n, d) => n + (d.checks?.length ?? 0), 0), questions: all.reduce((n, d) => n + (d.story?.filter((b) => b.ask).length ?? 0), 0) };
};
/** Each address of the site. All of them become files. */
export const paths = (): string[] => langs.flatMap((l) => own().filter((p) => l === "en" || p !== "/404").map((p) => inLang(p, l)));
const own = (): string[] => [
  "/", "/students", "/teachers", "/developers", "/blocks", "/embed", "/elements", "/studio", "/download", "/changelog", "/skills", "/contributors", "/404",
  ...docs().map((d) => `/docs${d.path ? `/${d.path}` : ""}`),
  ...blocks().map((b) => `/blocks/${b.id}`),
  ...elements().map((e) => `/elements/${e.type}`),
  ...SUBJECTS.map((s) => `/subjects/${s.slug}`),
];

const MODULES: Record<string, () => unknown> = {
  "virtual:blocks": blocks, "virtual:credits": credits, "virtual:levels": levelTitles, "virtual:docs": docs, "virtual:elements": elements, "virtual:search": search, "virtual:changelog": changelog, "virtual:skill": skill,
  ...Object.fromEntries(langs.filter((l) => l !== "en").flatMap((l) => [
    [`virtual:docs.${l}`, () => docs(l)],
    [`virtual:search.${l}`, () => search(l)],
    [`virtual:levels.${l}`, () => levelTitles(l)],
    [`virtual:titles.${l}`, () => Object.fromEntries(blocks(l).map((b) => [b.id, { name: b.name, title: b.title, about: b.about }]))],
  ])),
  "virtual:fields": () => ({ common: common(), sections: sections() }),
  "virtual:site": () => ({ base: BASE, origin: ORIGIN }),
  "virtual:counts": counts,
};
/** Gives this data to the pages, and again when a file behind it changes. */
export const content = (): Plugin => ({
  name: "stemblocks-content",
  resolveId: (id) => (id in MODULES ? `\0${id}` : null),
  load(id) {
    const make = id[0] === "\0" ? MODULES[id.slice(1)] : undefined;
    return make ? `export default ${JSON.stringify(make())}` : null;
  },
  configureServer(server) {
    const watched = [DOCS, BLOCKS, CREDITS, new URL("blocks/levels/", REPO), ...langs.filter((l) => l !== "en").flatMap((l) => [docsIn(l), new URL(`blocks/${l}/`, REPO), new URL(`src/i18n/${l}`, ROOT)]), new URL("src/i18n/names.json", ROOT), new URL("CHANGELOG.md", REPO), new URL("skills/", REPO)].map((u) => fileURLToPath(u));
    server.watcher.add(watched.filter((f) => existsSync(f) && (statSync(f), true)));
    const again = (file: string) => {
      if (!watched.some((w) => file.startsWith(w))) return;
      for (const env of Object.values(server.environments)) for (const k in MODULES) {
        const m = env.moduleGraph.getModuleById(`\0${k}`);
        if (m) env.moduleGraph.invalidateModule(m);
      }
      server.ws.send({ type: "full-reload" });
    };
    for (const e of ["add", "change", "unlink"] as const) server.watcher.on(e, again);
  },
});
/** The same addresses for headings as in the table of contents. */
type Hast = { type: string; tagName?: string; value?: string; name?: string; properties?: Record<string, unknown>; children?: Hast[] };
export const rehypeIds = () => (tree: Hast, file: { path?: string }) => {
  // A page in another language keeps the addresses of the English headings
  const other = /content\/[a-z]{2}\/docs\/(.+\.mdx)/.exec(file.path?.replaceAll("\\", "/") ?? "")?.[1];
  const given = other && existsSync(new URL(other, DOCS)) ? headings(read(new URL(other, DOCS))).map((h) => h.id) : [];
  let at = 0;
  const seen = new Map<string, number>();
  const text = (n: Hast): string => n.value ?? n.children?.map(text).join("") ?? "";
  const walk = (n: Hast) => {
    if (/^h[23]$/.test(n.tagName ?? "")) {
      const english = given[at++];
      if (english) return void (n.properties = { ...n.properties, id: english });
      const id = slug(text(n)) || "section";
      const k = seen.get(id) ?? 0;
      seen.set(id, k + 1);
      n.properties = { ...n.properties, id: k ? `${id}-${k}` : id };
    } else n.children?.forEach(walk);
  };
  walk(tree);
};
