# StemBlocks Studio for phones and tablets

A Tauri app for Android and iOS. The window shows `packages/studio`, the same Studio as on the site and in the [desktop app](../desktop/README.md). It is a start: it opens and shows the blocks without a network, and nothing is in a store.

| Where | What |
| --- | --- |
| `src/host.ts` | What the Studio gets from the phone: the blocks, and links that open in the browser |
| `src/mobile.css` | Room for the bars of the phone |
| `src-tauri` | The Rust side. It has no commands of its own yet |
| `icon.svg` | The icon. All sizes are made of it |

## Run it

You need the [tools of Tauri for Android or iOS](https://tauri.app/start/prerequisites/#configure-for-mobile-targets). iOS needs a Mac with Xcode.

```sh
cd apps/mobile
pnpm stills             # pictures of the blocks, once
pnpm dev:web            # only the page, in a browser

pnpm tauri android init # or ios. Once: makes src-tauri/gen, which is not in Git
pnpm icons              # after init, because it writes into that folder
pnpm tauri android dev  # or ios
```

The workflow [mobile.yml](../../.github/workflows/mobile.yml) builds a test APK and an app for the simulator of iOS. Neither is signed for a store.

## What does not work yet

- **Saving a file.** Android has no downloads inside an app. It needs the dialogs of the phone and a `files` in the host.
- **Keys of providers** are gone when the app closes. They need the key store of the phone and a `keys` in the host.
- **Agents with a subscription** are programs on a computer, so a phone cannot run them.
- **An old Android WebView** (before Chrome 123) shows wrong colours. The app does not warn about it.
