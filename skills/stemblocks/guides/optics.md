### Optics

Lenses, mirrors, prisms, slabs, fibres, apertures, screens, splitters, polarizers, eye and camera trace `ray` nodes automatically in 2D and 3D. Look up refractive indices with `pnpm stem data optics/crown-glass --property n --as n1`.

```json
{
  "obj": { "type": "object", "at": [-3, 0], "height": 1, "label": "Object" },
  "L": { "type": "lens", "at": [0, 0], "f": 1.5 },
  "rays": { "type": "ray", "from": "obj", "kind": "principal" }
}
```

- `lens`: give `f` (positive converging, negative diverging) for a thin lens, or `r1`, `r2`, `thick` and `n` for a thick spherical lens (exact Lensmaker equation and Snell refraction at both surfaces). Add `abbe` or `dispersion` for chromatic dispersion.
- `mirror`: `kind: "plane" | "concave" | "convex"`, with `f` or `r` (`r = 2*f`). Set `thin: true` for ideal paraxial reflection, or leave it off for a real spherical arc.
- `prism` (`apex`, `size`, `n`, `abbe`, or `kind: "right"`) and `slab` (`width`, `height`, `n`, `abbe`): exact Snell refraction, total internal reflection and dispersion.
- `fibre`: step-index waveguide (`length`, `core`, `cladding`, `n`, `nClad`, optional `bend` in radians). Ports `in` and `out` sit at the ends of the core.
- `aperture`: `kind: "stop"` (`open`, `offset`), `"mask"` (`cover` 0 to 1, `side: "top" | "bottom" | "center"`), `"slit"` (`count`, `spacing`, `slit`) or `"grating"` (`pitch` in nm, `orders`).
- `screen`, `splitter` (`kind: "plate" | "cube"`, `reflect`), `polarizer` (`kind: "linear" | "quarter" | "half" | "retarder"`, `axis`, `retard`), `eye` (`f`, `pupil`) and `camera` (`f`, `sensor`, `aperture`).
- `ray`: `kind: "single" | "bundle" | "fan" | "principal"`. Set `wavelength` (nm), `wavelengths` or `spectrum: true` for coloured dispersion; `fresnel: true` splits reflected and transmitted Fresnel power shares; `normal: true` draws dashed surface normals. With `from` naming an `object`, `ray` draws the real image solid and a virtual image dashed (with dashed extensions) and dims it when a mask blocks part of the aperture.
- `wavefront` (`kind: "plane" | "circular" | "converging"`, `wavelength`, `phase`) slows and compresses inside refractive `slab` nodes. `polarization` (`kind: "linear" | "circular" | "elliptical"`, `ex`, `ey`, `delta`, `magnetic: true`) draws turning transverse E-field arrows and reacts to `polarizer` and wave-plate nodes along its path.
- Read traced results in formulas and checks: for a `ray` named `R`, use `R_hitX()`, `R_hitY()`, `R_angle()`, `R_incident()`, `R_refract()`, `R_deviation()`, `R_power()`, `R_bounces()`, `R_tir()`, `R_imageX()`, `R_imageY()`, `R_imageDist()`, `R_mag()` and per-ray `R_rayAngle(i)`, `R_rayHitX(i)`, `R_rayHitY(i)`, `R_rayPower(i)`. A `lens` or `mirror` `L` gives `L_f()`, `L_imageDist()`, `L_mag()`; a `fibre` `F` gives `F_critical()`, `F_na()`, `F_accept()`; a `screen` `S` gives `S_hits()`, `S_power()`, `S_hitY()`; an `eye` or `camera` gives `_f()`, `_imageDist()`, `_blur()`.
- `blocks/json/thin-lens-image.json` and `blocks/json/total-internal-reflection-fibre.json` are whole examples.
