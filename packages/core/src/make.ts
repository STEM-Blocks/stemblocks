/**
 * A document from what only its author can know: the model, the scene, and a lesson in a few sentences. What can be
 * worked out from these is worked out here: the beats with all their settings, what waits behind a question, what is
 * pale beside what. The result is an ordinary document. `mend` then repairs what has one clear repair.
 */
import { onlyFlat } from "./apart.ts";
import { asked } from "./asked.ts";
import { check, checkForm, type Report } from "./check.ts";
import { nearest } from "./expr.ts";
import { meant as meantDoc } from "./meant.ts";
import { applyPatch, type Patch } from "./patch.ts";
import { moreErrors, suggestFixes } from "./repair.ts";
import { repairs, unpaleText } from "./repairs.ts";
import { NODES } from "./spec.ts";
import { unitText } from "./text.ts";
import { Timing } from "./timing.ts";
import type { Issue, StemDoc } from "./types.ts";
import { weightOf } from "./weight.ts";
import { reworded } from "./wording.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : isObj(v) && !("say" in v || "idea" in v || "text" in v) ? Object.values(v) : [v]);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
/** A symbol without its dollars. A Greek letter that is written as a word becomes the letter. */
const maths = (s: string) => s.replace(/^["']+|["']+$/g, "").replace(/^\$+|\$+$/g, "").replace(/\\\\(?=[A-Za-z])/g, "\\").replace(/^(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Sigma|Phi|Psi|Omega)(?![a-zA-Z])/, "\\$&").replace(/^([A-Z])([a-z]{1,3})$/, "$1_{$2}");
/** With a full stop, so that the next sentence can follow */
const sentence = (s: string) => (s && !/[.!?:]$/.test(s) ? `${s}.` : s);
const slug = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "");
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);

/** What authors write for themselves, and no reader sees. */
const NOTE = /^(?:_.*|\/\/.*|notes?|comments?|todo|remarks?|descriptions?|explanations?|reader|audience|plan|asks?)$/i;
const ALIAS: Record<string, string> = { parameters: "params", variables: "vars", functions: "fns", scene: "nodes", charts: "plots", graphs: "plots", outputs: "readouts", subtitle: "about", description: "about", intro: "about", summary: "about" };
/** Sections that are maps or lists, and that some callers send as text */
const PARTS = ["params", "vars", "fns", "states", "lists", "fields", "events", "time", "view", "nodes", "plots", "readouts", "equations", "checks", "lesson", "cases", "legend", "parts", "styles"];
/** Settings, with or without the word `set` around them. */
const setOf = (v: unknown): Obj | undefined => (isObj(v) ? (isObj(v.set) ? v.set : v) : undefined);

/** Whether `$`, `(` and `[` are balanced, so a split does not cut inside maths or a link. */
const balanced = (s: string): boolean => {
  if (((s.match(/\$/g) ?? []).length % 2) !== 0) return false;
  let paren = 0, bracket = 0;
  for (const ch of s) {
    if (ch === "(") paren++;
    else if (ch === ")") paren--;
    else if (ch === "[") bracket++;
    else if (ch === "]") bracket--;
    if (paren < 0 || bracket < 0) return false;
  }
  return paren === 0 && bracket === 0;
};
/** The title of a beat from its idea: the idea itself, or its first part when it is long. */
const short = (s: string): string => {
  const whole = s.replace(/[.!\s]+$/, "");
  if (whole.length <= 64) return whole;
  // Never cut inside a clause, a paired phrase ("between r and F", "both x and y"), or a formula
  for (const end of [/[,;:]| because | so that | and then | so /, / and | when | while /]) {
    const m = end.exec(whole);
    if (!m) continue;
    const first = whole.slice(0, m.index).trim();
    const rest = whole.slice(m.index + m[0].length).trim();
    if (first.length < 12 || first.length > 72 || !balanced(first)) continue;
    if (m[0] === " and ") {
      if (/\b(?:between|both|either|neither|from)\s+(?:\S+\s+){0,3}\S+$/i.test(first)) continue;
      if (/\b(?:of|to|with|for|in|on|at|by|into|onto|the|a|an|[A-Za-z])$/i.test(first)) continue;
      if (rest.split(/\s+/).length <= 3) continue;
    }
    return first;
  }
  return whole;
};
/** What a beat says: what to look at, and then the cause, unless that is said already. */
const both = (say: string, because: string): string => {
  const [a, b] = [new Set(words(say)), words(because)];
  return !because || (b.length > 0 && b.filter((w) => a.has(w)).length / b.length > 0.6) ? sentence(say) : `${sentence(say)} ${sentence(because)}`.trim();
};

/** The opening plays by itself, so its words do not ask for it: "Press play and watch the ball." is "Watch the ball." */
export const unpressed = (s: string): string => s
  .replace(/(^|[.!?]\s+)(?:press play|release it)(?:\s+(?:and|to)\s+|[:,]\s*(?:and\s+)?)(\S)/gi, (_, a: string, c: string) => a + c.toUpperCase())
  .replace(/(?:,?\s*(?:and|then|and then))\s+press play(?=[.!])/gi, "")
  .replace(/(^|[.!?]\s+)press play[.!]\s*/gi, "$1").trim();
/** The document that an author means. `notes` tells what was changed on the way. */
export function written(given: Obj): { doc: StemDoc; notes: string[] } {
  const notes: string[] = [];
  const src: Obj = {};
  const wrapped = ["document", "doc", "model"].filter((k) => isObj(given[k])).map((k) => given[k] as Obj);
  for (const [k, v] of [...wrapped.flatMap((w) => Object.entries(w)), ...Object.entries(given)]) {
    if (v === undefined || v === null || (isObj(v) && wrapped.includes(v))) continue;
    const name = ALIAS[k] && !(ALIAS[k] in given) ? ALIAS[k] : k;
    if (NOTE.test(name) && !isObj(v)) continue;
    let value = v;
    if (typeof v === "string" && PARTS.includes(name)) try {
      value = JSON.parse(v);
    } catch (e) {
      throw new Error(`"${name}" is a text that is not JSON: ${(e as Error).message}. Send it as an object, without quotes around it`);
    }
    src[name] = value;
  }
  const { lesson, ...rest } = src;
  const doc = { stem: 1, id: "", title: "", about: "", ...rest } as Obj;
  const known = (n: string) => [doc.params, doc.vars, doc.states].some((x) => isObj(x) && Object.hasOwn(x, n));
  for (const k of ["readouts", "checks", "events"]) {
    const v = doc[k];
    // Names as one text, or a map where the format has a list
    if (typeof v === "string") doc[k] = v.split(/\s*,\s*/).filter(Boolean);
    else if (isObj(v)) doc[k] = "expr" in v || "when" in v ? [v] : Object.entries(v).map(([n, x]) => (k !== "readouts" || !known(n) ? x : isObj(x) ? { expr: n, ...x } : n));
  }
  // `equations` are shown formulas. A text there is a helper value, and belongs to the model
  if (isObj(doc.equations) && Object.values(doc.equations).some((x) => typeof x === "string")) {
    const helpers = Object.entries(doc.equations).filter(([, x]) => typeof x === "string");
    const shown = Object.fromEntries(Object.entries(doc.equations).filter(([, x]) => typeof x !== "string"));
    doc.vars = { ...Object.fromEntries(helpers.filter(([n]) => !known(n)).map(([n, expr]) => [n, { expr }])), ...(isObj(doc.vars) ? doc.vars : {}) };
    if (Object.keys(shown).length) doc.equations = shown; else delete doc.equations;
    notes.push(`equations.${helpers.map(([n]) => n).join(", ")}: moved to vars, because they are formulas of the model`);
  }
  const params: Obj = isObj(doc.params) ? { ...doc.params } : {};
  for (const [k, v] of Object.entries(params)) if (typeof v === "number") params[k] = { value: v, hidden: true };
  // Who writes a scene has not seen it yet. The whole run is measured, and nothing is cut off
  if (isObj(doc.view) && ("center" in doc.view || "width" in doc.view)) {
    const { center: _, width: __, ...view } = doc.view;
    doc.view = view;
    notes.push("view: center and width taken out, because the whole run is framed by itself");
  }
  // A flat drawing gets the shape of what is in it. A typed one leaves half of the picture empty
  if (isObj(doc.view) && ("aspect" in doc.view || "phone" in doc.view) && onlyFlat({ ...doc, story: undefined } as unknown as StemDoc)) {
    const { aspect: _, phone: __, ...view } = doc.view;
    doc.view = view;
    notes.push("view: aspect and phone taken out, because the picture takes the shape of the drawing");
  }
  const l = isObj(lesson) ? lesson : undefined;
  if (l && !doc.story) Object.assign(doc, told(l, params, doc));
  if (Object.keys(params).length) doc.params = params;
  const first = text((list(l?.ideas)[0] as Obj | undefined)?.idea);
  if (!text(doc.title)) {
    doc.title = short(first || text(doc.id).replace(/[-_]+/g, " ") || "A model");
    notes.push(`title: "${doc.title as string}", because there was none`);
  }
  doc.id = slug(text(doc.id) || text(doc.title)) || "block";
  if (!doc.about) doc.about = (isObj(l?.look) ? text(l.look.say) : text(l?.look)) || doc.title;
  doc.nodes ??= {};
  const shown = coloured(doc.nodes, list(l?.ideas).filter(isObj));
  if (shown.length) notes.push(`${shown.join(", ")}: given a tone, because no part had a colour`);
  return { doc: doc as unknown as StemDoc, notes };
}

/** What the setting that counts the beats is called, when the name is free */
const COUNTS = ["beat", "beat_now", "beat_of_story"];

/**
 * The document after a change of its lesson. Only beats and ideas that come out otherwise are written anew, so that what
 * was changed or repaired in the others since then stays.
 */
export function relearned(doc: StemDoc, old: Obj, now: Obj): StemDoc {
  const { story, learn, ...rest } = doc as unknown as Obj;
  const was = written(structuredClone({ ...rest, lesson: old })).doc;
  const next = written(structuredClone({ ...rest, lesson: now })).doc;
  const merged = (mine: unknown, a: unknown, b: unknown, key: string): Obj[] => {
    const by = (v: unknown) => new Map(list(v).filter(isObj).map((x) => [x[key], x]));
    const [have, before, after] = [by(mine), by(a), by(b)];
    const out = [...after].map(([id, x]) => (have.has(id) && JSON.stringify(before.get(id)) === JSON.stringify(x) ? have.get(id)! : x));
    return [...out, ...[...have].filter(([id]) => !before.has(id) && !after.has(id)).map(([, x]) => x)];
  };
  const ideas = merged(learn, was.learn, next.learn, "beat");
  return { ...next, story: merged(story, was.story, next.story, "id"), ...(ideas.length ? { learn: ideas } : {}) } as unknown as StemDoc;
}

/** When nothing in a scene has a colour, the parts of each idea get one. All grey, nobody sees what it is about. */
function coloured(nodes: unknown, ideas: readonly Obj[]): string[] {
  if (!isObj(nodes) || Object.values(nodes).some((n) => isObj(n) && ["tone", "color", "material", "style", "map"].some((k) => n[k] !== undefined))) return [];
  const done: string[] = [];
  const tones = ["accent", "velocity", "ok", "hot"];
  for (const [i, idea] of ideas.entries()) for (const id of [...list(idea.parts), ...list(idea.reveal)]) {
    const n = typeof id === "string" ? nodes[id] : undefined;
    if (!isObj(n) || n.tone !== undefined || !("tone" in (NODES[String(n.type)]?.fields ?? {}))) continue;
    nodes[id as string] = { ...n, tone: tones[i % tones.length] };
    done.push(id as string);
  }
  return done;
}

/** What the pale case is called: by the control that makes it another one, and not by what an author took it for. */
function caseName(params: Obj, set: Obj): string {
  const one = ([k, v]: [string, unknown]) => {
    const p = isObj(params[k]) ? params[k] : {};
    const option = list(p.options).find((o) => isObj(o) && o.value === v) as Obj | undefined;
    if (option && text(option.label)) return text(option.label);
    const unit = text(p.unit);
    return `${text(p.label).split(/\s*[(:,]/)[0] || k} = ${String(v)}${!unit || unit === "1" ? "" : unit === "deg" ? "°" : ` ${unitText(unit)}`}`;
  };
  // Two controls say enough
  return Object.entries(set).slice(0, 2).map(one).join(", ");
}

/** Words that name the same arrow */
const SAME: Record<string, string> = { gravity: "weight", weight: "gravity" };
/** The parts that the words speak of: by a link, by their name on the picture or by their name in the document. */
function spoken(nodes: Obj, said: string): string[] {
  const links = new Set([...said.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]));
  const bare = ` ${said.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\$[^$]*\$|\{[^}]*\}/g, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const heard = (name: string) => name.length > 2 && [name, `${name}s`, name.replace(/s$/, ""), SAME[name]].some((n) => n && bare.includes(` ${n} `));
  return Object.entries(nodes).filter(([id, n]) => links.has(id) || (isObj(n) && [id.replace(/([a-z])([A-Z])/g, "$1 $2"), text(n.label).replace(/\$[^$]*\$|\{[^}]*\}/g, " ")].some((x) => heard(x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim())))).map(([id]) => id);
}

/** Words that say nothing about what a question is about */
const PLAIN = new Set("the and for are its with that this will what how when where which from than then not one only does into your you each they them their there but has have more most all any can same other first still".split(" "));
/**
 * The idea that a question is answered by, when the author names none: the one that has most of its words in common with
 * the question and the right answer. Words that several ideas share count less. Without a clear one it is the first.
 */
function answering(predict: Obj, ideas: readonly Obj[]): number {
  const stem = (w: string) => w.replace(/(?:ing|ed|es|s)$/, "");
  const own = (s: string) => new Set(s.replace(/\{[^}]*\}|\]\([^)]*\)/g, " ").toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2 && !PLAIN.has(w)).map(stem));
  const right = isObj(predict.right) ? `${text(predict.right.text)} ${text(predict.right.reply)}` : text(predict.right);
  const said = own(`${text(predict.question)} ${right}`);
  const all = ideas.map((x) => own(`${text(x.idea)} ${text(x.title)} ${text(x.say)} ${text(x.because)}`));
  const scores = all.map((mine) => [...said].reduce((n, w) => n + (mine.has(w) ? 1 / all.filter((o) => o.has(w)).length : 0), 0));
  const best = Math.max(...scores);
  return best >= 1 && best >= 1.5 * scores[0] ? scores.indexOf(best) + 1 : 1;
}

/** Story and ideas from the lesson. It adds to `params` and to the `show` of nodes what keeps an answer out of sight. */
function told(l: Obj, params: Obj, doc: Obj): Obj {
  const base: Obj = Object.fromEntries(Object.entries(params).filter(([, p]) => isObj(p) && !p.hidden && typeof p.value === "number").map(([k, p]) => [k, (p as Obj).value]));
  const ideas = list(l.ideas).filter(isObj);
  const look: Obj = isObj(l.look) ? { ...l.look } : { say: text(l.look) };
  look.say = unpressed(text(look.say));
  const compare = isObj(l.compare) ? l.compare : undefined;
  const rule: Obj | undefined = isObj(l.rule) ? l.rule : text(l.rule) ? { say: text(l.rule) } : undefined;
  const predict = isObj(l.predict) ? l.predict : undefined;
  const why = isObj(l.why) && (text(l.why.say) || text(l.why.because)) ? l.why : undefined;
  let asks = predict ? Math.min(ideas.length, Math.max(1, Math.round(Number(predict.idea)) || answering(predict, ideas))) : 0;

  // A hidden setting that counts the beats. It ends above all of them, so that outside the story everything is there
  const nodes: Obj = isObj(doc.nodes) ? { ...doc.nodes } : {};
  const late = new Map<string, number>();
  for (const [i, idea] of ideas.entries()) for (const id of list(idea.reveal)) if (typeof id === "string" && isObj(nodes[id]) && !late.has(id)) late.set(id, i + 1);
  // What draws the reason is there for that one beat. Before it gives the answer away, and after it there would be a crowd
  const proof = new Set(list(why?.reveal).filter((id): id is string => typeof id === "string" && isObj(nodes[id]) && !late.has(id)));
  const whyAt = ideas.length + 1;
  let count = "";
  if (late.size || proof.size) {
    const taken = new Set([params, doc.vars, doc.states, doc.fns, doc.lists, doc.fields].flatMap((x) => (isObj(x) ? Object.keys(x) : [])));
    const mine = (n: string) => isObj(params[n]) && params[n].hidden === true && params[n].value === 99;
    count = COUNTS.find((n) => mine(n) || !taken.has(n)) ?? "beat_count";
    params[count] = { value: 99, hidden: true };
    for (const [id, from] of late) {
      const node = nodes[id] as Obj;
      // Written a second time it does not wait twice
      const old = typeof node.show === "string" ? new RegExp(`^${count} >= \\d+(?: \\? \\((.*)\\) : 0)?$`).exec(node.show) : null;
      const was = old ? old[1] : node.show;
      nodes[id] = { ...node, show: was === undefined || was === true || was === 1 ? `${count} >= ${from}` : `${count} >= ${from} ? (${String(was)}) : 0` };
    }
    for (const id of proof) {
      const node = nodes[id] as Obj;
      const old = typeof node.show === "string" ? new RegExp(`^${count} == \\d+(?: \\? \\((.*)\\) : 0)?$`).exec(node.show) : null;
      const was = old ? old[1] : node.show;
      nodes[id] = { ...node, show: was === undefined || was === true || was === 1 ? `${count} == ${whyAt}` : `${count} == ${whyAt} ? (${String(was)}) : 0` };
    }
    doc.nodes = nodes;
  }
  // A case may be called by its name
  const cases = list(doc.cases).filter(isObj);
  const setIn = (v: unknown): Obj | undefined => (typeof v === "string" ? setOf(cases.find((c) => c.id === v || c.label === v)) : setOf(v));
  const now = (n: number, own?: Obj) => ({ ...base, ...own, ...(count ? { [count]: n } : {}) });
  const timed = doc.time !== undefined;
  const { story: _, learn: __, lesson: ___, ...bare } = doc;
  const timing = new Timing(meantDoc({ ...bare, params } as unknown as StemDoc).doc);
  const span = (x: Obj) => (timed ? { ...(typeof x.at === "number" ? { at: x.at } : { at: 0 }), ...(typeof x.until === "number" ? { until: x.until } : {}) } : {});
  const show = (x: Obj, also: string[] = []) => ({ show: [...new Set([...list(x.show).filter((s): s is string => typeof s === "string"), ...also])] });
  const ids = new Set(["look", "why", "compare", "rule", "answer"]);
  const idOf = (x: Obj, n: number) => {
    let id = slug(text(x.id) || text(x.title) || short(text(x.idea))).split("-").slice(0, 4).join("-") || `idea-${n + 1}`;
    while (ids.has(id)) id += `-${n + 1}`;
    ids.add(id);
    return id;
  };

  const plots = isObj(doc.plots) ? doc.plots : {};
  /** The chart of a quantity that an idea shows comes with it */
  const drawnIn = (x: Obj) => {
    const names = shownBy(x);
    if (names.some((s) => Object.hasOwn(plots, s))) return [];
    const has = (p: unknown) => isObj(p) && list(p.y).some((y) => names.includes(text(isObj(y) ? y.expr : y)));
    return Object.keys(plots).filter((k) => has(plots[k])).slice(0, 1);
  };
  const shownBy = (x: unknown) => (isObj(x) ? list(x.show) : []).filter((s): s is string => typeof s === "string");
  /** The charts that the ideas stood beside. They stay for the comparison and the rule, unless these name others */
  const used = [...new Set(ideas.flatMap((x) => [...shownBy(x), ...drawnIn(x)]).filter((s) => Object.hasOwn(plots, s)))];
  const charts = (x: Obj) => (shownBy(x).some((s) => Object.hasOwn(plots, s)) ? [] : (used.length ? used : Object.keys(plots).slice(0, 1)).slice(-2));
  // What is asked for does not stand there before the question
  if (asks) look.show = shownBy(look).filter((s) => !ideas.some((x) => shownBy(x).includes(s)));

  const wordsIn = (x: Obj) => `${text(x.idea)} ${text(x.say)} ${text(x.because)}`;
  // The case that the question asks about. The answer shows it, unless its own setting says otherwise
  const ownSet = (x: Obj) => setIn(x.set) ?? {};
  let about = setIn(predict?.set);
  // "With 40 harmonics instead of 5", and the setting is that of the 5: the question starts there, and the answer does not stand there
  const starts = !!about && !predict?.from && Object.entries(about).every(([k, v]) => base[k] === v) && !Object.entries(asked(text(predict?.question), params, base)).every(([k, v]) => base[k] === v);
  const [from, to] = [setIn(predict?.from) ?? (starts ? about : undefined), setIn(predict?.to)];
  if (starts) about = undefined;
  // The question names the very setting of one idea, and the idea that it was given to has another one
  if (predict && !to && !about && !starts) {
    const named = Object.entries(asked(text(predict.question), params, {}));
    const fits = (x: Obj) => named.every(([k, v]) => (ownSet(x)[k] ?? base[k]) === v);
    const other = named.length > 1 && !fits(ideas[asks - 1] ?? {}) ? ideas.findIndex(fits) : -1;
    if (other >= 0) asks = other + 1;
  }
  let answer = ideas[asks - 1];
  if (predict && answer && !about && !to) {
    const given: Obj = { ...base, ...from, ...ownSet(answer) };
    const said = text(predict.question);
    let found: Obj = Object.fromEntries(Object.entries(asked(said, params, given)).filter(([k, v]) => !(k in (setIn(answer.set) ?? {})) && given[k] !== v));
    // The comparison may speak of the same case, and has its setting
    if (!from && !Object.keys(found).length && compare) {
      const premise = new Set(said.split(/(?<=[.!?])\s+/).filter((q) => !q.endsWith("?")).flatMap(words));
      for (const q of text(compare.say).split(/(?<=[.!?])\s+/)) {
        const same = [...premise].filter((w) => words(q).includes(w)).length;
        const side = /\bpale\b/i.test(q) ? setIn(compare.against) : /\b(?:strong|dark|solid|bright|bold)\b/i.test(q) ? setIn(compare.set) : undefined;
        if (side && same >= 3 && same >= 0.6 * premise.size) found = Object.fromEntries(Object.entries({ ...setIn(compare.set), ...side }).filter(([k]) => !(k in ownSet(answer))));
      }
    }
    about = Object.keys(found).length ? { ...from, ...found } : starts ? undefined : from;
  }
  // An idea that shows this very case is the answer. Otherwise the case gets a step of its own, since the words of the
  // idea are about another one
  const shows = (x: Obj) => Object.entries(about ?? {}).every(([k, v]) => (ownSet(x)[k] ?? base[k]) === v);
  if (about && answer && !to && !shows(answer)) {
    const other = ideas.findIndex((x) => Object.keys(ownSet(x)).some((k) => k in about!) && shows(x));
    if (other >= 0) [asks, answer] = [other + 1, ideas[other]];
  }
  const apart = !!about && !!answer && !to && !shows(answer);
  // Two shapes with a button each, and an idea about one of them: it plays that one
  const numbered = cases.filter((c) => /\b(?:\d+|alone|only)\b/i.test(text(c.label)) && setOf(c));
  const noun = numbered.length > 1 ? words(text(numbered[0].label)).find((w) => w !== "alone" && w !== "only" && numbered.every((c) => words(text(c.label)).includes(w))) : undefined;
  const single = noun ? ideas.findIndex((x, i) => i + 1 !== asks && x.set === undefined && new RegExp(`\\b(?:one|each|every|single) ${noun}|${noun} alone\\b`, "i").test(wordsIn(x))) : -1;
  const sets = ideas.map((x, i) => now(i + 1, i === single ? setOf(numbered[0]) : { ...(i + 1 === asks && from && !apart ? from : {}), ...ownSet(x), ...(i + 1 === asks ? to : {}) }));
  const spans = timed ? moments(ideas, sets, look, now(0, setIn(look.set)), nodes, timing, count) : ideas.map(() => ({}));

  // "{V} in all with {n} discs" cannot mean a value that does not know n, when the one that does stands beside it
  const vars = isObj(doc.vars) ? doc.vars : {};
  const exprOf = (n: string) => String(isObj(vars[n]) ? (vars[n] as Obj).expr : vars[n] ?? "");
  const unitOf = (n: string) => (isObj(vars[n]) ? text((vars[n] as Obj).unit) : "");
  const behind = (n: string, had = new Set<string>()): Set<string> => {
    for (const w of exprOf(n).match(/[A-Za-z_]\w*/g) ?? []) if (!had.has(w)) behind(w, had.add(w));
    return had;
  };
  const meant = (say: string) => say.split(/(?<=[.!?])(?=\s)/).map((q) => q.replace(/\{(\w+)((?:[:|][^}]*)?)\}(?=[^{}]*\bwith \{(\w+)[^}]*\})/, (all, name: string, form: string, control: string) => {
    if (!(name in vars) || !(control in base) || /\b(?:exact|true|real|whole)\b/i.test(q) || behind(name).has(control)) return all;
    const other = Object.keys(vars).filter((n) => n !== name && n.startsWith(name) && unitOf(n) === unitOf(name) && behind(n).has(control));
    return other.length === 1 ? `{${other[0]}${form}}` : all;
  })).join("");
  /** The question stands beside the case that it asks about, as far as that gives no answer away */
  const waiting = (p: Obj, because: string): Obj => {
    const last = text(p.question).split(/(?<=[.!])\s+/).at(-1) ?? "";
    // In a scene without a run the answer would stand there at once, so the part that is asked for waits
    const named = !timed && apart && /^(?:what|which|how|where)\b/i.test(last) ? spoken(nodes, last) : [];
    const hide = named.length < 3 ? named : [];
    const open = from ?? (timed || hide.length ? about : undefined);
    return { ...question(p, now(asks - 1, open), because), ...(hide.length ? { hide } : {}) };
  };
  const lookSpan = timed && typeof look.at === "number" && look.at > 0 && /\b(?:watch\b[^.!?]{0,40}\b(?:launch|leave the ground|start|begin)|from rest|at the start|from the origin)\b/i.test(text(look.say)) ? span({ ...look, at: 0 }) : span(look);
  const story: Obj[] = [{ id: "look", title: text(look.title) || "First look", ...lookSpan, set: now(0, setIn(look.set)), ...show(look), say: sentence(text(look.say)) }];
  /** Two cases, and the rule, are read from what has come out. So the run stands at its end and not at its start */
  const finished = (x: Obj, set: Obj) => {
    const end = typeof x.until === "number" ? x.until : typeof x.at === "number" ? x.at : timed ? timing.lasts({ ...base, ...set }) : undefined;
    return span({ at: typeof x.at === "number" ? x.at : end, until: end });
  };
  /**
   * Two cases are compared while they run, from the start on, where anything moves. A single moment that the author names is
   * the one that both come to. The last seconds of two swings tell nothing about how they came to differ.
   */
  const played = (x: Obj, set: Obj, other: Obj) => {
    const done = finished(x, set) as { at?: number; until?: number };
    if (done.until === undefined || (typeof x.at === "number" && typeof x.until === "number" && x.at < x.until)) return done;
    const starts = [set, other].map((s) => timing.starts({ ...base, ...s }, done.until!)).filter((t): t is number => t !== undefined);
    return starts.length ? { ...done, at: Math.min(...starts) } : done;
  };
  const learn: Obj[] = [];
  for (const [i, x] of ideas.entries()) {
    if (apart && i + 1 === asks) {
      const right = isObj(predict!.right) ? predict!.right : { text: predict!.right };
      const set = now(asks, about);
      const changed = Object.keys(about!).filter((k) => k in base && about![k] !== base[k]);
      // The values that the question names and that come out otherwise in this case
      const names = (v: string) => v.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^(?:the|and|for|its|per)$/.test(w));
      const heard = new Set(names(text(predict!.question)));
      const end = { ...base, ...about };
      const late = timed ? timing.lasts(end) ?? 0 : 0;
      const told = list(doc.readouts).map((r) => text(isObj(r) ? r.expr : r)).filter((n) => {
        const label = isObj(vars[n]) ? text((vars[n] as Obj).label) : "";
        const [a, b] = [timing.value(n, base, late), timing.value(n, end, late)];
        return names(label).some((w) => heard.has(w)) && a !== undefined && b !== undefined && Math.abs(a - b) > 1e-6 * Math.max(Math.abs(a), Math.abs(b));
      }).sort((a, b) => a.length - b.length).slice(0, 2);
      const say = text(right.reply) || text(right.text);
      story.push({
        id: "answer", title: short(text(right.text)), ...(timed ? moments([{ parts: partsOf(x, nodes) }], [set], {}, {}, nodes, timing, count)[0] : {}), set,
        ask: waiting(predict!, text(x.because)), ...show({}, [...shownBy(x), ...drawnIn(x), ...told, ...changed]), say: sentence(say),
      });
    }
    const id = idOf(x, i);
    const idea = text(x.idea) || text(x.title) || text(x.say);
    const because = text(x.because);
    const set = sets[i];
    const own = [...list(x.parts), ...list(x.reveal)].filter((p): p is string => typeof p === "string" && Object.hasOwn(nodes, p));
    // What the words speak of must not fade
    const focus = own.length ? [...new Set([...own, ...spoken(nodes, `${idea} ${text(x.say)} ${because}`)])] : [];
    story.push({
      id, title: text(x.title) || short(idea), ...spans[i], set,
      ...(i + 1 === asks && !apart ? { ask: waiting(predict!, because) } : {}),
      // Most parts in the light is no light
      ...(focus.length && focus.length < Object.keys(nodes).length ? { focus } : {}),
      ...show(x, i + 1 >= asks ? drawnIn(x) : []), say: both(meant(text(x.say) || idea), because),
    });
    learn.push({ idea: sentence(idea), because: sentence(because), beat: id, ...(x.holds !== undefined ? { holds: x.holds } : {}) });
  }
  if (why) {
    const own = [...list(why.parts), ...list(why.reveal)].filter((p): p is string => typeof p === "string" && Object.hasOwn(nodes, p));
    const set = now(whyAt, setIn(why.set));
    const asked = text(why.question) || text(why.title) || "Why is it so?";
    const focus = own.length ? [...new Set([...own, ...spoken(nodes, `${text(why.say)} ${text(why.because)}`)])] : [];
    const at = typeof why.at === "number" || typeof why.until === "number" || !timed ? span(why) : finished(why, set);
    story.push({
      id: "why", title: text(why.title) || asked, ...at, set, ...(focus.length && focus.length < Object.keys(nodes).length ? { focus } : {}),
      ...show(why, drawnIn(why)), say: both(text(why.say), text(why.because)),
    });
    if (text(why.idea) && learn.length < 5) learn.push({ idea: sentence(text(why.idea)), because: sentence(text(why.because) || text(why.say)), beat: "why", ...(why.holds !== undefined ? { holds: why.holds } : {}) });
  }
  if (compare) {
    const live = setIn(compare.set) ?? {};
    const other = setIn(compare.against) ?? {};
    const keys = [...new Set([...Object.keys(live), ...Object.keys(other)])];
    const idea = text(compare.idea);
    // Where both name a control, that one makes the difference. What only the first case names then holds for both:
    // "the same push, and no drag" is not the push at the start
    const shared = Object.keys(live).some((k) => other[k] !== undefined && other[k] !== live[k]);
    const rest = shared ? { ...base, ...live } : base;
    const pale = Object.fromEntries(keys.filter((k) => other[k] !== undefined || rest[k] !== undefined).map((k) => [k, other[k] ?? rest[k]]));
    const compareSay = both(text(compare.say) || idea, text(compare.because));
    story.push({
      id: "compare", title: text(compare.title) || short(idea || "Two cases together"), ...played(compare, live, pale), set: now(ideas.length, live),
      pin: { set: pale, label: caseName(params, Object.fromEntries(Object.entries(pale).filter(([k, v]) => v !== (live[k] ?? base[k])))) || "The other case", ...(typeof compare.beside === "boolean" ? { beside: compare.beside } : {}) },
      ...show(compare, charts(compare)), say: compare.beside === true ? unpaleText(compareSay) : compareSay,
    });
    if (idea && text(compare.because) && learn.length < 5) learn.push({ idea: sentence(idea), because: sentence(text(compare.because)), beat: "compare", ...(compare.holds !== undefined ? { holds: compare.holds } : {}) });
  }
  if (rule) {
    const tex = text(rule.tex).replace(/^\$+|\$+$/g, "").replace(/\\\\(?=[A-Za-z,;:.! ])/g, "\\");
    const symbols: string[] = [];
    if (isObj(rule.symbols)) {
      const seen = new Map<string, number>();
      for (const [k, v] of Object.entries(rule.symbols)) {
        const m = maths(k);
        const entry = `$${m}$ is ${text(v).replace(/[.\s]+$/, "")}`;
        const key = m.replace(/\\(?:text|mathrm|operatorname|mathbf|mathit)\{([^{}]*)\}/g, "$1").replace(/[{}]/g, "").replace(/\s+/g, "");
        const prev = seen.get(key);
        if (prev === undefined) seen.set(key, symbols.push(entry) - 1);
        else if (/\\(?:text|mathrm)\{/.test(m) && !/\\(?:text|mathrm)\{/.test(symbols[prev])) symbols[prev] = entry;
      }
    }
    const means = symbols.length ? `Here ${symbols.length > 1 ? `${symbols.slice(0, -1).join(", ")} and ${symbols.at(-1)}` : symbols[0]}.` : sentence(text(rule.symbols));
    const controls = Object.entries(params).filter(([, p]) => isObj(p) && !p.hidden).map(([k]) => k);
    const tries = text(rule.try).toLowerCase();
    // The controls that the task for the reader names, or else the first ones
    const named = controls.filter((k) => new RegExp(`(?<![a-z0-9_])${k.toLowerCase()}(?![a-z0-9_])`).test(tries) || words(text((params[k] as Obj).label)).some((w) => tries.includes(w)));
    const last = ideas.at(-1);
    const end = typeof rule.at === "number" ? rule.at : typeof last?.until === "number" ? last.until : undefined;
    const set: Obj = { ...base, ...(last ? ownSet(last) : {}), ...(asks === ideas.length ? to : {}), ...setIn(rule.set) };
    // What is to be tried is not what stands there already
    const goal = Object.entries(asked(text(rule.try), params, set));
    if (goal.length && goal.every(([k, v]) => set[k] === v)) {
      const [k, v] = goal[0];
      const p = params[k] as Obj;
      const other = [base[k], ...list(p.options).map((o) => (isObj(o) ? o.value : undefined)), p.min, p.max].find((x) => typeof x === "number" && x !== v);
      if (other !== undefined) set[k] = other;
    }
    for (const [k] of goal) if (!named.includes(k)) named.push(k);
    // The rule is there to be seen. Without one of its own it is an equation of the document
    const equations = tex || !isObj(doc.equations) ? [] : Object.keys(doc.equations).slice(0, 1);
    const shown = tex || equations.length || story.some((b) => /\$[^$]*=[^$]*\$/.test(text(b.say)));
    const kept = (v: string) => (shown ? v : v.split(/(?<=[.!?])\s+/).filter((q, _, all) => !/\b(?:this|the) (?:equation|formula)\b/i.test(q)).join(" "));
    story.push({
      id: "rule", title: text(rule.title) || "The rule", ...finished({ ...rule, at: end, until: typeof rule.until === "number" ? rule.until : end }, set), set: now(ideas.length, set),
      ...show(rule, [...equations, ...charts(rule), ...(named.length ? named : controls).slice(0, 4)]),
      say: [sentence(kept(text(rule.say))), tex && `$${tex}$.`, means, sentence(kept(text(rule.try)))].filter(Boolean).join(" "),
    });
  }
  // A case of its own is a case to go back to
  if (!cases.length) {
    const own = ideas.flatMap((x, i) => {
      const diff = Object.fromEntries(Object.entries(ownSet(x)).filter(([k, v]) => k in base && typeof v === "number" && v !== base[k]));
      return Object.keys(diff).length ? [{ diff, idea: text(x.title) || short(text(x.idea)), i }] : [];
    }).filter((c, i, all) => all.findIndex((o) => JSON.stringify(o.diff) === JSON.stringify(c.diff)) === i);
    if (own.length > 1) {
      const keys = [...new Set(own.flatMap((c) => Object.keys(c.diff)))];
      const all = (diff: Obj) => Object.fromEntries(keys.map((k) => [k, diff[k] ?? base[k]]));
      doc.cases = [{ id: "start", label: "As at first", watch: sentence(text(look.say)).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"), set: all({}) }, ...own.slice(0, 4).map((c) => ({ id: `case-${c.i + 1}`, label: caseName(params, c.diff), watch: sentence(c.idea), set: all(c.diff) }))];
    }
  }
  // A result that never changes would stand there before its part does
  if (timed) doc.readouts = list(doc.readouts).map((r) => {
    const name = typeof r === "string" ? r : isObj(r) && r.show === undefined ? text(r.expr) : "";
    const names = (x: Obj) => shownBy(x).includes(name) || new RegExp(`\\{${name}(?:[:|][^}]*)?\\}`).test(wordsIn(x));
    const first = /^[A-Za-z_]\w*$/.test(name) && !names(look) ? ideas.findIndex(names) : -1;
    if (first < 0 || !timing.constant(name, sets[first])) return r;
    const x = ideas[first];
    const from = Math.max(timing.parts(partsOf(x, nodes), sets[first])?.from ?? 0, (spans[first] as { at?: number }).at ?? 0);
    return from > 0 ? { ...(isObj(r) ? r : { expr: name }), show: `t >= ${from}` } : r;
  });
  return { ...(learn.length ? { learn } : {}), story };
}
const partsOf = (x: Obj, nodes: Obj): string[] => [...list(x.parts), ...list(x.reveal)].filter((p): p is string => typeof p === "string" && Object.hasOwn(nodes, p));

/** Words about something that has happened */
const OVER = /\b(?:once|after|past|have (?:met|landed|stopped|moved)|has (?:landed|stopped|ended)|no longer|any ?more|finished|in the end|at the end)\b/i;
/**
 * Which piece of the run each idea plays. An author knows until when, and seldom from when. With the same settings a step
 * goes on where the one before it ended, and no step starts before its parts are there.
 */
function moments(ideas: readonly Obj[], sets: readonly Obj[], look: Obj, first: Obj, nodes: Obj, timing: Timing, count: string): { at: number; until?: number }[] {
  const alike = (a: Obj, b: Obj) => Object.keys({ ...a, ...b }).every((k) => k === count || a[k] === b[k]);
  const out: { at: number; until?: number }[] = [];
  const active = ideas.map((x, i) => timing.parts(partsOf(x, nodes), sets[i]) ?? timing.values([...list(x.show).filter((s): s is string => typeof s === "string"), ...[...text(x.say).matchAll(/\{([A-Za-z_]\w*)/g)].map((m) => m[1])], sets[i]));
  for (const [i, x] of ideas.entries()) {
    const set = sets[i];
    const whole = timing.lasts(set);
    const own = active[i];
    // What only stands there is spoken of until the next thing happens
    const next = own ? undefined : active.slice(i + 1).find((a, k) => a && a.from > 0 && alike(sets[i + 1 + k], set))?.from;
    // Without an end of its own a step ends when its parts come to rest
    const until = typeof x.until === "number" ? x.until : typeof x.at === "number" || !own || own.to >= 0.95 * (whole ?? Infinity) || own.to <= own.from ? next ?? whole : own.to;
    if (until === undefined) {
      out.push({ at: typeof x.at === "number" ? x.at : 0 });
      continue;
    }
    const near = (whole ?? until) * 0.01;
    const appears = timing.appears(partsOf(x, nodes), set);
    const floor = appears !== undefined && appears > near && appears < until - near ? appears : 0;
    const there = Math.max(floor, own && own.from > near && own.from < until - near ? own.from : 0);
    const before = i ? { end: out[i - 1].until, same: alike(sets[i - 1], set) } : { end: typeof look.until === "number" ? look.until : undefined, same: alike(first, set) };
    let at = there;
    if (typeof x.at === "number") at = Math.min(Math.max(x.at, floor), typeof x.until === "number" ? until : Math.max(x.at, floor));
    else if (before.same && before.end !== undefined) {
      // After everything has come to rest there is nothing more to play
      const over = !!own && own.to < before.end - near;
      if (i && typeof x.until !== "number" && before.end > until) out.push({ at: before.end, until: before.end });
      else if (before.end < until - near) at = over && i ? until : Math.max(there, before.end);
      // The same piece once more. What swings is seen again, and what is over stays as it came out
      else if (i && before.end <= until + near && !timing.swings(set) && (!there || OVER.test(`${text(x.idea)} ${text(x.say)}`) || (out[i - 1].at ?? 0) >= there)) at = until;
    }
    if (out.length === i) out.push(at > until ? { at } : { at, until });
  }
  return out;
}
function question(p: Obj, set: Obj, because: string): Obj {
  const option = (o: unknown, right: boolean): Obj => {
    const t = isObj(o) ? text(o.text) : text(o);
    return { text: t, ...(right ? { right: true } : {}), reply: sentence((isObj(o) ? text(o.reply) : "") || (right ? because : "") || "Look at what the picture shows") };
  };
  const options = list(p.wrong).map((w) => option(w, false));
  // Not always at the same place, and the same one each time
  const at = [...text(p.question)].reduce((n, c) => n + c.charCodeAt(0), 0) % (options.length + 1);
  options.splice(at, 0, option(p.right, true));
  return { question: text(p.question), set, options };
}

// ------------------------------------------------------------------ repairs

/** What is at a path, and how to change it. Numbers are places in lists. */
function place(root: unknown, path: string): { in: Obj | unknown[]; key: string; value: unknown } | undefined {
  const keys = path.split(".");
  let at: unknown = root;
  for (const k of keys.slice(0, -1)) at = (at as Obj | undefined)?.[k];
  const key = keys[keys.length - 1];
  return typeof at === "object" && at ? { in: at as Obj, key, value: (at as Obj)[key] } : undefined;
}
const drop = (p: { in: Obj | unknown[]; key: string }) => void (Array.isArray(p.in) ? p.in.splice(+p.key, 1) : delete p.in[p.key]);
const quoted = (s: string) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
/** Beats by their names: nobody counts them. */
const named = (doc: StemDoc, path: string) => path.replace(/^story\.(\d+)/, (all, n: string) => (doc.story?.[+n]?.id ? `story.${doc.story[+n].id}` : all));

/** A hidden setting that is one unit of time. It is made when there is none. */
function unitOfTime(d: Obj, unit: string): string | undefined {
  const params = (d.params ??= {}) as Obj;
  const same = (v: unknown) => isObj(v) && v.hidden === true && v.value === 1 && v.unit === unit;
  const one = Object.keys(params).find((k) => same(params[k])) ?? ["t_unit", "one_unit_of_time"].find((k) => params[k] === undefined && !(isObj(d.vars) && k in d.vars));
  if (one !== undefined) params[one] ??= { value: 1, unit, hidden: true };
  return one;
}
/** The time in a formula */
const TIME = /(?<![\w.])t(?![\w(])/;
const perUnit = (src: string, one: string) => src.replace(new RegExp(TIME, "g"), `(t/${one})`);

/** The one clear repair of an issue, made on `doc`. It says what it did, or nothing. */
function repair(doc: StemDoc, { path, message, hint = "" }: Issue): string | undefined {
  const d = doc as unknown as Obj;
  const p = place(d, path);
  if (!p) return undefined;
  const at = named(doc, path);
  const nodes = d.nodes as Record<string, Obj>;
  let m: RegExpExecArray | null;
  if (message.startsWith('Unknown field "')) {
    if (!(p.key in p.in)) return undefined;
    // The test of an idea stands with the idea, not with its beat
    if (/^story\.\d+\.holds$/.test(path)) {
      const beat = place(d, path.slice(0, -".holds".length))!.value as Obj;
      const idea = list(d.learn).find((x) => isObj(x) && x.beat === beat.id) as Obj | undefined;
      if (idea) idea.holds ??= p.value;
      drop(p);
      return `${at}: ${idea ? "moved to the idea in learn" : "taken out, because no idea belongs to this beat"}`;
    }
    // Beats have `set`, and checks have `with` for the same
    if (/^checks\.\d+\.set$/.test(path) && isObj(p.value)) {
      const c = p.in as Obj;
      c.with = { ...p.value, ...(isObj(c.with) ? c.with : {}) };
      drop(p);
      return `${at} is now with`;
    }
    const close = /^Did you mean "([^"]+)"/.exec(hint)?.[1];
    if (close && !(close in p.in)) {
      (p.in as Obj)[close] = p.value;
      drop(p);
      return `${at} is now ${close}`;
    }
    if (!NOTE.test(p.key) && !/^readouts\.\d+\.(?:id|name)$/.test(path)) return undefined;
    drop(p);
    return `${at}: taken out, because the format has no such field`;
  }
  // A test that cannot fail is none. The idea itself stays
  if (/^learn\.\d+\.holds$/.test(path) && message.startsWith("Proves nothing")) {
    drop(p);
    return `${at}: taken out, because it cannot fail`;
  }
  // A counted thing, such as "parts", is a word and no unit
  if (path.endsWith(".unit") && /^The unit "[a-z]{4,}" is not known/i.test(message)) {
    const word = p.value as string;
    drop(p);
    return `${at}: "${word}" taken out, because it is a word and no unit`;
  }
  // `"drag": false` is the same as no `drag`
  if (message.startsWith("Expected an object") && p.value === false) {
    drop(p);
    return `${at}: taken out, because without it there is none`;
  }
  // One of a list, without the list around it. Curves may also have names of their own
  if (message.startsWith("Expected a list") && (typeof p.value === "string" || typeof p.value === "number" || isObj(p.value))) {
    const all = isObj(p.value) ? Object.values(p.value) : [];
    (p.in as Obj)[p.key] = all.length && all.every(isObj) ? all : [p.value];
    return `${at} is now a list`;
  }
  // In a check one side lacks the unit of the time. It is the one with which the units agree
  if (/^checks\.\d+$/.test(path) && isObj(p.value) && (m = /^`t` carries the unit "([^"]+)"/.exec(hint))) {
    for (const keys of [["equals"], ["expr"], ["expr", "equals"]]) {
      const next = structuredClone(doc);
      const check = place(next, path)!.value as Obj;
      if (!keys.every((k) => typeof check[k] === "string" && TIME.test(check[k]))) continue;
      const one = unitOfTime(next as unknown as Obj, m[1]);
      if (one === undefined) return undefined;
      for (const k of keys) check[k] = perUnit(check[k] as string, one);
      if (checkForm(next).some((i) => i.level === "error" && (i.path === path || i.path.startsWith(`${path}.`)))) continue;
      Object.assign(doc, next);
      return `${at}: t is divided by 1 ${m[1]} there, so that the units agree`;
    }
    return undefined;
  }
  // The same number, without the unit of the time
  if (typeof p.value === "string" && (m = /^`t` carries the unit "([^"]+)"/.exec(hint)) && TIME.test(p.value)) {
    const one = unitOfTime(d, m[1]);
    if (one === undefined) return undefined;
    (p.in as Obj)[p.key] = perUnit(p.value, one);
    return `${at}: t is divided by 1 ${m[1]} there, so that the units agree`;
  }
  if (/^checks\.\d+\.with\.t$/.test(path)) {
    const check = place(d, path.slice(0, -".with.t".length))!.value as Obj;
    drop(p);
    if (!Object.keys(check.with as Obj).length) delete check.with;
    check.at ??= p.value;
    return `${path.slice(0, -".with.t".length)}: the moment is now "at"`;
  }
  if (typeof p.value === "string" && (m = /^\[([^\]]*)\]\(([^)]*)\) points at nothing/.exec(message))) {
    const close = nearest(m[2], Object.keys(nodes));
    (p.in as Obj)[p.key] = p.value.replaceAll(`[${m[1]}](${m[2]})`, close ? `[${m[1]}](${close})` : m[1]);
    return `${at}: the link to "${m[2]}" ${close ? `goes to "${close}"` : "is plain words, because there is no such part"}`;
  }
  if (message.startsWith("There is no plot, equation, readout or parameter") && typeof p.value === "string" && Array.isArray(p.in)) {
    const name = p.value;
    if ([d.vars, d.states].some((x) => isObj(x) && Object.hasOwn(x, name))) {
      const had = list(d.readouts);
      // Another beat asked for it a moment ago
      if (!had.some((r) => r === name || (isObj(r) && r.expr === name))) d.readouts = [...had, name];
      return `readouts: "${name}" added, because a beat shows it`;
    }
    const close = nearest(name, [d.params, d.vars, d.states, d.plots, d.equations].flatMap((x) => (isObj(x) ? Object.keys(x) : [])));
    if (close && !p.in.includes(close)) p.in[+p.key] = close;
    else drop(p);
    return `${at}: "${name}" ${close ? `is now "${close}"` : "taken out, because nothing has that name"}`;
  }
  if (/\.focus(?:\.\d+)?$/.test(path) && message.startsWith("There is no node")) {
    const beat = place(d, path.replace(/\.focus.*$/, ""))!.value as Obj;
    beat.focus = list(beat.focus).filter((n) => typeof n === "string" && Object.hasOwn(nodes, n));
    if (!(beat.focus as unknown[]).length) delete beat.focus;
    return `${at}: names without a part taken out`;
  }
  if (message.startsWith("There is no time in this document")) {
    for (const b of (d.story ?? []) as Obj[]) for (const k of ["at", "until"]) delete b[k];
    return "story: moments taken out, because nothing runs in time";
  }
  if ((m = /^Write `"len": ("[^"]+"|[\d.e+-]+)`(?: in (.+?))?(?: here too)?(?:, all of them|, and |, so that |\.|$)/.exec(hint))) {
    const len = JSON.parse(m[1]) as unknown;
    const own = /^nodes\.([^.]+)/.exec(path)?.[1];
    const all = (m[2] && !/this arrow/.test(m[2]) ? quoted(m[2]) : [own!]).filter((n) => isObj(nodes[n]));
    if (!all.length || all.every((n) => nodes[n].len === len)) return undefined;
    for (const n of all) nodes[n].len = len;
    return `${all.join(", ")}: len is ${JSON.stringify(len)}, so that the arrows can be read at every setting`;
  }
  if (path.endsWith(".tone") && /same colour/.test(message) && (m = /another `tone`, such as ([^.]+)/.exec(hint))) {
    const used = new Set(Object.values(nodes).map((n) => n.tone));
    const free = m[1].split(/, | or /).find((t) => !used.has(t));
    if (!free) return undefined;
    (p.in as Obj)[p.key] = free;
    return `${at} is ${free}, because another arrow at the same place has its colour`;
  }
  if (path.endsWith(".tone") && /nearly the same colour/.test(message) && (m = /far from it: ([^.]+)/.exec(hint))) {
    const used = new Set(Object.values(nodes).map((n) => n.tone));
    const free = m[1].split(/, | or /).find((t) => !used.has(t));
    if (!free) return undefined;
    (p.in as Obj)[p.key] = free;
    return `${at} is ${free}, because its colour was hard to tell from that of another part`;
  }
  // A new place for a name that lies on another one is worked out already
  if (path === "nodes" && /words overlap/i.test(message)) {
    const moved: string[] = [];
    for (const [, id, to] of hint.matchAll(/Write "([^"]+)": \{ "at": (\[.*?\]) \}/g)) if (isObj(nodes[id])) {
      nodes[id].at = JSON.parse(to);
      moved.push(id);
    }
    return moved.length ? `${moved.join(", ")}: moved a little, because the words lay on others` : undefined;
  }
  if (typeof p.value === "string" && /^This (?:stems|bars) curve returns 0 in its excluded branch/.test(message)) {
    (p.in as Obj)[p.key] = p.value.replace(/:\s*0\s*$/, ": none");
    return `${at}: none instead of 0 where this curve has no value`;
  }
  // What a dot is, its author has said already, only not on the picture
  if (message.startsWith("This point has no label and no legend entry") && isObj(p.value) && typeof p.value.about === "string") {
    const name = p.value.about.split(/[.,:;(]/)[0].trim();
    if (!name || name.length > 28) return undefined;
    p.value.label = name;
    return `${at}: its name "${name}" stands beside it`;
  }
  // Only in running text. On a label a number can be the length of a scale bar
  if (/^(?:story|about|learn)\b/.test(path) && typeof p.value === "string" && (m = /^"([^"]+)" is typed, and it is wrong/.exec(message)) && /^Write \{[^}]+\}$/.test(hint)) {
    if (p.value.split(m[1]).length !== 2) return undefined;
    (p.in as Obj)[p.key] = p.value.replace(m[1], hint.slice("Write ".length));
    return `${at}: "${m[1]}" is now the live value ${hint.slice("Write ".length)}`;
  }
  // A colour that came out otherwise
  if (typeof p.value === "string" && (m = /^The text speaks of "([^"]+)", and nothing in the scene has that colour/.exec(message))) {
    const now = /^Write "([^"]+)"/.exec(hint)?.[1];
    const word = new RegExp(`(?<![\\w-])${m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`);
    if (now === undefined || !word.test(p.value)) return undefined;
    (p.in as Obj)[p.key] = p.value.replace(word, now);
    return `${at}: "${m[1]}" is now "${now}", because nothing there has that colour`;
  }
  // The moment that the words are about
  if (/^story\.\d+$/.test(path) && isObj(p.value) && (m = /^Write "at": ([\d.e+-]+), "until": ([\d.e+-]+)/.exec(hint))) {
    Object.assign(p.value, { at: +m[1], until: +m[2] });
    return `${at} ends at ${m[2]}, where its words are true`;
  }
  if (/^plots\.[^.]+\.range/.test(path) && (m = /^Write "range": (\[[^\]]+\])/.exec(hint))) {
    const plot = place(d, path.split(".").slice(0, 2).join("."))!.value as Obj;
    plot.range = JSON.parse(m[1]);
    return `${at} is ${m[1]}, so that nothing is cut off`;
  }
  return undefined;
}

/** A misspelt name or a way to write a formula from another language, where only one thing can be meant. */
function slip(doc: StemDoc, issue: Issue): string | undefined {
  const fix = issue.level === "error" && !issue.path.startsWith("time") ? suggestFixes(doc, [issue])[0] : undefined;
  if (!fix) return undefined;
  // In a short symbol one letter is often all the meaning
  const from = /^Replace (?:unknown name |parameter |node reference )?"([^"]+)" with/.exec(fix.reason)?.[1];
  if (from !== undefined && /^\w{1,3}$/.test(from)) return undefined;
  const at = named(doc, issue.path);
  Object.assign(doc, applyPatch(doc, fix.patch as Patch));
  return `${at}: ${fix.reason[0].toLowerCase()}${fix.reason.slice(1)}`;
}
const keyOf = (i: Issue) => `${i.path}|${i.message}`;
const errors = (r: Report) => new Set(r.issues.filter((i) => i.level === "error").map(keyOf));

/** Counted things in the words, which would be written as 5.00. The document itself stays as it is. */
function counts(doc: StemDoc): { doc: StemDoc; names: string[] } {
  const src = JSON.stringify([doc.about, doc.story, doc.learn, doc.nodes]);
  const used = Object.keys(doc.vars ?? {}).filter((n) => src.includes(`{${n}}`));
  const found = used.length ? (repairs({ ...doc, readouts: used }).patch.readouts as unknown[] | undefined) : undefined;
  const names = (found ?? []).filter(isObj).map((r) => r.expr as string);
  if (!names.length) return { doc, names };
  const walk = (v: unknown): unknown => typeof v === "string" ? names.reduce((s, n) => s.replaceAll(`{${n}}`, `{${n}:0}`), v) : Array.isArray(v) ? v.map(walk) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  const { about, story, learn, nodes } = doc;
  return { names, doc: { ...doc, ...(walk({ about, ...(story ? { story } : {}), ...(learn ? { learn } : {}), nodes }) as Partial<StemDoc>) } };
}

/** The fewer the better: an error weighs more than anything else. */
const score = (r: Report) => r.issues.reduce((n, i) => n + [100, 5, 2, 0.5][weightOf(i)], 0);
const whole = (doc: StemDoc): Report => {
  const r = check(doc);
  return r.ok ? r : { ...r, issues: [...r.issues, ...moreErrors(doc, r.issues)] };
};
/**
 * Repairs what has one clear repair, and nothing that is physics, a value of the task or the sense of a sentence. A
 * repair stays only when the document is better with it. It stops after `ms`. `hints` say what only the author can mend.
 */
/** Looks that a change sets by hand, as `nodes.pull.len`. What an author has said again is a choice, and no repair takes it back. */
const chosen = (patch: unknown): Set<string> => new Set(isObj(patch) && isObj(patch.nodes) ? Object.entries(patch.nodes).flatMap(([id, n]) => (isObj(n) ? ["len", "tone"].filter((k) => n[k] !== undefined && n[k] !== null).map((k) => `nodes.${id}.${k}`) : [])) : []);
export function mend(given: StemDoc, ms = 12_000, patch?: unknown): { doc: StemDoc; notes: string[]; hints: string[]; report: Report } {
  const end = Date.now() + ms;
  const first = meantDoc(given);
  let doc = first.doc;
  let report = whole(doc);
  const notes: string[] = [...first.notes];
  const failed = new Set<string>();
  const set = chosen(patch);
  const own = (i: Issue): boolean => {
    const id = i.level === "warning" && /^nodes\.([^.]+)/.exec(i.path)?.[1];
    return !!id && ((set.has(`nodes.${id}.len`) && /"len":/.test(i.hint ?? "")) || (set.has(`nodes.${id}.tone`) && /colour/.test(i.message)));
  };
  for (let round = 0; round < 6 && Date.now() < end; round++) {
    const todo = report.issues.filter((i) => !failed.has(keyOf(i)) && !own(i));
    const attempt = (issues: readonly Issue[]) => {
      const next = structuredClone(doc);
      // From the back, so that a place in a list stays right when a later one goes
      const made: string[] = [];
      const fixed: Issue[] = [];
      for (const i of [...issues].reverse()) {
        const what = repair(next, i) ?? slip(next, i);
        if (what === undefined) continue;
        made.unshift(what);
        fixed.push(i);
      }
      if (!made.length) return false;
      const after = whole(next);
      // An error hides others. What comes to light when it goes was there before, and is no harm of the repair
      const [before, left] = [errors(report), errors(after)];
      const gone = [...before].filter((k) => !left.has(k)).length;
      if (fixed.some((i) => i.level === "error") ? !gone || fixed.some((i) => left.has(keyOf(i))) : score(after) >= score(report)) return false;
      [doc, report] = [next, after];
      // Only the last word on the length of an arrow
      for (const n of new Set(made)) {
        const same = / is /.test(n) ? notes.findIndex((o) => o.split(" is ")[0] === n.split(" is ")[0]) : -1;
        if (same >= 0) notes.splice(same, 1);
        notes.push(n);
      }
      return true;
    };
    if (attempt(todo)) continue;
    // One of them did harm, so each is tried by itself
    let any = false;
    for (const i of todo) {
      if (Date.now() > end) break;
      if (attempt([i])) {
        any = true;
        break;
      }
      failed.add(keyOf(i));
    }
    if (!any) break;
  }
  if (report.ok) {
    const { doc: next, did } = reworded(doc);
    const after = did.length ? whole(next) : report;
    if (did.length && after.ok) {
      [doc, report] = [next, after];
      notes.push(...did);
    }
  }
  const more = report.ok ? repairs(doc) : undefined;
  if (more) {
    const { doc: next, names } = counts(applyPatch(doc, more.patch));
    const did = [...more.did, ...(names.length ? [`${names.map((n) => `{${n}}`).join(", ")}: whole numbers without decimals in the words`] : [])];
    const after = did.length ? whole(next) : report;
    if (did.length && after.ok) {
      [doc, report] = [next, after];
      notes.push(...did);
    }
  }
  return { doc, notes: [...new Set(notes)], hints: more?.hints ?? [], report };
}
/** The path of an issue as its author names it. */
export const pathIn = named;
