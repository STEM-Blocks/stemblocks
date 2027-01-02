import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { check } from "../src/check.ts";
import { Stem } from "../src/stem.ts";
import type { StemDoc } from "../src/types.ts";
import { DRAWN, math, mathSpans, pick, plain, plainMaths, undrawn } from "../src/text.ts";
import { BOLD, REGULAR } from "../src/glyphs.ts";

test("a PNG has an outline for every sign that maths can write", () => {
  const src = readFileSync(new URL("../src/text.ts", import.meta.url), "utf8");
  const signs = [...src.matchAll(/^const (?:GREEK|OPER) = "([^"]*)"/gm)].flatMap((m) => m[1].match(/[^ -~]/gu) ?? []);
  assert.ok(signs.length > 80);
  assert.deepEqual(signs.filter((c) => !REGULAR[c] || !BOLD[c]), []);
});

const doc = (say: string, more: object = {}) => ({ stem: 1, id: "x", title: "Costs \\$2", about: "A test of the signs in a text.", params: { p: { value: 5, min: 0, max: 9 } }, nodes: { l: { type: "label", text: say } }, ...more }) as unknown as StemDoc;
const says = (say: string, more: object = {}, locale = "en") => {
  const s = new Stem(doc(say, more), { calm: true, locale });
  const l = s.items(true).find((i) => i.t === "label") as unknown as { text: Parameters<typeof plain>[0]; values?: Float64Array };
  return plain(l.text, l.values ?? s.env, locale);
};

test("a dollar sign with a backslash is a dollar sign, and one without it still starts maths", () => {
  assert.equal(says("From \\$3 to \\$4"), "From $3 to $4");
  assert.equal(says("\\${p:1}, $x$ and \\$2"), "$5, x and $2");
  assert.equal(says("{p:1|\\$/kg} or {p:1|\\$/m}"), "$5/kg or $5/m");
  assert.equal(says("$c = \\$2$"), "c = $2");
  assert.ok(math("\\text{\\$2}").includes("$2"));
  assert.equal(pick("Costs \\$2"), "Costs $2");
});

test("a dollar sign stays when the text goes through a part of the document", () => {
  const more = { parts: { tag: { inputs: { c: 7 }, nodes: { words: { type: "label", text: "\\${c:1} or \\$8, $y$" } } } }, nodes: { one: { type: "tag" } } };
  assert.equal(says("", more), "$7 or $8, y");
});

test("the list of drawn signs is that of the font, and check warns about the others", () => {
  assert.equal(DRAWN, Object.keys(REGULAR).filter((c) => c > "~").join(""));
  assert.deepEqual(undrawn("5 € for an e\u0301clair, 2\u202fµm"), ["€"]);
  const found = (d: StemDoc) => check(d).issues.filter((i) => i.message.includes("PNG")).map((i) => i.path);
  assert.deepEqual(found(doc("Costs 5 €")), ["nodes.l.text"]);
  assert.deepEqual(found(doc("Costs \\$5, 20 °C")), []);
  // A PNG is in English
  assert.deepEqual(found(doc("x", { title: { en: "Heat", zh: "热" } })), []);
});

test("every --set counts", () => {
  const run = (...set: string[]) => spawnSync(process.execPath, ["packages/core/src/cli.ts", "compute", "-", "10*a + b", ...set], { cwd: new URL("../../..", import.meta.url), input: JSON.stringify(doc("x", { params: { a: { value: 1, hidden: true }, b: { value: 1, hidden: true } } })), encoding: "utf8" }).stdout;
  assert.match(run("--set", "a=2", "--set", "b=3"), /\b23\b/);
  assert.match(run("--set", "a=2,b=3", "--set", "a=4"), /\b43\b/);
});

test("symbols without dollar signs are maths, names of files and of code are not", () => {
  const spans = (s: string) => mathSpans(s).map((p) => (p.t === "tex" ? `[${p.s}]` : p.s)).join("");
  assert.equal(spans("It tilts because K_12 is nonzero"), "It tilts because [K_{12}] is nonzero");
  assert.equal(spans("omega_1, x_{node,1} and $v_0$"), "[\\omega_{1}], [x_{node,1}] and [v_0]");
  assert.equal(spans("my_file.x_1 a_b_c f_1(path) x_max(row_2)"), "my_file.x_1 a_b_c f_1(path) x_max(row_2)");
  assert.equal(spans("Partial sum S_N(x) of v_0(t, x_1)"), "Partial sum [S_{N}(x)] of [v_{0}(t, x_{1})]");
  assert.equal(spans("Torque M = r x F about the bolt"), "Torque [M = r \\times F] about the bolt");
  assert.equal(spans("M = R F sin(angle)"), "[M = R F \\sin(\\text{angle})]");
  assert.equal(spans("the case x = L a wall stands there"), "the case [x = L] a wall stands there");
  assert.equal(spans("coordinates q = [y_G, theta]^T about G"), "coordinates [q = [y_{G}, \\theta]^{T}] about G");
  assert.equal(spans("spring k at x = L/6 (d_1 = L/6 - x_G) and 2k at x = L (d_2 = L - x_G)."), "spring k at [x = L/6] ([d_{1} = L/6 - x_{G}]) and 2k at [x = L] ([d_{2} = L - x_{G}]).");
  assert.equal(spans("K_12 = kd_1 + 2kd_2"), "[K_{12} = kd_{1} + 2kd_{2}]");
  for (const s of ["917 kg/m^3 of ice", "speed = distance/time", "9.8 m/s^2", "W(0.01) and/or x-y", "a 3-4 week stay", "the C=O bond", "https://example.org/?x=1&y=2"]) assert.equal(spans(s), s);
  assert.equal(math("a = 1, \\quad b = 2").match(/data-t="part"/g)?.length, 2);
  assert.ok(!math("f(x, y) = 1, 2, 3").includes('data-t="part"'));
  assert.equal(spans("Open x_1.json"), "Open x_1.json");
  const doc = { id: "x", title: "T", about: "The node x_{node,1} moves", nodes: {} } as unknown as StemDoc;
  assert.ok(!check(doc).issues.some((i) => i.path === "about" && i.level === "error"));
  assert.equal(plainMaths("Mode x_1"), "Mode x₁");
});

test("a line breaks between equations, and never inside a short formula", () => {
  assert.doesNotMatch(math("d_1 = L/6 - x_G"), /<wbr>/);
  assert.match(math("a_{11} = 3k + 2m,\\ K_{12} = kd_1 + 2kd_2"), /<\/span><wbr><span data-t="part">/);
});

test("a subscript that names a quantity of the model still shows its value", () => {
  const doc = { stem: 1, id: "x", title: "T", params: { h: { value: 2, min: 1, max: 3 } }, about: "Here x_{h} and T_{hot}", nodes: {} } as unknown as StemDoc;
  const about = Object.values(new Stem(doc).block.about)[0];
  assert.equal(about.filter((p) => p.t === "value").length, 1);
  assert.equal(about.filter((p) => p.t === "tex").length, 1);
});

test("currency units format with prefix symbols and grouped digits below 1e9", () => {
  const more = {
    params: {
      mA: { value: 150, min: 50, max: 500, step: 10, unit: "$/mo" },
      bal: { value: 393700, hidden: true, unit: "$" },
      debt: { value: -72000, hidden: true, unit: "$" },
      euro: { value: 125000, hidden: true, unit: "€" },
      pound: { value: 4500, hidden: true, unit: "£" },
      rupiah: { value: 500000, hidden: true, unit: "Rp" },
      usd: { value: 393700, hidden: true, unit: "USD" },
      huge: { value: 2.5e9, hidden: true, unit: "$" },
    },
  };
  assert.equal(says("{mA}", more), "$150/mo");
  assert.equal(says("{bal:4}", more), "$393,700");
  assert.equal(says("{bal:3}", more), "$394,000");
  assert.equal(says("{debt:3}", more), "−$72,000");
  assert.equal(says("{euro:3}", more), "€125,000");
  assert.equal(says("{pound:4}", more), "£4,500");
  assert.equal(says("{rupiah:3}", more), "Rp500,000");
  assert.equal(says("{usd:4}", more), "393,700\u202fUSD");
  assert.equal(says("{huge:3}", more), "$2.50×10⁹");
  // Avoid duplicate prefix symbol when author writes ${bal}
  assert.equal(says("Gap \\${bal:4}", more), "Gap $393,700");
  assert.equal(says("Save \\${mA}/mo", more), "Save $150/mo");
  // Indonesian locale uses dot grouping and comma decimals
  const idMore = {
    vars: {
      small: { expr: "1234", unit: "Rp" },
      frac: { expr: "1234.5", unit: "Rp" },
      big: { expr: "393700", unit: "Rp" },
      neg: { expr: "-72000", unit: "Rp" },
      idr: { expr: "1234", unit: "IDR" },
    },
  };
  assert.equal(says("{small:4}", idMore, "id"), "Rp1.234");
  assert.equal(says("{frac:5}", idMore, "id"), "Rp1.234,5");
  assert.equal(says("{big:4}", idMore, "id"), "Rp393.700");
  assert.equal(says("{neg:3}", idMore, "id"), "−Rp72.000");
  assert.equal(says("{idr:4}", idMore, "id"), "1.234\u202fIDR");
});

test("unbraced multi-letter TeX subscripts render like braced text subscripts", () => {
  assert.equal(math("f_obs"), math("f_{\\text{obs}}"));
  assert.equal(math("d_app"), math("d_{\\text{app}}"));
  assert.equal(math("v_rel^2"), math("v_{\\text{rel}}^2"));
  assert.equal(plainMaths("$d_app$ and $v_0$ and $M_z$"), "dₐₚₚ and v₀ and M_z");
  assert.equal(math("v_x t"), math("v_{x} t"));
  assert.equal(math("\\theta_\\alpha"), math("\\theta_{\\alpha}"));
});

test("floating-point pole and critical-angle rounding noise snaps to 0 while keeping atomic scales", () => {
  const snell = {
    params: {
      depth: { value: 2, min: 0.5, max: 4, unit: "m" },
      n: { value: 2, min: 1.1, max: 2 },
      th1: { value: 30, min: 5, max: 65, unit: "deg" },
    },
    vars: {
      th1Rad: { expr: "th1 * pi / 180", unit: "rad" },
      thCrit: { expr: "asin(1 / n) * 180 / pi", unit: "deg" },
      th2: { expr: "th1 >= thCrit ? 90 : asin(min(1, n * sin(th1Rad))) * 180 / pi", unit: "deg" },
      th2Rad: { expr: "th2 * pi / 180", unit: "rad" },
      xHit: { expr: "depth * tan(th1Rad)", unit: "m" },
      dApp: { expr: "th1 >= thCrit ? 0 : xHit / tan(th2Rad)", unit: "m" },
      direct: { expr: "xHit / tan(asin(1))", unit: "m" },
      negPole: { expr: "-xHit / tan(pi/2)", unit: "m" },
      charge: { expr: "1.602e-19 * 1", unit: "C" },
      lattice: { expr: "2.82e-10 * 1", unit: "m" },
    },
  };
  assert.equal(says("{dApp:2}", snell), "0\u202fm");
  assert.equal(says("{direct:2}", snell), "0\u202fm");
  assert.equal(says("{negPole:2}", snell), "0\u202fm");
  assert.equal(says("{charge}", snell), "1.60×10⁻¹⁹\u202fC");
  assert.equal(says("{lattice}", snell), "2.82×10⁻¹⁰\u202fm");
  // Genuine small apparent depth just below critical angle is preserved
  const nearCrit = structuredClone(snell);
  nearCrit.params.n.value = 1.999;
  assert.match(says("{dApp:2}", nearCrit), /^0\.037\u202fm$/);
});
