/** The finished blocks as a list: their order and their fields. The site and the desktop app both show it. */
import { word } from "./say.ts";

export type Entry = { id: string; title: string; topics: string[] };

/** In the order in which they are shown. New ones come last until they get a place here. */
const FIRST = ["meatball-biot-number", "gyroscope", "earth-tilt-seasons-insolation", "beam-deflection", "influence-line-moving-load", "euler-column-buckling", "coupled-carts", "simple-harmonic-phase", "standing-wave-harmonics", "guitar-string-touch", "forced-resonance-phase", "slider-crank", "confidence-intervals", "double-integral", "riemann-sum-signed-area", "derivative-secant-to-tangent", "solid-of-revolution-washer", "collision", "projectile-independence", "rolling-vs-sliding-ramp", "rc-circuit", "rlc-resonance-voltage-gain", "kirchhoff-series-parallel", "faraday-lenz-induction", "mass-spectrometer-isotopes", "mohr-circle", "rotating-field", "unit-circle-trig-waves", "complex-exponential", "lti-convolution-overlap", "nyquist-sampling-aliasing", "thin-lens-image", "total-internal-reflection-fibre", "double-slit", "matrix-2d-transformation-det", "eigenvectors", "vector-dot-projection-3d", "least-squares-orthogonal-projection", "divergence", "curl", "otto-cycle", "isothermal-vs-adiabatic", "diffusion", "archimedes-buoyancy-depth", "maxwell-arrhenius-tail", "equilibrium-q-vs-k", "acid-base-buffer-curve", "cstr-vs-pfr-decay", "mccabe-thiele-distillation-stages", "binary-eutectic-lever-rule", "galvanic-cell", "terzaghi-consolidation-lag", "central-limit-theorem-skewed", "hypothesis-test-power-errors", "bernoulli-venturi-throat", "static-friction", "contours", "vsepr-lone-pair-squeeze", "wave-orbits", "rectifier", "mosfet-pinch-off-saturation", "cardiac-cycle-pressure-valves", "pid-terms-windup-tradeoff", "pharmacokinetics-two-compartment-dosing", "epidemic-herd-immunity", "hodgkin-huxley-action-potential", "michaelis-menten-enzyme-inhibition", "osmosis-cell-volume", "selection-and-drift", "dijkstra", "tcp-congestion", "sorting-work", "mm1-queue-utilization-explosion", "linear-programming-feasible-corner"];
const rank = (id: string) => FIRST.indexOf(id) + 1 || FIRST.length + 1;
export const inOrder = <T extends { id: string }>(list: readonly T[]): T[] => list.toSorted((a, b) => rank(a.id) - rank(b.id));

/**
 * The categories, for the filter of the first screen and of the gallery. A block stands in each one where it is taught:
 * a beam that bends belongs to machines and to buildings. A block that is in no list goes where its topics say.
 */
const CATEGORIES: [name: string, words: RegExp, blocks: string][] = [
  [word("Mechanics"), /\bdynamics|mechanics of materials|mechanical|statics|kinematic|gyroscope|impact|bending|rotation|orbital|machine elements/, "gyroscope beam-deflection influence-line-moving-load euler-column-buckling coupled-carts simple-harmonic-phase forced-resonance-phase slider-crank collision projectile-independence rolling-vs-sliding-ramp mohr-circle static-friction otto-cycle archimedes-buoyancy-depth"],
  [word("Vibration and waves"), /vibration|oscillation|resonance|\bwaves|fourier|\bsound/, "coupled-carts simple-harmonic-phase forced-resonance-phase standing-wave-harmonics guitar-string-touch wave-orbits rlc-resonance-voltage-gain double-slit unit-circle-trig-waves"],
  [word("Civil and Earth"), /civil|structural|geomatics|ocean|coastal|geotechn|soil|groundwater|petroleum|geograph/, "beam-deflection influence-line-moving-load euler-column-buckling mohr-circle terzaghi-consolidation-lag contours wave-orbits earth-tilt-seasons-insolation archimedes-buoyancy-depth static-friction cstr-vs-pfr-decay"],
  [word("Environment and weather"), /environment|ecolog|fisher|meteorolog|climate|weather|season|water quality/, "earth-tilt-seasons-insolation wave-orbits cstr-vs-pfr-decay contours"],
  [word("Materials"), /material|crystal|alloy|semiconductor/, "beam-deflection euler-column-buckling mohr-circle binary-eutectic-lever-rule mosfet-pinch-off-saturation diffusion"],
  [word("Fluids"), /\bfluid|aerodynamics|hydro/, "archimedes-buoyancy-depth bernoulli-venturi-throat wave-orbits cardiac-cycle-pressure-valves divergence curl"],
  [word("Heat and energy"), /\bheat|thermo|refrigerat/, "meatball-biot-number otto-cycle isothermal-vs-adiabatic earth-tilt-seasons-insolation maxwell-arrhenius-tail"],
  [word("Electricity"), /electr|circuit|motor|three-phase/, "rc-circuit rlc-resonance-voltage-gain kirchhoff-series-parallel faraday-lenz-induction mass-spectrometer-isotopes rotating-field complex-exponential rectifier mosfet-pinch-off-saturation nyquist-sampling-aliasing galvanic-cell"],
  [word("Control and signals"), /\bcontrol,|feedback|signals|sampling theorem/, "pid-terms-windup-tradeoff lti-convolution-overlap nyquist-sampling-aliasing complex-exponential guitar-string-touch rc-circuit rlc-resonance-voltage-gain forced-resonance-phase unit-circle-trig-waves"],
  [word("Chemistry"), /chemi|diffusion|reactor|distillation/, "maxwell-arrhenius-tail equilibrium-q-vs-k acid-base-buffer-curve galvanic-cell diffusion cstr-vs-pfr-decay mccabe-thiele-distillation-stages binary-eutectic-lever-rule vsepr-lone-pair-squeeze michaelis-menten-enzyme-inhibition mass-spectrometer-isotopes isothermal-vs-adiabatic osmosis-cell-volume"],
  [word("Life sciences"), /biolog|biomedical|physiolog|pharmaco|biochem|neuro/, "cardiac-cycle-pressure-valves pharmacokinetics-two-compartment-dosing hodgkin-huxley-action-potential michaelis-menten-enzyme-inhibition diffusion acid-base-buffer-curve osmosis-cell-volume epidemic-herd-immunity selection-and-drift"],
  [word("Optics and modern physics"), /optic|lenses|refraction|quantum|modern physics|tunnel/, "thin-lens-image total-internal-reflection-fibre double-slit mass-spectrometer-isotopes"],
  [word("Mathematics"), /calculus|complex|integral|euler|eigen|linear algebra|trigonometr|vector/, "double-integral riemann-sum-signed-area derivative-secant-to-tangent solid-of-revolution-washer matrix-2d-transformation-det eigenvectors complex-exponential unit-circle-trig-waves lti-convolution-overlap vector-dot-projection-3d least-squares-orthogonal-projection divergence curl contours guitar-string-touch linear-programming-feasible-corner"],
  [word("Statistics"), /probability|statistic|bayes|regression/, "confidence-intervals central-limit-theorem-skewed hypothesis-test-power-errors least-squares-orthogonal-projection mm1-queue-utilization-explosion maxwell-arrhenius-tail selection-and-drift"],
  [word("Industry"), /industrial|operations research|quality control/, "mm1-queue-utilization-explosion linear-programming-feasible-corner hypothesis-test-power-errors pid-terms-windup-tradeoff"],
  [word("Computing"), /informatics|algorithm|machine learning|data compression/, "dijkstra sorting-work eigenvectors least-squares-orthogonal-projection nyquist-sampling-aliasing tcp-congestion"],
];
const LISTED = new Map<string, string[]>();
for (const [name, , blocks] of CATEGORIES) for (const id of blocks.split(" ")) LISTED.set(id, [...(LISTED.get(id) ?? []), name]);
/** The categories of a block, in their order. There is always at least one */
export const categoriesOf = (e: Pick<Entry, "topics"> & { id?: string }): string[] => {
  const listed = e.id !== undefined && LISTED.get(e.id);
  if (listed) return listed;
  const words = e.topics.join(", ").toLowerCase();
  const found = CATEGORIES.flatMap(([name, r]) => (r.test(words) ? name : []));
  return found.length ? found : [word("Other")];
};
/** Every id that has a place in a category. A test compares it with the blocks */
export const listed = (): string[] => [...LISTED.keys()];
/** The categories that have at least one block, in their order */
export const categoriesIn = (list: readonly Entry[]): string[] => {
  const used = new Set(list.flatMap(categoriesOf));
  return [...CATEGORIES.map(([n]) => n), "Other"].filter((n) => used.has(n));
};
