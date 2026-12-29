/** The finished blocks. All of them are in the app, so it needs no network. */
import type { StemDoc } from "@sulur/stemblocks";
import { inOrder } from "@sulur/stemblocks-studio/catalog";
import { unpack } from "@sulur/stemblocks-studio/share";
import list from "virtual:app-blocks";
import type { Target } from "./link.ts";

export const blocks = inOrder(list);
const byId = new Map(blocks.map((b) => [b.id, b]));
export const entry = (id: string) => byId.get(id);
export const known = (id: string) => byId.has(id);
export const still = (id: string, theme: "light" | "dark") => `/stills/${id}-${theme}.webp`;

const files = import.meta.glob<StemDoc>("../../../blocks/json/*.json", { import: "default" });
// React asks again with each drawing, and needs the same promise. Only the last one stays
let last: { key: string; doc: Promise<StemDoc> } | undefined;
export function docOf(t: Target): Promise<StemDoc> {
  const key = "block" in t ? t.block : `#${t.doc}`;
  if (last?.key !== key) last = { key, doc: "block" in t ? files[`../../../blocks/json/${t.block}.json`]() : (unpack(t.doc) as Promise<StemDoc>) };
  return last.doc;
}
