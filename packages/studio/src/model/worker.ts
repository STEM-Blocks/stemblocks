import { compute, describe } from "../../../core/src/agent.ts";
import { compiled, StemError, type Block } from "../../../core/src/block.ts";
import { ownerOf } from "../../../core/src/parts.ts";
import { aim, draw } from "../../../core/src/shots.ts";
import { Stem } from "../../../core/src/stem.ts";
import type { Shot } from "../ai/tools.ts";
import { prove, type StemDoc } from "./core.ts";
import type { Drawing, Job } from "./engine.ts";
import { picture, reportOf, Snapshot } from "./snapshot.ts";

type Self = { onmessage: ((e: MessageEvent<{ job: Job; doc: StemDoc; arg: unknown }>) => void) | null; postMessage: (m: unknown) => void };
const self_ = self as unknown as Self;

async function base64(p: { width: number; height: number; data: Uint8Array }): Promise<string> {
  const c = new OffscreenCanvas(p.width, p.height);
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  const b = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
/** The same picture as `render` of the command line. */
async function look(block: Block, o: Shot): Promise<Drawing> {
  const { doc } = block;
  const s = new Stem(doc, { calm: true, block });
  aim(s, o);
  const many = o.beats ? s.beats.reduce((n, b) => n + (b.ask ? 2 : 1), 0) : (o.times?.length ?? 1);
  // A sheet has three pictures in a row from the fifth on. Wider than about 1500 pixels it only costs more
  const { picture: sheet, marks, trouble } = draw(s, { ...o, times: o.times?.length ? o.times : undefined, width: many > 4 ? 480 : many > 1 ? 640 : 800, limit: 4e6 });
  return { mime: "image/png", base64: await base64(sheet), notes: [...marks.map((m) => `${m.n}: ${m.node} (${doc.nodes[ownerOf(m.node)].type})`), ...trouble] };
}

const snapshot = new Snapshot();
self_.onmessage = async ({ data: { job, doc, arg } }) => {
  try {
    let value: unknown;
    if (job === "check") value = reportOf(snapshot, doc);
    else {
      const entry = snapshot.for(doc);
      const b = entry.block;
      if (!compiled(b)) throw new StemError(b.issues);
      if (job === "prove") value = prove(b.doc, arg as number);
      else if (job === "look") value = await picture(entry, arg as Shot, () => look(b, arg as Shot));
      else if (job === "compute") value = compute(new Stem(b.doc, { calm: true, block: b }), { t: 0, ...(arg as Parameters<typeof compute>[1]) });
      else value = describe(b);
    }
    self_.postMessage({ value });
  } catch (e) {
    self_.postMessage({ error: `${(e as Error).message}${(e as { hint?: string }).hint ? `. ${(e as { hint?: string }).hint}` : ""}` });
  }
};
