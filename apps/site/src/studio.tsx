/** The Studio on the site: the shared package, with what a browser can give it. */
import Studio from "@stemblocks/studio";
import type { Host } from "@stemblocks/studio/host";
import { skill } from "@stemblocks/studio/skill";
import { docOf, entries } from "./blocks.ts";
import { ON_NPM, url } from "./site.ts";

const host: Host = {
  kind: "web",
  blocks: entries,
  block: docOf,
  still: (id, theme) => url(`/stills/${id}-${theme}.webp`),
  skill,
  page: () => location.href,
  app: url("/download/"),
  onNpm: ON_NPM,
};
export default () => <Studio host={host} />;
