# @sulur/stemblocks

The engine of [StemBlocks](https://github.com/sulurdotdev/stemblocks): it solves, checks and draws interactive physics models that are written as one JSON document. It has no React in it. For a page with a player, a story and controls, use [`@sulur/stemblocks-react`](https://www.npmjs.com/package/@sulur/stemblocks-react).

```sh
npm install @sulur/stemblocks @sulur/stemblocks-blocks
```

## The command line

It needs Node 22.18 or later, and no browser.

```sh
npx stemblocks check my-block.json                       # names, units, physics, layout
npx stemblocks render my-block.json --beats -o out.png   # every step of the story as a picture
npx stemblocks compute my-block.json "m*v^2/2" --t 1.2   # values of the model
npx stemblocks format spring                             # the format, one piece at a time
npx stemblocks data 100 psi in kPa                       # constants, materials and units
npx stemblocks help
```

Run it in a project where this package is installed. Elsewhere, write `npx -p @sulur/stemblocks stemblocks`: the name `stemblocks` alone is another package for npm.

## A scene on a page

```ts
import { mountStage, Stem, type StemDoc } from "@sulur/stemblocks";
import doc from "@sulur/stemblocks-blocks/gyroscope.json";

const stem = new Stem(doc as unknown as StemDoc);
mountStage(stem, document.querySelector<HTMLElement>("#scene")!);
stem.play();
```

The element needs a height.

## Entries

| Entry | What is in it |
| --- | --- |
| `@sulur/stemblocks` | A running block, patches, and the scene in the browser |
| `@sulur/stemblocks/agent` | Tools with which an assistant reads and moves a block, and the checker |
| `@sulur/stemblocks/vocabs` | Inspects the built-in vocabularies (`VOCABS`, `vocabOf`), or registers your own (`registerVocab`) |
| `@sulur/stemblocks/svg` | A moment as SVG |
| `@sulur/stemblocks/node` | A moment as PNG, and the checker. For Node only |
| `@sulur/stemblocks/schema.json` | The JSON Schema of a document |

`./internal`, `./still` and `./webgl` are for the library itself and can change without notice. The package is ESM only and has its types with it. While the version is 0.x, the document format can change.

[Documentation](https://github.com/sulurdotdev/stemblocks#documentation). Licence: MIT. Outlines of characters in the command line come from two fonts, and some of the data from OpenStax, CoolProp and the Modelica Buildings Library. These have [licences of their own](THIRD-PARTY.md).
