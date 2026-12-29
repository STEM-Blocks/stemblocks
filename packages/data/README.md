# @sulur/stemblocks-data

Physical constants, conversion factors and properties for StemBlocks: fluids, solids, soils, elements, planets and more. Each value names its source and the condition it holds for. See [SOURCES.md](SOURCES.md).

The command line of [`@sulur/stemblocks`](https://www.npmjs.com/package/@sulur/stemblocks) reads the same tables. This package is for your own code.

```sh
npm install @sulur/stemblocks-data
```

```js
import { data } from "@sulur/stemblocks-data";

const air = await data("gas/air", { kelvin: 300 });
```

In a project with `@sulur/stemblocks`:

```sh
npx stemblocks data "g, R, k_B, c, epsilon_0"
npx stemblocks data 100 psi in kPa
npx stemblocks data "aluminum yield"
npx stemblocks data gas/air --kelvin 300
npx stemblocks data gas/air --property mu --curve T --as air_mu --into block.json --write
```

The values are for teaching. For a design that people rely on, use the data sheet of the material you have.
