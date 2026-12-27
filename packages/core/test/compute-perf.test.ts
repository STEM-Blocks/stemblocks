import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraOf, project } from "../src/camera.ts";
import { compile, Scope, type Env } from "../src/expr.ts";
import { light } from "../src/look.ts";
import { compileModel, Sim } from "../src/model.ts";
import { compileScene, pick, SceneRunner } from "../src/scene.ts";
import type { StemDoc } from "../src/types.ts";

const near = (a: number, b: number, tol = 1e-9, msg = "") =>
  assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} !== ${b}`);

test("expr bytecode VM and >5-arg builtins match exact math semantics", () => {
  const s = new Scope();
  const [x, y, z, w, a, b] = ["x", "y", "z", "w", "a", "b"].map((n) => s.add(n));
  const e: Env = new Float64Array(s.size.n + 8);
  e[x] = 1.25; e[y] = -0.5; e[z] = 2.5; e[w] = 0.4; e[a] = 3; e[b] = 0.75;

  const evalS = (src: string) => compile(src, s).f(e);
  near(evalS("2*x + 3*y - z*0.5 + x^2 - y^3 + (w > 0 ? a*x + b : a*y - b)"), 2 * 1.25 + 3 * -0.5 - 1.25 + 1.5625 - -0.125 + (3 * 1.25 + 0.75));
  near(evalS("sin(x)*cos(y) + exp(-0.1*z^2)*sqrt(abs(x*y) + 1) + clamp(w, 0, 1)"), Math.sin(1.25) * Math.cos(-0.5) + Math.exp(-0.1 * 6.25) * Math.sqrt(Math.abs(1.25 * -0.5) + 1) + 0.4);
  near(evalS("min(x, y, z, w, a, b, x + y, z - w)"), -0.5);
  near(evalS("max(x, y, z, w, a, b, x + y, z - w)"), 3);
  assert.equal(evalS("x > 0 && y < 0 ? 1 : 0"), 1);
  assert.equal(evalS("x < 0 || y > 0 ? 1 : 0"), 0);
  near(evalS("mix(a, b, w) + unmix(0, 2, x) + smooth(0, 2, x) + wrap(-0.3, 1)"), 3 + (0.75 - 3) * 0.4 + 0.625 + (0.625 * 0.625 * (3 - 2 * 0.625)) + 0.7);
});

test("model Run slab growth and Illinois root-finding preserve exact event times and compatibility", () => {
  const doc: StemDoc = {
    stem: 1, id: "illinois", title: "Illinois", about: "Nonlinear event root-finding.",
    states: { x: { init: 1, rate: "v" }, v: { init: 0, rate: "-x" }, hits: { init: 0, rate: 0 } },
    events: [{ when: "x", dir: "down", set: { hits: "hits + 1" } }],
    time: { duration: 20 },
    nodes: {},
  };
  const p = compileModel(doc);
  assert.deepEqual(p.issues, []);
  const sim = new Sim(p);
  sim.ready();
  assert.ok(sim.run && sim.run.ts.length > 64, "slab grew past initial capacity");
  assert.equal(sim.run.ys.length, sim.run.ts.length);
  assert.equal(sim.run.ds.length, sim.run.ts.length);
  assert.equal(sim.run.hits.length, 3);
  near(sim.run.hits[0].t, Math.PI / 2, 1e-7, "first zero crossing");
  near(sim.run.hits[1].t, (5 * Math.PI) / 2, 1e-6, "second zero crossing");
  near(sim.run.hits[2].t, (9 * Math.PI) / 2, 1e-6, "third zero crossing");
  sim.at(20);
  near(sim.get("hits"), 3, 1e-12);
});

test("field PDEs with time-varying source reuse scratch buffers accurately", () => {
  const doc: StemDoc = {
    stem: 1, id: "busy-pde", title: "Busy PDE", about: "Time-varying source.",
    time: { duration: 1 },
    fields: {
      T: { kind: "heat", over: { x: [0, 1] }, n: 60, c: 0.1, v: "sin(pi*x)*cos(t)", start: 0, left: { value: 0 }, right: { value: 0 } },
      u: { kind: "wave", over: { x: [0, 1] }, n: 60, c: 1, v: "sin(pi*x)*sin(2*t)", start: [0, 0], left: { value: 0 }, right: { open: true } },
    },
    nodes: {},
  };
  const p = compileModel(doc);
  assert.deepEqual(p.issues, []);
  const sim = new Sim(p);
  sim.at(0.5);
  const fT = compile("T(0.5)", p.scope).f(sim.e);
  const fU = compile("u(0.5)", p.scope).f(sim.e);
  assert.ok(Number.isFinite(fT) && fT > 0.2, `heat source raised T(0.5) = ${fT}`);
  assert.ok(Number.isFinite(fU) && fU > 0, `wave source displaced u(0.5) = ${fU}`);
});

test("scene BVH picks dense surfaces accurately and falls back to glass meshes", () => {
  const doc: StemDoc = {
    stem: 1, id: "bvh-pick", title: "BVH Pick", about: "Dense surface and glass picking.",
    nodes: {
      sheet: { type: "surface", over: { u: [-2, 2, 30], v: [-2, 2, 30] }, point: ["u", "0.5*cos(u)*cos(v)", "v"] },
      pane: { type: "box", at: [5, 0, 0], size: [2, 2, 0.2], material: "glass" },
      inside: { type: "sphere", at: [5, 0, 0], r: 0.4, tone: "accent" },
    },
  };
  const p = compileModel(doc);
  const sc = compileScene(p);
  const sim = new Sim(p);
  const runner = new SceneRunner(sc, sim);
  const items = runner.items({ theme: light, width: 12 });
  const cam = cameraOf({ center: [2, 0, 0], width: 12, yaw: 0, pitch: 0.45, fov: 0.42 }, 1.5);

  const pSheet = project(cam, 0, 0.5, 0);
  const hitSheet = pick(items, cam, pSheet[0], pSheet[1], 800, 600);
  assert.equal(hitSheet?.node, "sheet");
  near(hitSheet!.at[1], 0.5 * Math.cos(hitSheet!.at[0]) * Math.cos(hitSheet!.at[2]), 1e-2, "hit lies on surface");

  // Opaque sphere inside glass pane still wins over glass
  const pInside = project(cam, 5, 0, 0);
  const hitInside = pick(items, cam, pInside[0], pInside[1], 800, 600);
  assert.equal(hitInside?.node, "inside");

  // Glass corner away from the opaque sphere falls back to picking the glass pane
  const pGlass = project(cam, 5.8, 0.8, 0);
  const hitGlass = pick(items, cam, pGlass[0], pGlass[1], 800, 600);
  assert.equal(hitGlass?.node, "pane");
});
