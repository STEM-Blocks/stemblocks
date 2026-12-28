# StemBlocks for phones

A Tauri app to find a block and play with it. Android comes first. The code also builds for iOS, but nobody has tried it on an iPhone. The app is in no store yet, and comes from the [download page](https://stemblocks.org/download/).

It is for using blocks. To make or change one, use the Studio on the [site](https://stemblocks.org/studio) or in the [desktop app](../desktop/README.md).

- Search all finished blocks, or choose a topic.
- Play a block over the whole screen, with its story, its questions, its controls and its views.
- Mark favourites. They and the blocks opened last stay on the phone. The app asks the network only for a newer version of itself.
- Open a block from a link or a QR code. Only links to `stemblocks.org` count.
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

The workflow [mobile.yml](../../.github/workflows/mobile.yml) builds one APK for all phones, starts it in an emulator, opens a block from a link, and takes pictures. A tag makes a release: see [RELEASING.md](../../RELEASING.md#the-app-for-android).

## How the app updates itself

The app looks at the releases on GitHub when it opens and every six hours. On Wi-Fi it downloads a newer version by itself. Where the network counts each megabyte it asks first. After a tap on **Update**, the installer of Android asks once more. Android takes only a file that is signed with the key of the installed app.

| Where | What |
| --- | --- |
| `src/update.tsx` | When to look and download, and the line on the first screen. The steps are those of the desktop app, from `packages/studio/src/model/updater.ts` |
| `src-tauri/app-update` | Downloads the APK, checks that it is this app in a newer version, and opens the installer |

To see whether an installed version really updates, run the workflow by hand with an older version: `gh workflow run mobile.yml -f from=0.1.0-beta.1`.

## Good to know

- **A tapped link opens the app** when Android has checked `/.well-known/assetlinks.json` of the site, which names the key of the app. iOS needs `apple-app-site-association` in the same way.
- **The Play Store** does not allow an app to install its own updates. A version for the store has to leave `src-tauri/app-update` out.
- **A document of the Studio does not fit in a QR code** when it is long. The link to a finished block always does.
- **An old Android WebView** (before Chrome 123) cannot show the app. It asks for an update.
