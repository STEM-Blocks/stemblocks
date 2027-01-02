/**
 * A picture of a block at a moment, at a story beat, or of several moments on one sheet.
 * The command line, the MCP server and the Studio all ask here, so they show the same thing.
 */
import type { Canvas } from "./canvas.ts";
import { dark, light } from "./look.ts";
import { factsOf, GRAVE, spanOf } from "./facts.ts";
import { contactSheet, pageView } from "./preview.ts";
import { marksOf } from "./raster.ts";
import { parseCite, UNFOCUSED, type Stem } from "./stem.ts";
import { pick, plain, withUnit, type Part } from "./text.ts";
import type { Face, Mode } from "./types.ts";

export type Aim = {
  /** A cited moment, as in "stem:id?t=2.4&k=300" */ at?: string;
  /** What this story beat shows at its end */ beat?: string;
  t?: number; set?: Record<string, number>; /** Another setting beside it, as a reader pins one */ pin?: Record<string, number>; view?: Mode; /** Straight from one side */ from?: Face; explode?: number; dark?: boolean; /** As on a phone, with the words as large as there */ phone?: boolean;
};
export type Shot = Aim & { /** Every beat on one sheet */ beats?: boolean; /** Several moments on one sheet */ times?: readonly number[]; /** Start, middle, end and the ends of the controls on one sheet */ review?: boolean; marks?: boolean; plain?: boolean; width?: number; /** The most pixels of one picture */ limit?: number };
export type Picture = { width: number; height: number; data: Uint8Array };
export type Drawn = {
  picture: Picture; /** Pictures on the sheet */ count: number;
  /** The numbers on the parts */ marks: { n: number; node: string; type: string; about: string }[];
  /** Words that cover each other or leave the picture */ trouble: string[];
  /** Each beat's words with live numbers filled in, when `beats` is true */ beats?: string[];
};

/** Brings the block to its beat. A beat that asks first is shown after the answer, unless `waiting`. */
function toBeat(s: Stem, id: string, waiting = false): void {
  const b = s.beats.find((x) => x.id === id);
  if (!b) throw new Error(s.beats.length ? `Beats: ${s.beats.map((x) => x.id).join(", ")}` : "This block has no story");
  s.goto(b.id);
  if (s.asking && waiting) return;
  if (s.asking) s.answer("skipped");
  s.seek(b.until ?? b.at ?? 0);
}
/** What was asked for goes on top of what a beat shows. */
function own(s: Stem, o: Aim): void {
  if (o.pin) s.pin(o.pin);
  if (o.set) s.set(o.set);
  if (o.view) s.look(o.view);
  if (o.from) s.from(o.from);
  if (o.explode) s.explode(o.explode);
}
/** Brings the block to the moment that is asked for. The block must be calm, so nothing glides. */
export function aim(s: Stem, o: Aim): void {
  if (o.phone) s.fit(360);
  const { doc } = s.block;
  if (o.at) {
    const c = parseCite(o.at);
    if (!c || !s.go({ ...c, id: s.id })) throw new Error(`"${o.at}" is not an address of this block`);
  }
  const unknown = Object.keys({ ...o.set, ...o.pin }).filter((n) => !doc.params?.[n]);
  if (unknown.length) throw new Error(`No parameter ${unknown.join(", ")}. There is ${Object.keys(doc.params ?? {}).join(", ")}`);
  if (o.beat) toBeat(s, o.beat);
  own(s, o);
  if (o.t !== undefined) s.seek(o.t);
  s.theme = o.dark ? dark : light;
}
/** Parts out of the focus of a beat fade. */
export const fadeOf = (s: Stem) => (id: string): number => {
  const on = s.snap.focus;
  return !on.length || s.block.scene.byId.get(id)!.chain.some((c) => on.includes(c.id)) ? 1 : UNFOCUSED;
};
export const widthOf = (o: Shot): number => Math.round(Math.min(2400, Math.max(200, o.width || (o.beats || o.times || o.review ? 600 : 900))));

/** Short readable summary of changed settings for a contact-sheet title. */
function setSummary(doc: Stem["block"]["doc"], set: Record<string, number>): string {
  const entries = Object.entries(set).map(([k, v]) => {
    const opt = doc.params?.[k]?.options?.find((x) => x.value === v);
    return `${k}=${opt ? pick(opt.label, "en") : +v.toPrecision(4)}`;
  });
  return entries.length <= 3 ? entries.join(", ") : `${entries.slice(0, 3).join(", ")}, +${entries.length - 3}`;
}

/** Draws what `aim` has brought the block to. */
export function draw(s: Stem, o: Shot): Drawn {
  const { doc, flat } = s.block;
  const width = widthOf(o);
  // A document can ask for a very tall picture
  if (!((width * width) / s.aspect <= (o.limit ?? 12e6))) throw new Error(`A picture of ${width} by ${Math.round(width / s.aspect)} pixels is too large. Check view.aspect, or ask for a smaller width`);
  const look = { width, background: o.dark ? "#15191a" : "#ffffff", fade: fadeOf(s) };
  const trouble: string[] = [];
  const clock = () => (doc.time ? `t = ${withUnit(String(+s.t.toPrecision(4)), doc.time.unit ?? "s")}` : "");
  if (!o.beats && !o.times && !o.review) {
    s.sim.at(s.t);
    const marks = o.marks ? marksOf(s.items()) : undefined;
    const plain = o.plain || o.marks;
    const page = pageView(s, { ...look, plain, marks }, plain ? "" : [pick(s.beats.find((b) => b.id === s.snap.beat)?.title, s.locale), clock()].filter(Boolean).join(", "));
    return { picture: page.picture, count: 1, trouble: page.trouble, marks: (marks ?? []).map((m) => ({ n: m.n, node: m.node, type: flat.nodes[m.node].type, about: pick(flat.nodes[m.node].about, "en") })) };
  }
  const pages: Canvas[] = [];
  const beatWords: string[] = [];
  const wordsOf = (w: Record<string, Part[]>) => plain(w[s.locale] ?? w.en ?? w[""] ?? Object.values(w)[0] ?? [], s.env, s.locale);
  const add = (title: string, where: string) => {
    const page = pageView(s, { ...look, plain: o.plain }, title);
    trouble.push(...page.trouble.map((q) => `${where}: ${q}`));
    pages.push(page.picture);
  };
  if (o.beats) {
    if (!s.beats.length) throw new Error("This block has no story");
    for (const [i, b] of s.beats.entries()) {
      const compiled = s.block.say[i];
      let askLine = "";
      // A beat that asks first is shown twice: while the question waits, and after the answer
      if (b.ask) {
        toBeat(s, b.id, true);
        own(s, o);
        // The title would give the answer away, so the page keeps it back too
        add(`${i + 1}. The question`, `${b.id}, question`);
        if (compiled?.ask) {
          const q = wordsOf(compiled.ask.question);
          const opts = compiled.ask.options?.map((x) => `${wordsOf(x.text)}${x.right ? "*" : ""}`).join(" | ");
          askLine = opts ? `\n   Q: ${q} [${opts}]` : `\n   Q: ${q}`;
        }
      }
      toBeat(s, b.id);
      own(s, o);
      add([`${i + 1}. ${pick(b.title, s.locale)}`, clock()].filter(Boolean).join(", "), b.id);
      if (compiled) {
        const title = pick(b.title, s.locale);
        const body = wordsOf(compiled.words);
        beatWords.push(`${i + 1}. ${title ? `${title}: ` : ""}${body}${askLine}`);
      }
    }
  } else if (o.review) {
    const base = { ...s.snap.params };
    const free = Object.entries(doc.params ?? {}).filter(([, p]) => !p.hidden);
    const sliders = free.filter(([, p]) => !p.options && p.min !== undefined && p.max !== undefined);
    const choices = free.filter(([, p]) => p.options && p.options.length > 1);
    const dynamic = !!doc.time && s.duration > 0;
    const panels: { label: string; where: string; set?: Record<string, number>; at: number }[] = dynamic
      ? [
          { label: "Start", where: "start", at: 0 },
          { label: "Middle", where: "middle", at: 0.5 },
          { label: "End", where: "end", at: 1 },
        ]
      : [{ label: "Default", where: "default", at: 0 }];
    if (sliders.length) {
      const low = Object.fromEntries(sliders.map(([k, p]) => [k, p.min!]));
      const high = Object.fromEntries(sliders.map(([k, p]) => [k, p.max!]));
      panels.push({ label: `Low (${setSummary(doc, low)})`, where: "low", set: low, at: dynamic ? 0.25 : 0 });
      panels.push({ label: `High (${setSummary(doc, high)})`, where: "high", set: high, at: dynamic ? 0.5 : 0 });
      if (!dynamic && !choices.length && sliders.length >= 2) {
        const mix = Object.fromEntries(sliders.map(([k, p], i) => [k, i % 2 === 0 ? p.max! : p.min!]));
        panels.push({ label: `Mixed (${setSummary(doc, mix)})`, where: "mixed", set: mix, at: 0 });
      }
    }
    if (choices.length) {
      const [name, p] = choices[0];
      const others = p.options!.filter((opt) => opt.value !== base[name]);
      for (const opt of others.slice(0, Math.max(1, 6 - panels.length))) {
        const picked = { [name]: opt.value };
        panels.push({ label: setSummary(doc, picked), where: `${name}=${opt.value}`, set: picked, at: dynamic ? 0.5 : 0 });
      }
    }
    const visibleMeshes = () => {
      s.sim.at(s.t);
      return new Set(s.items().filter((i) => i.t === "mesh" && i.n > 0 && i.c[3] > 0.2).map((i) => i.node)).size;
    };
    for (const p of panels.slice(0, 6)) {
      s.set(p.set ? { ...base, ...p.set } : base);
      if (dynamic && p.set) {
        s.seek(0);
        const startCount = visibleMeshes();
        let chosen = p.at;
        for (const q of [p.at, 0.1, 0.04, 0]) {
          s.seek(q * s.duration);
          chosen = q;
          if (visibleMeshes() >= startCount) break;
        }
        s.seek(chosen * s.duration);
      } else {
        s.seek(dynamic ? p.at * s.duration : 0);
      }
      add([p.label, clock()].filter(Boolean).join(", "), p.where);
    }
    s.set(base);
  } else for (const t of o.times!) {
    s.seek(t);
    add(clock(), `t=${t}`);
  }
  return { picture: contactSheet(pages, look.background, !!o.dark), count: pages.length, marks: [], trouble, ...(beatWords.length ? { beats: beatWords } : {}) };
}

/** The end of each beat on one small sheet, or the start, middle and end of a block without a story. */
export function ends(s: Stem, width = 380): { picture: Picture; trouble: string[] } {
  const look = { width, background: "#ffffff", alone: true };
  s.theme = light;
  const trouble = new Set<string>();
  const add = (title: string, where: string) => {
    const page = pageView(s, { ...look, fade: fadeOf(s) }, title);
    for (const q of page.trouble) trouble.add(`${where}: ${q}`);
    return page.picture;
  };
  const pages = s.beats.length
    ? s.beats.slice(0, 9).map((b, i) => {
        toBeat(s, b.id);
        // Without `until` a beat plays to the end of the run
        s.seek(spanOf(s, b.id)[1]);
        return add(`${i + 1}. ${b.id}`, b.id);
      })
    : (s.block.doc.time ? [0, 0.5, 1] : [0]).map((q) => {
        s.seek(q * s.duration);
        return add(`t = ${+s.t.toPrecision(3)}`, `t = ${+s.t.toPrecision(3)}`);
      });
  return { picture: contactSheet(pages, look.background, false), trouble: [...trouble] };
}

/** One beat of a review: what it says and what is really in its picture. */
export type Reviewed = { id: string; title: string; words: string; /** What the reader shall take from it */ ideas: string[]; facts: string[] };
/** Two beats stand on one sheet, each with its start and its end, so that the words can be read. */
const ON_SHEET = 4;
/** The most beats of a review. A good story has four to six. */
const BEATS = 8;
/**
 * The whole story for somebody who judges it: start and end of each beat in pictures, its words with live numbers,
 * and the facts of its picture. A block without a story is one beat called "scene".
 */
export function review(s: Stem, o: { width?: number; /** Without the pictures */ bare?: boolean } = {}): { sheets: Picture[]; beats: Reviewed[]; trouble: string[]; /** Beats that were left out */ more: number } {
  const { doc } = s.block;
  const look = { width: o.width ?? 560, background: "#ffffff" };
  const sheets: Canvas[][] = [[]];
  const beats: Reviewed[] = [];
  const trouble = new Set<string>();
  const told = new Set<string>();
  const say = (w: Record<string, Part[]>) => plain(w[s.locale] ?? w.en ?? w[""] ?? Object.values(w)[0] ?? [], s.env, s.locale);
  const all = s.beats.length ? s.beats.slice(0, BEATS) : [undefined];
  s.theme = light;
  for (const [i, b] of all.entries()) {
    if (b) toBeat(s, b.id);
    const span: readonly [number, number] = b ? spanOf(s, b.id) : [0, doc.time ? s.duration : 0];
    const title = b ? pick(b.title, s.locale) : pick(doc.title, s.locale);
    // What was said of an earlier beat is said again only when it is mostly a fault
    const facts = factsOf(s, b?.id, span).filter(({ line, weight }) => {
      const same = line.replace(/ ?\(?at t = [\d.e+-]+\)?/g, "");
      const known = told.has(same);
      told.add(same);
      return !known || weight >= GRAVE;
    }).map((f) => f.line);
    if (!o.bare) {
      const ends = span[1] > span[0] ? [...span] : [span[0]];
      if (sheets[sheets.length - 1].length + ends.length > ON_SHEET) sheets.push([]);
      for (const [k, t] of ends.entries()) {
        s.seek(t);
        const clock = doc.time ? `t = ${withUnit(String(+t.toPrecision(4)), doc.time.unit ?? "s")}` : "";
        const page = pageView(s, { ...look, fade: fadeOf(s) }, [`${i + 1}. ${title}`, ends.length > 1 ? (k ? "end" : "start") : "", clock].filter(Boolean).join(", "));
        sheets[sheets.length - 1].push(page.picture);
        for (const q of page.trouble) trouble.add(`${b?.id ?? "scene"}: ${q}`);
      }
    } else s.seek(span[1]);
    const said = b && s.block.say[i];
    beats.push({
      id: b?.id ?? "scene", title, words: said ? say(said.words) : say(s.block.about), facts,
      ideas: b ? s.block.learn.flatMap((l, k) => (l.beat === b.id ? [`${say(l.idea)}${l.holds ? ` (tested: ${doc.learn![k].holds})` : " (no `holds`, so nothing tests it)"}`] : [])) : [],
    });
  }
  return { sheets: sheets.filter((p) => p.length).map((p) => contactSheet(p, look.background, false)), beats, trouble: [...trouble], more: Math.max(0, s.beats.length - BEATS) };
}
/** The question for each beat. */
export const ASKED = "Does the picture show what the words say? Name what is missing.";
/** A review in words, for an assistant. */
export const reviewInWords = (r: ReturnType<typeof review>): string => [
  ...r.beats.flatMap((b) => [
    `## Beat "${b.id}": ${b.title}`, `Words: ${b.words}`, ...b.ideas.map((q) => `Idea: ${q}`),
    "Measured in the picture:", ...b.facts.map((f) => `- ${f}`), ASKED, "",
  ]),
  ...(r.trouble.length ? ["Words that cannot be read well:", ...r.trouble.slice(0, 8).map((q) => `- ${q}`), ""] : []),
  ...(r.more ? [`${r.more} more beats are left out. A good story has four to six.`, ""] : []),
].join("\n");
