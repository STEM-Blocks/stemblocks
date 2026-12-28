/**
 * Lazy vocabulary loading and runtime registration for external consumers.
 * Use `loadVocab` / `loadVocabs` to load built-in vocabularies on demand,
 * or `registerVocab` to register a custom vocabulary.
 */
import type { Vocab } from "./vocab.ts";
import { registerVocab, VOCABS, vocabOf } from "./vocabularies.ts";

export { registerVocab, VOCABS, vocabOf };
export type { Vocab };

export const VOCAB_LOADERS = {
  basics: () => import("./basics.ts").then((m) => m.basics),
  signals: () => import("./signal.ts").then((m) => m.signals),
  circuits: () => import("./circuit.ts").then((m) => m.circuits),
  plants: () => import("./plant.ts").then((m) => m.plants),
  processes: () => import("./process.ts").then((m) => m.processes),
  structures: () => import("./structure.ts").then((m) => m.structures),
  graphs: () => import("./graph.ts").then((m) => m.graphs),
  lines: () => import("./queue.ts").then((m) => m.lines),
  stats: () => import("./stats.ts").then((m) => m.stats),
  axes: () => import("./axes.ts").then((m) => m.axes),
  marks: () => import("./marks.ts").then((m) => m.marks),
  maps: () => import("./fieldmap.ts").then((m) => m.maps),
  probes: () => import("./probe.ts").then((m) => m.probes),
  compartments: () => import("./compartment.ts").then((m) => m.compartments),
  living: () => import("./living.ts").then((m) => m.living),
  earth: () => import("./ground.ts").then((m) => m.earth),
  soils: () => import("./grains.ts").then((m) => m.soils),
  labware: () => import("./labware.ts").then((m) => m.labware),
  matters: () => import("./matter.ts").then((m) => m.matters),
  optics: () => import("./optics.ts").then((m) => m.optics),
} as const satisfies Record<string, () => Promise<Vocab>>;

export type VocabName = keyof typeof VOCAB_LOADERS;
export const VOCAB_NAMES = Object.keys(VOCAB_LOADERS) as readonly VocabName[];

const pending = new Map<VocabName, Promise<Vocab>>();

/** Dynamically loads a built-in vocabulary by name and registers it. */
export function loadVocab(name: VocabName): Promise<Vocab> {
  const had = pending.get(name);
  if (had) return had;
  const p = VOCAB_LOADERS[name]().then((v) => {
    registerVocab(v);
    return v;
  }).catch((e: unknown) => {
    pending.delete(name);
    throw e;
  });
  pending.set(name, p);
  return p;
}

/** Dynamically loads one or more built-in vocabularies in parallel and registers them. */
export function loadVocabs(names: readonly VocabName[]): Promise<Vocab[]> {
  return Promise.all(names.map(loadVocab));
}
