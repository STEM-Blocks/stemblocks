# @sulur/stemblocks-react

React 19 components for [StemBlocks](https://github.com/sulurdotdev/stemblocks): interactive physics models from one JSON document, with a player, a story that asks first, controls, plots and equations.

```sh
npm install @sulur/stemblocks @sulur/stemblocks-react @sulur/stemblocks-blocks @ui-sdk/core@0.1.0-beta.26 @ui-sdk/react@0.1.0-beta.26
```

The controls are built on [UI SDK](https://ui-sdk.dev). It is in beta, so keep the version above.

```tsx
import { StemBlock } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/slider-crank.json";

export default function Page() {
  return <StemBlock doc={doc} />;
}
```

- **Your theme.** Colours, corners and fonts follow your shadcn/ui variables where you have them, in light and dark.
- **Your layout.** Every part is a component too: `StemRoot`, `StemStage`, `StemPlayer`, `StemStory`, `StemControls`, `StemPlots` and more.
- **Servers.** The components are marked `"use client"` and work in the App Router of Next.js. A server sends the first picture as SVG.
- **Your controls.** `@sulur/stemblocks-react/headless` has `StemRoot`, `StemStage` and the hooks, and does not import UI SDK, so your bundle does not carry it. Because `@ui-sdk/core@0.1.0-beta.26` and `@ui-sdk/react@0.1.0-beta.26` are required peer dependencies of this package, npm still installs them (and pnpm or yarn will warn if they are omitted).
- **Your language.** `StemLocale` from `@sulur/stemblocks-react/locale` sets the language of every block inside it.
- **Links.** `<StemLink href="stem:slider-crank?t=0.207">` in your text moves the block to a moment.

The package is ESM only and has its types with it. [Documentation](https://github.com/sulurdotdev/stemblocks#documentation). Licence: MIT.
