/** Reads what a hint tells to write, as a patch. For the tests that follow hints to the letter. */
import type { Patch } from "../src/patch.ts";
import type { Issue } from "../src/types.ts";
export { check } from "../src/check.ts";

const merge = (a: Record<string, any>, b: Record<string, any>): Record<string, any> => {
  for (const k of Object.keys(b)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    const next = Object.hasOwn(a, k) && a[k] && typeof a[k] === "object" ? merge(a[k], b[k]) : b[k];
    Object.defineProperty(a, k, { value: next, writable: true, enumerable: true, configurable: true });
  }
  return a;
};
export function suggested({ hint = "", path }: Issue): Patch | undefined {
  let m = /"vec": (\[.*?\])`, give it `"len": ("[^"]+"|[\d.]+)`/.exec(hint);
  const own = path.split(".")[1];
  if (m) return { nodes: { [own]: { vec: JSON.parse(m[1]), len: JSON.parse(m[2]) } } };
  m = /"len": ("[^"]+"|[\d.e-]+)`(?: in ((?:"[^"]+"(?:, | and )?)+))?/.exec(hint);
  if (m) {
    const ids = m[2] ? [...m[2].matchAll(/"([^"]+)"/g)].map((q) => q[1]) : [own];
    return { nodes: Object.fromEntries(ids.map((id) => [id, { len: JSON.parse(m![1]), ...(hint.includes("own scale") && !m![2] ? { about: "Drawn at its own scale" } : {}) }])) };
  }
  m = /"(view|time)": (\{ .*? \})/.exec(hint);
  if (m) return { [m[1]]: JSON.parse(m[2]) };
  m = /("[^"]+": \{ "at": .*? \})/.exec(hint) ?? /("[^"]+": \{ "at": .*?\})/.exec(hint);
  if (m) return { nodes: JSON.parse(`{${m[1]}}`) };
  m = /stop with it\. Write (.*)$/.exec(hint);
  if (m) return m[1].split(/; (?=plots|readouts)/).reduce<Record<string, any>>((out, part) => {
    const k = part.indexOf(": ");
    return merge(out, part.slice(0, k).split(".").reduceRight<any>((v, key) => ({ [key]: v }), JSON.parse(part.slice(k + 2))));
  }, {});
  if (hint.startsWith("Leave out view.center and")) return { view: { center: null, width: null, ...(hint.includes("view.aspect with them") ? { aspect: null } : {}) } };
  return undefined;
}
