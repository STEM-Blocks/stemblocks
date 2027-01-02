/** Words of agents with code, drafts and half escaped maths in them, as a reader should see them. The sentences come from real pages. */
import assert from "node:assert/strict";
import test from "node:test";
import { meant } from "../src/meant.ts";
import { mend } from "../src/make.ts";
import type { StemDoc } from "../src/types.ts";
import { cleaned, type Symbols } from "../src/wording.ts";

const known: Symbols = new Map(Object.entries({
  uCircle: { label: "Circle speed" }, range0: { tex: "R_0", label: "Range in a vacuum" }, tFlight0: { label: "Time of the flight" }, kineticEnergy: { label: "Kinetic energy" }, pKa: { label: "Acidity" },
  m: {}, g: {}, c: { tex: "c" }, v: { tex: "v" }, l: { tex: "l" }, a0: { tex: "a_{0}" }, Mz: { tex: "M_z" }, My: { tex: "M_y" }, M: { tex: "|M|" }, dx: { tex: "\\Delta x" }, rho: { tex: "\\rho" }, k1: { tex: "k_1" }, y1: { label: "Left" }, at: { tex: "a_t" }, el: { tex: "el" },
}));
const same = (all: [string, string][]) => all.forEach(([a, b]) => {
  assert.equal(cleaned(a, known), b);
  assert.equal(cleaned(b, known), b, "a second time changes nothing");
});

test("no backtick is left: formulas become maths, and words stay words", () => same([
  ["`r` lies in the plane, so `M = R F` stays while `M_z` shrinks.", "$r$ lies in the plane, so $M = RF$ stays while $M_{z}$ shrinks."],
  ["Press `play` and look at `a[i]`.", "Press play and look at a[i]."],
  ["Take `$x^2$` and `{v}`.", "Take $x^2$ and {v}."],
  ["A lone ` goes.", "A lone  goes."],
]));

test("a draft does not think aloud", () => same([
  ["Wait: r lies in the plane.", "r lies in the plane."],
  ["It is not. Wait \u2014 the ball turns.", "It is not. The ball turns."],
  ["Wait, then press play. Wait for the end: it comes.", "Wait, then press play. Wait for the end: it comes."],
]));

test("signs of a program become maths", () => same([
  ["with force -c*v, and the weight m*g.", "with force $-cv$, and the weight $mg$."],
  ["its volume is $\\pi r^{2}$*dx.", "its volume is $\\pi r^{2}\\,dx$."],
  ["the force $m v^{2}$ / ($l \\sin(\\text{a0})$) holds", "the force $m v^{2} / (l \\sin(a_{0}))$ holds"],
  ["At v = sqrt($g l$), it turns.", "At $v = \\sqrt{g l}$, it turns."],
  ["sqrt(g*l) and m*g*(l + 2)", "$\\sqrt{gl}$ and $mg(l + 2)$"],
  ["the drag - c*v", "the drag - $cv$"],
  ["$F = m*g$ and 2*3", "$F = m g$ and $2 \\cdot 3$"],
]));

test("units, values, links and plain signs stay", () => same([
  ["5 N*m and {M} N*m, a torque in kg*m^2", "5 N·m and {M} N·m, a torque in kg·m²"],
  ["{a*b|N*m} and [ball](k1)", "{a*b|N*m} and [ball](k1)"],
  ...["9.81 m/s^2, 3 - 4, 1/2, and/or, the x-axis", "**bold** and *so*", "costs $5 and $6", "$x^*$ and $x = {a*b}$", "C=O, pH 7, pKa 4.8"].map((s): [string, string] => [s, s]),
]));

test("TeX that lost its dollars, or has too many slashes, is drawn", () => {
  same([
    ["Here $\"\\\\omega\"$ is fast, $\\\\det(K - (2\\\\pi f)^2 M) = 0$.", "Here $\\omega$ is fast, $\\det(K - (2\\pi f)^2 M) = 0$."],
    ["Here \"\\omega\" and '\\lambda_1' are", "Here $\\omega$ and $\\lambda_1$ are"],
  ]);
  const about = (s: string) => meant({ stem: 1, id: "a", title: "A", about: s, params: { f: { value: 1, min: 0, max: 2, label: "Frequency" } }, nodes: { b: { type: "sphere", at: [0, 0, 0], r: 1 } } } as unknown as StemDoc).doc.about;
  for (const [a, b] of [
    ["The angle \\theta grows.", "The angle $\\theta$ grows."],
    ["It (the angle \\theta) grows by \\pi / 2.", "It (the angle $\\theta$) grows by $\\pi / 2$."],
    ["So \\det(K - (2\\pi f)^2 M) = 0 holds.", "So $\\det(K - (2\\pi f)^2 M) = 0$ holds."],
    ["It costs \\$5 and $\\theta$ is \\unheard of.", "It costs \\$5 and $\\theta$ is \\unheard of."],
  ]) assert.equal(about(a), b);
});

test("names of the model are written as the reader knows them", () => same([
  ["At the critical speed uCircle.", "At the critical speed $u_{\\text{circle}}$."],
  ["range0 {range0}", "$R_0$ {range0}"],
  ["It lands at tFlight0, and kineticEnergy rises.", "It lands at time of the flight, and kinetic energy rises."],
  ["The kinetic energy kineticEnergy rises.", "The kinetic energy rises."],
  ["Mz at k1, and the part My. My ball stays at y1, dx and el.", "$M_z$ at $k_1$, and the part $M_y$. My ball stays at y1, dx and el."],
  ["Set rho to 0.", "Set $\\rho$ to 0."],
]));

test("an axis gets a name that it can write, and formulas are never touched", () => {
  const doc = {
    stem: 1, id: "a", title: "How drag grows", about: "A ball falls.",
    params: { v0: { label: "Speed", tex: "v_0", value: 3, min: 1, max: 9, unit: "m/s" } },
    vars: { drag: { expr: "0.1*v0^2*t", label: "Drag force", tex: "F_d" }, text: "v0*t", label: { expr: "v0*2", label: "Twice v0" } },
    time: { duration: 4 },
    nodes: { ball: { type: "sphere", at: ["text/10", 0, 0], r: 0.2, label: { en: "speed v0", id: "laju v0" } } },
    plots: { c: { y: [{ expr: "drag", label: "Drag force" }], yLabel: "F_d (N)" }, d: { y: [{ expr: "drag*2", label: "Twice" }], yLabel: "F_d" } },
  } as unknown as StemDoc;
  const out = meant(doc).doc as unknown as Record<string, any>;
  assert.deepEqual([out.plots.c.yLabel, out.plots.d.yLabel], ["Drag force (N)", "Drag force"]);
  assert.deepEqual([out.vars.text, out.vars.label.expr, out.nodes.ball.at[0]], ["v0*t", "v0*2", "text/10"]);
  assert.deepEqual(out.nodes.ball.label, { en: "speed $v_0$", id: "laju $v_0$" });
  assert.equal(out.vars.label.label, "Twice $v_0$");
  assert.equal(mend(doc).report.ok, true);
});

test("magnitude labels wrap signed values in abs(...) while preserving precision, units, and non-negative values", () => {
  const doc = {
    stem: 1, id: "mag", title: "Torque magnitude", about: "Vertical torque $|M_z|$ = {Mz:1} and plain |M| = {M}.",
    params: {
      az: { label: "Azimuth", value: 110, min: -180, max: 180, unit: "deg" },
      R: { label: "Radius", value: 0.3, min: 0.1, max: 0.5, unit: "m" },
    },
    vars: {
      Mz: { expr: "100 * R * sin(az * pi / 180)", label: "Torque z", unit: "N m" },
      M: { expr: "100 * R * cos(az * pi / 180)", label: "Signed component" },
      eMag: { expr: "sqrt(Mz*Mz + M*M)", label: "Total size", unit: "N m" },
    },
    nodes: {
      a: { type: "sphere", r: 0.2, label: "$|M_z| = {Mz:2}$" },
      b: { type: "sphere", at: [1, 0, 0], r: 0.2, label: "|b - Ax| = {eMag:3}" },
      c: { type: "sphere", at: [2, 0, 0], r: 0.2, label: "|R| = {R:2}" },
      d: { type: "sphere", at: [3, 0, 0], r: 0.2, label: "|Mz| = {abs(Mz):1|N m}" },
    },
    plots: {
      curve: {
        over: { ang: [0, 180, 30] },
        y: [{ expr: "abs(Mz)", label: "Torque", unit: "N m" }],
        points: {
          zPart: { label: "|Mz| = {Mz:1}", x: "az", y: "abs(Mz)" },
          explicit: { label: "|M_z| = {Mz:2|}", x: "az", y: "abs(Mz)" },
        },
      },
    },
  } as unknown as StemDoc;
  const first = meant(doc);
  const out = first.doc as unknown as Record<string, any>;
  assert.equal(out.plots.curve.points.zPart.label, "|Mz| = {abs(Mz):1|N m}");
  assert.equal(out.plots.curve.points.explicit.label, "|M_z| = {abs(Mz):2|}");
  assert.equal(out.about, "Vertical torque $|M_z|$ = {abs(Mz):1|N m} and plain |M| = {abs(M)}.");
  assert.equal(out.nodes.a.label, "$|M_z| = {abs(Mz):2|N m}$");
  // Non-negative or non-matching expressions stay untouched
  assert.equal(out.nodes.b.label, "|b - Ax| = {eMag:3}");
  assert.equal(out.nodes.c.label, "|R| = {R:2}");
  assert.equal(out.nodes.d.label, "|Mz| = {abs(Mz):1|N m}");
  // Idempotent on second run
  const second = meant(first.doc);
  assert.equal((second.doc as unknown as Record<string, any>).plots.curve.points.zPart.label, "|Mz| = {abs(Mz):1|N m}");
});

test("unbraced multi-letter TeX subscripts are auto-braced without touching valid forms or live slots", () => {
  const syms: Symbols = new Map([...known, ["v_rel", { label: "Relative speed" }]]);
  for (const [a, b] of [
    ["Here $f_obs$ and $d_app$ move.", "Here $f_{\\text{obs}}$ and $d_{\\text{app}}$ move."],
    ["Ratio $\\frac{f_obs}{f_0}$ and $v_rel$.", "Ratio $\\frac{f_{\\text{obs}}}{f_0}$ and $v_{\\text{rel}}$."],
    ["Keep $v_0$, $M_z$, $f_{obs}$, $f_{\\text{obs}}$, $\\theta_\\alpha$ and $v = {v_rel}$.", "Keep $v_0$, $M_z$, $f_{obs}$, $f_{\\text{obs}}$, $\\theta_\\alpha$ and $v = {v_rel}$."],
    ["Keep $\\sym{v_rel}$ and $\\text{f_obs}$.", "Keep $\\sym{v_rel}$ and $\\text{f_obs}$."],
  ]) {
    assert.equal(cleaned(a, syms), b);
    assert.equal(cleaned(b, syms), b, "idempotent");
  }
});
