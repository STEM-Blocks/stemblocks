# @sulur/stemblocks-blocks

The finished models of [StemBlocks](https://github.com/sulurdotdev/stemblocks), one JSON document each: machines, circuits, fluids, heat, structures, waves, chemistry, statistics and more. [All blocks with their titles](https://github.com/sulurdotdev/stemblocks#the-blocks).

```sh
npm install @sulur/stemblocks-blocks
```

```tsx
import { StemBlock } from "@sulur/stemblocks-react";
import doc from "@sulur/stemblocks-blocks/slider-crank.json";

export const Engine = () => <StemBlock doc={doc} />;
```

A document is data, so you can copy one from `node_modules/@sulur/stemblocks-blocks/json` and change it. `npx stemblocks check my-block.json` from [`@sulur/stemblocks`](https://www.npmjs.com/package/@sulur/stemblocks) tests the result.

Many blocks have versions for several school levels: primary (`sd`), lower and upper secondary (`smp`, `sma`), bachelor (`s1`) and master (`s2`). Each has its own words, controls and questions:

```tsx
import { atLevel, type LevelFile } from "@sulur/stemblocks";
import doc from "@sulur/stemblocks-blocks/static-friction.json";
import levels from "@sulur/stemblocks-blocks/static-friction.levels.json";

const forGrade8 = atLevel(doc, levels as LevelFile, "smp");
```

In plain Node, import with `with { type: "json" }`. The texts are in English. `@sulur/stemblocks-blocks/<block>.id.json` holds the Indonesian sentences, for `translate` from `@sulur/stemblocks`. Licence: MIT.
