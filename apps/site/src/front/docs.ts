/** The documents of the front pages: blocks of the library with only the parts that a page needs. The pictures of them come from scripts/stills.ts. */
import { merge, type StemDoc } from "@sulur/stemblocks";
import { heroDoc } from "../home/engine.ts";
import { word } from "../i18n/word.ts";

const cut = (doc: StemDoc, patch: unknown) => merge(doc, patch) as StemDoc;
/** Which block each is made of, and how */
export const FRONT: Record<string, { of: string; make: (doc: StemDoc) => StemDoc }> = {
  "front-engine": { of: "slider-crank", make: (d) => cut(heroDoc(d), { id: "front-engine", params: { rpm: { value: 240, max: 300 } }, view: { aspect: 1.12 }, nodes: { force: null } }) },
  "front-plank": { of: "beam-deflection", make: (d) => cut(d, { id: "front-plank", view: { aspect: 1.5 } }) },
  "front-car": { of: "car-suspension", make: (d) => cut(d, { id: "front-car", story: null, view: { mode: "2d", aspect: 1.6 }, params: { v: { hidden: true }, road: { hidden: true }, k: { hidden: true } }, plots: { speeds: null, motion: { title: word("Height of the car above the road") } } }) },
  "front-truss": { of: "truss", make: (d) => cut(d, { id: "front-truss", view: { aspect: 1.7 } }) },
  // Without the paper and the pens, and over one exchange of the energy, so that its laws are tested in a moment
  "front-carts": { of: "coupled-carts", make: (d) => cut(d, {
    id: "front-carts", story: null, plots: null, equations: null, checks: d.checks!.slice(0, 3), time: { duration: 4.5 }, view: { aspect: 1.9 }, params: { start: { hidden: true }, A: { hidden: true }, c: { hidden: true } },
    nodes: { paper: null, seconds: null, arm1: null, arm2: null, pen1: null, pen2: null, trace1: null, trace2: null, centre: null, centreRest: null },
  }) },
};
