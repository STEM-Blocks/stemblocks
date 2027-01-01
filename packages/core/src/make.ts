/**
 * A document from what only its author can know: the model, the scene, and a lesson in a few sentences. What can be
 * worked out from these is worked out here: the beats with all their settings, what waits behind a question, what is
 * pale beside what. The result is an ordinary document. `mend` then repairs what has one clear repair.
 */
import { compileBlock, compiled } from "./block.ts";
import { check, type Report } from "./check.ts";
import { nearest } from "./expr.ts";
import { Sim } from "./model.ts";
import { applyPatch, type Patch } from "./patch.ts";
import { moreErrors, suggestFixes } from "./repair.ts";
import { repairs } from "./repairs.ts";
import { NODES } from "./spec.ts";
import { unitText } from "./text.ts";
import type { Issue, StemDoc } from "./types.ts";
import { weightOf } from "./weight.ts";
import { reworded } from "./wording.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : isObj(v) && !("say" in v || "idea" in v || "text" in v) ? Object.values(v) : [v]);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
/** A symbol without its dollars. A Greek letter that is written as a word becomes the letter. */
const maths = (s: string) => s.replace(/^\$+|\$+$/g, "").replace(/^(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Sigma|Phi|Psi|Omega)(?![a-zA-Z])/, "\\$&").replace(/^([A-Z])([a-z]{1,3})$/, "$1_{$2}");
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

/** The title of a beat from its idea: the idea itself, or its first part when it is long. */
const short = (s: string): string => {
  const whole = s.replace(/[.!\s]+$/, "");
  if (whole.length <= 64) return whole;
  // Never cut inside a clause: a long title is better than half of one
  for (const end of [/[,;:]| because | so that | and then | so /, / and | when | while /]) {
    const first = whole.split(end)[0].trim();
    if (first.length >= 12 && first.length <= 72) return first;
  }
  return whole;
};
/** What a beat says: what to look at, and then the cause, unless that is said already. */
const both = (say: string, because: string): string => {
  const [a, b] = [new Set(words(say)), words(because)];
  return !because || (b.length > 0 && b.filter((w) => a.has(w)).length / b.length > 0.6) ? sentence(say) : `${sentence(say)} ${sentence(because)}`.trim();
};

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

/** When the run is over, with the settings that it starts from. Nothing when that cannot be worked out yet. */
function lasts(doc: Obj, set: Obj = {}): number | undefined {
  const own = isObj(doc.time) ? doc.time.duration : undefined;
  if (typeof own === "number") return own;
  try {
    const { story: _, learn: __, ...bare } = doc;
    // The counter of the beats comes only after them
    const params = { beat: { value: 0, hidden: true }, ...(isObj(doc.params) ? doc.params : {}) } as Obj;
    for (const [k, value] of Object.entries(set)) if (isObj(params[k])) params[k] = { ...params[k], value };
    const b = compileBlock({ ...bare, params } as unknown as StemDoc);
    const end = compiled(b) ? new Sim(b.program).duration : NaN;
    return Number.isFinite(end) ? +end.toPrecision(6) : undefined;
  } catch {
    return undefined;
  }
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

/** Story and ideas from the lesson. It adds to `params` and to the `show` of nodes what keeps an answer out of sight. */
function told(l: Obj, params: Obj, doc: Obj): Obj {
  const base: Obj = Object.fromEntries(Object.entries(params).filter(([, p]) => isObj(p) && !p.hidden && typeof p.value === "number").map(([k, p]) => [k, (p as Obj).value]));
  const ideas = list(l.ideas).filter(isObj);
  const look: Obj = isObj(l.look) ? { ...l.look } : { say: text(l.look) };
  const compare = isObj(l.compare) ? l.compare : undefined;
  const rule: Obj | undefined = isObj(l.rule) ? l.rule : text(l.rule) ? { say: text(l.rule) } : undefined;
  const predict = isObj(l.predict) ? l.predict : undefined;
  const asks = predict ? Math.min(ideas.length, Math.max(1, Math.round(Number(predict.idea)) || 1)) : 0;

  // A hidden setting that counts the beats. It ends above all of them, so that outside the story everything is there
  const nodes: Obj = isObj(doc.nodes) ? { ...doc.nodes } : {};
  const late = new Map<string, number>();
  for (const [i, idea] of ideas.entries()) for (const id of list(idea.reveal)) if (typeof id === "string" && isObj(nodes[id]) && !late.has(id)) late.set(id, i + 1);
  let count = "";
  if (late.size) {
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
    doc.nodes = nodes;
  }
  const now = (n: number, own?: Obj) => ({ ...base, ...own, ...(count ? { [count]: n } : {}) });
  const timed = doc.time !== undefined;
  const span = (x: Obj) => (timed ? { ...(typeof x.at === "number" ? { at: x.at } : { at: 0 }), ...(typeof x.until === "number" ? { until: x.until } : {}) } : {});
  /** A beat that names no end plays the whole run, so that its words are true where it stands */
  const whole = (x: Obj, set: Obj) => {
    const end = timed && typeof x.until !== "number" ? lasts(doc, set) : undefined;
    return span(end !== undefined && end > (typeof x.at === "number" ? x.at : 0) ? { ...x, until: end } : x);
  };
  const show = (x: Obj, also: string[] = []) => ({ show: [...new Set([...list(x.show).filter((s): s is string => typeof s === "string"), ...also])] });
  const ids = new Set(["look", "compare", "rule"]);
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

  const story: Obj[] = [{ id: "look", title: text(look.title) || "First look", ...span(look), set: now(0, setOf(look.set)), ...show(look), say: sentence(text(look.say)) }];
  const learn: Obj[] = [];
  for (const [i, x] of ideas.entries()) {
    const id = idOf(x, i);
    const idea = text(x.idea) || text(x.title) || text(x.say);
    const because = text(x.because);
    const to = i + 1 === asks ? setOf(predict!.to) : undefined;
    const set = now(i + 1, { ...setOf(x.set), ...to });
    const own = [...list(x.parts), ...list(x.reveal)].filter((p): p is string => typeof p === "string" && Object.hasOwn(nodes, p));
    // What the words speak of must not fade
    const focus = own.length ? [...new Set([...own, ...spoken(nodes, `${idea} ${text(x.say)} ${because}`)])] : [];
    story.push({
      id, title: text(x.title) || short(idea), ...whole(x, set), set,
      ...(i + 1 === asks ? { ask: question(predict!, now(i, setOf(predict!.from)), because) } : {}),
      // Most parts in the light is no light
      ...(focus.length && focus.length < Object.keys(nodes).length ? { focus } : {}),
      ...show(x, i + 1 >= asks ? drawnIn(x) : []), say: both(text(x.say) || idea, because),
    });
    learn.push({ idea: sentence(idea), because: sentence(because), beat: id, ...(x.holds !== undefined ? { holds: x.holds } : {}) });
  }
  if (compare) {
    const live = setOf(compare.set) ?? {};
    const other = setOf(compare.against) ?? {};
    const keys = [...new Set([...Object.keys(live), ...Object.keys(other)])];
    const idea = text(compare.idea);
    const pale = Object.fromEntries(keys.filter((k) => other[k] !== undefined || base[k] !== undefined).map((k) => [k, other[k] ?? base[k]]));
    story.push({
      id: "compare", title: text(compare.title) || short(idea || "Two cases together"), ...whole(compare, { ...base, ...live }), set: now(ideas.length, live),
      pin: { set: pale, label: caseName(params, Object.fromEntries(Object.entries(pale).filter(([k, v]) => v !== (live[k] ?? base[k])))) || "The other case", ...(typeof compare.beside === "boolean" ? { beside: compare.beside } : {}) },
      ...show(compare, charts(compare)), say: both(text(compare.say) || idea, text(compare.because)),
    });
    if (idea && text(compare.because) && learn.length < 5) learn.push({ idea: sentence(idea), because: sentence(text(compare.because)), beat: "compare", ...(compare.holds !== undefined ? { holds: compare.holds } : {}) });
  }
  if (rule) {
    const tex = text(rule.tex).replace(/^\$+|\$+$/g, "");
    const symbols = isObj(rule.symbols) ? Object.entries(rule.symbols).map(([k, v]) => `$${maths(k)}$ is ${text(v).replace(/[.\s]+$/, "")}`) : [];
    const means = symbols.length ? `Here ${symbols.length > 1 ? `${symbols.slice(0, -1).join(", ")} and ${symbols.at(-1)}` : symbols[0]}.` : sentence(text(rule.symbols));
    const controls = Object.entries(params).filter(([, p]) => isObj(p) && !p.hidden).map(([k]) => k);
    const tries = text(rule.try).toLowerCase();
    // The controls that the task for the reader names, or else the first ones
    const named = controls.filter((k) => new RegExp(`(?<![a-z0-9_])${k.toLowerCase()}(?![a-z0-9_])`).test(tries) || words(text((params[k] as Obj).label)).some((w) => tries.includes(w)));
    // The rule is read from what has come out, so the run stands at its end and not at its start
    const last = ideas.at(-1);
    const end = typeof rule.at === "number" ? rule.at : typeof last?.until === "number" ? last.until : timed ? lasts(doc, { ...base, ...setOf(last?.set), ...setOf(rule.set) }) : undefined;
    const until = typeof rule.until === "number" ? rule.until : end;
    story.push({
      id: "rule", title: text(rule.title) || "The rule", ...span({ at: end, until }), set: now(ideas.length, { ...setOf(last?.set), ...(predict && asks === ideas.length ? setOf(predict.to) : {}), ...setOf(rule.set) }),
      ...show(rule, [...charts(rule), ...(named.length ? named : controls).slice(0, 4)]),
      say: [sentence(text(rule.say)), tex && `$${tex}$.`, means, sentence(text(rule.try))].filter(Boolean).join(" "),
    });
  }
  return { ...(learn.length ? { learn } : {}), story };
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
  // The same number, without the unit of the time
  if (typeof p.value === "string" && (m = /^`t` carries the unit "([^"]+)"/.exec(hint)) && /(?<![\w.])t(?![\w(])/.test(p.value)) {
    const params = (d.params ??= {}) as Obj;
    const same = (v: unknown) => isObj(v) && v.hidden === true && v.value === 1 && v.unit === m![1];
    const one = Object.keys(params).find((k) => same(params[k])) ?? ["t_unit", "one_unit_of_time"].find((k) => params[k] === undefined && !(isObj(d.vars) && k in d.vars));
    if (one === undefined) return undefined;
    params[one] ??= { value: 1, unit: m[1], hidden: true };
    (p.in as Obj)[p.key] = p.value.replace(/(?<![\w.])t(?![\w(])/g, `(t/${one})`);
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
  // Only in running text. On a label a number can be the length of a scale bar
  if (/^(?:story|about|learn)\b/.test(path) && typeof p.value === "string" && (m = /^"([^"]+)" is typed, and it is wrong/.exec(message)) && /^Write \{[^}]+\}$/.test(hint)) {
    if (p.value.split(m[1]).length !== 2) return undefined;
    (p.in as Obj)[p.key] = p.value.replace(m[1], hint.slice("Write ".length));
    return `${at}: "${m[1]}" is now the live value ${hint.slice("Write ".length)}`;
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
export function mend(given: StemDoc, ms = 12_000): { doc: StemDoc; notes: string[]; hints: string[]; report: Report } {
  const end = Date.now() + ms;
  let doc = given;
  let report = whole(doc);
  const notes: string[] = [];
  const failed = new Set<string>();
  for (let round = 0; round < 6 && Date.now() < end; round++) {
    const todo = report.issues.filter((i) => !failed.has(keyOf(i)));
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
