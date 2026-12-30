<!-- You can write your pull request description in English or Bahasa Indonesia. -->

## What changes, and why

<!-- One or two sentences. Link the issue: Closes #123 -->

## How you checked it

<!-- Commands you ran, what you looked at, a picture before and after -->

## Checklist

Delete the lines that do not apply.

- [ ] `pnpm lint`, `pnpm typecheck` and `pnpm test` pass
- [ ] Every new behaviour has a test
- [ ] After a change in `spec.ts`: `packages/core/schema.json` is written again
- [ ] A file in `changes` for what a user can notice, and `pnpm changelog`
- [ ] Once 0.1.0 is on npm: `pnpm changeset` for a change in a package

For a block:

- [ ] `pnpm check` passes, and `checks` would fail if the physics were wrong
- [ ] I looked at every beat with `pnpm stem render <file> --beats`, in the 2D view as well
- [ ] The title names the mechanism and is not a question
- [ ] There is a change worth trying in `apps/site/src/try.ts`, and a row in the README
- [ ] The words follow [DESIGN.md](https://github.com/sulurdotdev/stemblocks/blob/main/DESIGN.md#words)

For school levels, translations or reviews:

- [ ] `pnpm check:levels <block>` passes (for patches in `blocks/levels`)
- [ ] `pnpm check:words` passes and Indonesian follows [docs/TRANSLATING.md](https://github.com/sulurdotdev/stemblocks/blob/main/docs/TRANSLATING.md)
- [ ] `pnpm check:docs` passes (for Markdown documentation changes)
