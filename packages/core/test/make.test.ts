import { unpressed } from "../src/make.ts";
/** A whole block from a model, a scene and a short lesson. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { check, ends, lessonGaps, mend, relearned, written } from "../src/node.ts";
import { Stem, type StemDoc } from "../src/index.ts";
import { asked } from "../src/asked.ts";
import { Timing } from "../src/timing.ts";
import { asMaths, unitOnce } from "../src/wording.ts";

const skill = readFileSync(new URL("../../../skills/stemblocks/SKILL.md", import.meta.url), "utf8");
const example = () => JSON.parse(/```json\n([\s\S]*?)```/.exec(skill)![1]) as Record<string, any>;
const beat = (d: StemDoc, id: string) => d.story!.find((b) => b.id === id)!;

test("the example of the skill is a whole lesson without any fault", () => {
  const { doc, notes } = written(example());
  const r = check(doc);
  assert.deepEqual([notes, r.ok, r.issues, lessonGaps(doc)], [[], true, [], []]);
  assert.equal(doc.story!.length, 5);
  // A lesson may add a beat with parts that draw the reason. They are there in that beat and in no other
  const given = example();
  given.nodes.press = { type: "arrow", at: [0.2, "h", 0.3], vec: [0, "-h", 0], len: 1, tone: "force", label: "depth that presses" };
  given.lesson.why = { question: "Why does the jet slow down?", say: "The water above the hole pushes the jet out.", reveal: ["press"], parts: ["jet"], at: 0, until: 35 };
  const more = written(given).doc;
  const s = new Stem(more, { calm: true });
  const there = (id: string | null) => (s.goto(id), s.answer("skipped"), s.items().some((i) => i.node === "press"));
  assert.deepEqual([null, "look", "why", "compare", "rule"].map(there), [false, false, true, false, false]);
  assert.equal(beat(more, "why").title, "Why does the jet slow down?");
});

test("every beat sets every control, and the answer waits behind the question", () => {
  const { doc } = written(example());
  for (const b of doc.story!) assert.deepEqual(Object.keys(b.set!).sort(), ["beat", "d", "h0"], b.id);
  const [, first, second] = doc.story!;
  assert.deepEqual([first.ask!.set!.beat, first.set!.beat, second.set!.beat], [0, 1, 2]);
  // The tank is named in the reason
  assert.deepEqual(first.focus, ["water", "quarter", "tank"]);
  assert.match(first.say as string, /The level is now \{h\}\. The weight of the water above presses on the hole/);
  assert.equal(first.ask!.options!.filter((o) => o.right).length, 1);
  const c = beat(doc, "compare");
  assert.deepEqual([c.set!.d, c.pin!.set, c.focus], [0.08, { d: 0.04 }, undefined]);
  assert.match(beat(doc, "rule").say as string, /\$h_0\$ is the first level and \$g\$ is gravity\. Widen/);
  // Out of sight while the question waits, there after it, and there outside the story
  const s = new Stem(doc, { calm: true });
  const there = () => s.items().some((i) => i.node === "quarter" && !(i.t === "label" && i.alpha < 0.05));
  s.goto(null);
  assert.equal(there(), true);
  s.goto(first.id);
  assert.equal(there(), false);
  s.answer("skipped");
  assert.equal(there(), true);
  assert.ok(ends(s, 120).picture.width > 300);
});

test("a part that has its own `show` keeps it, and a name that is taken is not taken again", () => {
  const e = example();
  e.nodes.quarter.show = "t > 1";
  e.params.beat = { label: "Beat", value: 1, min: 0, max: 2 };
  const { doc } = written(e);
  assert.equal(doc.nodes.quarter.show, "beat_now >= 1 ? (t > 1) : 0");
  assert.equal(doc.story![0].set!.beat, 1);
});

test("a change of the lesson writes only its own beats anew", () => {
  const e = example();
  const { doc } = written(e);
  (doc.story![2] as { say: string }).say = "Mine.";
  const now = structuredClone(e.lesson);
  now.ideas[0].say = "Look here.";
  const next = relearned(doc, e.lesson, now);
  assert.match(next.story![1].say as string, /^Look here\./);
  assert.equal(next.story![2].say, "Mine.");
  assert.deepEqual([next.story!.map((b) => b.id), next.nodes, next.params, next.learn], [doc.story!.map((b) => b.id), doc.nodes, doc.params, doc.learn]);
});

test("slips are taken, not refused", () => {
  const e = example();
  const { title: _, params, ...rest } = e;
  rest.lesson.predict.wrong = ["Half"];
  rest.lesson.compare.set = { set: { d: 0.08 } };
  const { doc, notes } = written({ ...rest, parameters: JSON.stringify(params), notes: "for me", asks: ["x"] });
  assert.equal(doc.title, "After half of the time a quarter is left");
  assert.match(notes.join(), /^title: /);
  assert.ok(!("notes" in doc) && !("parameters" in doc) && doc.params!.h0);
  assert.equal(beat(doc, "compare").set!.d, 0.08);
  assert.throws(() => written({ ...rest, nodes: "{ a" }), /"nodes" is a text that is not JSON/);
});

test("lists come in any shape, the view frames itself, and counted things are whole", () => {
  const e = example();
  e.readouts = { h: "The level", v: { digits: 2 } };
  e.view = { mode: "2d", width: 3, center: [0, 1] };
  e.vars.full = { expr: "4*floor(3*h/h0)/2", label: "Full sixths" };
  e.lesson.look.say = "{full} sixths are full.";
  e.lesson.rule.symbols = { rho: "the density", "$h_0$": "the first level" };
  e.lesson.ideas[0].idea = "After half of the time only a quarter of the water in it is left and the jet is slow";
  const { doc, notes } = mend(written(e).doc);
  assert.deepEqual(doc.view, { mode: "2d" });
  assert.deepEqual(doc.readouts!.slice(0, 2), ["h", { expr: "v", digits: 2 }]);
  assert.match(doc.story![0].say as string, /^\{full:0\} sixths/);
  assert.match(notes.join(), /\{full\}: whole numbers/);
  assert.match(beat(doc, "rule").say as string, /\$\\rho\$ is the density and \$h_0\$ is the first level/);
  assert.equal(doc.story![1].title, "After half of the time only a quarter of the water in it is left and the jet is slow".split(" and ")[0]);
});

test("a scene without any colour gets one for the parts of each idea", () => {
  const e = example();
  for (const n of Object.values(e.nodes) as Record<string, unknown>[]) for (const k of ["tone", "color", "material"]) delete n[k];
  const grey = mend(written(e).doc);
  assert.ok(grey.report.ok);
  assert.ok(Object.values(grey.doc.nodes).some((n) => n.tone === "accent"));
  e.nodes.tank.tone = "muted";
  assert.equal(written(e).doc.nodes.water.tone, undefined);
});

test("what has one clear repair is repaired and told, and nothing else", () => {
  const e = example();
  e.nodes.water.note = "mine";
  e.lesson.look.say = "The [tank](tankk) is full, and [this](nothing_like_it) too.";
  e.lesson.ideas[0].show = ["level", "T", "no_such_thing"];
  e.readouts = [{ id: "h", expr: "h" }, "v"];
  e.checks.push({ about: "It starts full", expr: "h", equals: "h0", with: { t: 0 } }, { about: "A full tank at first", expr: "h", equals: "h0", set: { h0: 1.2 }, at: 0 });
  const { doc, notes, report } = mend(written(e).doc);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const said = notes.join("\n");
  for (const part of [/nodes\.water\.note/, /"tankk" goes to "tank"/, /"nothing_like_it" is plain words/, /readouts: "T" added/, /"no_such_thing" taken out/, /checks\.1: the moment/, /checks\.2\.set is now with/]) assert.match(said, part);
  assert.match(doc.story![0].say as string, /^The \[tank\]\(tank\) is full, and this too\.$/);
  // `t` where a pure number is meant, and a word for a unit
  const time = example();
  time.params.one = { value: 1, unit: "m", hidden: true };
  Object.assign(time.vars, { way: { expr: "one*2*t^2", label: "Way", unit: "m" }, n: { expr: "floor(3*h/h0)", label: "Parts", unit: "parts" } });
  const good = mend(written(time).doc);
  assert.equal(good.report.ok, true, JSON.stringify(good.report.issues));
  const { way, n } = good.doc.vars as Record<string, { expr: string; unit?: string }>;
  assert.deepEqual([way.expr, n.unit], ["one*2*(t/t_unit)^2", undefined]);
  // A test that stands in the story goes to its idea
  const lost = written(example()).doc;
  const was = lost.learn![0].holds;
  delete lost.learn![0].holds;
  (lost.story![1] as unknown as Record<string, unknown>).holds = was;
  assert.equal(mend(lost).doc.learn![0].holds, was);
  // Physics is told and stays
  const wrong = example();
  wrong.states.h.rate = "-2*(d/D)^2*v";
  const after = mend(written(wrong).doc);
  assert.equal(after.report.ok, false);
  assert.equal(after.doc.states!.h.rate, "-2*(d/D)^2*v");
});

test("the pale case has the name of its setting, charts stay, and the rule stands at the end of the run", () => {
  const e = example();
  e.lesson.compare.label = "Wide hole";
  e.lesson.look.show = ["level", "T"];
  const { doc } = written(e);
  const c = beat(doc, "compare"), r = beat(doc, "rule");
  assert.equal(c.pin!.label, "Width of the hole = 0.04 m");
  assert.deepEqual([c.show, r.show!.includes("level"), r.at, r.until], [["level"], true, 35, 35]);
  assert.deepEqual(doc.story![0].show, ["T"], "what an idea leads to is not there before the question");
  // Without `until` the run is measured, also when its length is a formula
  delete e.lesson.ideas[1].until;
  assert.ok(Math.abs((beat(written(e).doc, "rule").at as number) - 45.15) < 0.1);
  // and an idea plays to the end, with the chart of what it shows
  const idea = written(e).doc.story![2];
  assert.ok(Math.abs((idea.until as number) - 45.15) < 0.1);
  e.lesson.ideas[1].show = ["h"];
  assert.deepEqual(written(e).doc.story![2].show, ["h", "level"]);
  // Helpers that were written as shown formulas
  const helped = example();
  helped.equations = { half: "h0/2", v: "sqrt(2*g*h)" };
  const moved = written(helped).doc;
  assert.deepEqual([moved.equations, (moved.vars!.half as { expr: string }).expr, (moved.vars!.v as { expr: string }).expr], [undefined, "h0/2", "sqrt(2*g*max(h, 0))"]);
  // A choice goes by the name of its button
  e.params.d.options = [{ value: 0.04, label: "Narrow hole" }, { value: 0.06, label: "Hole" }, { value: 0.08, label: "Wide hole" }];
  assert.equal(beat(written(e).doc, "compare").pin!.label, "Narrow hole");
});

test("a unit stands once, and formulas in the words are maths", () => {
  const unit = (n: string) => ({ M: "N*m", angle: "deg", v: "m/s" })[n];
  assert.equal(unitOnce("{angle} degrees, {M} N m, {v:2} m/s. {2*v|m/s} m/s, {v} metres", unit), "{angle}, {M}, {v:2}. {2*v|m/s}, {v} metres");
  const known = new Set(["b", "n", "R", "F", "H", "v"]);
  const both = (s: string) => asMaths(s, known);
  assert.equal(both("area pi f(x)^2, width b/n. The line x/2."), "area $\\pi f(x)^{2}$, width $b/n$. The line $x/2$.");
  assert.equal(both("r x F is R F sin(angle)"), "$r \\times F$ is $R F \\sin(\\text{angle})$");
  const titled = example();
  titled.lesson.ideas[0].title = "A slice has the area pi r^2";
  assert.equal(mend(written(titled).doc).doc.story![1].title, "A slice has the area π r²");
  assert.equal(both("v = F/(1 - b/n) here"), "v = F/(1 - b/n) here", "no piece of a longer formula");
  for (const s of ["g is 9.81 m/s^2, 5 m^2 at 20 mm/s", "a plan B is 1/2 + 1/3 of 8 discs", "$x^2$ and {v^2|m^2/s^2}", "the area R F sin of the angle"]) assert.equal(both(s), s);
});

/** A film in three parts: a bar that stands, pieces that appear at 4, and a ball that moves from 8 to 12 */
const film = () => ({
  title: "How pieces are counted", about: "Watch the pieces.",
  params: { n: { label: "Number of pieces", value: 4, min: 2, max: 40, step: 1 }, H: { label: "Gap between the plates", value: 2, min: 1, max: 8, unit: "m" } },
  vars: { Vn: { expr: "n*H", label: "Sum", unit: "m" }, V: { expr: "H*3", label: "Exact", unit: "m" } },
  time: { duration: 12 },
  nodes: {
    bar: { type: "box", at: [0, 0, 0], size: ["H", 1, 1], tone: "muted" },
    bits: { type: "box", at: [0, 2, 0], size: [1, 1, 1], show: "t >= 4", tone: "accent" },
    ball: { type: "sphere", at: ["clamp(t - 8, 0, 4)", 4, 0], r: 0.3, tone: "force" },
  },
  readouts: ["V", "Vn"],
  lesson: {
    look: { say: "A bar.", until: 4 },
    ideas: [
      { idea: "The bar is whole.", because: "Nothing cuts it.", until: 4, parts: ["bar"] },
      { idea: "It is cut into pieces.", because: "A blade goes through.", say: "There are {V} in all with {n} pieces.", parts: ["bits"], until: 8 },
      { idea: "The ball moves over.", because: "It is pushed.", parts: ["ball"], until: 12 },
      { idea: "Once it has stopped, all is counted.", because: "Nothing is left.", parts: ["ball"], until: 12 },
    ],
    compare: { say: "More pieces.", set: { n: 8 }, against: { n: 2 } },
    rule: { say: "This equation gives them. Each piece counts once.", try: "Set n to 4. What changes?" },
  } as Record<string, any>,
}) as Record<string, any>;

test("steps play one piece of the run after the other, and what is over stays", () => {
  const { doc } = written(film());
  const spans = doc.story!.map((b) => [b.at, b.until]);
  assert.deepEqual(spans, [[0, 4], [0, 4], [4, 8], [8, 12], [12, 12], [3.96, 12], [12, 12]], "two cases play together from where something begins to move");
  // Without any time from the author the parts tell when
  const e = film();
  for (const i of e.lesson.ideas) delete i.until;
  const free = written(e).doc.story!;
  assert.deepEqual([free[2].at, free[3].at, free[3].until], [4, 8, 12]);
  // A moment of the author counts
  e.lesson.ideas[2].at = 9;
  assert.equal(written(e).doc.story![3].at, 9);
  // Another setting is another run
  const other = film();
  other.lesson.ideas[2].set = { n: 20 };
  delete other.lesson.ideas[2].parts;
  assert.equal(written(other).doc.story![3].at, 0);
});

test("a result waits for its step, and the value that fits the control is the one that is told", () => {
  const { doc } = written(film());
  assert.deepEqual(doc.readouts, [{ expr: "V", show: "t >= 4" }, "Vn"]);
  assert.match(beat(doc, doc.story![2].id).say as string, /\{Vn\} in all with \{n\} pieces/);
});

test("the rule promises no equation that is not there, and starts from another setting than the one to try", () => {
  const r = beat(written(film()).doc, "rule");
  assert.doesNotMatch(r.say as string, /equation/);
  assert.notEqual(r.set!.n, 4);
  assert.ok(r.show!.includes("n"));
  const e = film();
  e.equations = { all: { tex: "V = nH" } };
  const with_ = beat(written(e).doc, "rule");
  assert.ok(with_.show!.includes("all"));
  assert.match(with_.say as string, /This equation/);
});

test("the answer shows the case that was asked", () => {
  const ask = (question: string, more: object = {}) => ({ question, right: { text: "More", reply: "It grows." }, wrong: [{ text: "Less", reply: "No." }], ...more });
  const e = film();
  e.lesson.predict = ask("The gap is doubled. What happens to the sum?");
  const a = written(e).doc.story![1];
  assert.deepEqual([a.id, a.set!.H, a.ask!.set!.H, a.say], ["answer", 4, 4, "It grows."]);
  assert.ok(a.show!.includes("H") && a.show!.includes("Vn"));
  assert.equal(written(e).doc.story![2].set!.H, 2);
  // An idea that has this case is asked about itself
  e.lesson.ideas[1].set = { H: 4 };
  const moved = written(e).doc.story!;
  assert.deepEqual([moved.some((b) => b.id === "answer"), !!moved[2].ask, moved[2].set!.H], [false, true, 4]);
  // The author can name it
  const f = film();
  f.lesson.predict = ask("What now?", { set: { n: 12 } });
  assert.equal(written(f).doc.story![1].set!.n, 12);
  f.lesson.predict = ask("What now?");
  assert.ok(!written(f).doc.story!.some((b) => b.id === "answer"));
});

test("ideas with settings of their own get buttons, and an idea about one shape plays that one", () => {
  const e = film();
  e.lesson.ideas[1].set = { n: 2 };
  e.lesson.ideas[2].set = { n: 20 };
  assert.deepEqual((written(e).doc.cases as { label: string; set: object }[]).map((c) => [c.label, c.set]), [["As at first", { n: 4 }], ["Number of pieces = 2", { n: 2 }], ["Number of pieces = 20", { n: 20 }]]);
  const own = film();
  own.cases = [{ id: "a", label: "Shape 1 alone", watch: "One.", set: { n: 3 } }, { id: "b", label: "Shape 2 alone", watch: "Two.", set: { n: 5 } }];
  own.lesson.ideas[1].idea = "Each shape keeps its own rate.";
  own.lesson.ideas[2].set = "b";
  const s = written(own).doc.story!;
  assert.deepEqual([s[1].set!.n, s[2].set!.n, s[3].set!.n], [4, 3, 5]);
});

test("a sentence that names one control and one value is a setting", () => {
  const params = { N: { label: "Highest harmonic", value: 5, min: 1, max: 40 }, H: { label: "Gap", value: 10, min: 4, max: 30 }, u: { label: "Sideways push", value: 0, min: 0, max: 4 }, wave: { label: "Wave", value: 0, options: [{ value: 0, label: "square" }, { value: 2, label: "triangle: soft" }] }, g: { value: 9.81, hidden: true } };
  const of = (s: string) => asked(s, params, {});
  assert.deepEqual(of("Raise N from 5 to 40."), { N: 40 });
  assert.deepEqual(of("The gap H is doubled. Does it get 2 times or 4 times longer?"), { H: 20 });
  assert.deepEqual(of("It gets a sideways push of 1.5 m/s."), { u: 1.5 });
  assert.deepEqual(of("Set the push to zero, then switch to the triangle."), { u: 0, wave: 2 });
  for (const s of ["Does the gap become 3 times wider?", "The square wave jumps.", "Set N to 400.", "What is the torque?"]) assert.deepEqual(of(s), {}, s);
});

test("a swing has no end, and a run that does not compile is left alone", () => {
  const swing = new Timing({ stem: 1, id: "s", title: "S", about: "", params: {}, states: { x: { init: 1, rate: "v", unit: "m" }, v: { init: 0, rate: "-9*x/(1*1)", unit: "m" } }, time: { duration: 20 }, nodes: {} } as never);
  if (swing.known) assert.equal(swing.swings({}), true);
  assert.equal(new Timing({ stem: 1, id: "s", title: "S", about: "", nodes: { a: { type: "box", at: ["q", 0, 0] } } } as never).lasts(), undefined);
});
test("the opening plays by itself, so its words do not ask to press play", () => {
  assert.equal(unpressed("Two springs hold the beam. Press play and watch both springs."), "Two springs hold the beam. Watch both springs.");
  assert.equal(unpressed("A flat region. Press play: it turns once."), "A flat region. It turns once.");
  assert.equal(unpressed("Drag the scene to turn it, and press play."), "Drag the scene to turn it.");
  assert.equal(unpressed("The beam rests on two springs. Release it and watch both ends."), "The beam rests on two springs. Watch both ends.");
  assert.equal(unpressed("A ball is thrown."), "A ball is thrown.");
});

test("asked does not misread equations like az - p = 90 as setting p = 90", () => {
  const params = {
    F: { label: "Force magnitude", value: 100, min: 10, max: 200 },
    R: { label: "Wrench length", value: 0.3, min: 0.1, max: 0.5 },
    az: { label: "Force azimuth", value: 110, min: -180, max: 180 },
    el: { label: "Force elevation", value: 25, min: -90, max: 90 },
    p: { label: "Wrench direction", value: 20, min: -180, max: 180 },
  };
  assert.deepEqual(asked("The wrench stays horizontal while the force is tilted upward by 25°, keeping az − p = 90°. What happens to the torque magnitude M?", params, {}), {});
  assert.deepEqual(asked("Keeping az - p = 90 and 2*p = 40, what changes?", params, {}), {});
  assert.deepEqual(asked("Set p = 45 and el = -10.", params, {}), { p: 45, el: -10 });
});

test("titles never truncate mid-phrase on between X and Y or short noun pairs", () => {
  const e = example();
  e.lesson.ideas[0].idea = "The size of the torque equals the area of the parallelogram between r and F.";
  e.lesson.ideas[1].idea = "Each harmonic adds finer detail to approximate the flat regions and steep jumps.";
  const { doc } = written(e);
  assert.equal(doc.story![1].title, "The size of the torque equals the area of the parallelogram between r and F");
  assert.equal(doc.story![2].title, "Each harmonic adds finer detail to approximate the flat regions and steep jumps");
});

test("focused parts that appear late advance the step start even if an unrelated check has a slip", () => {
  const e = film();
  // Add an unrelated slip in checks (like r2/19-revolution-d) so Timing must tolerate it
  e.checks = [{ about: "bad", test: "1 == 1" }];
  e.lesson.ideas = [
    { idea: "The bar stands first.", because: "Nothing moves yet.", parts: ["bar"], until: 4 },
    { idea: "The pieces appear later.", because: "A blade cuts them.", parts: ["bits"], set: { n: 20 }, at: 0, until: 8 },
  ];
  const { doc } = written(e);
  assert.equal(doc.story![2].at, 4);
  assert.equal(doc.story![2].until, 8);
});

test("side-by-side compare beats never call the pinned case pale, and rule symbols clean escaped quotes", () => {
  const e = example();
  e.lesson.compare.beside = true;
  e.lesson.compare.say = "Look at the pale bar next to the strong one. The pale flow is slower (pale copy).";
  e.lesson.rule.tex = "(\\\\mathbf{K} - \\\\lambda \\\\mathbf{M}) v = 0";
  e.lesson.rule.symbols = { '"\\\\lambda"': "the squared angular frequency" };
  const { doc } = written(e);
  const c = beat(doc, "compare");
  assert.doesNotMatch(c.say as string, /\bpale\b/i);
  assert.match(c.say as string, /other bar next to the current one/);
  const r = beat(doc, "rule");
  assert.match(r.say as string, /\$\\lambda\$ is the squared angular frequency/);
  assert.doesNotMatch(r.say as string, /\\\\lambda|"\\lambda/);
});

test("rule symbol explanations deduplicate equivalent TeX spellings of the same symbol", () => {
  const e = example();
  e.lesson.rule.tex = "f_{\\text{obs}} = f_0 \\frac{c}{c - v_r}";
  e.lesson.rule.symbols = {
    c: "the speed of sound",
    f_0: "the true siren frequency",
    "f_{\\text{obs}}": "the frequency heard by the listener",
    v_r: "the ambulance speed toward the listener",
    f_obs: "the frequency heard by the listener",
    "f_{0}": "duplicate true frequency",
  };
  const say1 = beat(written(e).doc, "rule").say as string;
  assert.equal(say1.match(/frequency heard by the listener/g)?.length, 1);
  assert.equal(say1.match(/\$f_0\$/g)?.length, 1);
  assert.doesNotMatch(say1, /\$f_obs\$/);
  assert.doesNotMatch(say1, /duplicate true frequency/);

  // Reversed order still keeps the \text{} spelling and lists it only once
  const e2 = example();
  e2.lesson.rule.symbols = {
    f_obs: "the frequency heard by the listener",
    v_r: "the speed toward the listener",
    "f_{\\text{obs}}": "the frequency heard by the listener",
  };
  const say2 = beat(written(e2).doc, "rule").say as string;
  assert.equal(say2.match(/frequency heard by the listener/g)?.length, 1);
  assert.match(say2, /\$f_\{\\text\{obs\}\}\$/);
});
