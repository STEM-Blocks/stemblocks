/**
 * The legend: what the arrows and parts of the scene stand for, each with its value now. Most rows make
 * themselves, from arrows and machines that show a quantity with a unit. `legend` on a node adds or
 * changes its row, and `legend` of the document adds rows.
 */
import { beside, family, first, kin, onlyFlat, realTex, sentence, symbols } from "./apart.ts";
import { infoOf } from "./block.ts";
import { parse, type Ast, type Env, type Fn, type Scope } from "./expr.ts";
import { writtenAt } from "./landed.ts";
import { tryCompile, type Program } from "./model.ts";
import { tidy } from "./tidy.ts";
import type { SceneProgram } from "./scene.ts";
import { figures, isGap, type Gap } from "./shown.ts";
import { NODES } from "./spec.ts";
import type { Text, Tone, Issue, LegendRow, SceneNode, StemDoc } from "./types.ts";
import { dimName, infer, parseUnit, sameDim, UnitError, type Known } from "./units.ts";
import type { CNode, Row } from "./vocab.ts";

export type Sign = "arrow" | "line" | "dash" | "dot" | "area";
export type CLegend = {
  /** The node it belongs to, if there is one */
  node?: string;
  sign: Sign; tone: Tone;
  label: Text; tex?: string; unit?: string; gap?: Gap; digits: number; /** Its formula, and the step of its slider when it is a setting */ src?: string; step?: number;
  f: Fn;
  /** Whether what it names is in the picture now */
  on: (e: Env, flat: boolean) => boolean;
  /** Settings, and time, that decide about that. None when it is always there */
  needs?: ReadonlySet<number>;
  /** One row for many copies: `f` gives the largest, and writes here whether the others differ */
  most?: { now: boolean };
  /** Only a name, such as that of a path. `f` gives no number */
  bare?: true;
};

/** Rows that make themselves. More would be a table, and not a legend. */
const FEW = 6;
/** A name starts a row here, and stands in the middle of nothing: "weight" is written "Weight". */
const cap = (t: Text): Text => typeof t === "string" ? (/^[a-z]{2}/.test(t) ? t[0].toUpperCase() + t.slice(1) : t) : Object.fromEntries(Object.entries(t).map(([l, s]) => [l, cap(s) as string]));
/** More copies than this are not looked at for one number. */
const COPIES = 12_000;
/** Runs through the copies of a node that are in the picture, until `f` says stop. */
export function copies(node: CNode, e: Env, f: () => boolean): boolean {
  const { chain } = node;
  let left = COPIES;
  const walk = (d: number, k: number): boolean => {
    if (d === chain.length) return --left < 0 || f();
    const c = chain[d];
    if (k < c.loops.length) {
      const n = Math.min(COPIES, Math.round(c.loops[k].count(e)));
      for (let i = 0; i < n; i++) {
        e[c.loops[k].slot] = i;
        if (walk(d, k + 1)) return true;
      }
      return false;
    }
    for (const l of c.lets) e[l.slot] = l.f(e);
    return !(c.p.show && !((c.p.show as Fn)(e) > 0.05)) && walk(d + 1, 0);
  };
  return walk(0, 0);
}
/** The value for all copies together: the largest, by its size. */
function largest(node: CNode, f: Fn, most: { now: boolean }): Fn {
  let [top, low] = [0, 0];
  let e: Env;
  const look = () => {
    const v = f(e);
    if (!Number.isFinite(v)) return false;
    if (Number.isNaN(top) || Math.abs(v) > Math.abs(top)) top = v;
    if (Number.isNaN(low) || Math.abs(v) < Math.abs(low)) low = v;
    return false;
  };
  return (env) => {
    e = env;
    top = low = NaN;
    copies(node, e, look);
    most.now = Math.abs(top - low) > Math.abs(top) * 1e-6;
    return Number.isNaN(top) ? 0 : top;
  };
}

/** `$x_1$` alone is a symbol, other words are a name. */
const symbol = (t: Text | undefined) => (typeof t === "string" ? /^\$([^$]+)\$$/.exec(t.trim())?.[1] : undefined);
/** So is a letter with an index: "F_d" is no name for a row when the part says that it is the drag. */
const letter = (t: Text | undefined) => (typeof t === "string" && /^[A-Za-z](_(\w+|\{\w+\}))?$/.test(t.trim()) ? t.trim() : undefined);
const live = (t: Text) => Object.values(typeof t === "string" ? { t } : t).some((s) => /[{$[]/.test(s));

export function compileLegend(doc: StemDoc, program: Program, scene: SceneProgram, issues: Issue[]): CLegend[] {
  const { scope } = program;
  const unit = unitsOf(doc, scope);
  const many = (node: CNode) => node.chain.some((c) => c.loops.length);
  const shows = (node?: CNode) => {
    if (!node) return () => true;
    const side = (flat: boolean) => node.chain.every((c) => !c.only || (c.only === "2d") === flat);
    if (many(node)) return (e: Env, flat: boolean) => side(flat) && copies(node, e, () => true);
    return (e: Env, flat: boolean) => side(flat) && node.chain.every((c) => !c.p.show || (c.p.show as Fn)(e) > 0.05);
  };
  const slots = new Set([program.t, ...program.params.map((p) => p.slot)]);
  const made = new Map(program.vars.map((v) => [v.slot, v]));
  const states = new Set(program.states.map((s) => s.slot));
  /** What stands behind the names in a formula: parameters, and time for all that moves */
  const roots = (deps: Iterable<number>, out: Set<number>, seen = new Set<number>()): Set<number> => {
    for (const d of deps) {
      if (seen.has(d)) continue;
      seen.add(d);
      const v = made.get(d);
      if (slots.has(d)) out.add(d);
      else if (states.has(d)) out.add(program.t);
      if (v) {
        if (v.moves) out.add(program.t);
        roots(v.deps, out, seen);
      }
    }
    return out;
  };
  /** A force ends where its body lands, and then its row has no value. One that never changes, such as a weight, keeps it */
  const ends = (node: CNode, f: Fn, deps: ReadonlySet<number>): Fn => {
    const at = (node.raw as { at?: unknown }).at;
    if (node.type !== "arrow" || !program.land || !Array.isArray(at) || ![...deps].some((d) => states.has(d) || d === program.t || made.get(d)?.moves)) return f;
    const read = new Set(at.flatMap((v) => [...(tryCompile(v as string, node.scope, "", [])?.deps ?? [])]));
    const mark = program.land.find((l) => read.has(l.mark))?.mark;
    return mark === undefined ? f : (e) => (e[mark] > 0 ? NaN : f(e));
  };
  const needs = (node: CNode): ReadonlySet<number> | undefined => {
    if (!node.chain.some((c) => c.raw.show !== undefined || c.loops.length || c.only)) return undefined;
    const out = new Set<number>();
    for (const c of node.chain) for (const x of [c.raw.show, ...Object.values(c.raw.repeat ?? {}), ...(c.raw.show === undefined ? [] : Object.values(c.raw.let ?? {}))]) if (x !== undefined) roots(tryCompile(x, c.scope, "", [])?.deps ?? [], out);
    return out;
  };
  // Names of `let` are only right after they are worked out for this node
  const bound = (node: CNode) => node.chain.some((c) => c.loops.length || c.lets.length);
  const value = (f: Fn, node?: CNode): Pick<CLegend, "f" | "most"> => {
    if (!node || !bound(node)) return { f };
    const most = { now: false };
    return { f: largest(node, f, most), most };
  };
  const own: CLegend[] = [];
  const auto: CLegend[] = [];
  /** The whole sentence behind a name that was cut out of it */
  const whole = new Map<CLegend, Text>();
  const row = (r: LegendRow, path: string, base: Omit<CLegend, "f" | "digits" | "step" | "src" | "label"> & { label?: Text }, node?: CNode) => {
    if (r.value === "none") return;
    const own_ = node ? node.scope : scope;
    const c = tryCompile(r.value, own_, `${path}.value`, issues);
    if (!c) return;
    const known = infoOf(doc, String(r.value).replace(/^\s*-|\s/g, ""));
    const label = r.label ?? known?.label ?? base.label ?? String(r.value);
    const src = String(r.value).replace(/^\s*-|\s/g, "");
    const tex = realTex(src, r.tex ?? known?.tex ?? base.tex, label);
    own.push({ ...base, sign: r.sign ?? base.sign, tone: r.tone ?? base.tone, label: cap(label), tex, unit: r.unit ?? known?.unit ?? unit(String(r.value), node), gap: isGap(String(r.value), r.unit ?? known?.unit ?? unit(String(r.value), node), (n) => infoOf(doc, n)), src, ...figures(r.digits, known, c.ast, r.unit ?? known?.unit, (n) => infoOf(doc, n)), ...value(tidy(c, own_), node) });
  };
  for (const node of scene.nodes) {
    const raw = node.raw as SceneNode & { label?: Text; legend?: LegendRow | string | number; vec?: unknown[]; tone?: Tone; about?: Text };
    const kind = NODES[node.type];
    const sign: Sign = kind.sign ?? (node.type === "arrow" || node.type === "angle" ? "arrow" : ["line", "trail", "stream"].includes(node.type) ? "line" : ["sphere", "flow"].includes(node.type) ? "dot" : "area");
    const tone: Tone = raw.tone ?? kind.tone ?? (node.type === "arrow" ? (node.quiet ?? "force") : "accent");
    // The row of an own part belongs to the part as a whole
    const base = { node: node.id.replace(/\/@.*$/, ""), sign, tone, on: shows(node), needs: needs(node) };
    const mark = letter(raw.label);
    const short = mark !== undefined && first(raw.about) !== undefined;
    const plain = raw.label !== undefined && !short && !live(raw.label) ? raw.label : undefined;
    const tex = symbol(raw.label) ?? (short ? mark : undefined);
    if (raw.legend !== undefined) {
      row(typeof raw.legend === "object" ? raw.legend : { value: raw.legend }, `nodes.${node.id}.legend`, { ...base, tex, label: plain ?? first(raw.about) }, bound(node) ? node : undefined);
      continue;
    }
    // One row speaks for all copies of an arrow. Copies of a machine are each their own
    if (many(node) && node.type !== "arrow") continue;
    const add = ({ src, label, or, signed, ...own }: Row) => {
      const names = src.map((s) => infoOf(doc, s.replace(/^\s*-|\s/g, "")));
      const one = names.length === 1 ? names[0] : undefined;
      const said = label ?? one?.label ?? or ?? first(raw.about);
      const u = one?.unit ?? unit(src.length === 1 ? src[0] : `hypot(${src.join(", ")})`, node) ?? own.unit;
      // Lengths of copies are often shares of a circle, which are no quantity
      if (said === undefined || !u || u === "1" || (u === "rad" && many(node))) return;
      const c = tryCompile(src.length > 1 ? `hypot(${src.join(", ")})` : signed ? src[0] : `abs(${src[0]})`, node.scope, "", []);
      if (!c) return;
      const r: CLegend = { ...base, tone: own.tone ?? tone, label: cap(said), tex: tex ?? one?.tex, unit: u, gap: isGap(src[0], u, (n) => infoOf(doc, n)), src: src.length === 1 ? src[0].replace(/^\s*-|\s/g, "") : src.join(), ...figures(undefined, one), ...value(ends(node, tidy(c, node.scope), c.deps), node) };
      auto.push(r);
      const long = (label ?? one?.label ?? or) === undefined ? first(raw.about, sentence) : undefined;
      if (long) whole.set(r, cap(long));
    };
    if (node.type === "arrow" && Array.isArray(raw.vec)) {
      const src = raw.vec.map(String).filter((s) => !/^\s*-?0*\.?0*\s*$/.test(s));
      if (src.some((s) => Number.isNaN(+s))) add({ src, label: plain, signed: src.length === 1 && /^[a-zA-Z_]\w*$/.test(src[0]) });
    } else node.vocab?.legend?.(node, plain).forEach(add);
  }
  const list = doc.legend ?? [];
  list.forEach((r, i) => row(typeof r === "object" ? r : { value: r }, `legend.${i}`, { sign: "area", tone: "ink", on: shows() }));
  // Two things that were cut to the same name keep their sentences
  const alike = new Map<string, number>();
  for (const r of [...own, ...auto]) alike.set(JSON.stringify(r.label), (alike.get(JSON.stringify(r.label)) ?? 0) + 1);
  for (const r of auto) if (alike.get(JSON.stringify(r.label))! > 1) r.label = whole.get(r) ?? r.label;
  if (!doc.legend) auto.push(...ways([...own, ...auto]));
  const seen = new Set<string>();
  const once = [...own, ...auto].filter((r) => {
    const key = `${JSON.stringify(r.label)}|${r.tone}`;
    return !seen.has(key) && seen.add(key);
  });
  return once.slice(0, Math.max(FEW, own.length)).map((r) => ({ ...r, label: symbols(r.tex ? beside(r.label, r.tex) : r.label) }));

  /** Curves of one family and one look share a row: "Harmonic 1, 2, 3". */
  function families(rows: readonly CLegend[]): CLegend[] {
    const done = new Set<CLegend>();
    return rows.flatMap((r) => {
      if (done.has(r)) return [];
      const all = kin(rows.filter((o) => !done.has(o) && o.sign === r.sign && o.tone === r.tone), r, (o) => o.label);
      if (!all.length) return [r];
      for (const o of all) done.add(o);
      const needs = new Set(all.flatMap((o) => [...(o.needs ?? [])]));
      return [{ ...r, label: family(all.map((o) => o.label))!, on: (e: Env, flat: boolean) => all.some((o) => o.on(e, flat)), needs: all.every((o) => o.needs) ? needs : undefined }];
    });
  }
  /**
   * Paths, curves and balls that say what they are and have no name in the scene. One alone needs no
   * row; two or more have to be told apart. A ball on its own path is explained by the path.
   */
  function ways(rows: readonly CLegend[]): CLegend[] {
    const told = new Set(rows.map((r) => r.node));
    const out: CLegend[] = [];
    const balls: CLegend[] = [];
    const followed = new Set(scene.nodes.filter((n) => n.type === "trail" && typeof writtenAt(n.raw.at) === "string").map((n) => writtenAt(n.raw.at) as string));
    for (const node of scene.nodes) {
      const raw = node.raw as SceneNode & { label?: Text; tone?: Tone; about?: Text; dash?: unknown; opacity?: unknown };
      const ball = node.type === "sphere" || node.type === "point";
      if (!(node.type === "trail" || (node.type === "line" && raw.curve) || (ball && !followed.has(node.id)))) continue;
      const tone = node.tone ? undefined : (raw.tone ?? node.quiet ?? (node.type === "trail" ? "velocity" : node.type === "line" ? "ink" : node.type === "point" ? "accent" : undefined));
      const name = first(raw.about);
      if (raw.label !== undefined || raw.legend !== undefined || node.p.color || node.vocab?.legend?.(node).length || node.id.includes("/") || (ball && many(node)) || told.has(node.id) || !tone || !name || live(name)) continue;
      (ball ? balls : out).push({ node: node.id, sign: ball ? "dot" : raw.dash ? "dash" : "line", tone, label: cap(name), digits: 3, f: () => NaN, bare: true, on: shows(node), needs: needs(node) });
    }
    // Words in the scene in the same colour name it already
    const signs = scene.nodes.filter((n) => n.type === "label");
    // A caption is only the name of a curve when both share a word: "Thin lines: harmonics" says nothing of a wave in the same grey
    const parts = (t: unknown) => new Set((typeof t === "string" ? t : Object.values((t ?? {}) as Record<string, string>).join(" ")).toLowerCase().match(/\p{L}{3,}/gu) ?? []);
    const named = (r: CLegend) => signs.some((n) => {
      if (n.raw.tone !== r.tone) return false;
      const words = parts(n.raw.text);
      return words.size < 2 || [...parts(r.label)].some((w) => words.has(w));
    });
    const written = new Set(signs.map((n) => n.raw.tone));
    const open = families(out.filter((r) => !named(r)));
    if (!open.length) return [];
    const tones = new Set([...rows, ...out].map((r) => r.tone));
    // On a drawing of curves two dots or more are readings, and each says what it reads
    const read = onlyFlat(doc) && balls.length > 1;
    const all = [...open, ...balls.filter((r) => (read || !tones.has(r.tone)) && !written.has(r.tone))];
    // A path without a row is still seen beside the others
    const silent = scene.nodes.some((n) => n.type === "trail" && n.raw.legend === "none" && n.raw.label === undefined);
    // Two names behind the same mark would tell nothing
    const clear = all.filter((r) => !all.some((o) => o !== r && o.sign === r.sign && o.tone === r.tone && JSON.stringify(o.label) !== JSON.stringify(r.label)));
    return new Set(clear.map((r) => JSON.stringify(r.label))).size > 1 || (clear.length && (silent || (out.length > 1 && clear.some((r) => many(scene.byId.get(r.node!)!))))) ? clear : [];
  }
}

/** The unit of a formula, written as the document writes it where it can. A node knows its own names too. */
export function unitsOf(doc: StemDoc, scope: Scope): (src: string, node?: CNode) => string | undefined {
  const all = { ...doc.params, ...doc.states, ...doc.lists, ...doc.fields, ...doc.vars } as Record<string, unknown>;
  const memo = new Map<string, Known>();
  const written = Object.keys(all).flatMap((n) => infoOf(doc, n)?.unit ?? []);
  let calls = 0;
  const sym = (name: string): Known | undefined => {
    const had = memo.get(name);
    if (had !== undefined) return had;
    memo.set(name, null);
    const own = infoOf(doc, name);
    let k: Known = own?.unit ? parseUnit(own.unit) : null;
    const v = doc.vars && Object.hasOwn(doc.vars, name) ? doc.vars[name] : undefined;
    if (!k && v !== undefined) k = look(parse(typeof v === "object" ? v.expr : v));
    memo.set(name, k);
    return k;
  };
  const fn = (name: string) => {
    const f = ++calls < 5000 ? scope.fns.get(name) : undefined;
    return f && doc.fns?.[name] ? { args: f.args, ast: f.ast, table: doc.fns[name].table } : undefined;
  };
  const look = (n: Ast, names: (name: string) => Known | undefined = sym): Known => {
    try {
      const k = infer(n, names, fn);
      return k && !k.lit ? k : null;
    } catch (e) {
      if (e instanceof UnitError) return null;
      throw e;
    }
  };
  /** The names of copies count, and names of `let` have the unit of their formula */
  const locals = (node: CNode) => {
    const own = new Map<string, Known>();
    const get = (name: string) => (own.has(name) ? own.get(name)! : sym(name));
    for (const c of node.chain) {
      for (const n of Object.keys(c.raw.repeat ?? {})) own.set(n, parseUnit("1"));
      for (const [n, x] of Object.entries(c.raw.let ?? {})) own.set(n, look(parse(x as string | number), get));
    }
    return get;
  };
  return (src, node) => {
    try {
      const k = look(parse(src), node && node.chain.some((c) => c.raw.repeat || c.raw.let) ? locals(node) : sym);
      if (!k || k.f === null) return undefined;
      const same = written.find((w) => {
        const u = parseUnit(w);
        return u && sameDim(u.d, k.d) && Math.abs(u.f / k.f! - 1) < 1e-6;
      });
      return same ?? (Math.abs(k.f - 1) < 1e-6 && k.d.some((d) => d) ? dimName(k.d).replace(/·/g, "*") : undefined);
    } catch {
      return undefined;
    }
  };
}
