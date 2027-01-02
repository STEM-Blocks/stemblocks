import assert from "node:assert/strict";
import test from "node:test";
import { compileBlock, Stem, type StemDoc } from "../src/index.ts";
import { copyEnv } from "../src/expr.ts";
import { layout } from "../src/chart.ts";
import { lessonGaps } from "../src/lesson.ts";
import { samplePlot } from "../src/plot.ts";
import { draw } from "../src/shots.ts";
import { math, texText } from "../src/text.ts";

const base = (): StemDoc => ({
  stem: 1,
  id: "demo",
  title: "A cart on a spring",
  about: "A cart rests on a spring. Change the mass or stiffness to see how the swing changes.",
  params: {
    m: { value: 2, min: 1, max: 6, label: "Mass", tex: "m", unit: "kg" },
    k: { value: 10, min: 5, max: 30, label: "Stiffness", tex: "k", unit: "N/m" },
    c: { value: 0.2, min: 0, max: 1, label: "Drag", tex: "c", unit: "N s/m" },
  },
  vars: {
    T: { expr: "2*pi*sqrt(m/k)", unit: "s", label: "Period" },
    x: { expr: "cos(2*pi*t/T)", unit: "mm", label: "Displacement" },
    h: { expr: "m/2", unit: "kg", tex: "h" },
  },
  time: { duration: 4 },
  nodes: { cart: { type: "box", at: ["x", 0, 0], size: [0.4, 0.3, 0.3], label: "Cart" } },
  plots: {
    disp: { y: [{ expr: "x", label: "Cart", unit: "mm" }], yLabel: "mm", xLabel: "s", xUnit: "s" },
  },
  checks: [{ about: "Period formula", expr: "T", equals: "2*pi*sqrt(m/k)" }],
  learn: [
    { idea: "A heavier cart swings more slowly.", because: "The same spring pushes more mass, so the cart gains speed more slowly.", beat: "why", holds: "T > 4" },
    { idea: "The light cart swings faster.", because: "It needs less push for the same gain in speed, so it turns round sooner.", beat: "compare", holds: "T > 4" },
  ],
  story: [
    { id: "look", title: "First look", at: 0, until: 4, set: { m: 2 }, show: ["disp"], say: "The cart swings back and forth." },
    {
      id: "guess", title: "Heavier cart", at: 0, until: 4, set: { m: 6 },
      ask: {
        question: "The mass triples. Will the swing be slower or faster?",
        set: { m: 2 },
        options: [
          { text: "Slower", right: true, reply: "More mass takes longer to turn round." },
          { text: "Faster", reply: "More mass slows the swing." },
        ],
      },
      show: ["disp"],
      say: "With mass {m}, one swing takes {T}.",
    },
    { id: "why", title: "Why it slows", at: 0, until: 4, set: { m: 6 }, show: ["disp"], say: "The same spring pushes more mass, so it turns more slowly." },
    { id: "compare", title: "Light and heavy", at: 0, until: 4, set: { m: 6 }, pin: { set: { m: 2 }, label: "Light cart" }, show: ["disp"], say: "The pale cart has mass 2 kg and swings faster." },
    { id: "rule", title: "Period rule", at: 0, until: 4, set: { m: 2 }, show: ["disp", "k"], say: "Find the stiffness $k$ that halves the period." },
  ],
}) as unknown as StemDoc;

test("lessonGaps passes on a clean lesson", () => {
  assert.deepEqual(lessonGaps(base()), []);
});

test("lessonGaps catches pale mismatch against pin label and set value", () => {
  const d1 = base();
  d1.story![3] = {
    id: "compare", title: "Without block", at: 0, until: 4, set: { m: 0 },
    pin: { set: { m: 2 }, label: "With block" }, show: ["disp"],
    say: "The pale cart has no block on it.",
  };
  assert.match(lessonGaps(d1).join("\n"), /pale case has no block.*With block/);

  const d2 = base();
  d2.story![3] = {
    id: "compare", title: "Compare", at: 0, until: 4, set: { m: 6 },
    pin: { set: { m: 2 }, label: "Mass 2" }, show: ["disp"],
    say: "The pale cart has mass 6, the bright one has mass 2.",
  };
  assert.match(lessonGaps(d2).join("\n"), /pale case has m = 6.*pin.*m = 2/);
});

test("lessonGaps catches unexplained math symbol, still watch beat, silent param change, about spoiler, missing last slider, and modes without cases", () => {
  const d = base();
  d.about = "A cart rests on a spring. Adding mass makes it swing slower.";
  d.story![0].until = 0;
  d.story![0].say = "Watch the cart swing back and forth.";
  d.story![2].set = { m: 6, c: 0 };
  d.story![4].show = ["disp"];
  d.story![4].say = "The rule is $T = I_1 \\sqrt{h/k}$. Now find the stiffness $k$ that halves the period.";
  d.plots!.shapes = { over: { s: [0, 1] }, y: [{ expr: "s", label: "Mode 1" }, { expr: "1-s", label: "Mode 2" }] };

  const gaps = lessonGaps(d).join("\n");
  assert.match(gaps, /I_1/);
  assert.match(gaps, /stands still/);
  // The page says by itself what a beat changed, so one setting more is no request
  assert.doesNotMatch(gaps, /without naming it/);
  assert.match(gaps, /gives away the right option "Slower"/);
  assert.match(gaps, /last beat "rule".*no control.*"k"/);
  assert.match(gaps, /names two modes.*no `cases`/);
});

test("axis label equal to unit is not duplicated as mm (mm)", () => {
  const d = base();
  const s = new Stem(d, { calm: true });
  const plot = s.block.plots[0];
  const curves = samplePlot(plot, s.sim, copyEnv(s.env));
  const [chart] = layout([{ plot, curves }], 420, { doc: s.block.doc, locale: "en" });
  assert.equal(chart.yName, "mm");
  assert.equal(chart.xName, "s");
});

test("\\sym{tension} renders as tension, not t_ension, while subscripted symbols stay intact", () => {
  const naive = (n: string) => n.replace(/^([A-Za-z])(\w+)$/, "$1_{$2}");
  assert.equal(texText("\\sym{tension}", naive), "tension");
  assert.doesNotMatch(math("\\sym{tension}", naive), /<sub>/);
  assert.equal(texText("\\sym{theta}", naive), "θ");
  assert.equal(texText("\\sym{v0}", naive), "v₀");
  assert.equal(texText("\\sym{k1}", naive), "k₁");
  assert.equal(texText("\\sym{vmax}", naive), "vₘₐₓ");
  assert.equal(texText("\\sym{tension}{T}", naive), "T");
});

test("draw with beats: true returns each beat with live numbers filled in", () => {
  const d = base();
  const s = new Stem(d, { calm: true });
  const r = draw(s, { beats: true, width: 240 });
  assert.equal(r.beats?.length, 5);
  assert.match(r.beats![1], /With mass 6\.00\u202fkg, one swing takes 4\.87\u202fs/);
  assert.match(r.beats![1], /Q: The mass triples/);
  assert.match(r.beats![1], /Slower\*/);
});
