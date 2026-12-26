/** A sketch: a few lines of text, each one shape. A model writes one with about a hundred tokens, and anything that it gets wrong is left out. */
type Point = [number, number];
export type Shape =
  | { t: "box"; x: number; y: number; w: number; h: number }
  | { t: "circle"; x: number; y: number; r: number }
  | { t: "path"; d: string; arrow?: string; smooth?: true }
  | { t: "ground"; x1: number; x2: number; y: number }
  | { t: "text"; x: number; y: number; s: string };
/** y goes down here, as on the screen */
export type Sketch = { shapes: Shape[]; /** x, y, width and height of all that is drawn */ box: [number, number, number, number] };

const at = (n: number) => +n.toFixed(3);
const path = (all: readonly Point[]) => all.map(([x, y], i) => `${i ? "L" : "M"}${at(x)} ${at(y)}`).join("");
/** Points beside the line from a to b: how far along it, and how far to the side */
const beside = (a: Point, b: Point, all: readonly Point[]): Point[] => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  return all.map(([k, s]) => [a[0] + dx * k - (dy / l) * s, a[1] + dy * k + (dx / l) * s]);
};
const smooth = (p: readonly Point[]): string => p.length < 3 ? path(p) : p.slice(1).reduce((d, b, i) => {
  const [o, a, c] = [p[Math.max(0, i - 1)], p[i], p[Math.min(p.length - 1, i + 2)]];
  return `${d}C${[a[0] + (b[0] - o[0]) / 6, a[1] + (b[1] - o[1]) / 6, b[0] - (c[0] - a[0]) / 6, b[1] - (c[1] - a[1]) / 6, b[0], b[1]].map(at).join(" ")}`;
}, `M${at(p[0][0])} ${at(p[0][1])}`);

export function readSketch(lines: readonly string[]): Sketch | null {
  const shapes: Shape[] = [];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const see = (...all: Point[]) => all.forEach(([x, y]) => ([x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]));
  for (const line of lines) {
    const [name, ...rest] = line.trim().split(/[\s,]+/);
    const words = rest.findIndex((s) => !Number.isFinite(Number(s)));
    const n = rest.slice(0, words < 0 ? undefined : words).map(Number);
    if (n.some((v) => Math.abs(v) > 1e4)) continue;
    const [a, b]: Point[] = [[n[0], -n[1]], [n[2], -n[3]]];
    if (name === "box" && n.length >= 4) {
      const [w, h] = [Math.abs(n[2]), Math.abs(n[3])];
      shapes.push({ t: "box", x: a[0] - w / 2, y: a[1] - h / 2, w, h });
      see([a[0] - w / 2, a[1] - h / 2], [a[0] + w / 2, a[1] + h / 2]);
    } else if (name === "circle" && n.length >= 3) {
      const r = Math.abs(n[2]);
      shapes.push({ t: "circle", x: a[0], y: a[1], r });
      see([a[0] - r, a[1] - r], [a[0] + r, a[1] + r]);
    } else if (name === "ground" && n.length >= 3) {
      const [left, right] = [Math.min(n[0], n[2]), Math.max(n[0], n[2])];
      shapes.push({ t: "ground", x1: left, x2: right, y: a[1] });
      see([left, a[1]], [right, a[1] + 0.3]);
    } else if (name === "text" && n.length >= 2 && rest.length > 2) {
      // A label may start with a number, or be one
      const s = rest.slice(2).join(" ").slice(0, 40);
      shapes.push({ t: "text", x: a[0], y: a[1], s });
      see([a[0], a[1] - 0.7], [a[0] + s.length * 0.4, a[1] + 0.2]);
    } else if (name === "curve" && n.length >= 4) {
      const all = Array.from({ length: Math.floor(n.length / 2) }, (_, i): Point => [n[i * 2], -n[i * 2 + 1]]);
      shapes.push({ t: "path", d: smooth(all) });
      see(...all);
    } else if (/^(line|arrow|spring|damper)$/.test(name) && n.length >= 4) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!l) continue;
      const d = name === "spring" ? path([a, ...beside(a, b, [[0.15, 0], [0.22, 0.22], [0.36, -0.22], [0.5, 0.22], [0.64, -0.22], [0.78, 0.22], [0.85, 0]]), b])
        : name === "damper" ? path([a, ...beside(a, b, [[0.4, 0]])]) + path(beside(a, b, [[0.7, 0.2], [0.4, 0.2], [0.4, -0.2], [0.7, -0.2]])) + path(beside(a, b, [[0.55, 0.15], [0.55, -0.15]])) + path([...beside(a, b, [[0.55, 0]]), b])
        : path([a, b]);
      const tip = Math.min(0.35, l / 2) / l;
      shapes.push({ t: "path", d, ...(name === "arrow" && { arrow: `${path([b, ...beside(a, b, [[1 - tip, 0.16], [1 - tip, -0.16]])])}Z` }) });
      see(a, b);
    }
  }
  if (!shapes.length) return null;
  const pad = Math.max(0.4, Math.max(x1 - x0, y1 - y0) * 0.04);
  return { shapes, box: [at(x0 - pad), at(y0 - pad), at(x1 - x0 + 2 * pad), at(y1 - y0 + 2 * pad)] };
}
