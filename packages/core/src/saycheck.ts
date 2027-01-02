/**
 * The check of numbers and timing in the story: "it settles at {h}" while h still moves shows a wrong number until the run
 * is over; ask.set vs beat.set contradictions; steps that open before focused parts appear or frozen on launch text; and
 * redundant fraction tautologies. Reads English only.
 */
import { beatSpan, isStill, type Block } from "./block.ts";
import { parse } from "./expr.ts";
import { endsIn } from "./early.ts";
import { settingsAt } from "./guess.ts";
import { light } from "./look.ts";
import { Sim, tryCompile } from "./model.ts";
import { comparisons, emptyHolds } from "./proof.ts";
import { SceneRunner, type Item } from "./scene.ts";
import { partText, pick, type Part } from "./text.ts";
import type { Issue, Text } from "./types.ts";

/** Each `holds` is true at the end of its beat, with the settings of that beat. */
function* holdsIssues(b: Block, out: Issue[]): Generator<void, void> {
  for (const [i, l] of (b.doc.learn ?? []).entries()) {
    const at = b.say.findIndex((s) => s.beat.id === l.beat);
    const f = b.learn[i]?.holds;
    if (l.holds === undefined || !f || at < 0) continue;
    const path = `learn.${i}.holds`;
    const ast = parse(l.holds);
    const empty = emptyHolds(b.doc, ast);
    if (empty) {
      out.push({ level: "error", path, message: empty, hint: 'Compare a value of the model with what the task or common knowledge says, such as "speed(0) < 0.01*vmax" for "it stands still at the wall"' });
      continue;
    }
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, at))) sim.set(n, v);
    yield* sim.prepare();
    const end = beatSpan(b.say[at].beat, b.doc.time ? sim.duration : 0)[1];
    sim.at(end);
    if (f(sim.e) > 0) continue;
    const say = (v: number) => (Number.isNaN(v) ? "no number" : String(+v.toPrecision(4)));
    const value = (a: Parameters<typeof tryCompile>[0]) => tryCompile(a, b.program.scope, path, [])?.f(sim.e) ?? NaN;
    const wrong = comparisons(ast)?.find((c) => !(value(c.all) > 0));
    const all = wrong?.all;
    const exact = all !== undefined && all.k === "bin" && all.op === "==";
    out.push({ level: "error", path, message: `"${l.holds}" is false at the end of beat "${l.beat}"${b.doc.time ? ` (t = ${+end.toPrecision(4)})` : ""}${wrong ? `: the left side is ${say(value(wrong.a))}, the right side is ${say(value(wrong.b))}` : ""}. So the picture of this beat does not show the idea`, hint: exact ? 'Two worked out numbers are hardly ever equal to the last digit. Write "abs(a - b) < 0.01*abs(b)"' : "Repair the model or the settings of the beat. Change `holds` only if it says something else than the idea" });
  }
}

const LEAST = "least|lowest|smallest|slowest|minimum";
const MOST = "greatest|highest|largest|fastest|most|maximum";
/** "The speed is least", "the ball is slowest" */
const EXTREME = new RegExp(`\\b([a-z]+) (?:is|are|gets|becomes) (?:at (?:its|a) )?(?:(${LEAST})|(${MOST}))\\b`, "i");
/** So many moments of a run are looked at for its least and its greatest value */
const LOOKS = 400;

/** A step that says where a value is least or greatest, and names the value, ends at that moment and not at another. */
function* extremeIssues(b: Block, out: Issue[]): Generator<void, void> {
  for (const [i, { beat, words }] of b.say.entries()) {
    const title = pick(beat.title ?? "");
    const m = EXTREME.exec(title);
    if (!m || beat.until === undefined || beat.play === false) continue;
    const word = /^(?:slow|fast)est$/i.test(m[2] ?? m[3]) ? /speed|velocity/i : new RegExp(`\\b${m[1]}\\b`, "i");
    // The value is named by itself, as {speed}, and its label has the word of the title
    const src = (words[""] ?? words.en ?? []).flatMap((p) => (p.t === "value" && word.test(`${p.src} ${pick((b.doc.vars?.[p.src] as { label?: Text } | undefined)?.label ?? b.doc.states?.[p.src]?.label ?? "")}`) ? [p] : []))[0];
    if (!src) continue;
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, i))) sim.set(n, v);
    yield* sim.prepare();
    const sign = m[2] ? 1 : -1;
    const value = (t: number) => (sim.at(t), src.f(sim.e));
    const all = Array.from({ length: LOOKS + 1 }, (_, k) => value((sim.duration * k) / LOOKS));
    if (!all.every(Number.isFinite)) continue;
    const best = all.reduce((a, v, k) => (sign * v < sign * all[a] ? k : a), 0);
    const reach = Math.max(...all) - Math.min(...all);
    // At an end of the run nothing turns there
    if (best === 0 || best === LOOKS || Math.abs(value(beat.until) - all[best]) <= 0.02 * reach) continue;
    const until = +((sim.duration * best) / LOOKS).toPrecision(3);
    const from = beat.at ?? 0;
    const at = from < until ? from : +Math.max(0, until - Math.max(beat.until - from, sim.duration / 4)).toPrecision(3);
    out.push({ level: "warning", path: `story.${i}`, message: `"${title}" is about t = ${until}, where {${src.src}} is ${partText(src, (sim.at(until), sim.e), "en")}, but the step ends at ${beat.until} with ${partText(src, (sim.at(beat.until), sim.e), "en")}`, hint: `Write "at": ${at}, "until": ${until}` });
  }
}

/** Check whether ask.set and beat.set contradict an equation or parameter that the question explicitly holds fixed. */
function askSetIssues(b: Block, out: Issue[]): void {
  const params = b.doc.params ?? {};
  for (const [i, { beat }] of b.say.entries()) {
    if (!beat.ask?.set || !beat.set) continue;
    const base = settingsAt(b.doc, i);
    const askSet: Record<string, number> = { ...base, ...beat.ask.set };
    const changed = Object.keys(params).filter((k) => !params[k].hidden && typeof askSet[k] === "number" && typeof base[k] === "number" && askSet[k] !== base[k]);
    if (!changed.length) continue;
    const question = pick(beat.ask.question)
      .replace(/\\text\{([^}]*)\}/g, "$1")
      .replace(/[\$°]/g, "")
      .replace(/[−–]/g, "-");
    let flagged = false;
    // 1. Held equation: "keeping az - p = 90", "holding R = 0.3", "maintaining a + b = 10"
    const heldEq = /\b(?:keeping|holding|maintaining|while keeping)\s+([A-Za-z_]\w*(?:\s*[-+*/]\s*[A-Za-z0-9_]+)*)\s*=\s*(-?\d+(?:\.\d+)?|[A-Za-z_]\w*)/gi;
    for (const m of question.matchAll(heldEq)) {
      const [lhs, rhs] = [m[1].trim(), m[2].trim()];
      const involved = changed.filter((k) => new RegExp(`(?<![A-Za-z0-9_])${k}(?![A-Za-z0-9_])`).test(`${lhs} ${rhs}`));
      if (!involved.length) continue;
      let diffAst;
      let rhsAst;
      try {
        diffAst = parse(`(${lhs}) - (${rhs})`);
        rhsAst = parse(rhs);
      } catch {
        continue;
      }
      const diffFn = tryCompile(diffAst, b.program.scope, `story.${i}.set`, []);
      const rhsFn = tryCompile(rhsAst, b.program.scope, `story.${i}.set`, []);
      if (!diffFn || !rhsFn) continue;
      const evalWith = (vals: Record<string, number>) => {
        const sim = new Sim(b.program);
        for (const [n, v] of Object.entries(vals)) sim.set(n, v);
        sim.at(0);
        return { diff: diffFn.f(sim.e), rhs: rhsFn.f(sim.e) };
      };
      const before = evalWith(askSet);
      const after = evalWith(base);
      const scaleBefore = Math.max(1, Math.abs(before.rhs));
      const scaleAfter = Math.max(1, Math.abs(after.rhs));
      if (Math.abs(before.diff) <= 0.01 * scaleBefore && Math.abs(after.diff) > 0.05 * scaleAfter) {
        out.push({
          level: "warning", path: `story.${i}.set`,
          message: `The question holds "${lhs} = ${rhs}", which is true in ask.set but broken in story.${i}.set (where ${involved.map((k) => `${k} = ${base[k]}`).join(", ")})`,
          hint: `Keep ${involved.join(", ")} consistent with ask.set (${involved.map((k) => `${k}: ${askSet[k]}`).join(", ")})`,
        });
        flagged = true;
      }
    }
    if (flagged) continue;
    // 2. Explicitly held single parameter: "keeping p fixed" / "R stays constant"
    for (const k of changed) {
      const label = pick(params[k].label).replace(/\$[^$]*\$/g, "").trim();
      const names = [k, ...(label.length > 2 ? [label] : [])].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const fixedRe = new RegExp(`\\b(?:keeping|holding|with)\\s+(?:the\\s+)?(?:${names.join("|")})\\s+(?:fixed|constant|unchanged|the same)|\\b(?:${names.join("|")})\\s+(?:stays?|remains?)\\s+(?:fixed|constant|unchanged|the same)`, "i");
      if (fixedRe.test(question)) {
        out.push({
          level: "warning", path: `story.${i}.set`,
          message: `The question holds "${k}" constant, but ask.set has ${k} = ${askSet[k]} while story.${i}.set changes it to ${base[k]}`,
          hint: `Keep ${k}: ${askSet[k]} in story.${i}.set so the reveal matches the question`,
        });
      }
    }
  }
}

const itemShown = (i: Item): boolean => {
  if (i.t === "label") return i.alpha > 0.02;
  if (i.t === "line") return i.c[3] > 0.02;
  if (i.t === "mesh") {
    for (let k = 0; k < i.n; k++) if (i.c[k * 4 + 3] > 0.02) return true;
    return false;
  }
  return false;
};

/** Whether a node or one of its ancestors has a show or animated opacity expression. */
const canBeHidden = (b: Block, id: string): boolean => {
  const n = b.scene.byId.get(id);
  if (!n) return false;
  const checkNode = (nodeId: string) => {
    const raw = b.doc.nodes[nodeId] as Record<string, unknown> | undefined;
    return raw !== undefined && (raw.show !== undefined || typeof raw.opacity === "string");
  };
  return checkNode(id) || n.chain.some((c) => checkNode(c.id));
};

/** Round cleanly into [a, b] for beat start times. */
const cleanTime = (a: number, b: number): number => {
  if (a <= 0) return 0;
  for (let d = 0; d < 4; d++) {
    const v = Math.ceil(a * 10 ** d - 1e-9) / 10 ** d;
    if (v <= b) return v;
  }
  return +b.toPrecision(3);
};

/** A timed beat whose focused parts are ALL invisible at `at` and only appear strictly later replays an unrelated phase. */
function* focusTimingIssues(b: Block, out: Issue[]): Generator<void, void> {
  if ([...b.program.runs.values()].some((r) => r.slow)) return;
  for (const [i, { beat }] of b.say.entries()) {
    const focus = (beat.focus ?? []).filter((id) => b.scene.byId.has(id));
    if (!focus.length || isStill(beat) || beat.play === false) continue;
    // Fast path: if any focused node has no show/opacity expression, it is visible from t = 0
    if (!focus.every((id) => canBeHidden(b, id))) continue;
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, i))) sim.set(n, v);
    yield* sim.prepare();
    const [from, to] = beatSpan(beat, sim.duration);
    const span = to - from;
    if (!(span > 0)) continue;
    const runner = new SceneRunner(b.scene, sim);
    const focusSet = new Set(focus);
    const anyAt = (t: number): boolean => {
      sim.at(t);
      for (const it of runner.items({ theme: light, coarse: true, width: 10 })) {
        if (!itemShown(it)) continue;
        if (focusSet.has(it.node) || b.scene.byId.get(it.node)?.chain.some((c) => focusSet.has(c.id))) return true;
      }
      return false;
    };
    if (anyAt(from)) continue;
    // Sample to locate the first moment any focused part becomes visible
    const N = 25;
    let firstIdx = -1;
    for (let k = 1; k <= N; k++) {
      if (anyAt(from + (span * k) / N)) {
        firstIdx = k;
        break;
      }
    }
    if (firstIdx <= 1) continue;
    // Refine with a few bisection steps for an exact boundary
    let lo = from + (span * (firstIdx - 1)) / N;
    let hi = from + (span * firstIdx) / N;
    for (let step = 0; step < 5; step++) {
      const mid = (lo + hi) / 2;
      if (anyAt(mid)) hi = mid;
      else lo = mid;
    }
    const appears = cleanTime(lo, hi);
    if (appears > from + 0.2 * span && appears < to - 0.02 * span) {
      out.push({
        level: "warning", path: `story.${i}`,
        message: `None of the focused parts (${focus.join(", ")}) appear until t = ${appears}, so this step replays an earlier phase from t = ${from}`,
        hint: `Write "at": ${appears}, "until": ${+to.toPrecision(4)}`,
      });
    }
  }
}

const LAUNCH_TEXT = /\b(?:watch\s+(?:the\s+|a\s+|its\s+|it\s+)?(?:\[[^\]]*\]\([^)]*\)|[\w\s-]{0,28})\b(?:launch|leave the ground|start moving|begin)|release (?:it|the \w+))\b/i;
const START_TEXT = /\b(?:launch|leave the ground|from rest|release (?:it|the \w+))\b/i;

/** A step whose words ask the reader to watch a launch or release should start at t = 0 and play forward. */
function* launchTimingIssues(b: Block, out: Issue[]): Generator<void, void> {
  for (const [i, { beat }] of b.say.entries()) {
    const say = pick(beat.say);
    if (!LAUNCH_TEXT.test(say)) continue;
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, i))) sim.set(n, v);
    yield* sim.prepare();
    if (!(sim.duration > 0)) continue;
    if (isStill(beat)) {
      const end = beat.until !== undefined && beat.until > 0 ? beat.until : +Math.min(sim.duration, Math.max(1, sim.duration * 0.25)).toPrecision(3);
      out.push({
        level: "warning", path: `story.${i}`,
        message: `The step asks the reader to watch motion start, but it stands still at t = ${beat.at ?? 0}`,
        hint: `Write "at": 0, "until": ${end}`,
      });
    } else if ((beat.at ?? 0) > 0 && (beat.id === "look" || START_TEXT.test(say))) {
      const end = beat.until !== undefined && beat.until > 0 ? beat.until : +sim.duration.toPrecision(3);
      out.push({
        level: "warning", path: `story.${i}`,
        message: `The step describes the start of motion, but begins mid-run at t = ${beat.at}`,
        hint: `Write "at": 0, "until": ${end}`,
      });
    }
  }
}

const TAUT_FRAC = /\b(\d+\/\d+)\b[^.!?]{0,25}\b(?:simplifies|reduces)\s+to\s+\1\b/i;
const TAUT_PARTS = /\b(\d+)\s+(?:equal\s+)?(?:slices?|parts?|pieces?)\s+of\s+size\s+1\/(\d+)\b[^.!?]{0,25}\b(?:simplifies|reduces)\s+to\s+\1\/\2\b/i;
const TAUT_LOW = /\b(?:(\d+)\/\1|\d+\/1)\s*\(\s*lowest\s+terms\s*\)/i;

/** Detect rendered tautologies like "5/6, which simplifies to 5/6" or "1/1 (lowest terms)". */
function* tautologyIssues(b: Block, out: Issue[]): Generator<void, void> {
  const render = (parts: readonly Part[], e: Float64Array) => parts.map((p) => partText(p, e, "en")).join("");
  const TAUT_HINT = /\b(?:simplif|reduc|lowest\s+terms)/i;
  for (const [i, { beat, words }] of b.say.entries()) {
    const raw = pick(beat.say);
    if (!TAUT_HINT.test(raw)) continue;
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, i))) sim.set(n, v);
    yield* sim.prepare();
    const end = beatSpan(beat, b.doc.time ? sim.duration : 0)[1];
    sim.at(end);
    const rendered = render(words[""] ?? words.en ?? [], sim.e);
    const hit = TAUT_FRAC.exec(rendered) ?? TAUT_PARTS.exec(rendered) ?? TAUT_LOW.exec(rendered);
    if (hit) {
      out.push({
        level: "warning", path: `story.${i}.say`,
        message: `At this step's settings the text reads "${hit[0]}", which is a redundant tautology`,
        hint: "Choose values that actually reduce here, or state the result without claiming simplification when nothing reduces",
      });
    }
  }
  // Also catch scene label nodes that render "1/1 (lowest terms)" or "N/1 (lowest terms)" when visible
  const tautNodes = Object.entries(b.doc.nodes).filter(([, n]) => n.type === "label" && typeof n.text === "string" && TAUT_HINT.test(n.text));
  if (tautNodes.length) {
    const sim = new Sim(b.program);
    yield* sim.prepare();
    sim.at(b.doc.time ? sim.duration : 0);
    const runner = new SceneRunner(b.scene, sim);
    const shown = runner.items({ theme: light, coarse: true, width: 10 });
    for (const [id] of tautNodes) {
      const item = shown.find((it) => it.t === "label" && it.node === id && it.alpha > 0.02);
      if (!item || item.t !== "label") continue;
      const rendered = render(item.text, item.values ?? sim.e);
      const hit = TAUT_FRAC.exec(rendered) ?? TAUT_LOW.exec(rendered);
      if (hit) {
        out.push({
          level: "warning", path: `nodes.${id}.text`,
          message: `The scene label renders "${hit[0]}", which is a redundant tautology`,
          hint: "Guard this label with a show condition so it only appears when the fraction actually reduces to a non-integer",
        });
      }
    }
  }
}

export function* sayIssues(b: Block, out: Issue[]): Generator<void, void> {
  yield* holdsIssues(b, out);
  askSetIssues(b, out);
  yield* tautologyIssues(b, out);
  if (!b.doc.time) return;
  yield* extremeIssues(b, out);
  yield* focusTimingIssues(b, out);
  yield* launchTimingIssues(b, out);
  for (const [i, { beat, words, ask }] of b.say.entries()) {
    if (isStill(beat) || (beat.play === false && !ask)) continue;
    const said: [string, typeof words][] = [[`story.${i}.say`, words], ...(ask?.options ?? []).map((o, k): [string, typeof words] => [`story.${i}.ask.options.${k}.reply`, o.reply]),
      // The conclusions stand below the last beat while it runs
      ...(i === b.say.length - 1 ? b.learn.flatMap((l, k): [string, typeof words][] => [[`learn.${k}.idea`, l.idea], [`learn.${k}.because`, l.because]]) : [])];
    const found = said.flatMap(([at, w]) => endsIn(w[""] ?? w.en ?? []).map((p) => ({ at, p })));
    if (!found.length) continue;
    const sim = new Sim(b.program);
    for (const [n, v] of Object.entries(settingsAt(b.doc, i))) sim.set(n, v);
    yield* sim.prepare();
    const from = beat.at ?? 0;
    const to = beat.until ?? sim.duration;
    if (!(to > from)) continue;
    const at = (t: number) => (sim.at(t), found.map(({ p }) => ({ v: p.f(sim.e), s: partText(p, sim.e, "en") })));
    const end = at(to);
    const early = [0, 0.3].map((q) => at(from + (to - from) * q));
    for (const [k, { at: where, p }] of found.entries()) {
      // A last digit that turns over does no harm
      const off = early.find((e) => e[k].s !== end[k].s && Math.abs(e[k].v - end[k].v) > 0.05 * Math.abs(end[k].v));
      if (off) out.push({ level: "warning", path: where, message: `Names {${p.src}} as an end, but it is ${off[k].s} on the way and ${end[k].s} only at the end of the beat`, hint: "Write a formula for the end value, or say that it is the value now" });
    }
  }
}
