/** A setting that is added by hand starts with a value that the format takes and that shows. What it needs beside it comes along. */
import { say } from "../say.ts";
import { NODES, typeIn, type Field, type SceneNode, type StemDoc } from "./core.ts";
import { SHARED } from "./names.ts";
import { addEntry, addNode, chain, freeName } from "./ops.ts";
import { blank } from "./parts.ts";
import { get, isObj, put, split } from "./paths.ts";
import { spoken } from "./simple.ts";

const keys = (v: unknown) => (isObj(v) ? Object.keys(v) : []);
/** Values that are better than the smallest one, by the name of the field, where its kind is the same */
const GOOD: Record<string, unknown> = {
  scale: 1.5, opacity: 0.5, show: 1, labelSize: 1.2, tipSize: 1.5, explode: [0, 0.2, 0], aim: [0, 1, 0], anode: "Zn", cathode: "Cu", index: "i", title: "Title", question: "What will happen?",
};
const KIND: Partial<Record<Field["t"], (v: unknown) => boolean>> = { expr: (v) => typeof v === "number", number: (v) => typeof v === "number", vec: Array.isArray, string: (v) => typeof v === "string", text: (v) => typeof v === "string" };

/** The document with one more setting: `key` of what stands at `at`. */
export function added(doc: StemDoc, at: string, key: string, field: Field): StemDoc {
  let out = doc;
  const path = at ? `${at}.${key}` : key;
  const here = split(at);
  const home = here.lastIndexOf("nodes");
  // The part that the setting is in. In an own part its neighbours are those of the own part
  const id = home >= 0 ? here[home + 1] : undefined;
  const nodesAt = home >= 0 ? here.slice(0, home + 1).join(".") : "nodes";
  const direct = home >= 0 && here.length === home + 2;
  const nodes = () => (get(out, nodesAt) ?? {}) as Record<string, SceneNode>;
  const node = id === undefined ? undefined : nodes()[id];
  const kind = direct && node ? typeIn(doc, node.type) : undefined;

  /** Parts that fit, and new ones when there are not enough. */
  function parts(types: readonly string[], n: number, inGroup = false): string[] {
    const fits = (k: string) => {
      const x = nodes()[k];
      if (k === id || !isObj(x) || (types.length && !types.includes(x.type)) || (inGroup && x.in !== node?.in)) return false;
      // Never one that follows this part, or is in it
      return id === undefined || (!chain(nodes(), k).has(id) && !JSON.stringify(x).includes(`"${id}"`) && !JSON.stringify(x).includes(`"${id}.`) && (types.length > 0 || !["group", "label", "ghosts", "fbd", "projection"].includes(x.type)));
    };
    const found = Object.keys(nodes()).filter(fits).slice(0, n);
    // A new part goes only into the scene itself
    while (found.length < n && nodesAt === "nodes") {
      const made = addNode(out, types.length ? (types.includes("sphere") ? "sphere" : types[0]) : "sphere");
      const name = made.at.slice(6);
      const same = node?.on !== undefined && made.doc.nodes[name].on !== undefined ? put(made.doc, `nodes.${name}.on`, node.on) : made.doc;
      out = inGroup && node?.in !== undefined ? put(same, `nodes.${name}.in`, node.in) : same;
      found.push(name);
    }
    return found;
  }
  /** A setting with a slider. */
  function param(): string {
    const has = Object.entries(out.params ?? {}).find(([, p]) => !p.hidden && !p.options && p.min !== undefined && p.max !== undefined);
    if (has) return has[0];
    const made = addEntry(out, "params");
    out = made.doc;
    return made.at.slice(7);
  }
  const symbol = () => (["states", "params", "vars"] as const).flatMap((s) => keys(out[s]))[0];
  const other = (section: "plots", not?: string): string => {
    const has = keys(out[section]).find((k) => k !== not);
    if (has) return has;
    const made = addEntry(out, section);
    out = made.doc;
    return made.at.slice(section.length + 1);
  };
  /** A name for a running variable that means nothing else yet. */
  const running = () => {
    const taken = JSON.stringify(node ?? {});
    return freeName((n) => SHARED.some((s) => keys(out[s]).includes(n)) || new RegExp(`\\b${n}\\b`).test(taken), "s");
  };

  function good(f: Field, name: string): unknown {
    if (f.node) return parts(f.node, 1, f.here)[0] ?? "";
    if (f.style) {
      const has = keys(out.styles)[0];
      if (has) return has;
      const made = addEntry(out, "styles");
      out = made.doc;
      return made.at.slice(7);
    }
    if (f.t === "list" && f.of!.node) return parts(f.of!.node, Math.max(1, f.min ?? 1));
    if (f.t === "list" && f.of!.place) return Array.from({ length: Math.max(2, f.min ?? 2) }, (_, i) => [-0.2 + 0.2 * i, 0, 0]);
    if (f.t === "list" && f.of!.t === "point" && (f.min ?? 0) >= 3) return [[-0.1, -0.06], [0.1, -0.06], [0, 0.1]];
    if (f.t === "object" && f.fields!.over && f.fields!.at) {
      const s = running();
      const flat = f.doc !== undefined && /corner|\[(x, y|across, up|radius, height)\]/.test(f.fields!.at.doc ?? "");
      return { over: { [s]: [0, 1, 40] }, at: flat ? [`0.1*cos(tau*${s})`, `0.06*sin(tau*${s})`] : [`0.4*${s} - 0.2`, `0.05*sin(tau*${s})`, 0] };
    }
    if (f.t === "text" && (name === "label" || name === "text")) return id !== undefined && direct ? spoken(id) : "Name";
    if (f.t === "map" && name === "repeat") return { i: 3 };
    if (f.t === "bool") return !/true by default|^false\b/i.test(f.doc ?? "");
    const v = GOOD[name];
    return v !== undefined && KIND[f.t]?.(v) ? structuredClone(v) : blank(f, name);
  }

  function value(): unknown {
    const section = here[0];
    if (direct) {
      if (key === "drag" && field.fields?.param) return { param: param() };
      if (key === "legend") return symbol() ?? "none";
      if (key === "magnify") return { on: [0, 0, 0], at: [0.5, 0.2, 0], size: 0.15 };
      if (node?.type === "probe" && (key === "from" || key === "to")) {
        const [mate, place] = key === "from" ? ["to", [0.2, 0, 0]] : ["from", [-0.2, 0, 0]];
        if (node[mate] === undefined) out = put(out, `${at}.${mate}`, place);
      }
      if (node?.type === "probe" && key === "slide") {
        const p = param();
        // It needs a way to slide along
        if (!JSON.stringify(node.at ?? "").match(new RegExp(`\\b${p}\\b`))) out = put(out, `${at}.at`, [p, ...(Array.isArray(node.at) ? node.at.slice(1) : [0, 0])]);
        return p;
      }
      if (node?.type === "probe" && (key === "stops" || key === "stop")) {
        const made = addEntry(out, "params");
        out = put(made.doc, made.at, { value: 0, min: 0, max: 1, step: 1, label: say("Place of the probe") });
        if (key === "stop") {
          out = put(put(out, `${at}.at`, undefined), `${at}.stops`, good(NODES.probe.fields.stops, "stops"));
          return made.at.slice(7);
        }
        out = put(out, `${at}.stop`, made.at.slice(7));
      }
      if (node?.type === "probe" && key === "of") {
        // Only what stands in the legend has a value to read
        const says = Object.keys(nodes()).find((k) => k !== id && nodes()[k].legend !== undefined && nodes()[k].legend !== "none" && !JSON.stringify(nodes()[k]).includes(`"${id}"`));
        if (says) return says;
        const [arrow] = parts(["arrow"], 1);
        if (arrow && nodesAt === "nodes") out = put(out, `nodes.${arrow}.legend`, symbol() ?? param());
        return arrow ?? "";
      }
      if (node?.type === "cylinder" && (key === "from" || key === "to") && node[key === "from" ? "to" : "from"] === undefined) {
        out = put(put(out, `${at}.h`, undefined), `${at}.${key === "from" ? "to" : "from"}`, key === "from" ? [0.2, 0, 0] : [-0.2, 0, 0]);
      }
      if (node?.type === "slices" && key === "bottom") {
        for (const [k, v] of [["from", -0.4], ["to", 0.4]] as const) if (node[k] === undefined) out = put(out, `${at}.${k}`, v);
        return `(${String(node.top)}) - 0.1`;
      }
      if (node?.type === "electrocell") return key === "anode" ? "Zn" : key === "cathode" ? "Cu" : good(field, key);
      if (node?.type === "molecule" && key === "atoms") return [{ element: "C" }, { element: "O" }].map((a, i) => ({ ...a, at: [i * 1.2, 0, 0] }));
    }
    if (section === "params" && key === "options") {
      const now = Number(get(out, `${at}.value`)) || 0;
      return [{ value: now, label: say("First choice") }, { value: now + 1, label: say("Second choice") }];
    }
    if (section === "fns" && key === "table") {
      out = put(out, `${at}.expr`, undefined);
      return { x: [0, 1], y: [0, 1], input: "1", output: "1" };
    }
    if (section === "fields" && key === "n") return 200;
    if (section === "fields" && (key === "left" || key === "right")) return { value: 0 };
    if (section === "plots" && key === "under") return other("plots", here[1]);
    if (key === "ensemble") {
      const p = param();
      // Spread over the slider, so that no run leaves it
      const { min = 0, max = 1 } = out.params![p];
      return { runs: 8, vary: { [p]: `${min} + ${+((max - min) / 7).toPrecision(6)}*k` } };
    }
    if (section === "story" && key === "ask") {
      return { question: say("What will happen?"), options: [{ text: say("First idea"), reply: say("Say why this happens."), right: true }, { text: say("Second idea"), reply: say("Say what the scene shows instead.") }] };
    }
    if (section === "story" && key === "look") return symbol() ?? param();
    return good(field, key);
  }

  const made = value();
  // Of the ways that say the same thing twice, only the new one stays
  for (const ways of kind?.oneOf ?? []) if (ways.includes(key)) for (const w of ways) if (w !== key) out = put(out, `${at}.${w}`, undefined);
  return put(out, path, made);
}
/** Another part whose place this one can take, for a field that takes a place. */
export function neighbour(doc: StemDoc, path: string): string | undefined {
  const here = split(path);
  const i = here.lastIndexOf("nodes");
  if (i < 0) return undefined;
  const nodes = (get(doc, here.slice(0, i + 1).join(".")) ?? {}) as Record<string, SceneNode>;
  const id = here[i + 1];
  return Object.keys(nodes).find((k) => k !== id && solid(nodes[k]) && !chain(nodes, k).has(id) && !JSON.stringify(nodes[k]).includes(`"${id}`));
}
const solid = (n: SceneNode) => isObj(n) && !["label", "ghosts", "fbd", "projection", "group"].includes(n.type);
