# Releasing

For maintainers. All packages have the same version. [Changesets](https://changesets.dev) keeps the versions and the changelogs. The workflow [release.yml](.github/workflows/release.yml) does the work.

## A normal release

1. Pull requests with changesets reach `main`.
2. The workflow opens or updates the pull request **Version packages**. It has the new versions and changelogs.
3. Start the checks. GitHub does not run them on a pull request that a workflow made. Close it and open it again, and they run.
   In the same pull request run `pnpm build:plugin` and commit `plugins/stemblocks`. The plugin is installed straight from `main`, so it is out as soon as this is merged.
4. Merge. The workflow tests, builds and packs. If the environment `npm` has a reviewer, approve the job.
5. It publishes to npm with provenance, adds a tag for each package, and makes the GitHub releases.
6. Look at the packages on npm, and install one in an empty project.

[CHANGELOG.md](CHANGELOG.md) in the root goes by date and not by version, so a release changes nothing in it. [CONTRIBUTING.md](CONTRIBUTING.md#changelog) says how it is made.

The job that may publish does not build anything. It only takes the packed files from the job before. There is no npm token in this repository.

## The desktop app

The app has a version of its own. People try it as a beta first, and then it becomes a stable version:

1. In a pull request, write the version, and merge it:

   ```sh
   node scripts/desktop-version.mjs 0.2.0-beta.1
   ```

2. Tag that commit on `main`:

   ```sh
   git tag desktop-v0.2.0-beta.1 && git push origin desktop-v0.2.0-beta.1
   ```

3. The workflow [desktop.yml](.github/workflows/desktop.yml) builds the installers for Windows, macOS and Linux, and puts them in a draft release with their checksums. It stops if the tag and the version differ. A beta is marked as a prerelease.
4. Try the installers, then publish the draft.
5. Repairs go to `main` and out as `beta.2`. When a beta holds up, do the same steps with `0.2.0`.

"Check for updates" in the app offers a stable version to everyone, and a beta only to those who already have one. There is no nightly version.

A beta and the stable version are one app with the same files, so one replaces the other. On Debian and Ubuntu, remove a beta before you install the stable `.deb`: `0.2.0-beta.1` counts as newer than `0.2.0` there.

The installers have no certificate yet, so Windows and macOS warn before the first start. The page [`/download`](apps/site/src/routes/download.tsx) says how to go on, and takes its links from the newest published release by itself. The app for macOS gets an ad-hoc signature (`"signingIdentity": "-"`). Without it macOS calls a downloaded app damaged, and has no way on. Signing needs a certificate for Windows and an Apple developer account.

## The app for Android

It has a version of its own too, and works like the desktop app:

1. `node scripts/mobile-version.mjs 0.2.0-beta.1`, in a pull request.
2. On `main`: `git tag mobile-v0.2.0-beta.1 && git push origin mobile-v0.2.0-beta.1`.
3. The workflow [mobile.yml](.github/workflows/mobile.yml) builds and signs the APK, starts it in an emulator, and makes a draft release. Look at its pictures, then publish the draft. Installed apps find it by themselves.

The secrets `ANDROID_KEYSTORE` (a PKCS 12 file in base64) and `ANDROID_KEYSTORE_PASSWORD` hold the key. Keep both in a second safe place. Without them no installed app takes an update any more, and everybody has to remove the app and install it again. The fingerprint of the key stands in `apps/site/public/.well-known/assetlinks.json`.

## Set up once

A package must exist on npm before it can have a trusted publisher. So the first version goes out by hand.

1. Make the organisation `sulur` on [npmjs.com](https://www.npmjs.com/org/create), and switch on two-factor authentication.
2. Leave the version at 0.1.0, and make sure that `.changeset` holds no changesets. One would raise the version. What changed until then is in `changes`. Nothing is published by the workflow, because the variable `NPM_PUBLISH` is not set.
3. On your own computer, from a clean `main`:

   ```sh
   pnpm install --frozen-lockfile
   pnpm typecheck && pnpm test && pnpm check && pnpm build
   npm login
   pnpm changeset publish
   git push --follow-tags
   ```

   Always publish through pnpm. The npm command does not apply `publishConfig`, and the package would point to files that are not in it.

4. On the same day, change the words that say "not on npm yet":

   - `ON_NPM` in `apps/site/src/release.ts` to `true`. The site, its docs and the Studio then show the npm commands.
   - `onNpm` in `apps/desktop/src/host.ts` to `true`, for the desktop app. Its next version shows them.
   - The note, "In your own React project" and the MCP server section in [README.md](README.md), and the same places in [README.id.md](README.id.md).
   - In the roadmap, "nothing is on npm yet" and "The first release on npm".
   - The note under "Changesets" in [CONTRIBUTING.md](CONTRIBUTING.md) and under "Changeset" in [CONTRIBUTING.id.md](CONTRIBUTING.id.md): take both out.
   - `date-released` in [CITATION.cff](CITATION.cff), to the day of the release.

   The READMEs inside the packages already speak as if they were on npm, because a published version cannot be changed. The command `npx stemblocks` belongs to `@sulur/stemblocks`. The bare name `stemblocks` on npm is not ours unless you reserve it, so the docs always say to install the package first.

5. On npm, open **Settings, Trusted publishing** of every package and add GitHub Actions:

   | Field | Value |
   | --- | --- |
   | Organization or user | `sulurdotdev` |
   | Repository | `stemblocks` |
   | Workflow filename | `release.yml` |
   | Environment name | `npm` |
   | Allowed actions | also allow `npm publish` |

   npm deletes a new trusted publisher that is not used within two days. So do this when the next release is ready.

6. On GitHub, add the environment `npm` with yourself as reviewer, and limit it to `main`. Set the repository variable `NPM_PUBLISH` to `true`.
7. After the first release from the workflow, set **Publishing access** of each package to "Require two-factor authentication and disallow tokens".

A new package later needs steps 3 and 5 again.

## When something goes wrong

- **Publishing stopped in the middle.** Run the failed jobs again. Packages that are already on npm are left out.
- **A version is broken.** Do not remove it. Release a patch, and warn on the old one: `npm deprecate @sulur/stemblocks@0.1.0 "Use 0.1.1"`.
- **npm says that authentication failed.** Compare the names in step 5, letter by letter.

## Packages from a pull request

[pkg.pr.new](https://pkg.pr.new) can host the packages of each pull request, so people can try them before a release. Install its [GitHub app](https://github.com/apps/pkg-pr-new) for this repository, and set the repository variable `PREVIEW_PACKAGES` to `true`. It needs no secret.
