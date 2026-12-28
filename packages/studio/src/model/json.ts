import { say } from "../say.ts";
/** Reads JSON and remembers where everything stands, so that an error has a place and a place has an entry. */
export type Range = { /** The name, or the value in a list */ from: number; value: number; to: number };
export type Slip = { at: number; line: number; column: number; message: string };
export type Read = { value?: unknown; slip?: Slip; places: Map<string, Range> };


class Stop extends Error {
  at: number;
  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}
export function lineOf(text: string, at: number): { line: number; column: number } {
  const before = text.slice(0, at);
  const line = before.split("\n").length;
  return { line, column: at - before.lastIndexOf("\n") };
}
export function readJson(text: string): Read {
  const places = new Map<string, Range>();
  let p = 0;
  const found = () => text[p] === undefined ? say("the end of the text") : `"${text[p]}"`;
  const space = () => {
    while (p < text.length && " \t\n\r".includes(text[p])) p++;
  };
  const string = (): string => {
    const from = p++;
    while (p < text.length && text[p] !== '"') {
      if (text[p] === "\n") throw new Stop(say("The text is not closed. Put a \" at its end"), from);
      p += text[p] === "\\" ? 2 : 1;
    }
    if (p >= text.length) throw new Stop(say("The text is not closed. Put a \" at its end"), from);
    p++;
    try {
      return JSON.parse(text.slice(from, p)) as string;
    } catch {
      throw new Stop(say("This text has a \\ or a character that JSON does not know. Write \\\\ for a \\"), from);
    }
  };
  const value = (path: string, depth: number): void => {
    if (depth > 60) throw new Stop(say("Nested too deeply"), p);
    space();
    const ch = text[p];
    if (ch === "{" || ch === "[") {
      const [close, map] = ch === "{" ? ["}", true] : ["]", false];
      p++;
      const names = new Set<string>();
      for (let i = 0; ; i++) {
        space();
        if (text[p] === close && !i) break;
        if (text[p] === close) throw new Stop(say("There is a comma before the \"{a}\". Take the comma out", { a: close }), text.lastIndexOf(",", p));
        const from = p;
        let key = String(i);
        if (map) {
          if (text[p] !== '"') throw new Stop(text[p] === undefined ? say("A \"}\" is missing at the end") : say("Expected a name in quotes, but found {a}", { a: found() }), p);
          key = string();
          if (names.has(key)) throw new Stop(say("The name \"{a}\" is here twice", { a: key }), from);
          if (key === "__proto__") throw new Stop(say("The name \"{a}\" cannot be used", { a: key }), from);
          names.add(key);
          space();
          if (text[p] !== ":") throw new Stop(say("Expected a \":\" after \"{a}\", but found {b}", { a: key, b: found() }), p);
          p++;
          space();
        }
        const own = path ? `${path}.${key}` : key;
        const start = p;
        // Known while it is read, so that a broken entry still has a place
        places.set(own, { from, value: start, to: text.length });
        value(own, depth + 1);
        places.set(own, { from, value: start, to: p });
        space();
        if (text[p] === ",") p++;
        else if (text[p] === close) break;
        else throw new Stop(text[p] === undefined ? say("A \"{a}\" is missing at the end", { a: close }) : say("Expected a \",\" or a \"{a}\", but found {b}", { a: close, b: found() }), p);
      }
      p++;
    } else if (ch === '"') string();
    else {
      const word = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w.])/.exec(text.slice(p, p + 400));
      if (!word) throw new Stop(ch === undefined ? say("A value is missing at the end") : /[A-Za-z_]/.test(ch) ? say("Put a formula in quotes") : say("Expected a value, but found {a}", { a: found() }), p);
      p += word[0].length;
    }
  };
  try {
    value("", 0);
    space();
    if (p < text.length) throw new Stop(say("Nothing may follow the document, but there is {a}", { a: found() }), p);
    return { value: JSON.parse(text), places };
  } catch (e) {
    const at = Math.min(e instanceof Stop ? e.at : p, text.length);
    return { slip: { at, ...lineOf(text, at), message: (e as Error).message }, places };
  }
}
/** The innermost entry at a position. */
export function pathAt(places: Read["places"], at: number): string {
  let best = "";
  let size = Infinity;
  for (const [path, r] of places) if (at >= r.from && at <= r.to && r.to - r.from <= size) [best, size] = [path, r.to - r.from];
  return best;
}
/** Where a place of the checker is. A missing field is shown at the entry it is missing from. */
export function rangeOf(places: Read["places"], path: string): Range | undefined {
  for (let at = path; at; at = at.includes(".") ? at.slice(0, at.lastIndexOf(".")) : "") {
    const r = places.get(at);
    if (r) return r;
  }
  return undefined;
}
