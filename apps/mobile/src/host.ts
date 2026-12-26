/** What a phone or a tablet gives the Studio. In an ordinary browser (pnpm dev:web) it is the same, and links open in a new tab. */
import { inOrder } from "@stemblocks/studio/catalog";
import type { Host } from "@stemblocks/studio/host";
import { skill } from "@stemblocks/studio/skill";
import type { StemDoc } from "@stemblocks/core";
import { invoke, isTauri } from "@tauri-apps/api/core";
import list from "virtual:app-blocks";
import { version } from "../package.json";

const files = import.meta.glob<StemDoc>("../../../blocks/json/*.json", { import: "default" });

// No agents: they are programs on a computer. No files and no keys yet: README.md says what they need
export const host: Host = {
  kind: "mobile",
  version,
  blocks: inOrder(list),
  block: (id) => files[`../../../blocks/json/${id}.json`]?.() ?? Promise.reject(new Error(`There is no block "${id}"`)),
  still: (id, theme) => `/stills/${id}-${theme}.webp`,
  skill,
  page: () => "https://stemblocks.pages.dev/studio/",
  onNpm: false,
  ...(isTauri() && { visit: (url: string) => void invoke("plugin:opener|open_url", { url }) }),
};
