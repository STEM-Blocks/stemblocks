/** The finished blocks inside an app. The desktop app and the mobile app both use this. */
import { createReadStream, existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { FIRST_PAINT } from "../../packages/studio/src/ui/first-paint.ts";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const JSONS = at("../../blocks/json/");
const STILLS = at("../site/public/stills/");
const ids = readdirSync(JSONS).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));

/** The list of the finished blocks, without their documents. */
const list = () => ids.map((id) => {
  const d = JSON.parse(readFileSync(`${JSONS}${id}.json`, "utf8")) as { title?: string; topics?: string[] };
  return { id, title: d.title ?? id, topics: d.topics ?? [] };
});
/** Blocks, their pictures and the script of the theme, so that the app works without a network. */
export const content = (): Plugin => ({
  name: "stemblocks-app",
  resolveId: (id) => (id === "virtual:app-blocks" ? `\0${id}` : null),
  load: (id) => (id === "\0virtual:app-blocks" ? `export default ${JSON.stringify(list())}` : null),
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? "").split("?")[0];
      if (path === "/first-paint.js") return void res.setHeader("content-type", "text/javascript").end(FIRST_PAINT);
      const name = /^\/stills\/([\w-]+\.webp)$/.exec(path)?.[1];
      if (!name || !existsSync(STILLS + name)) return next();
      res.setHeader("content-type", "image/webp");
      createReadStream(STILLS + name).pipe(res);
    });
  },
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "first-paint.js", source: FIRST_PAINT });
    for (const id of ids) for (const theme of ["light", "dark"]) {
      const name = `${id}-${theme}.webp`;
      if (!existsSync(STILLS + name)) this.error(`There is no picture ${name}. Run "pnpm stills" first`);
      this.emitFile({ type: "asset", fileName: `stills/${name}`, source: readFileSync(STILLS + name) });
    }
  },
});
