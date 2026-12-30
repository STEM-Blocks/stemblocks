# Contributing

**English** · [Bahasa Indonesia](CONTRIBUTING.id.md)

Thank you for helping. You do not need to be a programmer: a correction to the physics, a school-level adaptation, a clearer sentence or a good idea for a block is worth as much as code.

You can write issues, discussions and pull requests in English or Bahasa Indonesia.

- **A question?** Use [Discussions](https://github.com/sulurdotdev/stemblocks/discussions).
- **A bug, wrong physics or an idea?** Open an [issue](https://github.com/sulurdotdev/stemblocks/issues/new/choose). The form asks what we need to know.
- **A small fix?** Send a pull request straight away.
- **A new block, node type or feature?** Open an issue first. Then nobody works for nothing.

Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).

## Four ways to contribute

Teachers, lecturers, students and non-programmers can start with any of these four tracks:

1. **Physics and pedagogy review.** Check existing blocks against student misconceptions, units and physical laws. Use the [review checklist](#review-checklist) and submit your notes with the [block review form](https://github.com/sulurdotdev/stemblocks/issues/new?template=6-review.yml). No Git or coding is needed.
2. **School-level adaptation (SD, SMP, SMA).** Adapt university-level (`s1`) blocks into `sd`, `smp` or `sma` patches in `blocks/levels/` following [docs/LEVELS.md](docs/LEVELS.md). Most blocks start at `s1`, while `smp` and `sd` need many more adaptations. You can also propose an adaptation without writing JSON using the [school-level adaptation form](https://github.com/sulurdotdev/stemblocks/issues/new?template=7-level.yml).
3. **Indonesian language and local context.** Improve translations in `blocks/id/` and Indonesian docs following [docs/TRANSLATING.md](docs/TRANSLATING.md) so explanations read like a good Indonesian teacher.
4. **New blocks (Studio or AI-assisted).** Propose a block with the [new block form](https://github.com/sulurdotdev/stemblocks/issues/new?template=3-block.yml), build one in the browser [Studio](https://stemblocks.org/studio) with no local setup, or write one with an AI assistant using [skills/stemblocks/SKILL.md](skills/stemblocks/SKILL.md).

## Review checklist

When reviewing a block, check these five points:

- **Physical laws and units.** Are the equations, signs, limiting cases and SI units right? Do the values shown match what the law predicts?
- **Misconception realism.** Does the block address a real mistake students make, and does the question in the story test it without giving the answer away?
- **Visual clarity in 2D and 3D.** Can a student see what changes when parameters move? Are labels, arrows and diagrams readable in both 3D and 2D views?
- **Level appropriateness.** Do the words, controls, charts and pace fit the target level (`sd`, `smp`, `sma`, `s1` or `s2`) in [docs/LEVELS.md](docs/LEVELS.md)?
- **Indonesian phrasing.** Does the Indonesian read naturally for students, using "kamu", textbook terms and decimal commas as in [docs/TRANSLATING.md](docs/TRANSLATING.md)?

## Set up

You need Git, Node 22.18 or later and [pnpm](https://pnpm.io/installation). The version of pnpm is in `package.json`.

```sh
git clone https://github.com/sulurdotdev/stemblocks
cd stemblocks
pnpm install
pnpm dev
```

Node runs the TypeScript sources directly, so tests and the command line need no build.

| Command | What it does |
| --- | --- |
| `pnpm dev` | The site, with all blocks |
| `pnpm check` | Checks all blocks: names, units, physics, layout |
| `pnpm test` | The tests |
| `pnpm lint` | Finds likely mistakes. It does not judge the format |
| `pnpm typecheck` | TypeScript for the whole repository |
| `pnpm build` | Builds the packages |
| `pnpm build:site` | Builds the site |
| `pnpm check:words` | Lists what is not in Indonesian yet, and fails when a translation has lost a value or a link |
| `pnpm check:levels` | Checks the school levels of the blocks. With names of blocks it also checks the physics of each level |
| `pnpm check:docs` | Checks links in the Markdown files, and the list of blocks in the README |
| `pnpm changelog` | Writes CHANGELOG.md from the files in `changes` |
| `pnpm stem help` | The command line for blocks |

## Map of the repository

| Folder | What is in it |
| --- | --- |
| `blocks/json` | The blocks, one JSON document each |
| `blocks/levels`, `blocks/id` | What changes in a block for each [school level](docs/LEVELS.md), and its [Indonesian](docs/TRANSLATING.md) |
| `changes` | What users notice, one file for each change |
| `packages/core` | The engine: format, formulas, units, solver, scene, painters, checker, command line |
| `packages/react` | The React components |
| `packages/mcp` | The MCP server for assistants |
| `packages/studio` | The Studio, used by the site and the desktop app |
| `apps/desktop` | The Studio as a desktop app, with Tauri |
| `apps/mobile` | The app for phones, with Tauri: find a block and play with it |
| `packages/data` | Constants, units and properties of materials, with their sources |
| `apps/site` | The site |
| `skills` | Instructions for coding agents |
| `docs` | Pictures and logos, and the guides for levels and translations |
| `.github`, `scripts` | Workflows, templates and small tools |

[AGENTS.md](AGENTS.md) names the file for each part of the engine. [DESIGN.md](DESIGN.md) has the rules for looks and words.

## Write a block

A block explains one thing that students often get wrong. [The skill](skills/stemblocks/SKILL.md) is the full guide, for people as well as for agents. In short:

1. **Answer four questions.** What do students get wrong? Which real object shows it? Which quantity must be visible? Which law would fail if the model were wrong?
2. **Start from a close example.** Copy a file in `blocks/json`. The file name and the `id` are the same. VS Code completes the fields for you. The `title` names the mechanism in plain words, such as "How a capacitor charges", and is never a question: people come because a mechanism confuses them. The `about` first says how the thing works, then what is on the screen.
3. **Write the model first:** `params`, `states`, `vars` and `checks`. Run `pnpm stem check blocks/json/my-block.json` until it passes. `pnpm stem format` explains every field.
4. **Test your checks.** Break an equation on purpose, for example with a wrong sign. If `check` still passes, the check proves nothing. Find a better one.
5. **Build the scene,** and look at it: `pnpm stem render blocks/json/my-block.json --t 1.2 -o out.png`. Try every view.
6. **Tell the story** in four to six beats. Let the reader predict something first. Look at all of them: `pnpm stem render blocks/json/my-block.json --beats -o story.png`.
7. **Put it on the site.** Give it a place in `FIRST` in `packages/studio/src/catalog.ts`, and a change worth trying in `TRY` in `apps/site/src/try.ts`. Without a list in `blocks/id` its page stays English in Indonesian too: see [docs/TRANSLATING.md](docs/TRANSLATING.md).
8. **Give it its school levels** in `blocks/levels`: at least the one that it is written for. See [docs/LEVELS.md](docs/LEVELS.md).
9. **Add a row** to the table in [README.md](README.md#the-blocks), and a file in [`changes`](#changelog).
10. Run `pnpm check`, `pnpm check:levels my-block` and `pnpm check:docs`.

Numbers in a text come from the model, as `{name}`. Do not type them. Use your own words and your own picture, not those of a book or a website. Name the source of values that matter in the pull request.

## Add a node type

First check whether existing nodes in a `group` can do it. A new type stays in the format for years.

1. Find the vocabulary it belongs to, such as `circuit.ts` or `structure.ts` in `packages/core/src`, and describe it in `types` there. The validation, the schema, the help of the command line and the Studio come from that. For a new field of study, see [how to add a vocabulary](AGENTS.md#how-to-add-a-vocabulary).
2. Turn it into shapes in `draw` of the same vocabulary. New solid forms go to `geo.ts`. Only basic shapes and marks are in `spec.ts` and `scene.ts`.
3. Use the shapes that exist: meshes, lines, areas and labels. Then all three painters can already draw it. A new kind of shape needs work in `webgl.ts`, `svg.ts` and `raster.ts`.
4. Give it a 2D look: the standard symbol if there is one. See [every element has a 2D look](AGENTS.md#every-element-has-a-2d-look). Add a demo in `apps/site/src/elements/demos.ts`, because a test draws each type from there.
5. Test it in `packages/core/test`: that it has a size and finite numbers, and that it is drawn in 2D and 3D. `circuit.test.ts` is a good example.
6. Write the schema again: `node packages/core/src/cli.ts schema > packages/core/schema.json`.
7. Use it in a block, and mention it in the skill if an author would not find it alone.

A document is data. No node may carry code, HTML or a URL that is loaded. Give every new loop a limit, because a document can come from anyone.

## Code

- Write only TypeScript that can be erased: no `enum`, no parameter properties. Import with the `.ts` ending.
- The core has one dependency. A second one needs a very good reason.
- Reuse buffers in the renderer and the solver. If you change such a loop, measure before and after, and write both numbers in the pull request.
- There is no formatter. Follow the style of the file, and do not reformat lines that you do not change.

## Tests

`pnpm test` runs everything with the test runner of Node. To run one file: `node --test packages/core/test/expr.test.ts`.

A bug fix starts with a test that fails. Physics is tested against a known answer, not against the output of yesterday.

## Pictures

If a reader can see your change, add a picture before and after to the pull request. For a changed block, the workflow "Changed blocks" draws every beat and links the pictures in its summary.

Pictures for the documentation go to `docs`, as PNG and at most 1300 pixels wide. `pnpm stem render` makes them.

## Changelog

`changes` holds one small file for each change that a user can notice on the site, in the Studio, in the apps, in a block or in the document format. The name begins with the date, such as `changes/2026-12-28-new-address.md`:

```md
---
date: 2026-12-28
kind: better
where: site, blocks
---

One or two sentences for the person who uses it: what is different now, and what they have to do.
```

- `kind` is `new`, `better`, `fixed` or `breaking`. Breaking means that somebody has to do something.
- `where` is one or more of `site`, `studio`, `blocks`, `format`, `desktop`, `android` and `agents`. `blocks` is also how a block looks and works, and `format` is also the checker and the command line.
- `pull` is the number of the pull request, if you know it.

`pnpm changelog` checks the files and writes [CHANGELOG.md](CHANGELOG.md) from them. Commit both. If CHANGELOG.md has a merge conflict, run it again.

Tests, workflows, guides and code that nobody notices need no file. If you are not sure, leave it out and say so.

### Changesets

The npm packages have versions, so a change in one of them also needs a changeset once 0.1.0 is on npm: `pnpm changeset`. Choose the packages and the size of the change. While the version is 0.x, take `minor` for new features and for changes that break something, and `patch` for the rest. All packages move to the same version together.

> [!NOTE]
> 0.1.0 is not on npm yet. Until then, add no changeset.

## Commits and pull requests

- Keep a pull request to one subject.
- Begin a commit message with a verb and say what changes: `Add the capacitor`, `Fix units of a sum`. The body says why. No prefixes are needed.
- Fill in the template. Link the issue.
- You may use an AI assistant. You must understand every line, and check the physics yourself.
- Your work is published under the [MIT licence](LICENSE).

## Review

1. The checks run. On your first pull request, a maintainer must start them.
2. A maintainer reads it. For a block the order is: physics, idea, scene, words. For code: behaviour, limits, speed, style.
3. You get comments. "Must" stops the merge. "Could" is up to you.
4. Push new commits, and do not rewrite those that were reviewed. The merge makes one commit out of all.

One person maintains this project, so an answer can take a week or more. After two weeks without one, please write a comment as a reminder.

If you wait longer than 30 days with an answer to a question, a bot reminds you. It closes the pull request 14 days later. You can always open it again.
