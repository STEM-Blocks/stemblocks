import type { StemDoc } from "@sulur/stemblocks";

/** Example of a block written without reading SKILL.md: floating spring, inverted force arrow, clipping block, no checks. */
export const BEFORE_DOC: StemDoc = {
  stem: 1,
  id: "skill-example",
  title: "Spring block (without the skill)",
  about: "An example before the agent reads the skill.",
  params: {
    m: { value: 1, min: 0.5, max: 3, step: 0.1, label: "Mass", unit: "kg" },
    k: { value: 40, min: 10, max: 80, step: 5, label: "Stiffness", unit: "N/m" },
  },
  states: {
    x: { init: 0.12, rate: "v", unit: "m" },
    v: { init: 0, rate: "-k*x/m", unit: "m/s" },
  },
  time: { duration: 4 },
  view: { mode: "3d", aspect: 1.75, yaw: -20, pitch: 18 },
  nodes: {
    table: { type: "box", at: [0, -0.02, 0], size: [0.84, 0.04, 0.24], material: "graphite" },
    wall: { type: "box", at: [-0.4, 0.07, 0], size: [0.04, 0.14, 0.24], material: "graphite" },
    block: { type: "box", at: ["x + 0.06", 0.02, 0], size: [0.12, 0.1, 0.12], material: "graphite" },
    spring: { type: "spring", from: [-0.38, 0.09, 0], to: ["x - 0.06", 0.09, 0], r: 0.024, material: "graphite" },
    force: { type: "arrow", at: ["x + 0.06", 0.11, 0], vec: ["k*x", 0], len: 0.024, tone: "muted", label: "F" },
  },
};

/** Example after the agent runs checks, inspects renders, and fixes geometry, sign and materials. */
export const AFTER_DOC: StemDoc = {
  stem: 1,
  id: "skill-example",
  title: "Spring block (after correction)",
  about: "The same block after the agent follows the skill.",
  params: {
    m: { value: 1, min: 0.5, max: 3, step: 0.1, label: "Mass", unit: "kg" },
    k: { value: 40, min: 10, max: 80, step: 5, label: "Stiffness", unit: "N/m" },
  },
  states: {
    x: { init: 0.12, rate: "v", unit: "m" },
    v: { init: 0, rate: "-k*x/m", unit: "m/s" },
  },
  vars: {
    E: { expr: "m*v^2/2 + k*x^2/2", unit: "J" },
  },
  time: { duration: 4 },
  view: { mode: "3d", aspect: 1.75, yaw: -20, pitch: 18 },
  nodes: {
    table: { type: "box", at: [0, -0.02, 0], size: [0.84, 0.04, 0.24], material: "wood" },
    wall: { type: "box", at: [-0.4, 0.07, 0], size: [0.04, 0.14, 0.24], material: "graphite" },
    block: { type: "box", at: ["x + 0.06", 0.05, 0], size: [0.12, 0.1, 0.12], material: "aluminium" },
    spring: { type: "spring", from: [-0.38, 0.05, 0], to: ["x", 0.05, 0], r: 0.024, material: "steel" },
    force: { type: "arrow", at: ["x + 0.06", 0.13, 0], vec: ["-k*x", 0], len: 0.024, tone: "force", label: "force" },
  },
  checks: [{ about: "Energy stays constant", expr: "E", constant: true }],
};
