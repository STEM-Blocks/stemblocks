/**
 * One picture of each block and each element, in both themes, drawn by the library itself. A page shows
 * it until the live model takes its place. Files that are still right are kept.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import sharp from "sharp";
import { dark, light, Stem, type StemDoc } from "../../../packages/core/src/index.ts";
import { sceneView } from "../../../packages/core/src/preview.ts";
import { startOf, STILL } from "../src/stills.ts";
import { demoOf } from "../src/elements/demos.ts";
import { heroDoc } from "../src/home/engine.ts";
import { FRONT } from "../src/front/docs.ts";
import { liveDocs } from "../build/live.ts";
import { atLevel, levelsIn, type LevelFile } from "../../../packages/core/src/levels.ts";
import { stillAt } from "../src/levels.ts";
import { translate } from "../../../packages/core/src/translate.ts";
import { blockWords, siteWords } from "../build/content.ts";
import { langs, type Lang } from "../src/i18n/langs.ts";
import { REPO, ROOT } from "../build/site.ts";

const out = new URL("public/stills/", ROOT);
const og = new URL("public/og/", ROOT);
for (const d of [out, og]) mkdirSync(d, { recursive: true });
const GROUND = { light: "#f6f6f6", dark: "#1b1b1c" };
const engine = createHash("sha1");
for (const d of ["packages/core/src/", "apps/site/scripts/"]) for (const f of readdirSync(new URL(d, REPO))) engine.update(readFileSync(new URL(d + f, REPO)));
const base = engine.digest("hex");
const list = new URL("list.json", out);
const old: Record<string, string> = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) : {};
const now: Record<string, string> = {};

type Shot = { name: string; doc: StemDoc; t?: number; /** The moment as a share of the run */ at?: number; explode?: number; width: number; plain?: boolean; locale?: string };
const read = (f: string): StemDoc => JSON.parse(readFileSync(new URL(`blocks/json/${f}`, REPO), "utf8"));
const blocks = readdirSync(new URL("blocks/json/", REPO)).filter((f) => f.endsWith(".json")).map(read);
/** A model that only the front pages show */
const model = (id: string, lang: Lang): StemDoc => {
  const at = (f: string) => JSON.parse(readFileSync(new URL(`src/front/models/${f}.json`, ROOT), "utf8"));
  return lang === "en" ? at(id) : translate(at(id), at(`${id}.${lang}`));
};
/** Each block as its other levels see it */
const levelled = blocks.flatMap((doc) => {
  const u = new URL(`blocks/levels/${doc.id}.json`, REPO);
  if (!existsSync(u)) return [];
  const f = JSON.parse(readFileSync(u, "utf8")) as LevelFile;
  return levelsIn(f).filter((l) => l !== f.own).map((l) => ({ name: stillAt({ id: doc.id, own: f.own }, l), doc: atLevel(doc, f, l) }));
});
const { NODES } = await import("../../../packages/core/src/spec.ts");
const shots: Shot[] = [
  ...langs.flatMap((lang): Shot[] => {
    // The names in a scene are words, so each language has pictures of its own. ui/still.tsx asks for them
    const [mark, locale] = lang === "en" ? ["", undefined] : [`${lang}-`, lang];
    const own = lang === "en" ? blocks : blocks.map((doc) => translate(doc, blockWords(doc.id, lang)));
    const words = lang === "en" ? undefined : siteWords(lang);
    return [
      ...own.map((doc) => ({ name: mark + doc.id, doc, t: STILL[doc.id], width: 960, ...(locale && { locale }) })),
      ...own.filter((doc) => STILL[doc.id]).map((doc) => ({ name: mark + startOf(doc.id), doc, width: 960, ...(locale && { locale }) })),
      ...levelled.map(({ name, doc }) => ({ name: mark + name, doc: lang === "en" ? doc : translate(doc, blockWords(doc.id, lang)), t: STILL[doc.id], width: 960, ...(locale && { locale }) })),
      ...Object.keys(NODES).flatMap((type) => {
        const doc = demoOf(type, words);
        return doc ? [{ name: `${mark}el-${type}`, doc, at: 0.3, width: 640, ...(locale && { locale }) }] : [];
      }),
      ...Object.entries(FRONT).map(([name, f]) => {
        const doc = f.make(own.find((b) => b.id === f.of) ?? model(f.of, lang));
        return { name: mark + name, doc: words ? translate(doc, words) : doc, width: 960, ...(locale && { locale }) };
      }),
    ];
  }),
  ...liveDocs().map((d) => ({ ...d, width: 960 })),
  { name: "hero", doc: heroDoc(blocks.find((b) => b.id === "slider-crank")!), explode: 1, width: 1400, plain: true },
];
const picture = (s: Shot, theme: "light" | "dark", width: number) => {
  const stem = new Stem(s.doc, { calm: true, locale: s.locale });
  if (s.explode) stem.explode(s.explode, 0);
  if (s.t || s.at) stem.seek(s.t ?? s.at! * stem.duration);
  stem.theme = theme === "dark" ? dark : light;
  const { picture: p } = sceneView(stem, { width, background: GROUND[theme], plain: s.plain });
  return sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.byteLength), { raw: { width: p.width, height: p.height, channels: 4 } });
};
const make = async (s: Shot) => {
  for (const theme of ["light", "dark"] as const) await picture(s, theme, s.width).webp({ quality: 82 }).toFile(fileURLToPath(new URL(`${s.name}-${theme}.webp`, out)));
  // Previews on other sites: the model with room around it
  if (s.locale || s.name.startsWith("start-") || s.name.startsWith("at-") || s.name.startsWith("el-") || s.name.startsWith("doc-") || s.name.startsWith("front-")) return;
  const img = await picture({ ...s, explode: 0 }, "light", 1000).resize({ width: 1080, height: 570, fit: "inside" }).toBuffer({ resolveWithObject: true });
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: GROUND.light } }).composite([{ input: img.data, raw: { width: img.info.width, height: img.info.height, channels: img.info.channels }, gravity: "centre" }]).png({ palette: true, quality: 90 }).toFile(fileURLToPath(new URL(`${s.name === "hero" ? "home" : s.name}.png`, og)));
};
if (isMainThread) {
  // While the site is developed a picture only changes with its document, not with each edit of the library
  const quick = process.argv.includes("--quick");
  const files = (n: string) => [`${n}-light.webp`, `${n}-dark.webp`].map((f) => new URL(f, out));
  const todo = shots.flatMap((s, i) => {
    const doc = createHash("sha1").update(JSON.stringify(s)).digest("hex");
    now[s.name] = `${doc} ${base}`;
    const [was, by] = (old[s.name] ?? "").split(" ");
    const kept = was === doc && (quick || by === base) && files(s.name).every((f) => existsSync(f));
    if (kept) now[s.name] = old[s.name];
    return kept ? [] : [i];
  });
  const count = Math.min(todo.length, 3, availableParallelism());
  await Promise.all(Array.from({ length: count }, (_, w) => new Promise<void>((done) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: todo.filter((_, k) => k % count === w) });
    worker.on("message", ({ name, error }) => {
      delete now[name];
      console.error(`No picture of ${name}: ${error}`);
      process.exitCode = quick ? 0 : 1;
    });
    worker.on("error", (e) => { console.error(e); process.exitCode = 1; });
    worker.on("exit", () => done());
  })));
  for (const f of readdirSync(out)) if (f.endsWith(".webp") && !(f.replace(/-(light|dark)\.webp$/, "") in now)) unlinkSync(new URL(f, out));
  writeFileSync(list, JSON.stringify(now));
  const size = readdirSync(out).reduce((n, f) => n + statSync(new URL(f, out)).size, 0);
  console.log(`Stills: ${todo.length} drawn, ${shots.length} in all, ${(size / 1024 / 1024).toFixed(1)} MB`);
} else {
  for (const i of workerData as number[]) {
    try {
      await make(shots[i]);
    } catch (e) {
      parentPort!.postMessage({ name: shots[i].name, error: (e as Error).message });
    }
  }
}
