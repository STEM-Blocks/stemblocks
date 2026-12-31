<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg" />
    <img src="docs/logo-light.svg" alt="StemBlocks" height="56" />
  </picture>
</h1>

**English** · [Bahasa Indonesia](README.id.md)

StemBlocks is a React library for interactive physics models. Each model is a single JSON document.

**[Try the blocks](https://stemblocks.org)** in your browser. There is nothing to install.

StemBlocks is part of [Sulur](https://github.com/sulurdotdev): open source tools that grow with you.

[![CI](https://github.com/sulurdotdev/stemblocks/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sulurdotdev/stemblocks/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-c4491b)](LICENSE)

![Two carts between springs, joined by a third spring. A pen on each cart draws its swings on moving paper](docs/coupled-carts.png)

## What it is

A **block** is a model that runs in the browser. In the engine block, equations give the position and speed of the piston as the crank turns. A story can ask students to predict the motion before they see it.

- **For students.** Change the length of the connecting rod and watch the piston move.
- **For teachers and authors.** Define the equations and parts in JSON. StemBlocks draws the model and builds controls from its parameters. Many blocks have [levels](docs/LEVELS.md) from primary school to master, each with its own words, controls and questions. Share one by its address: `/blocks/<block>?level=smp`.
- **For developers.** Add a block to a React page with the `StemBlock` component.
- **For AI assistants.** Use the model's equations to answer questions about the motion, then pause the model at the relevant time.

The checker reports unknown names, inconsistent units and overlapping labels. It also tests rules from the document, such as whether the connecting rod keeps its length.

| | |
| --- | --- |
| ![A circuit on a wooden board: a battery, a switch, a resistor and a capacitor that charges](docs/rc-circuit.png) | ![A piston engine, cut open, with a coin that has lifted off the piston](docs/slider-crank.png) |
| ![Three coils round a magnet on an axle. Their currents make a field that turns, and the magnet follows it](docs/rotating-field.png) | ![A spinning wheel that hangs on one end of its axle and moves around a post](docs/gyroscope.png) |

## Quick start

> [!NOTE]
> StemBlocks is at version 0.1 and **not on npm yet**. Today you use it from this repository. The document format can still change.

You need Git, Node 22.18 or later and [pnpm](https://pnpm.io/installation). The browser needs WebGL2.

```sh
git clone https://github.com/sulurdotdev/stemblocks
cd stemblocks
pnpm install
pnpm dev
```

This opens the site with all blocks.

### In your own React project

Until the packages are on npm, build them and install the files:

```sh
# in the stemblocks folder
pnpm build
pnpm pack:all ~/stemblocks-packs

# in your project
npm install ~/stemblocks-packs/sulur-stemblocks-{0,react,blocks}*.tgz @ui-sdk/core@0.1.0-beta.26 @ui-sdk/react@0.1.0-beta.26
```

```tsx
import { StemBlock } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/slider-crank.json";

export default function Page() {
  return <StemBlock doc={doc} />;
}
```

It needs React 19. The controls are built on [UI SDK](https://ui-sdk.dev), and the colours come from your shadcn/ui variables where you have them. A server sends the first picture as SVG, so there is something to see before any script runs.

You can also place the parts yourself:

```tsx
import { StemLink, StemPlayer, StemRoot, StemStage, StemValue } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/slider-crank.json";

export default function Page() {
  return (
    <StemRoot doc={doc}>
      <div data-slot="stem">
        <StemStage />
        <StemPlayer />
        <p>
          The piston is fastest <StemLink href="stem:slider-crank?t=0.207">here</StemLink>, at <StemValue name="v" />.
        </p>
      </div>
    </StemRoot>
  );
}
```

## A block is one JSON document

It holds data and formulas, and no code. This one is complete:

```json
{
  "stem": 1,
  "id": "pendulum",
  "title": "How a pendulum swings",
  "about": "A pendulum swings from a pin. The wider it swings, the longer one swing takes.",
  "params": {
    "L": { "value": 1, "min": 0.4, "max": 1.6, "label": "Length", "tex": "L", "unit": "m" },
    "a0": { "value": 40, "min": 5, "max": 150, "label": "Start angle", "unit": "deg" },
    "g": { "value": 9.81, "hidden": true, "unit": "m/s^2" }
  },
  "states": {
    "th": { "init": "a0*pi/180", "rate": "om", "label": "Angle", "tex": "\\theta", "unit": "rad" },
    "om": { "init": 0, "rate": "-g/L*sin(th)", "label": "Speed of turning", "tex": "\\omega", "unit": "rad/s" }
  },
  "vars": { "E": { "expr": "(L*om)^2/2 + g*L*(1 - cos(th))", "label": "Energy per mass", "unit": "J/kg" } },
  "time": { "duration": 8 },
  "nodes": {
    "arm": { "type": "group", "rot": [0, 0, "th"] },
    "rod": { "type": "cylinder", "in": "arm", "from": [0, 0, 0], "to": [0, "-L", 0], "r": 0.015, "material": "steel" },
    "bob": { "type": "sphere", "in": "arm", "at": [0, "-L", 0], "r": 0.1, "material": "copper", "about": "The bob." }
  },
  "plots": { "angle": { "y": ["th"] } },
  "checks": [{ "about": "Nothing takes energy away", "expr": "E", "constant": true }]
}
```

`checks` holds a law that must be true. The checker tests it over many settings, so a wrong sign in an equation does not reach a student.

## With an AI agent

### Write blocks from a terminal

A coding agent can write a block and look at it without a browser. [The skill](skills/stemblocks/SKILL.md) teaches it how.

```sh
pnpm stem format                                    # the format, one piece at a time
pnpm stem check my-block.json                       # names, units, physics, layout
pnpm stem prove my-block.json                       # formulas that no check covers
pnpm stem render my-block.json --beats -o out.png   # a picture of every step of the story
pnpm stem compute my-block.json "m*v^2/2" --t 1.2   # values of the model
pnpm stem patch my-block.json edit.json --write     # an edit, if the result passes
pnpm stem data "g, R, k_B"                          # constants, properties of materials, units
```

In a project of your own that has `@sulur/stemblocks`, write `npx stemblocks` for `pnpm stem`. The [data guide](apps/site/content/docs/guides/data.mdx) tells where the constants and properties come from.

### Plugin for Claude Code and Codex

One plugin brings the skill, the tools and all blocks from GitHub. You need Node 22.18 or later, with no clone and no npm. Run the two commands for your assistant in a terminal:

```sh
# Claude Code
claude plugin marketplace add sulurdotdev/stemblocks
claude plugin install stemblocks@stemblocks

# Codex
codex plugin marketplace add sulurdotdev/stemblocks
codex plugin add stemblocks@stemblocks
```

Then start Claude Code or Codex in the folder where you want to save your blocks, and ask for one.

### MCP server

`@sulur/stemblocks-mcp` gives the same abilities to every assistant that speaks the [Model Context Protocol](https://modelcontextprotocol.io). It is new and still changing, and it is not on npm yet. Run it from this repository, after `pnpm install`. Most assistants take a configuration like this one:

```json
{
  "mcpServers": {
    "stemblocks": {
      "command": "node",
      "args": ["/path/to/stemblocks/packages/mcp/src/cli.ts", "--root", "/path/to/your/blocks"]
    }
  }
}
```

The server reads documents inside `--root`. It changes files only if you add `--write`.

### Beside a block on your page

```ts
import { stemTools } from "@sulur/stemblocks/agent";

const tools = stemTools(); // each has name, description, inputSchema and execute
```

| Tool | What it does |
| --- | --- |
| `stem_read` | Tells what the student sees now, or the whole model in words, or the document |
| `stem_compute` | Works out formulas of the model for any setting, without changing the picture |
| `stem_control` | Moves a parameter, goes to a moment, plays, changes the view, takes the model apart |
| `stem_patch` | Edits the document. The scene turns into the new one, or nothing changes and the errors say why |

The tools run in the browser. `registerStemTools()` offers them to a browser that supports WebMCP. In an answer, an assistant can link to a moment, a setting or a part, as in `[two seconds later](stem:coupled-carts?t=2.24)`. Show such links with `StemLink`.

`onAsk` on `StemBlock` adds the button "Ask about this moment". It gives you the moment in words and numbers, to send with the question.

## The blocks

Each block teaches one chapter of a school or university course, and the table lists them all. For your own blocks, the format has ready-made parts for structures, circuits, electronics and logic, plants, process units, laboratory apparatus, graphs, queues, living cells, body and reactors, earth and sea, molecules, optics, statistics, and maps of fields.

| Block | Topic |
| --- | --- |
| [Heating a solid from outside: the Biot number](blocks/json/meatball-biot-number.json) | heat transfer, transient conduction |
| [How a gyroscope stays up: precession](blocks/json/gyroscope.json) | dynamics, gyroscope |
| [How the Earth's tilt makes the seasons](blocks/json/earth-tilt-seasons-insolation.json) | geography, astronomy |
| [How a beam bends and breaks under a load](blocks/json/beam-deflection.json) | mechanics of materials, bending |
| [How a moving truck bends a bridge: influence lines](blocks/json/influence-line-moving-load.json) | structural analysis, influence lines |
| [How a slender column buckles](blocks/json/euler-column-buckling.json) | mechanics of materials, stability |
| [How energy moves between two coupled carts](blocks/json/coupled-carts.json) | mechanical vibration, two degrees of freedom |
| [Simple harmonic motion of a mass on a spring](blocks/json/simple-harmonic-phase.json) | oscillations, simple harmonic motion, spring |
| [Harmonics of a guitar string: the Fourier series](blocks/json/guitar-string-touch.json) | Fourier series, waves |
| [Forced resonance of a mass on a spring](blocks/json/forced-resonance-phase.json) | vibrations, resonance |
| [How a double integral adds up a volume](blocks/json/double-integral.json) | multivariable calculus, double integrals |
| [Riemann sums and signed area under a curve](blocks/json/riemann-sum-signed-area.json) | calculus, Riemann sum |
| [From secant to tangent: the derivative](blocks/json/derivative-secant-to-tangent.json) | calculus, derivatives |
| [Volume of a solid of revolution: the washer method](blocks/json/solid-of-revolution-washer.json) | calculus, solid of revolution |
| [Momentum in a head-on collision](blocks/json/collision.json) | dynamics, impact |
| [How a thrown ball falls: projectile motion](blocks/json/projectile-independence.json) | kinematics, projectile motion |
| [How shape decides a rolling race](blocks/json/rolling-vs-sliding-ramp.json) | rotation, energy |
| [How a capacitor charges](blocks/json/rc-circuit.json) | electric circuits, capacitor |
| [How resonance raises a voltage](blocks/json/rlc-resonance-voltage-gain.json) | electric circuits, AC circuits |
| [Power in series and parallel circuits](blocks/json/kirchhoff-series-parallel.json) | electric circuits, Kirchhoff's laws |
| [How a copper pipe slows a magnet: Lenz's law](blocks/json/faraday-lenz-induction.json) | electromagnetism, induction |
| [How a mass spectrometer sorts isotopes](blocks/json/mass-spectrometer-isotopes.json) | electromagnetism, magnetic force |
| [How to read stress in any direction: Mohr's circle](blocks/json/mohr-circle.json) | mechanics of materials, stress transformation |
| [How three fixed coils make a turning field](blocks/json/rotating-field.json) | electric machines, three-phase |
| [How the unit circle draws sine and cosine waves](blocks/json/unit-circle-trig-waves.json) | trigonometry, unit circle |
| [Convolution as the area of overlap](blocks/json/lti-convolution-overlap.json) | signals and systems, convolution |
| [How sampling can fool you: aliasing](blocks/json/nyquist-sampling-aliasing.json) | signals and systems, sampling |
| [How a lens makes an image](blocks/json/thin-lens-image.json) | optics, lenses, ray optics |
| [How light stays inside an optical fibre](blocks/json/total-internal-reflection-fibre.json) | optics, total internal reflection, optical fibre |
| [How single electrons build an interference pattern](blocks/json/double-slit.json) | modern physics, wave-particle duality |
| [How a crank moves a piston](blocks/json/slider-crank.json) | kinematics, machine dynamics |
| [How the dot product measures vector projection](blocks/json/vector-dot-projection-3d.json) | linear algebra, vectors |
| [How least squares finds the best line](blocks/json/least-squares-orthogonal-projection.json) | linear algebra, least squares |
| [Divergence: how a flow spreads out](blocks/json/divergence.json) | vector calculus, divergence |
| [Curl: how a flow turns a small wheel](blocks/json/curl.json) | vector calculus, curl |
| [Work and efficiency in the Otto cycle](blocks/json/otto-cycle.json) | heat engines, thermodynamics |
| [Squeezing a gas slowly and quickly](blocks/json/isothermal-vs-adiabatic.json) | thermodynamics, ideal gas |
| [How diffusion works: Fick's law](blocks/json/diffusion.json) | chemistry, diffusion |
| [Archimedes' principle: buoyant force and depth](blocks/json/archimedes-buoyancy-depth.json) | fluid statics, Archimedes' principle |
| [How temperature changes molecular energies](blocks/json/maxwell-arrhenius-tail.json) | chemistry, chemical kinetics |
| [How a chemical equilibrium shifts: Le Chatelier's principle](blocks/json/equilibrium-q-vs-k.json) | chemistry, chemical equilibrium |
| [Stirred tank and tube: two kinds of reactor](blocks/json/cstr-vs-pfr-decay.json) | chemical engineering, reactors |
| [How a distillation column separates two liquids](blocks/json/mccabe-thiele-distillation-stages.json) | chemical engineering, distillation |
| [How an alloy freezes: the eutectic phase diagram](blocks/json/binary-eutectic-lever-rule.json) | materials science, phase diagram |
| [How a battery works: the galvanic cell](blocks/json/galvanic-cell.json) | chemistry, electrochemistry |
| [How a buffer keeps the pH steady](blocks/json/acid-base-buffer-curve.json) | chemistry, acid-base titration |
| [How clay settles slowly under a building](blocks/json/terzaghi-consolidation-lag.json) | soil mechanics, consolidation |
| [How averages form a bell curve: the central limit theorem](blocks/json/central-limit-theorem-skewed.json) | probability and statistics, central limit theorem |
| [False alarms and missed faults: setting an alarm limit](blocks/json/hypothesis-test-power-errors.json) | probability and statistics, hypothesis test |
| [Bernoulli's law: speed and pressure in a narrow pipe](blocks/json/bernoulli-venturi-throat.json) | fluid mechanics, Bernoulli's law |
| [How static friction holds a crate on a slope](blocks/json/static-friction.json) | statics, friction |
| [How to read a contour map](blocks/json/contours.json) | geomatics, contour maps |
| [How a map app finds the shortest route: Dijkstra's algorithm](blocks/json/dijkstra.json) | informatics, graphs, shortest paths |
| [How computers find their speed on a shared network](blocks/json/tcp-congestion.json) | computer networks, TCP |
| [Two ways to sort a line of children](blocks/json/sorting-work.json) | informatics, sorting, algorithms |
| [How a queue grows at a busy desk](blocks/json/mm1-queue-utilization-explosion.json) | industrial engineering, queueing theory |
| [Maximising a linear function with a sliding line](blocks/json/linear-programming-feasible-corner.json) | operations research, industrial engineering |
| [How the heart pumps: pressure and valves](blocks/json/cardiac-cycle-pressure-valves.json) | biology, heart |
| [How a PID controller holds a water level](blocks/json/pid-terms-windup-tradeoff.json) | control, PID |
| [How a medicine builds up with every dose](blocks/json/pharmacokinetics-two-compartment-dosing.json) | pharmacology, pharmacokinetics |
| [How an epidemic grows, turns and dies out](blocks/json/epidemic-herd-immunity.json) | public health, epidemiology |
| [How a nerve cell fires](blocks/json/hodgkin-huxley-action-potential.json) | biomedical engineering, neuroscience |
| [How an enzyme works, and how it gets blocked](blocks/json/michaelis-menten-enzyme-inhibition.json) | biochemistry, bioprocess engineering |
| [How water moves across a cell membrane: osmosis](blocks/json/osmosis-cell-volume.json) | biology, osmosis, cell membrane |
| [How chance and selection change which genes spread](blocks/json/selection-and-drift.json) | biology, genetics, evolution, Hardy-Weinberg |
| [How a charger turns AC into DC](blocks/json/rectifier.json) | electronics, rectifier |
| [How a MOSFET controls current](blocks/json/mosfet-pinch-off-saturation.json) | electronics, semiconductors |
| [How water moves under a wave](blocks/json/wave-orbits.json) | ocean engineering, waves |
| [How electron pairs shape a molecule](blocks/json/vsepr-lone-pair-squeeze.json) | chemistry, VSEPR |
| [How confidence intervals behave over repeated samples](blocks/json/confidence-intervals.json) | statistics, confidence intervals |
| [How standing waves form on a rope](blocks/json/standing-wave-harmonics.json) | standing waves, waves |
| [Euler's formula for the complex exponential](blocks/json/complex-exponential.json) | complex numbers, Euler's formula |
| [How a matrix moves the plane: columns and determinant](blocks/json/matrix-2d-transformation-det.json) | linear algebra, matrices |
| [Eigenvectors: directions that a matrix does not turn](blocks/json/eigenvectors.json) | linear algebra, eigenvectors |

Something missing? [Suggest a block](https://github.com/sulurdotdev/stemblocks/issues/new?template=3-block.yml). You do not have to write it yourself.

## Documentation

| | |
| --- | --- |
| [Write a block](skills/stemblocks/SKILL.md) | The model, the scene, the story, and how to check them |
| [School levels](docs/LEVELS.md) | One block for several ages |
| [Translating](docs/TRANSLATING.md) | How a block and the site get their Indonesian |
| [Design](DESIGN.md) | How blocks look and speak, and why |
| [Contributing](CONTRIBUTING.md) | Set up, a map of the repository, new blocks and node types |
| [Roadmap](ROADMAP.md) | What exists, and what comes next |
| [Changelog](CHANGELOG.md) | What changed |
| [Security](SECURITY.md) | What you can expect when a document comes from a stranger |
| [Support](SUPPORT.md) | Where to ask |

## How it is built

- `packages/core`: the formula language, units, solver, scene, renderer, checker, agent tools and the command line. It has one small dependency, for cutting outlines into triangles.
- `packages/react`: the React components.
- `packages/mcp`: the MCP server. `plugins/stemblocks` is the plugin that `pnpm build:plugin` makes from it.
- `packages/studio` (`@sulur/stemblocks-studio`): the Studio, one editor and classroom view for the site and the desktop app. It is not published.
- `packages/data`: constants, units and properties of materials, with their sources.
- `blocks`: the documents, with their school levels and their Indonesian.
- `apps/site`: the site, in English and Indonesian.
- `apps/desktop`, `apps/mobile`: the Studio as a desktop app, and an Android app to play with blocks. Both are a beta on the [download page](https://stemblocks.org/download/).

Each field of study is one file in the core, behind [one interface](AGENTS.md#how-to-add-a-vocabulary).

The renderer is written for this library and draws with WebGL2. Formulas become closures over typed arrays. A scene that does not move is not drawn again, and a block that is off the screen does not run.

## Contributing

New blocks, school-level adaptations, corrections to the physics, Indonesian translations and clearer words are all welcome. You can open issues, discussions and pull requests in English or Bahasa Indonesia. Start with [CONTRIBUTING.md](CONTRIBUTING.md) or [CONTRIBUTING.id.md](CONTRIBUTING.id.md). If you see wrong physics in a block, please [tell us](https://github.com/sulurdotdev/stemblocks/issues/new?template=2-physics.yml).

## Sponsor

StemBlocks is free and made by one person. If it helps you or your students, you can [sponsor the work](https://github.com/sponsors/soezyxstt).

## Licence

[MIT](LICENSE). Outlines of characters in the command line come from two fonts, and some of the data from OpenStax, CoolProp and the Modelica Buildings Library. These have [licences of their own](packages/core/THIRD-PARTY.md).
