# StemBlocks for phones

A Tauri app to find a block and play with it. Android comes first. The code also builds for iOS, but nobody has tried it on an iPhone. The app is in no store yet.

It is for using blocks. To make or change one, use the Studio on the [site](https://stemblocks.pages.dev/studio) or in the [desktop app](../desktop/README.md).

- Search all finished blocks, or choose a topic.
- Play a block over the whole screen, with its story, its questions, its controls and its views.
- Mark favourites. They and the blocks opened last stay on the phone, and nothing is sent anywhere.
- Open a block from a link or a QR code. Only links to `stemblocks.pages.dev` count.
- All of it works without a network.

| Where | What |
| --- | --- |
| `src/home.tsx`, `src/player.tsx` | The two screens |
| `src/link.ts` | What a link or a QR code opens |
| `src/kept.ts` | Favourites and the last blocks |
| `src/phone.ts` | The camera, links from outside, and links to the browser |
| `src-tauri` | The Rust side. It only loads the plugins |
| `icon.svg` | The icon. All sizes are made of it |

The list, the search and the links to documents come from `packages/studio`. The block itself is `StemBlock` from `packages/react`.

## Run it

You need the [tools of Tauri for Android or iOS](https://tauri.app/start/prerequisites/#configure-for-mobile-targets). iOS needs a Mac with Xcode.

```sh
cd apps/mobile
pnpm stills             # pictures of the blocks, once
pnpm dev:web            # only the page, in a browser. It has no camera there

pnpm tauri android init # or ios. Once: makes src-tauri/gen, which is not in Git
pnpm icons              # after init, because it writes into that folder
pnpm tauri android dev  # or ios
```

The workflow [mobile.yml](../../.github/workflows/mobile.yml) builds a test APK and an app for the simulator of iOS. Neither is signed for a store.

## Before the first release

- **A tapped link opens the browser, not the app.** Android gives an app the links of a site only when the site names the app in `/.well-known/assetlinks.json`, with the fingerprint of the key that signs it. That key does not exist yet. Until then, people paste the link or scan the code. They can also allow the links in the settings of the phone. iOS needs `apple-app-site-association` in the same way.
- **A document of the Studio does not fit in a QR code** when it is long. The link to a finished block always does.
- **An old Android WebView** (before Chrome 123) cannot show the app. It asks for an update.
