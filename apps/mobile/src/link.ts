/** What a link or a QR code from a teacher opens. It is text from a stranger, so only links to the site of StemBlocks count. */
import { fromHash } from "@sulur/stemblocks-studio/share";

export const HOST = "stemblocks.org";
/** The address before that. Its links and printed codes still work */
const HOSTS = [HOST, "stemblocks.pages.dev"];
/** `doc` is a whole document, packed as in a link of the Studio */
export type Target = { block: string } | { doc: string };

/** Where a link goes, or in plain words why it goes nowhere. */
export function target(text: string, known: (id: string) => boolean): Target | string {
  let url: URL;
  try {
    const s = text.trim();
    url = new URL(HOSTS.some((h) => s.startsWith(h)) ? `https://${s}` : s);
  } catch {
    return "This is not a link. Copy the whole link and try again.";
  }
  if (url.protocol !== "https:" || !HOSTS.includes(url.host)) return `This link does not go to StemBlocks. A link to a block begins with https://${HOST}`;
  const packed = fromHash(url.hash);
  if (packed) return { doc: packed };
  const id = /^\/blocks\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1] ?? url.searchParams.get("block") ?? url.searchParams.get("teach");
  if (!id) return "There is no block in this link. Ask for the link to one block.";
  return known(id) ? { block: id } : "This app does not have that block yet. Update the app and try again.";
}
