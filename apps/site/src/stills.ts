/** The moment that shows a block best, for its card in the gallery. It shows what the title asks about and never the answer. A card that is pointed at plays from there. The page of the block opens at 0. */
export const STILL: Record<string, number> = {
  "archimedes-buoyancy-depth": 0.6, "beam-deflection": 5.4,
  "binary-eutectic-lever-rule": 3, "central-limit-theorem-skewed": 1.7,
  collision: 0.35, "confidence-intervals": 1.9, "coupled-carts": 0.6, "cstr-vs-pfr-decay": 1.7, "derivative-secant-to-tangent": 0.8,
  diffusion: 2.9, dijkstra: 3, "double-integral": 4, "double-slit": 1.2, "euler-column-buckling": 1.4,
  "forced-resonance-phase": 4.4, "guitar-string-touch": 36, "hodgkin-huxley-action-potential": 7.5,
  "hypothesis-test-power-errors": 13.3, "influence-line-moving-load": 3, "isothermal-vs-adiabatic": 0.7,
  "linear-programming-feasible-corner": 1.3,
  "lti-convolution-overlap": 2, "mass-spectrometer-isotopes": 2.2, "mccabe-thiele-distillation-stages": 5.5, "meatball-biot-number": 3.5,
  "michaelis-menten-enzyme-inhibition": 12, "mm1-queue-utilization-explosion": 29, "mohr-circle": 2.2, "mosfet-pinch-off-saturation": 5, "otto-cycle": 4.8,
  "pharmacokinetics-two-compartment-dosing": 16, "pid-terms-windup-tradeoff": 2.2, "projectile-independence": 0.4,
  rectifier: 150, "riemann-sum-signed-area": 2.5, "rlc-resonance-voltage-gain": 9.4,
  "rolling-vs-sliding-ramp": 0.6, "rotating-field": 1.3, "simple-harmonic-phase": 1.8, "solid-of-revolution-washer": 2.4,
  "sorting-work": 4.4, "static-friction": 5.8,
  "terzaghi-consolidation-lag": 432, "total-internal-reflection-fibre": 5.4, "unit-circle-trig-waves": 1.4,
  "vector-dot-projection-3d": 0.3, "matrix-2d-transformation-det": 1.2, eigenvectors: 0.6, "standing-wave-harmonics": 0.71, "complex-exponential": 0.9,
};
/**
 * The picture that stands in for a live block while it loads: its start, where the live block opens too.
 * The best moment often shows the answer to the first question.
 */
export const startOf = (id: string): string => (STILL[id] ? `start-${id,
  "maxwell-arrhenius-tail": 5,
}` : id);
