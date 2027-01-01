### Formulas, functions and fields

Run `pnpm stem format formulas` (or `stem_guide` with `"formulas"`) for the complete built-in list, and `format fluids` for water, steam and R134a property functions.

#### Syntax and units

- Every product needs `*`; powers use `^` (not `**`). Angles are in radians (for degrees write `a*pi/180`).
- Modulo: use `%` for remainder or `wrap(x, m)` for non-negative modulo. There is no `mod`, `step`, `prod`, `minof` or `maxof`.
- Reserved names: `t`, `pi`, `tau`, `none`, `px`, `py`, `pz`.
- A number may carry its unit: `max(s, 1 mm)`, `9.81 m/s^2`, `reach/(1 mm)`. A name of the document wins over a unit, so with a parameter `m` write `2*m`. `|x|` is `abs(x)`.
- `none` leaves a value out: a readout shows nothing and a curve has a gap.
- Transcendental functions (`ln`, `log10`, `exp`, `sinh`, `asin`, `erf`, `expint`, etc.) take a dimensionless number. Divide by a reference in the same unit first: `ln(r/r0)`, `exp(-t/tau_c)`, `ln(p/p0)`.

#### Binders: sums, integrals and sampling

| Function | Meaning |
| --- | --- |
| `sum(i, a, b, expr)` | Sums `expr` over integer `i` from `a` to `b` inclusive. |
| `integral(s, a, b, f(s))` | 64-point Gauss quadrature of `f(s)` over `[a, b]`. |
| `quantile(x, a, b, density(x), u)` | Inverse CDF at share `u` in `[0, 1]`; with `u = rand(i)` draws from `density(x)`. |

#### Lists and singular value decomposition

`lists` compute a row of numbers once per parameter setting (they may read parameters and other lists, not `t` or states):

```json
"lists": { "draw": { "count": 500, "expr": "rand(i)" } }
```

Read entries as `draw[i]` and sum with `sum(k, 0, 499, draw[k])`. A list can store a matrix row by row and decompose it via SVD (strongest pattern first, 0-based `k`):

- `svd_size(A, rows, k)`: singular value `k`.
- `svd_left(A, rows, i, k)`: entry `i` of left singular vector `k`.
- `svd_right(A, rows, j, k)`: entry `j` of right singular vector `k`.

#### Special functions

Use built-ins instead of writing integrals:

- `expint(u)`: exponential integral $E_1(u)$ (Theis well function $W(u)$).
- `erf(x)`, `erfc(x)`: error and complementary error functions.
- `gamma_fn(x)`: gamma function ($\Gamma(n+1) = n!$).
- `bessel_J0(x)`, `bessel_J1(x)`: Bessel functions of the first kind.

#### Spacing, timing and choice helpers

| Function | Meaning |
| --- | --- |
| `pick(k, a, b, ...)` | Picks by rounded, clamped 0-based index (avoids nested `? :` chains). |
| `even(i, n, a, b)` | Spaces `n` points from `a` to `b` inclusive. |
| `slot(i, n, a, b)` | Centre of cell `i` of `n` in `[a, b]`. |
| `unmix(a, b, x)` | Clamped linear progress `0` to `1` (linear partner to `smooth(a, b, x)`). |
| `remap(x, a, b, c, d)` | Linearly maps `[a, b]` to `[c, d]`. |
| `bounce(x)` | Triangle wave `0 -> 1 -> 0` with period `2`. |
| `pulse(a, b, c, d, x)` | Rises smoothly over `[a, b]`, holds `1`, falls smoothly over `[c, d]`. |

#### Seeded chance and normal distribution

- `hash01(i, k)`: repeatable uniform draw strictly in `(0, 1)` (never 0 or 1).
- `rnorm(i, k)`: repeatable standard normal draw $\mathcal{N}(0, 1)$.
- `norm_cdf(z)`: cumulative normal probability $\Phi(z)$.
- `norm_inv(p)`: inverse normal CDF (`norm_inv(0.975)` $\approx 1.959964$).

#### 1D PDE fields (`heat`, `wave`, `quantum`)

`fields` solve a 1D field along a line over time. Read a field `T` as `T(x)`. Example of a quantum wavepacket meeting a barrier:

```json
"fields": {
  "psi": {
    "kind": "quantum",
    "over": { "x": ["-far", "far"] },
    "n": 800,
    "c": "hm",
    "v": "x > 0 && x < w ? V : 0",
    "start": ["g(x)*cos(k*x)", "g(x)*sin(k*x)"]
  }
}
```

#### Time pacing and moments

- `time.duration` may be a formula of parameters (e.g. `"3*T"` for three periods).
- `time.moments` adds named marks on the time bar: `[{ "at": "tPeak", "label": "Peak" }]`.
- `time.slow` briefly slows playback around named events and `time.moments` (off by default). Use `"slow": true`, a factor like `0.2`, or `{ "factor": 0.15, "before": 0.04, "after": 0.18 }`; set `"slow": false` on `time` or an event to disable.

#### Fluid properties

Water, steam and R134a property functions (saturation, enthalpy, entropy, density, viscosity, quality) are built in. Run `pnpm stem format fluids` (or `stem_guide` with `"fluids"`) for exact names and units.
