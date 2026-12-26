/** The pictures of `shots.ts` as PNG files. For Node only. */
import { deflateSync } from "node:zlib";
import type { Picture } from "./shots.ts";

export * from "./shots.ts";

/** The smallest PNG writer: one filter, one stream. */
export function png(p: Picture): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const chunk = (type: string, d: Uint8Array) => {
    const b = Buffer.concat([Buffer.from(type), d]);
    let c = ~0;
    for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8);
    const out = Buffer.alloc(b.length + 8);
    out.writeUInt32BE(d.length);
    b.copy(out, 4);
    out.writeUInt32BE(~c >>> 0, b.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(p.width);
  head.writeUInt32BE(p.height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const row = p.width * 4;
  const raw = Buffer.alloc(p.height * (row + 1));
  for (let y = 0; y < p.height; y++) raw.set(p.data.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
