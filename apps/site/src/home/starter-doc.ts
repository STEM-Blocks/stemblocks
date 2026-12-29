import type { StemDoc } from "@sulur/stemblocks";

/** The short document that the reader edits on the first page. */
export const STARTER_DOC: StemDoc = {
  stem: 1,
  id: "starter-spring",
  title: "A block on a spring",
  about: "A sliding block pulled back to the middle by a spring.",
  params: {
    m: { value: 1, min: 0.5, max: 4, step: 0.1, label: "Mass", unit: "kg" },
    k: { value: 40, min: 10, max: 100, step: 5, label: "Spring stiffness", unit: "N/m" },
    A: { value: 0.1, min: 0.04, max: 0.16, step: 0.01, label: "Start position", unit: "m" },
  },
  states: {
    x: { init: "A", rate: "v", label: "Position", unit: "m" },
    v: { init: 0, rate: "-k*x/m", label: "Velocity", unit: "m/s" },
  },
  time: { duration: 6 },
  view: { mode: "3d", aspect: 1.75, yaw: -22, pitch: 18 },
  nodes: {
    table: { type: "box", at: [0, -0.02, 0], size: [0.84, 0.04, 0.24], material: "wood" },
    wall: { type: "box", at: [-0.4, 0.07, 0], size: [0.04, 0.14, 0.24], material: "graphite" },
    block: { type: "box", at: ["x + 0.06", 0.05, 0], size: [0.12, 0.1, 0.12], material: "aluminium" },
    spring: { type: "spring", from: [-0.38, 0.05, 0], to: ["x", 0.05, 0], r: 0.024, material: "steel" },
    force: { type: "arrow", at: ["x + 0.06", 0.13, 0], vec: ["-k*x", 0], len: 0.022, tone: "force", label: "F" },
  },
};
