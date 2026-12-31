/** Minimal, valid StemDoc skeletons that already pass `check`, so agents can scaffold and iterate with `stem_patch`. */
import type { StemDoc } from "@sulur/stemblocks";

export const ARCHETYPES = ["ode-2d", "ode-3d", "graph", "vectors-3d", "circuit", "pde-1d", "statics", "optics", "granular"] as const;
export type Archetype = (typeof ARCHETYPES)[number];

const BUILDERS: Record<Archetype, () => StemDoc> = {
  "ode-2d": () => ({
    stem: 1,
    id: "ode-2d-block",
    title: "A mass on a spring trades energy back and forth",
    about: "An undamped mass on a spring oscillates on a bench while total mechanical energy stays constant.",
    params: {
      k: { value: 25, min: 10, max: 80, step: 1, label: "Stiffness", tex: "k", unit: "N/m" },
      m: { value: 1, min: 0.5, max: 4, step: 0.1, label: "Mass", tex: "m", unit: "kg" },
      x0: { value: 1, min: 0.5, max: 1.5, step: 0.1, label: "Initial stretch", tex: "x_0", unit: "m" },
    },
    states: {
      x: { init: "x0", rate: "v", label: "Position", tex: "x", unit: "m" },
      v: { init: 0, rate: "-k*x/m", label: "Velocity", tex: "v", unit: "m/s" },
    },
    vars: {
      ke: { expr: "0.5*m*v^2", label: "Kinetic energy", tex: "K", unit: "J" },
      pe: { expr: "0.5*k*x^2", label: "Spring energy", tex: "U", unit: "J" },
      E: { expr: "ke + pe", label: "Total energy", tex: "E", unit: "J" },
    },
    time: { duration: 4 },
    view: { mode: "3d", modes: ["3d", "2d"] },
    nodes: {
      floor: { type: "ground", from: [-2.8, -0.3, 0], to: [2.2, -0.3, 0], material: "concrete", about: "Horizontal bench" },
      wall: { type: "box", at: [-2.4, 0.3, 0], size: [0.2, 1.2, 0.7], material: "steel", about: "Fixed wall" },
      spring: { type: "spring", from: [-2.3, 0, 0], to: ["x - 0.3", 0, 0], material: "steel", about: "Linear spring" },
      mass: { type: "box", at: ["x", 0, 0], size: [0.6, 0.6, 0.6], material: "copper", about: "Oscillating mass" },
    },
    plots: {
      motion: { title: "Position over time", y: [{ expr: "x", tone: "accent" }] },
    },
    equations: {
      energy: {
        tex: "\\sym{E} = \\term{ke}{\\frac{1}{2}\\sym{m}\\sym{v}^2} + \\term{pe}{\\frac{1}{2}\\sym{k}\\sym{x}^2}",
        sum: "E",
        terms: {
          ke: { expr: "ke", label: "Kinetic", unit: "J" },
          pe: { expr: "pe", label: "Spring", unit: "J" },
        },
        about: "Mechanical energy is conserved between kinetic and spring forms.",
      },
    },
    checks: [
      { about: "Mechanical energy is conserved", expr: "E", equals: "0.5*k*x0^2", scale: "0.5*k*x0^2" },
    ],
    story: [
      { id: "start", title: "Energy trade", say: "The [mass](mass) trades spring energy {pe} and kinetic energy {ke}.", at: 0, until: 4 },
    ],
  }),

  "ode-3d": () => ({
    stem: 1,
    id: "ode-3d-block",
    title: "Launch angle trades height for horizontal reach",
    about: "A projectile flies in 3D under uniform gravity while specific mechanical energy stays constant.",
    params: {
      v0: { value: 8, min: 4, max: 12, step: 0.5, label: "Launch speed", tex: "v_0", unit: "m/s" },
      deg: { value: 45, min: 20, max: 70, step: 5, label: "Launch angle", tex: "\\theta", unit: "deg" },
      g: { value: 9.81, unit: "m/s^2", hidden: true, label: "Gravity", tex: "g" },
    },
    vars: {
      rad: { expr: "deg*pi/180" },
      vx0: { expr: "v0*cos(rad)", unit: "m/s" },
      vy0: { expr: "v0*sin(rad)", unit: "m/s" },
      tFlight: { expr: "2*vy0/g", unit: "s" },
      r: { expr: "0.04*max(v0^2/g, 2)", unit: "m", about: "Drawn radius of the ball, which grows with the picture" },
      ke: { expr: "0.5*(vx^2 + vy^2)", label: "Specific kinetic", unit: "m^2/s^2" },
      pe: { expr: "g*y", label: "Specific potential", unit: "m^2/s^2" },
      E: { expr: "ke + pe", label: "Specific energy", unit: "m^2/s^2" },
    },
    states: {
      x: { init: 0, rate: "vx", unit: "m" },
      y: { init: 0, rate: "vy", unit: "m" },
      vx: { init: "vx0", rate: "0*g", unit: "m/s" },
      vy: { init: "vy0", rate: "-g", unit: "m/s" },
    },
    time: { duration: "tFlight" },
    view: { mode: "3d", modes: ["3d", "2d"] },
    nodes: {
      floor: { type: "ground", from: [-1, "-r", 0], to: ["v0^2/g + 1", "-r", 0], material: "concrete", about: "Flat ground" },
      ball: { type: "sphere", at: ["x", "y", 0], r: "r", material: "copper", about: "Launched projectile" },
      vel: { type: "arrow", at: ["x", "y", 0], vec: ["vx", "vy", 0], len: 0.25, tone: "velocity", label: "$v$", about: "Velocity, drawn at 0.25 m per m/s" },
      arc: { type: "trail", at: "ball", tone: "accent", about: "Trajectory" },
    },
    plots: {
      height: { title: "Height over time", y: [{ expr: "y", tone: "accent" }] },
    },
    equations: {
      energy: {
        tex: "\\sym{E} = \\term{ke}{\\frac{1}{2}(\\sym{vx}^2 + \\sym{vy}^2)} + \\term{pe}{\\sym{g}\\,\\sym{y}}",
        sum: "E",
        terms: {
          ke: { expr: "ke", label: "Kinetic", unit: "m^2/s^2" },
          pe: { expr: "pe", label: "Potential", unit: "m^2/s^2" },
        },
        about: "Specific mechanical energy stays constant along the arc.",
      },
    },
    checks: [
      { about: "Specific mechanical energy is conserved", expr: "E", equals: "0.5*v0^2", scale: "0.5*v0^2" },
    ],
    story: [
      { id: "flight", title: "Parabolic arc", say: "Launched at {v0}, the [ball](ball) rises and falls in {tFlight}.", at: 0 },
    ],
  }),

  graph: () => ({
    stem: 1,
    id: "graph-block",
    title: "How the half-life sets the speed of decay",
    about: "Each half-life takes away half of what is left. The curve shows the share that is left over time, and dashed curves show shorter and longer half-lives to compare with.",
    params: {
      h: { value: 3, min: 1, max: 6, step: 0.5, label: "Half-life", tex: "h", unit: "h" },
      tq: { value: 4, min: 0, max: 12, step: 0.5, label: "Time looked at", tex: "t_1", unit: "h" },
    },
    fns: {
      left: { args: ["x", "half"], expr: "exp(-ln(2)*x/half)", about: "Share that is left after the time x" },
    },
    vars: {
      after: { expr: "left(tq, h)", label: "Share left then", tex: "f(t_1)", unit: "1" },
    },
    view: { mode: "2d", modes: ["2d"] },
    nodes: {
      ax: { type: "axes", x: [0, 12], y: [0, 1], names: ["Time (h)", "Share left"], about: "Coordinate axes" },
      others: {
        type: "line",
        repeat: { i: 3 },
        let: { half: "2^i" },
        curve: { over: { x: [0, 12, 120] }, at: ["x", "left(x, half)", 0] },
        dash: true,
        tone: "muted",
        about: "Half-lives of 1, 2 and 4 h, dashed",
      },
      main: { type: "line", curve: { over: { x: [0, 12, 160] }, at: ["x", "left(x, h)", 0] }, tone: "accent", width: 2.5, about: "Chosen half-life" },
      now: { type: "point", on: "ax", at: ["tq", "after"], tone: "accent", label: "$t_1$", about: "Time looked at" },
    },
    readouts: ["after"],
    equations: {
      law: { tex: "f(t) = 2^{-t/h}", about: "Share left after the time t." },
    },
    checks: [
      { about: "Half is left after one half-life", expr: "left(h, h)", equals: "0.5" },
      { about: "A quarter is left after 4 h with a half-life of 2 h", expr: "after", equals: "0.25", with: { h: 2, tq: 4 } },
    ],
    story: [
      { id: "half", title: "Half, and half again", say: "With a half-life of {h}, the [curve](main) falls to {after} after {tq}." },
    ],
  }),

  "vectors-3d": () => ({
    stem: 1,
    id: "vectors-3d-block",
    title: "How three pulls at right angles add up",
    about: "Three cables pull on the top of a post along x, y and z. They are three edges of a box, and the single force that replaces them is its diagonal.",
    params: {
      Fx: { value: 60, min: 20, max: 120, step: 5, label: "Pull along x", tex: "F_x", unit: "N" },
      Fy: { value: 50, min: 20, max: 120, step: 5, label: "Pull along y", tex: "F_y", unit: "N" },
      Fz: { value: 40, min: 20, max: 120, step: 5, label: "Pull along z", tex: "F_z", unit: "N" },
    },
    vars: {
      R: { expr: "sqrt(Fx^2 + Fy^2 + Fz^2)", label: "Force that replaces them", tex: "R", unit: "N" },
      sc: { expr: "1/R", about: "Scale of all arrows" },
    },
    view: { mode: "3d", modes: ["3d", "2d"], up: "z" },
    nodes: {
      ax: { type: "axes", x: [0, 1], y: [0, 1], z: [0, 1], about: "Directions x, y and z" },
      post: { type: "cylinder", from: [0, 0, -0.6], to: [0, 0, 0], r: 0.04, material: "steel", about: "Post" },
      fx: { type: "arrow", at: [0, 0, 0], vec: ["Fx", 0, 0], len: "sc", tone: "force", label: "$F_x$", about: "Pull along x" },
      fy: { type: "arrow", at: [0, 0, 0], vec: [0, "Fy", 0], len: "sc", tone: "velocity", label: "$F_y$", about: "Pull along y" },
      fz: { type: "arrow", at: [0, 0, 0], vec: [0, 0, "Fz"], len: "sc", tone: "ok", label: "$F_z$", about: "Pull along z" },
      sum: { type: "arrow", at: [0, 0, 0], vec: ["Fx", "Fy", "Fz"], len: "sc", tone: "accent", label: "$R$", about: "Force that replaces them" },
    },
    readouts: ["R"],
    equations: {
      law: { tex: "R = \\sqrt{F_x^2 + F_y^2 + F_z^2}", about: "Diagonal of a box." },
    },
    checks: [
      { about: "Pulls of 20, 40 and 40 N add up to 60 N", expr: "R", equals: "60", with: { Fx: 20, Fy: 40, Fz: 40 } },
    ],
    story: [
      { id: "sum", title: "One force for three", say: "The [sum](sum) of the three pulls is {R}." },
    ],
  }),

  circuit: () => ({
    stem: 1,
    id: "circuit-block",
    title: "A charging capacitor slows its own current",
    about: "A battery charges a capacitor through a resistor, with current falling exponentially at time constant RC.",
    params: {
      V: { value: 9, min: 3, max: 12, step: 0.5, label: "Battery voltage", tex: "V", unit: "V" },
      R: { value: 10, min: 5, max: 20, step: 1, label: "Resistance", tex: "R", unit: "kohm" },
      C: { value: 0.2, min: 0.1, max: 0.4, step: 0.05, label: "Capacitance", tex: "C", unit: "mF" },
    },
    states: {
      q: { init: 0, rate: "I", label: "Charge", tex: "q", unit: "mC" },
    },
    vars: {
      vC: { expr: "q/C", label: "Capacitor voltage", tex: "v_C", unit: "V" },
      vR: { expr: "V - vC", label: "Resistor voltage", tex: "v_R", unit: "V" },
      I: { expr: "vR/R", label: "Current", tex: "I", unit: "mA" },
      tc: { expr: "R*C", label: "Time constant", tex: "\\tau", unit: "s" },
    },
    time: { duration: "4*tc" },
    view: { mode: "3d", modes: ["3d", "2d"] },
    nodes: {
      loop: { type: "group", layout: "circuit", size: [4, 2.5], about: "RC charging loop" },
      src: { type: "source", in: "loop", about: "DC battery" },
      res: { type: "resistor", in: "loop", value: "1000*R", about: "Series resistor" },
      cap: { type: "capacitor", in: "loop", charge: "vC/V", about: "Charging capacitor" },
      w1: { type: "wire", in: "loop", from: "src.to", to: "res.from" },
      w2: { type: "wire", in: "loop", from: "res.to", to: "cap.from" },
      w3: { type: "wire", in: "loop", from: "cap.to", to: "src.from" },
      charge: { type: "flow", in: "loop", along: ["w1", "res", "w2"], moved: "q/(C*V)*4", tone: "current", about: "Current flow" },
    },
    plots: {
      voltage: { title: "Capacitor voltage", y: [{ expr: "vC", tone: "field" }] },
    },
    equations: {
      kvl: {
        tex: "\\sym{V} = \\term{res}{\\sym{I}\\,\\sym{R}} + \\term{cap}{\\sym{vC}}",
        sum: "V",
        terms: {
          res: { expr: "I*R", label: "Resistor", unit: "V", nodes: ["res"] },
          cap: { expr: "vC", label: "Capacitor", unit: "V", nodes: ["cap"] },
        },
        about: "Kirchhoff voltage law around the loop.",
      },
    },
    checks: [
      { about: "Capacitor voltage follows 1 - exp(-t/RC)", expr: "vC", equals: "V*(1 - exp(-t/tc))", scale: "V" },
    ],
    story: [
      { id: "charge", title: "Exponential charging", say: "The [capacitor](cap) approaches {V} with time constant {tc}.", at: 0 },
    ],
  }),

  "pde-1d": () => ({
    stem: 1,
    id: "pde-1d-block",
    title: "Heat diffuses away fastest from sharp peaks",
    about: "A 1D rod cools by heat diffusion with zero-temperature ends.",
    params: {
      alpha: { value: 0.04, min: 0.01, max: 0.1, step: 0.01, label: "Diffusivity", tex: "\\alpha", unit: "m^2/s" },
      T0: { value: 100, min: 50, max: 150, step: 10, label: "Peak temperature", tex: "T_0", unit: "K" },
      L: { value: 1, unit: "m", hidden: true, label: "Rod length", tex: "L" },
    },
    fields: {
      T: { kind: "heat", over: { x: [0, 1] }, n: 60, c: "alpha", start: "T0*sin(pi*x)", unit: "K" },
    },
    vars: {
      Tmid: { expr: "T(0.5)", label: "Midpoint temperature", tex: "T_{mid}", unit: "K" },
      Tref: { expr: "T0*exp(-alpha*pi^2*t/L^2)", label: "Exact first mode", unit: "K" },
    },
    time: { duration: 2 },
    view: { mode: "3d", modes: ["3d", "2d"] },
    nodes: {
      floor: { type: "ground", from: [-2.4, -0.2, 0], to: [2.4, -0.2, 0], material: "concrete", about: "Bench under the rod" },
      rod: {
        type: "box",
        repeat: { i: 20 },
        let: { x: "(i + 0.5)/20" },
        at: ["(x - 0.5)*4", 0, 0],
        size: [0.2, 0.4, 0.4],
        color: "T(x)",
        map: "thermal",
        range: [0, "T0"],
        about: "Segment of the conducting rod",
      },
    },
    plots: {
      center: { title: "Midpoint temperature", y: [{ expr: "Tmid", tone: "hot" }] },
    },
    equations: {
      mode: {
        tex: "\\sym{Tmid} = \\term{decay}{\\sym{T0}\\,e^{-\\sym{alpha}\\pi^2 t}}",
        sum: "Tref",
        terms: {
          decay: { expr: "Tref", label: "First mode", unit: "K" },
        },
        about: "A sine profile decays exponentially at rate alpha*pi^2.",
      },
    },
    checks: [
      { about: "Midpoint temperature matches exact first-mode decay", expr: "Tmid", equals: "Tref", scale: "T0", tol: 0.02 },
    ],
    story: [
      { id: "cool", title: "Diffusion decay", say: "The middle of the [rod](rod) is now at {Tmid}.", at: 0, until: 2 },
    ],
  }),

  statics: () => ({
    stem: 1,
    id: "statics-block",
    title: "The closer support carries more of the load",
    about: "A simply supported beam splits a point load between its two supports by moment equilibrium.",
    params: {
      L: { value: 4, min: 2, max: 6, step: 0.5, label: "Span", tex: "L", unit: "m" },
      F: { value: 20, min: 10, max: 50, step: 5, label: "Load", tex: "F", unit: "kN" },
      a: { value: 0.4, min: 0.2, max: 0.8, step: 0.05, label: "Load position", tex: "a" },
    },
    vars: {
      xLoad: { expr: "a*L", unit: "m" },
      Ra: { expr: "F*(1 - a)", label: "Left reaction", tex: "R_A", unit: "kN" },
      Rb: { expr: "F*a", label: "Right reaction", tex: "R_B", unit: "kN" },
    },
    view: { mode: "3d", modes: ["3d", "2d"] },
    nodes: {
      jA: { type: "joint", at: [0, 0, 0] },
      jB: { type: "joint", at: ["L", 0, 0] },
      beam: { type: "member", from: "jA", to: "jB", s: "a", about: "Simply supported beam" },
      supA: { type: "support", at: "jA", kind: "pin", ry: "Ra", about: "Left pin support" },
      supB: { type: "support", at: "jB", kind: "roller", ry: "Rb", about: "Right roller support" },
      push: { type: "arrow", at: "beam.station", vec: [0, "-F", 0], len: 0.04, tone: "force", label: "$F$", about: "Applied point load, drawn at 0.04 m per kN" },
    },
    plots: {
      reactions: { title: "Support reactions", over: { a: [0.2, 0.8] }, y: [{ expr: "Ra", tone: "force" }, { expr: "Rb", tone: "accent" }] },
    },
    equations: {
      balance: {
        tex: "\\sym{F} = \\term{left}{\\sym{Ra}} + \\term{right}{\\sym{Rb}}",
        sum: "F",
        terms: {
          left: { expr: "Ra", label: "Left reaction", unit: "kN", nodes: ["supA"] },
          right: { expr: "Rb", label: "Right reaction", unit: "kN", nodes: ["supB"] },
        },
        about: "Vertical equilibrium of the beam.",
      },
    },
    checks: [
      { about: "Vertical forces balance", expr: "Ra + Rb", equals: "F", scale: "F" },
      { about: "Moments about A balance", expr: "Rb*L", equals: "F*xLoad", scale: "F*L" },
    ],
    story: [
      { id: "eq", title: "Reaction split", say: "The [load](push) splits into {Ra} on the left and {Rb} on the right." },
    ],
  }),

  optics: () => ({
    stem: 1,
    id: "optics-block",
    title: "Moving an object closer pushes its real image farther",
    about: "A thin converging lens forms a real inverted image following the thin-lens equation.",
    params: {
      dObj: { value: 3, min: 2, max: 5, step: 0.2, label: "Object distance", tex: "d_o", unit: "m" },
      f: { value: 1.2, min: 0.8, max: 1.6, step: 0.1, label: "Focal length", tex: "f", unit: "m" },
    },
    vars: {
      dImg: { expr: "dObj*f/(dObj - f)", label: "Image distance", tex: "d_i", unit: "m" },
      invObj: { expr: "1/dObj", unit: "1/m" },
      invImg: { expr: "1/dImg", unit: "1/m" },
      power: { expr: "1/f", label: "Optical power", unit: "1/m" },
    },
    view: { mode: "3d", modes: ["3d", "2d"] },
    nodes: {
      obj: { type: "object", at: ["-dObj", 0], height: 1, label: "Object", about: "Illuminated object" },
      lens: { type: "lens", at: [0, 0], f: "f", about: "Thin converging lens" },
      rays: { type: "ray", from: "obj", kind: "principal", about: "Principal rays" },
    },
    plots: {
      image: { title: "Image distance vs object distance", over: { dObj: [2, 5] }, y: [{ expr: "dImg", tone: "accent" }] },
    },
    equations: {
      thinLens: {
        tex: "\\frac{1}{\\sym{f}} = \\term{obj}{\\frac{1}{\\sym{dObj}}} + \\term{img}{\\frac{1}{\\sym{dImg}}}",
        sum: "power",
        terms: {
          obj: { expr: "invObj", label: "Object vergence", unit: "1/m" },
          img: { expr: "invImg", label: "Image vergence", unit: "1/m" },
        },
        about: "Thin-lens relation between object distance, image distance, and focal length.",
      },
    },
    checks: [
      { about: "Traced image matches thin-lens equation", expr: "rays_imageDist()", equals: "dImg", scale: "f", tol: 0.02 },
    ],
    story: [
      { id: "focus", title: "Real image", say: "The [lens](lens) focuses rays from the [object](obj) at {dImg}." },
    ],
  }),

  granular: () => ({
    stem: 1,
    id: "granular-block",
    title: "Higher grain friction supports a steeper sand slope",
    about: "Grains settle under gravity into a pile whose slope depends on contact and rolling friction.",
    params: {
      mu: { value: 0.5, min: 0.2, max: 0.8, step: 0.1, label: "Grain friction", tex: "\\mu" },
      roll: { value: 0.3, min: 0.1, max: 0.5, step: 0.1, label: "Rolling resistance", tex: "\\mu_r" },
    },
    vars: {
      moved: { expr: "soil_moved(t)", label: "Mean shift", unit: "m" },
      slope: { expr: "soil_angle(t)*180/pi", label: "Slope angle", tex: "\\theta", unit: "deg" },
    },
    time: { duration: 1.5 },
    view: { mode: "2d", modes: ["2d", "3d"] },
    nodes: {
      soil: {
        type: "grains",
        fill: [-4, 4],
        top: "clamp(0.8*x + 2, 0.5, 4)",
        ground: 0,
        sides: "both",
        count: 100,
        density: 2.65,
        friction: "mu",
        roll: "roll",
        chains: 1,
        about: "Sand grains settling under gravity",
      },
    },
    plots: {
      motion: { title: "Mean grain shift", y: [{ expr: "moved", tone: "accent" }] },
    },
    equations: {
      repose: {
        tex: "\\sym{slope} = \\term{angle}{\\sym{slope}}",
        sum: "slope",
        terms: {
          angle: { expr: "slope", label: "Slope angle", unit: "deg" },
        },
        about: "Current surface slope of the granular pile.",
      },
    },
    checks: [
      { about: "Mean grain shift is non-negative", expr: "moved >= 0" },
    ],
    story: [
      { id: "settle", title: "Granular settling", say: "The [sand](soil) settles to a slope of {slope}.", at: 0, until: 1.5 },
    ],
  }),
};

export function scaffold(archetype: Archetype, opts?: { id?: string; title?: string }): StemDoc {
  const doc = BUILDERS[archetype]();
  if (opts?.id) doc.id = opts.id;
  if (opts?.title) doc.title = opts.title;
  return doc;
}
