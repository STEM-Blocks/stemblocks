/**
 * Small ready parts of documents for what scenes often need, in any field of study. Each is whole enough to compile and
 * to be looked at, so an assistant takes its nodes and changes names, numbers and formulas. The tests check every one.
 */
import type { StemDoc } from "@sulur/stemblocks";

export type Piece = {
  /** When to take it, in the words of a plan */
  for: string;
  /** What to change, and what goes wrong most often */
  note: string;
  /** Words that a plan uses for it */
  words: string;
  part: Omit<StemDoc, "stem" | "id" | "title" | "about">;
};

export const PIECES: Record<string, Piece> = {
  "forces-on-a-body": {
    for: "a body on a ground with every force on it",
    note: "All arrows share one `len`, so their lengths compare. Each force starts where it acts. Take `len` from the largest force.",
    words: "force forces weight normal friction push pull load balance block crate body ground rest slide statics equilibrium newton",
    part: {
      params: { F: { value: 60, min: 10, max: 120, step: 5, label: "Pull", unit: "N" }, m: { value: 20, min: 10, max: 30, step: 1, label: "Mass", unit: "kg" }, mu: { value: 0.4, hidden: true, unit: "1" }, g: { value: 9.81, hidden: true, unit: "m/s^2" } },
      vars: { W: { expr: "m*g", label: "Weight", unit: "N" }, Ff: { expr: "min(F, mu*W)", label: "Friction", unit: "N" }, a: { expr: "(F - Ff)/m", label: "Acceleration", unit: "m/s^2" } },
      nodes: {
        floor: { type: "ground", from: [-2.2, 0, 0], to: [2.2, 0, 0], about: "Rough floor" },
        crate: { type: "box", at: [0, 0.4, 0], size: [1, 0.8, 0.8], material: "wood", about: "Crate" },
        weight: { type: "arrow", at: [0, 0.4, 0], vec: [0, "-W", 0], len: 0.005, tone: "force", label: "Weight" },
        normal: { type: "arrow", at: [-0.25, 0, 0], vec: [0, "W", 0], len: 0.005, tone: "reaction", label: "Floor pushes back" },
        pull: { type: "arrow", at: [0.5, 0.5, 0], vec: ["F", 0, 0], len: 0.01, tone: "accent", label: "Pull" },
        friction: { type: "arrow", at: [-0.5, 0.06, 0], vec: ["-Ff", 0, 0], len: 0.01, tone: "warn", label: "Friction" },
      },
      readouts: ["W", "Ff", "a"],
      checks: [{ about: "The forces along the floor give the acceleration", expr: "m*a + Ff", equals: "F" }, { about: "Friction never exceeds its limit", expr: "Ff <= mu*m*g + 0.001" }],
    },
  },
  "profile-across": {
    for: "a quantity that changes across a region from one side to the other, as a row of arrows",
    note: "`s` runs from -1 at one side to 1 at the other, and the formula takes the distance from the NEARER side, so both sides are right. Look at both ends of the row. With one wall only, let `s` run from 0 to 1.",
    words: "profile across gap channel pipe layer wall walls sides speed velocity flow shear temperature concentration field section parabola symmetric arrows distribution",
    part: {
      params: { U: { value: 0.6, min: 0.2, max: 1, step: 0.1, label: "Largest value", unit: "m/s" }, d: { value: 0.5, min: 0.2, max: 1, step: 0.05, label: "Depth of the slow layer, as a share of the half width", unit: "1" }, h: { value: 1, hidden: true, unit: "m" } },
      fns: { near: { args: ["s"], expr: "min(1, (1 - abs(s))/d)" }, u: { args: ["s"], expr: "U*near(s)*(2 - near(s))" } },
      nodes: {
        top: { type: "box", at: [1, 1.08, 0], size: [4, 0.16, 0.8], material: "steel", about: "Upper side" },
        bottom: { type: "box", at: [1, -1.08, 0], size: [4, 0.16, 0.8], material: "steel", about: "Lower side" },
        arrows: { type: "arrow", repeat: { i: 11 }, let: { s: "-0.9 + 0.18*i" }, at: [0, "s*h", 0], vec: ["u(s)", 0, 0], len: 2, r: 0.014, tone: "velocity", about: "Speed at each height" },
        edge: { type: "line", curve: { over: { s: [-1, 1, 80] }, at: ["2*u(s)", "s*h", 0] }, tone: "velocity", width: 2.5, about: "Profile" },
        base: { type: "line", points: [[0, "-h", 0], [0, "h", 0]], dash: true, tone: "muted", about: "Cross-section" },
      },
      checks: [{ about: "The value is zero at both sides", expr: "abs(u(1)) + abs(u(-1)) < 1e-9" }, { about: "The profile is the same on both sides", expr: "u(0.7)", equals: "u(-0.7)" }, { about: "The middle has the largest value", expr: "u(0)", equals: "U" }],
    },
  },
  "parts-cut-and-counted": {
    for: "a row of equal parts that are cut apart and counted one by one",
    note: "`gone(i)` goes from 0 to 1 for one part after the other. The gap between the parts is what makes the cut visible: without it the row looks like one block. Count with the same formula that draws.",
    words: "parts equal cut count counted pieces share divide split fraction slices layers row number cells units tiles steps one by one sum discrete",
    part: {
      params: { n: { value: 6, min: 2, max: 10, step: 1, label: "Equal parts" }, k: { value: 4, min: 1, max: 10, step: 1, label: "Parts to count" }, beat: { value: 1, hidden: true, unit: "s" } },
      fns: { gone: { args: ["i"], expr: "i < k ? smooth(1 + i, 1.7 + i, t/beat) : 0" } },
      vars: { count: { expr: "sum(i, 0, n - 1, gone(i) > 0.99)", label: "Counted" } },
      time: { duration: 12, loop: false },
      nodes: {
        parts: { type: "box", repeat: { i: "n" }, let: { w: "6/n", cut: "smooth(0, 0.8, t/beat)" }, at: ["-3 + w*(i + 0.5)", "0.9*gone(i)", 0], size: ["w - 0.16*cut", 0.7, 0.5], tone: "gone(i) > 0.5 ? accent : muted", about: "Equal parts" },
        numbers: { type: "label", repeat: { i: "n" }, at: ["-3 + 6/n*(i + 0.5)", 1.55, 0], text: "{i + 1:0}", size: 1.3, tone: "accent", show: "gone(i)" },
        whole: { type: "dimension", from: [-3, -0.45, 0], to: [3, -0.45, 0], offset: [0, -0.3, 0], label: "one whole" },
      },
      readouts: ["count"],
      checks: [{ about: "In the end every chosen part is counted", expr: "count", equals: "min(k, n)", at: 12 }],
    },
  },
  "swept-shape": {
    for: "a shape that is swept or turned and leaves the surface or solid behind it",
    note: "The running angle ends at `phi`, so the trace grows behind the moving shape and stays when it is finished. For a shape that slides, let the second variable run from 0 to the place reached. Draw the moving shape stronger than its trace.",
    words: "sweep swept turn turned rotate rotation revolve revolution solid surface trace leaves grows generated path cone orbit scan",
    part: {
      params: { R: { value: 1, min: 0.5, max: 1.5, step: 0.1, label: "Radius at the wide end", unit: "m" }, L: { value: 2, hidden: true, unit: "m" } },
      vars: { phi: { expr: "tau*smooth(0, 6, t)", label: "Angle turned", unit: "rad" }, V: { expr: "phi/2*integral(x, 0, L, (R*x/L)^2)", label: "Volume swept", unit: "m^3" } },
      time: { duration: 8, loop: false },
      nodes: {
        axis: { type: "line", points: [[-0.4, 0, 0], ["L + 0.5", 0, 0]], dash: true, tone: "muted", about: "Axis of the turn" },
        trace: { type: "surface", over: { x: [0, "L", 24], th: [0, "max(0.01, phi)", 60] }, point: ["x", "R*x/L*cos(th)", "R*x/L*sin(th)"], tone: "accent", opacity: 0.45, about: "Surface left behind" },
        shape: { type: "surface", over: { x: [0, "L", 24], v: [0, 1, 2] }, point: ["x", "v*R*x/L*cos(phi)", "v*R*x/L*sin(phi)"], tone: "force", about: "Moving shape" },
        end: { type: "surface", over: { r: [0, "R", 6], th: [0, "max(0.01, phi)", 60] }, point: ["L", "r*cos(th)", "r*sin(th)"], tone: "accent", opacity: 0.7, legend: "none" },
      },
      readouts: ["phi", "V"],
      checks: [{ about: "A full turn gives the volume of a cone", expr: "V", equals: "pi*R^2*L/3", at: 8 }],
    },
  },
  "one-of-many": {
    for: "one copy of many that is named and measured while the others stay quiet",
    note: "`pick` draws copy `k` in a strong colour with its name. Give that one copy its own dimension, and let its value stand in `readouts`. `pick` needs a node with one `repeat`.",
    words: "one many single element slice disc layer strip particle sample copy highlight named typical thin differential stack member mode",
    part: {
      params: { k: { value: 5, min: 0, max: 9, step: 1, label: "Chosen layer" }, n: { value: 10, hidden: true }, h: { value: 0.3, hidden: true, unit: "m" }, R: { value: 1.1, hidden: true, unit: "m" } },
      fns: { r: { args: ["i"], expr: "R*(0.45 + sqrt((i + 0.5)/n))" } },
      vars: { rk: { expr: "r(k)", label: "Its radius", unit: "m" }, dV: { expr: "pi*rk^2*h", label: "Its volume", unit: "m^3" } },
      nodes: {
        layers: { type: "cylinder", repeat: { i: "n" }, pick: { i: "k", label: "layer {k + 1:0}" }, at: [0, "h*(i + 0.5)", 0], h: "0.85*h", r: "r(i)", tone: "muted", opacity: 0.3, about: "Layers" },
        radius: { type: "line", points: [[0, "h*(k + 1)", 0], ["rk", "h*(k + 1)", 0]], width: 3.5, tone: "ink", label: "{rk}", about: "Its radius" },
      },
      readouts: ["rk", "dV"],
      checks: [{ about: "The layer is a flat cylinder", expr: "dV/h", equals: "pi*r(k)^2" }, { about: "Higher layers are wider", expr: "r(9) > r(0)" }],
    },
  },
  "two-cases": {
    for: "two cases beside each other that start together and differ in one thing",
    note: "Same start, same scale, one difference, and the name of each case at its body. In the story `pin` does this for a whole scene: \"pin\": { \"set\": { \"c2\": 0 }, \"label\": \"Without\", \"beside\": true }.",
    words: "compare comparison two cases beside difference versus with without faster slower heavier lighter before after same race both",
    part: {
      params: { c1: { value: 0.2, min: 0, max: 1, step: 0.1, label: "Drag on the first", unit: "1/s" }, c2: { value: 1, min: 0, max: 2, step: 0.1, label: "Drag on the second", unit: "1/s" }, g: { value: 9.81, hidden: true, unit: "m/s^2" } },
      states: {
        y1: { init: 9, rate: "-v1", label: "First", unit: "m" }, v1: { init: 0, rate: "g - c1*v1", unit: "m/s", label: "Speed of the first" },
        y2: { init: 9, rate: "-v2", label: "Second", unit: "m" }, v2: { init: 0, rate: "g - c2*v2", unit: "m/s", label: "Speed of the second" },
      },
      time: { duration: 1.3, rate: 0.4 },
      nodes: {
        floor: { type: "ground", from: [-5, 0, 0], to: [5, 0, 0], about: "Floor" },
        start: { type: "line", points: [[-4, 9, 0], [4, 9, 0]], dash: true, tone: "muted", label: "same start" },
        first: { type: "sphere", at: [-3, "y1", 0], r: 0.6, tone: "velocity", label: "First", about: "First body" },
        second: { type: "sphere", at: [3, "y2", 0], r: 0.6, tone: "force", label: "Second", about: "Second body" },
        gap: { type: "dimension", from: [0, "y1", 0], to: [0, "y2", 0], label: "{y2 - y1|m}", show: "abs(y2 - y1) > 0.8" },
      },
      plots: { heights: { y: ["y1", "y2"], title: "Height" } },
      checks: [{ about: "The speed follows the exact solution", expr: "c2*v2", equals: "g*(1 - exp(-c2*t))" }, { about: "More drag falls less far", expr: "c2 >= c1 ? y2 >= y1 - 1e-6 : y1 >= y2 - 1e-6" }],
    },
  },
  "sum-with-its-parts": {
    for: "a sum drawn with each of its parts",
    note: "Each part has its own colour and its own level, and the sum stands below in a strong colour on the same scale. All of them read the same formula `part(i, x)`, so the sum is the sum of what is drawn.",
    words: "sum parts superposition add components total waves series modes mixture combination terms share contribution harmonic signal spectrum interference",
    part: {
      params: { a1: { value: 1, min: 0, max: 1, step: 0.1, label: "Share of part 1" }, a2: { value: 0.6, min: 0, max: 1, step: 0.1, label: "Share of part 2" }, w: { value: 1, hidden: true, unit: "rad/s" } },
      fns: { part: { args: ["i", "x"], expr: "(i < 1 ? a1 : a2)*sin((i + 1)*x - (i + 1)*w*t)" }, total: { args: ["x"], expr: "part(0, x) + part(1, x)" } },
      time: { duration: "tau/w" },
      nodes: {
        rests: { type: "line", repeat: { i: 3 }, points: [[0, "4.4 - 2.6*i", 0], [9.4, "4.4 - 2.6*i", 0]], tone: "muted", dash: true, legend: "none" },
        one: { type: "line", curve: { over: { x: [0, 9.4, 120] }, at: ["x", "4.4 + part(0, x)", 0] }, tone: "velocity", width: 2.5, about: "Part 1" },
        two: { type: "line", curve: { over: { x: [0, 9.4, 120] }, at: ["x", "1.8 + part(1, x)", 0] }, tone: "reaction", width: 2.5, about: "Part 2" },
        sum: { type: "line", curve: { over: { x: [0, 9.4, 160] }, at: ["x", "-0.8 + total(x)", 0] }, tone: "force", width: 4, about: "Sum" },
        name1: { type: "label", at: [-0.3, 4.4, 0], side: "left", text: "Part 1", tone: "velocity" },
        name2: { type: "label", at: [-0.3, 1.8, 0], side: "left", text: "+ Part 2", tone: "reaction" },
        name3: { type: "label", at: [-0.3, -0.8, 0], side: "left", text: "= Sum", tone: "force" },
      },
      view: { mode: "2d" },
      checks: [{ about: "With one part alone the sum is that part", expr: "total(1)", equals: "part(0, 1)", with: { a2: 0 } }, { about: "The parts of a whole wave add to zero", expr: "integral(x, 0, tau, total(x))", equals: "0", scale: "1" }],
    },
  },
  "flow-through-a-region": {
    for: "what flows in and out of a region with a drawn boundary, and what stays inside",
    note: "The dashed boundary is the balance: what crosses it changes what is inside. Each stream has an arrow whose length follows its rate. Heat, charge, money, water or a drug take the same form.",
    words: "flow in out inside boundary balance control volume rate stream inflow outflow store reservoir tank amount heat energy mass conservation accumulate compartment leak",
    part: {
      params: { qin: { value: 2, min: 0.5, max: 4, step: 0.5, label: "Flow in", unit: "L/s" }, k: { value: 0.25, min: 0.1, max: 0.5, step: 0.05, label: "Share that leaves each second", unit: "1/s" } },
      states: { N: { init: 2, rate: "qin - k*N", label: "Amount inside", unit: "L" } },
      vars: { qout: { expr: "k*N", label: "Flow out", unit: "L/s" } },
      time: { duration: 20, rate: 2 },
      nodes: {
        store: { type: "bucket", at: [0, 0.2, 0], size: [2, 2.4, 2], shape: "round", level: "min(1, N/42)", about: "Amount inside", label: "{N}" },
        boundary: { type: "line", points: [[-1.5, -1.4, 0], [1.5, -1.4, 0], [1.5, 1.8, 0], [-1.5, 1.8, 0]], closed: true, dash: true, tone: "accent", about: "Boundary of the balance" },
        into: { type: "arrow", at: [-1.3, 1, 0], head: true, vec: ["qin", 0, 0], len: 0.45, tone: "velocity", label: "in" },
        out: { type: "arrow", at: [1.3, -0.7, 0], vec: ["qout", 0, 0], len: 0.45, tone: "force", label: "out", show: "qout > 0.15" },
      },
      plots: { rates: { y: ["qin", "qout"], title: "Flow in and out" } },
      checks: [{ about: "What is inside follows the exact solution", expr: "N", equals: "qin/k + (2 - qin/k)*exp(-k*t)" }],
    },
  },
  "graph-and-scene": {
    for: "a graph with a moving point and the same quantity on the thing itself",
    note: "The point of the graph and the part of the scene read the same formula at the same time, and carry the same colour. `now` is what moves the marker. Keep the plot to the one curve that the idea needs.",
    words: "graph chart curve point moving marker plot function slope time follows together position angle against axis relation swing oscillation",
    part: {
      params: { A: { value: 0.8, min: 0.3, max: 1.2, step: 0.1, label: "Swing to each side", unit: "m" }, T: { value: 4, min: 2, max: 6, step: 0.5, label: "Time of one swing", unit: "s" } },
      vars: { x: { expr: "A*cos(tau*t/T)", label: "Place", unit: "m" }, v: { expr: "-A*tau/T*sin(tau*t/T)", label: "Speed", unit: "m/s" } },
      time: { duration: 12 },
      nodes: {
        rail: { type: "ground", from: [-2, 0, 0], to: [2, 0, 0], about: "Track" },
        middle: { type: "line", points: [[0, 0, 0], [0, 1, 0]], dash: true, tone: "muted", label: "middle" },
        cart: { type: "box", at: ["x", 0.25, 0], size: [0.6, 0.4, 0.5], tone: "accent", about: "Cart" },
        place: { type: "dimension", from: [0, 0.75, 0], to: ["x", 0.75, 0], tone: "accent", label: "{x}", show: "abs(x) > 0.25" },
      },
      plots: { place: { y: [{ expr: "x", tone: "accent" }], title: "Place of the cart" } },
      checks: [{ about: "The energy of the swing stays the same", expr: "x^2 + (v*T/tau)^2", constant: true }],
    },
  },
  "event-and-end": {
    for: "an event with its marked moment, and a run that ends there",
    note: "`duration` follows the event, so nothing goes on after it. The mark stands in the scene from that moment on, and `moments` puts its name on the time bar. When the time has no formula, take an entry of `events`.",
    words: "event moment lands hits stops ends reaches meets peak highest impact arrival threshold finished decay critical breaks opens empty full",
    part: {
      params: { h: { value: 20, min: 5, max: 40, step: 1, label: "Height", unit: "m" }, v0: { value: 10, min: 4, max: 20, step: 1, label: "Speed upwards", unit: "m/s" }, g: { value: 9.81, hidden: true, unit: "m/s^2" } },
      vars: { top: { expr: "v0/g", label: "Time to the top", unit: "s" }, land: { expr: "(v0 + sqrt(v0^2 + 2*g*h))/g", label: "Time in the air", unit: "s" }, y: { expr: "h + v0*t - g*t^2/2", label: "Height of the ball", unit: "m" }, ytop: { expr: "h + v0^2/(2*g)", label: "Greatest height", unit: "m" } },
      time: { duration: "land", loop: false, moments: [{ at: "top", label: "Top" }] },
      nodes: {
        floor: { type: "ground", from: [-8, 0, 0], to: [12, 0, 0], about: "Ground" },
        tower: { type: "box", at: [-3, "h/2", 0], size: [3, "h", 3], material: "concrete", about: "Tower" },
        ball: { type: "sphere", at: [0, "y + 0.8", 0], r: 0.8, tone: "accent", about: "Ball" },
        mark: { type: "line", points: [[-1.5, "ytop + 0.8", 0], [5, "ytop + 0.8", 0]], dash: true, tone: "ok", label: "top: {ytop}", show: "t >= top" },
      },
      plots: { height: { y: ["y"], title: "Height of the ball" } },
      checks: [{ about: "The run ends on the ground", expr: "h + v0*land - g*land^2/2", equals: "0", scale: "h" }, { about: "No height is above the top", expr: "y <= ytop + 1e-6" }],
    },
  },
};

/** The piece as a whole document, which can be checked and drawn. */
export const whole = (id: string): StemDoc => ({ stem: 1, id, title: `How to draw ${PIECES[id].for}`, about: PIECES[id].note.replace(/`/g, "").replace(/[{}]/g, ""), ...structuredClone(PIECES[id].part) });

/** JSON with an entry on each line, as an assistant would write it: a few lines and no long ladder of brackets. */
export function brief(part: object): string {
  return Object.entries(part).map(([k, v]) => {
    const isMap = typeof v === "object" && v && !Array.isArray(v) && Object.values(v).some((x) => typeof x === "object");
    if (!isMap) return `"${k}": ${JSON.stringify(v)}`;
    return `"${k}": {\n${Object.entries(v).map(([n, x]) => `  "${n}": ${JSON.stringify(x)}`).join(",\n")}\n}`;
  }).join(",\n");
}

export const pieceText = (id: string): string => `PIECE "${id}": ${PIECES[id].for}. ${PIECES[id].note}\n${brief(PIECES[id].part)}`;
export const pieceList = (): string => `Ready pieces, each a small part that works (ask for "pieces.<name>"):\n${Object.entries(PIECES).map(([id, p]) => `  ${id}: ${p.for}`).join("\n")}`;
