/** What the computer gives the Studio. In an ordinary browser (pnpm dev:web) it is the same without files and agents. */
import { inOrder } from "@sulur/stemblocks-studio/catalog";
import type { Host } from "@sulur/stemblocks-studio/host";
import { skill } from "@sulur/stemblocks-studio/skill";
import type { StemDoc } from "@sulur/stemblocks";
import { isTauri } from "@tauri-apps/api/core";
import list from "virtual:app-blocks";
import { version } from "../package.json";
import { native } from "./native.ts";

const files = import.meta.glob<StemDoc>("../../../blocks/json/*.json", { import: "default" });

export const host: Host = {
  kind: "desktop",
  version,
  blocks: inOrder(list),
  block: (id) => files[`../../../blocks/json/${id}.json`]?.() ?? Promise.reject(new Error(`There is no block "${id}"`)),
  still: (id, theme) => `/stills/${id}-${theme}.webp`,
  skill,
  // Links with a block in them open on the site, for people without the app
  page: () => "https://stemblocks.org/studio/",
  onNpm: false,
  ...(isTauri() ? native() : {}),
};
