/** The document format in short, made from the spec. The command line and the MCP server show it. */
import { BINDERS, BUILTINS, CONSTANTS } from "./expr.ts";
import { DASH, LABEL_SIZE, MAPS, MATERIALS, PAINT, TIP, TIP_SIZE, TONES } from "./form.ts";
import { COMMON, DOC, isCommon, NODES, ownType, STYLE, type Field } from "./spec.ts";
import { styleFields } from "./style.ts";

export const SECTIONS: readonly string[] = Object.keys(DOC);
export const NODE_TYPES: readonly string[] = Object.keys(NODES);

const fluids = Object.entries(BUILTINS).filter(([, b]) => b.units);

/** Long lists of words that stand in many fields. The topic "paint" has them */
const WORDS: readonly [readonly string[], string][] = [[TONES, "tone"], [MATERIALS, "material"], [MAPS, "colour map"]];
const words = (f: Field, full = true): string => {
  const t = f.t === "expr" ? (full ? "number or formula" : "expr")
    : f.t === "vec" ? (full ? (f.place ? '[x, y, z] or "node.port"' : "[x, y, z]") : (f.place ? 'vec3|"node.port"' : "vec3"))
    : f.t === "point" ? "[x,y]"
    : f.t === "span" ? "[a,b]"
    : f.t === "enum" ? (WORDS.find(([l]) => l === f.values)?.[1] ?? f.values!.join("|"))
    : f.t === "list" ? (full ? `list of ${f.of ? words(f.of, true) : "values"}` : `${f.of ? words(f.of, false) : "any"}[]`)
    : f.t === "map" ? (full ? "object by name" : "map")
    : f.t;
  return f.or ? `${t}|${words(f.or, full)}` : t;
};
/** First clause/sentence of a field's doc, for compact default views. Full docs come via `<topic>.<field>` or `<topic>.all`. */
const brief = (doc?: string): string => {
  if (!doc) return "";
  const m = /\.\s+/.exec(doc);
  const s = m ? doc.slice(0, m.index) : doc;
  return s.length > 68 ? s.slice(0, 65).replace(/\s+\S*$/, "") + "..." : s;
};
const CORE_PLOT = new Set(["title", "over", "x", "y", "yLabel", "now", "range", "points"]);
const CORE_PLOT_Y = new Set(["expr", "label", "unit", "tone", "x", "dash", "as"]);
const MAX_COMPACT_FIELDS = 7;
/** `seen` keeps what has been written out, so that fields which many entries share stand there once. */
const table = (fs: Record<string, Field>, pad = "  ", seen = new Map<unknown, string>(), full = false, owner?: string): string[] => {
  let entries = Object.entries(fs);
  let extra: string[] = [];
  if (!full && owner && entries.length > MAX_COMPACT_FIELDS) {
    // Do not cap when most sibling fields share one sub-schema (e.g. ui), since they collapse to one line
    const distinct = new Set(entries.map(([, f]) => f.fields ?? (f.t === "map" || f.t === "list" ? f.of?.fields : f)));
    if (distinct.size > MAX_COMPACT_FIELDS) {
      const keep = owner === "plots" && pad.length === 4 ? CORE_PLOT : undefined;
      const main = keep ? entries.filter(([k]) => keep.has(k)) : [...entries.filter(([, f]) => f.req), ...entries.filter(([, f]) => !f.req)].slice(0, MAX_COMPACT_FIELDS);
      const kept = new Set(main.map(([k]) => k));
      extra = entries.filter(([k]) => !kept.has(k)).map(([k]) => k);
      entries = main;
    }
  }
  const out: string[] = [];
  const sameAs = new Map<string, string[]>();
  const flushSame = () => {
    for (const [like, ks] of sameAs) out.push(`${pad}${ks.join(", ")}: same as ${like}`);
    sameAs.clear();
  };
  for (const [k, f] of entries) {
    const inner = f.fields ?? (f.t === "map" || f.t === "list" ? f.of?.fields : undefined);
    const like = inner ? seen.get(inner) : undefined;
    if (!full && like !== undefined) {
      const list = sameAs.get(like) ?? [];
      list.push(k);
      sameAs.set(like, list);
      continue;
    }
    flushSame();
    const doc = full ? f.doc : brief(f.doc);
    const row = `${pad}${k}${f.req ? " (needed)" : ""}: ${words(f, full)}${doc ? `. ${doc}` : ""}`;
    if (!inner || pad.length >= 6) {
      out.push(row);
      continue;
    }
    if (like !== undefined) {
      out.push(`${row}${/[.!?]$/.test(row) ? "" : "."} Its fields are those of ${like}`);
      continue;
    }
    seen.set(inner, k);
    // In compact mode, collapse nested sub-objects into a one-line summary pointing to `<owner>.<k>`
    if (!full && owner && (pad.length >= 4 || (Object.hasOwn(NODES, owner) && pad.length >= 2))) {
      if (owner === "plots" && k === "y") {
        const ys = Object.entries(inner);
        const main = Object.fromEntries(ys.filter(([n]) => CORE_PLOT_Y.has(n)));
        const rest = ys.filter(([n]) => !CORE_PLOT_Y.has(n)).map(([n]) => n);
        out.push(row, ...table(main, pad + "  ", seen, false), `${pad}  more (${rest.join(", ")}): See: format ${owner}.${k}`);
        continue;
      }
      out.push(`${pad}${k}${f.req ? " (needed)" : ""}: ${words(f, false)} (${Object.keys(inner).join(", ")}). See: format ${owner}.${k}`);
      continue;
    }
    out.push(row, ...table(inner, pad + "  ", seen, full, owner));
  }
  flushSame();
  if (extra.length) out.push(`${pad}more (${extra.join(", ")}): See: format ${owner}.all`);
  return out;
};
/** Fields for colour and words that most nodes have. A type names them, and the topic "paint" explains them. */
const SHARED: Record<string, Field> = { ...PAINT, dash: DASH, tip: TIP, tipSize: TIP_SIZE, labelSize: LABEL_SIZE };
const LABEL = "Words next to it. $...$ is maths";
const isShared = (k: string, f: Field) => (Object.hasOwn(SHARED, k) && !f.req && f.t === SHARED[k].t && f.doc === SHARED[k].doc) || (k === "label" && !!f.doc?.startsWith(LABEL));
const typeRows = (fs: Record<string, Field>, full = false, owner?: string): string[] => {
  const some = Object.entries(fs).filter(([k, f]) => isShared(k, f)).map(([k]) => k);
  return [...table(Object.fromEntries(Object.entries(fs).filter(([k]) => !some.includes(k))), "  ", new Map(), full, owner), ...(some.length ? [`  ${some.join(", ")}: See: format paint`] : [])];
};
/** What every node takes. The fields with fields of their own have a topic each */
const CORE_COMMON = new Set(["in", "about", "at", "rot", "scale", "legend", "show", "only", "repeat", "pick", "let"]);
const common = (full = false): string[] => {
  const entries = Object.entries(COMMON);
  const shown = full ? entries : entries.filter(([k]) => CORE_COMMON.has(k));
  const rest = full ? [] : entries.filter(([k]) => !CORE_COMMON.has(k)).map(([k]) => k);
  return [
    ...shown.flatMap(([k, f]) => {
      const [row] = table({ [k]: { ...f, fields: undefined } }, "  ", new Map(), full);
      return [f.fields ? `${row}${/[.!?]$/.test(row) ? "" : "."} It has ${Object.keys(f.fields).join(", ")}. See: format ${k}` : row];
    }),
    ...(rest.length ? [`  more (${rest.join(", ")}): See: format <field> or nodes.all`] : []),
  ];
};

type Own = { parts?: Record<string, unknown>; styles?: Record<string, unknown>; tones?: Record<string, unknown>; maps?: Record<string, unknown> };
const names = (x: Record<string, unknown> | undefined) => Object.keys(x ?? {});
/** All sections and node types, one line each. With a document also what it defines for itself. */
export const formatList = (doc?: Own): string => [
  "Sections of a document:", ...Object.entries(DOC).map(([k, f]) => `  ${k}${f.req ? " (needed)" : ""}: ${f.doc ?? words(f)}`),
  ...(names(doc?.parts).length ? ["\nParts of this document, used like types:", ...names(doc!.parts).map((k) => `  ${k}: ${ownType(doc, k)?.doc}`)] : []),
  ...(["styles", "tones", "maps"] as const).flatMap((k) => (names(doc?.[k]).length ? [`\nIts own ${k}: ${names(doc![k]).join(", ")}`] : [])),
  "\nNode types:", ...Object.entries(NODES).map(([k, n]) => `  ${k}: ${n.doc}`),
].join("\n");

/** Fields that every node takes, and the ones for colour and lines that many share */
const ANY: Record<string, Field> = Object.assign(Object.create(null), PAINT, { dash: DASH, tip: TIP, tipSize: TIP_SIZE, labelSize: LABEL_SIZE }, COMMON);

const PARTS = `Example:
  "parts": { "cell": {
    "about": "One battery cell",
    "inputs": { "V": { "value": 3.7, "unit": "V", "label": "Voltage" }, "name": { "kind": "text", "value": "" } },
    "vars": { "h": "0.6 + V/10" },
    "nodes": {
      "can": { "type": "cylinder", "r": 0.2, "h": "h", "at": [0, "h/2", 0], "material": "copper" },
      "name": { "type": "label", "text": "{name}", "at": [0, "h/2", 0.2] }
    },
    "ports": { "plus": [0, "h", 0], "minus": [0, 0, 0] },
    "legend": "V"
  } },
  "nodes": { "a": { "type": "cell", "V": "V1", "name": "A" }, "b": { "type": "cell", "at": [1, 0, 0] }, "w": { "type": "wire", "from": "a.plus", "to": "b.minus" } }
Formulas inside know the inputs, the vars of the part, and every name of the document. What is inside is called a/can from outside.`;
const STYLES = `Example:
  "styles": { "all": { "labelSize": 0.9 }, "arrow": { "tip": "dot" }, "ghost": { "opacity": 0.3 } }
  "nodes": { "old": { "type": "box", "size": [1, 1, 1], "style": "ghost" } }`;

const FORMULAS_SHORT = [
  `Formula: number or expr string. Knows t, params, vars, states, lists, fns, ${Object.keys(CONSTANTS).join(", ")}.`,
  "Ops: + - * / % ^ < > <= >= == != && || ! c?a:b (* required, radians; use % or wrap(x,m) for modulo).",
  "Math: sin cos tan asin acos atan atan2 sinh cosh tanh exp ln log10 sqrt cbrt abs sign floor ceil round fract min max hypot clamp mix unmix remap smooth pulse bounce even slot pick wrap rand.",
  "Binders: sum(i,a,b,e), integral(x,a,b,e), quantile(i,a,b,e,p). (There is no prod, minof or maxof.)",
  "Special/stats/SVD: See: format formulas.more. Fluids: See: format fluids",
].join("\n");

const FORMULAS_FULL = [
  `A formula is a number or text such as "A*cos(w*t) + (x > 0 ? 1 : 0)". It knows t, params, vars, states, lists, fns and ${Object.keys(CONSTANTS).join(", ")}, where none leaves a value out.\nOperators: + - * / % ^ < > <= >= == != && || ! and c ? a : b. A product needs its *. Angles are in radians. A number may carry its unit, as in max(s, 1 mm) or 9.81 m/s^2, and |x| is abs(x).\nFunctions:`,
  ...Object.entries(BUILTINS).filter(([, b]) => !b.units).map(([k, b]) => `  ${b.doc.startsWith(`${k}(`) ? b.doc : `${k}: ${b.doc}`}`), ...Object.values(BINDERS).map((b) => `  ${b}`),
  "Properties of water, steam and R134a, such as water_h(P, T): see format fluids",
].join("\n");

const subfieldsOf = (base: string): Record<string, Field> | undefined => {
  if (Object.hasOwn(NODES, base)) return NODES[base].fields;
  if (Object.hasOwn(DOC, base)) {
    const f = DOC[base];
    return f.fields ?? (f.t === "map" || f.t === "list" ? f.of?.fields : undefined);
  }
  return undefined;
};

/** One section, one node type, "nodes" or "formulas". Undefined when there is no such topic. With a document also its own parts, styles, tones and maps. Pass `compact: true` for short default views with dotted subtopics on request. */
export function formatOf(topic: string, doc?: Own, compact = false): string | undefined {
  if (topic === "formulas.more" || topic === "formulas.all") return FORMULAS_FULL;
  const dot = topic.indexOf(".");
  if (dot > 0) {
    const [base, sub] = [topic.slice(0, dot), topic.slice(dot + 1)];
    if (sub === "all") return formatCore(base, doc, true);
    const fs = subfieldsOf(base);
    if (fs && Object.hasOwn(fs, sub)) return [`${base}.${sub}:`, ...table({ [sub]: fs[sub] }, "  ", new Map(), true)].join("\n");
    return undefined;
  }
  return formatCore(topic, doc, !compact);
}

function formatCore(topic: string, doc: Own | undefined, full: boolean): string | undefined {
  const type = ownType(doc, topic);
  if (type) {
    const def = doc!.parts![topic] as { ports?: Record<string, unknown>; nodes: Record<string, { type: string }> };
    return [`${topic}, a part of this document: ${type.doc}`, ...typeRows(type.fields, true), ...(names(def.ports).length ? [`Ports: ${names(def.ports).map((p) => `<id>.${p}`).join(", ")}`] : []), `Made of ${Object.entries(def.nodes).map(([k, n]) => `${k} (${n.type})`).join(", ")}`, `Like every node it also takes ${Object.keys(COMMON).join(", ")}. See: format nodes`].join("\n");
  }
  if (Object.hasOwn(NODES, topic)) {
    const head = full ? NODES[topic].doc : brief(NODES[topic].doc);
    return [`${topic}: ${head}`, ...typeRows(NODES[topic].fields, full, topic), `Like every node it also takes ${Object.keys(COMMON).filter((k) => isCommon(topic, k)).join(", ")}. See: format nodes`].join("\n");
  }
  if (topic === "nodes") return ["What every node takes:", ...common(full)].join("\n");
  if (topic === "paint") return full
    ? ["Fields for colour, lines and words. A node takes those that its type names:", ...table({ ...SHARED, label: { t: "text", doc: `${LABEL}, \\$ a dollar sign, {name} is a value` } }, "  ", new Map(), true), ...WORDS.map(([l, n]) => `Each ${n}: ${l.join(", ")}`)] .join("\n")
    : [
      "Paint fields (colour, lines, labels; only use those listed on the node type, e.g. arrow has no dash): material, tone (or expr), color+map+range+key, opacity, dash, tip (cone|both|dot|bar|none), tipSize, label ($...$ maths, {name} value), labelSize.",
      ...WORDS.map(([l, n]) => `Each ${n}: ${l.join(", ")}`),
    ].join("\n");
  if (topic === "formulas") return full ? FORMULAS_FULL : FORMULAS_SHORT;
  if (topic === "fluids") return ["Properties of water, steam and the refrigerant R134a, for formulas. P in kPa, T in K, h in kJ/kg, s in kJ/kg/K, v in m^3/kg. Outside of their range they give no value:", ...fluids.map(([, b]) => `  ${b.doc}`)].join("\n");
  if (topic === "parts") return [...table({ parts: DOC.parts }, "  ", new Map(), full, "parts"), PARTS].join("\n");
  if (topic === "styles") return [`styles: ${DOC.styles.doc}. For every style:`, ...table(STYLE, "  ", new Map(), full), "The style of a type takes the other fields of that type as well. From weak to strong: all, the type, the groups around, `style`, the node itself.", STYLES].join("\n");
  const any = ANY[topic];
  if (Object.hasOwn(DOC, topic)) return [...table({ [topic]: DOC[topic] }, "  ", new Map(), full, topic), ...(any ? ["\nA node has a field of this name too:", ...table({ [topic]: any }, "  ", new Map(), full)] : [])].join("\n");
  if (any) return [`A field of ${Object.hasOwn(COMMON, topic) ? "every node" : "many nodes"}:`, ...table({ [topic]: any }, "  ", new Map(), full)].join("\n");
  for (const k of ["styles", "tones", "maps"] as const) {
    const own = doc?.[k];
    if (own && Object.hasOwn(own, topic)) return [`${topic}, one of the ${k} of this document: ${JSON.stringify(own[topic])}`, ...(k === "styles" ? ["It can say:", ...table(styleFields(doc, topic), "  ", new Map(), full)] : [])].join("\n");
  }
}
export const noFormat = (topic: string, doc?: Own): string => `There is no "${topic}". Sections: ${SECTIONS.join(", ")}.${names(doc?.parts).length ? ` Parts: ${names(doc!.parts).join(", ")}.` : ""} Also: nodes, paint, formulas, fluids, or call without topics for all node types`;
