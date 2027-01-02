# Design

How StemBlocks looks, and why. Read this before you change the site, the block UI or the look of a model.

## The idea

A block is a machine on a workbench with its drawing beside it. The model is the only bright thing on the screen. Everything around it is grey, quiet and exact, like the panel of an instrument.

## Rules

1. **The model carries the colour.** The page is neutral grey without a tint, in clear steps: ground, raised, filled box, hairline. The one main action is a copper button, and all other controls use the ground and ink. No tinted cards, no gradients, no glow, no soft shadows.
2. **A copper underline moves the figure.** Words with it take the model to a moment, a setting or a part. No ordinary link has it. The only other copper on the page is the main button.
3. **Colour in a model has a meaning.** Copper marks what matters and what is cut. Hot, cold, force, velocity, acceleration, moment, field and current each have a tone of their own (`tone` in the document). Do not use a tone as decoration.
4. **Size makes the order, not weight.** Headings are regular weight. Bold is for measured values, names in the scene and the short titles above a paragraph.
5. **Names and measuring lines are cased.** A crisp outline in the colour of the page keeps them readable on metal, as on a map.
6. **Motion shows a change.** The model moves because time runs, a setting changed or a part came off. Around a block nothing else moves. The site has more freedom: see [Motion on the site](#motion-on-the-site).
7. **An edge says what belongs together.** On the site each part of a page has a ground of its own from edge to edge, page and band in turns. A thing that opens a page is a card: hairline, picture, name, and the whole card is the link. A filled box holds something to operate, code, or one next step. Inside a block there are no cards: space and a hairline are enough.
8. **One main action in a view.** Only one button is copper. What is needed now and then stands in a menu, on the page behind the card, or in the footer.

## One thing at a time

The reader has weak basics and finds pictures in space hard. So the screen holds what is needed now, and the rest is one click away.

- **At rest** a block shows the scene, the player, what it is about and the controls. Values, plots and equations are behind one line of text below them.
- **Alone on a page** a block uses the height of the window. It counts as alone when it starts in the first screen, is at least 860 px wide and has next to nothing after it. In an article, in a narrow column and on a phone the page decides, and nothing of this holds. The scene gets the box in which its drawing is largest (`fill.ts` in `packages/react/src`): beside the words, or over the whole width for a long low drawing. Many controls go beside the scene when it gets larger so, or the chart below it higher. No chart is folded: they stand directly below the scene, side by side where each has 300 px, then in the free part of the column, and they grow into what is left. The controls stand below the charts, so that a chart has the same place in every step. A chart that finds no room starts below the edge of the window, where the page scrolls, and a line in the column names it and leads there. The scene gives up a little height for a chart that would otherwise be out of sight. The table of values is open only where it takes nothing from the charts. Names in the scene and the letters of charts grow with the drawing, up to a quarter. Only a new size of the window changes the scene, never a fold or a step.
- **In the story** the words are beside the scene, or below a long low one, and beside or below them stands only what the beat names in `show`. The scene, the steps and the top of the words keep their place from step to step. Room for the highest strip of controls in the story is kept from the first step on. On a phone it comes below the words. The steps (Back, Next, Close) are above the words, so they stay in place whatever the length of a text.
- **On a phone** the way into the story stands right below the scene, then what the block is about, then the controls. The scene stays in sight and takes at most half of the window. After a tap the page moves just enough to have the new words clear of it. A question that does not fit below the scene gets the window, because the scene stands still then, and it starts right below the scene, with no half of a button above it. The page follows while the words and the scene still change their height, until the reader touches it. After a drawing the chart comes first, with the real curve running over the line, and the reply below it comes along where there is room for both. The scene stays above them, as low as it has to be and without its key, because it moves with the curve. Only where less than 130 px would be left it goes. A story that plays on by itself takes the page along, until the reader has scrolled its words away. After a choice the option and its reply stand there together. Where they do not fit, the reply comes and says what was chosen. Below the answer Next stands a second time. Names of moments under the time bar stand there whole or not at all.
- **A question comes first** where a beat has an `ask`. The scene stands still, and the title and all that could answer it are out of sight. The options are plain filled boxes, all alike. Next is always open, but it is quiet while a question waits.
- **After the choice** the scene runs. The chosen option gets an outline in ink and the words "Your choice", the reply begins with "Right." or "Not this one.", and the text of the beat follows. No green, no red, no score: a wrong guess is a good start.
- **One scale.** What gets larger looks larger. The scene and the axes of a chart have one scale for the whole story, and in a step that gives the reader a control also for the ends of that control, as long as the opening keeps at least three quarters of the width of its picture, and two thirds of a chart. A step without the control has no empty room for it. What does not fit gets a picture of its own size once the slider rests, and never looks smaller than something smaller did. An author who writes a width or a range has the last word.
- **A pinned setting** is the same drawing, paler, and only where it differs. It has no colour, no names and no box of its own: dashes in a chart, its own value in the second text colour beside each value that differs ("pale 1.91"), and one line of words below the scene. Where the two would hide each other, or cannot be told apart, each gets a whole picture, in one scale and at one time, with its setting as its name. "Save this run" stands quietly beside Reset, and "Compare" in the row of a saved run pins it. The key P pins without the table.
- **A drawing is an answer too.** The chart stands in the question, with its future blank and "Draw here" in it, and stays in the same place afterwards. The reader's line is ink. After Check it turns to quiet ink, and the real curve runs over it in its own colour. The reply gives no "Not this one.", because a line is rarely all wrong.
- **The picture has three seats:** in the page, over the whole window, and in a small box in a corner. It is always the same picture, and only a reader moves it. The place it leaves in the page stays open, says where the picture went and has the way back. The box is the ground with a line in quiet ink, without a shadow. In the whole window words, numbers, charts and names grow with it, up to 1.75 times, so that the back row can read them.
- New things appear below or beside what is there. Nothing that the reader is using moves.

## Finding the way on the site

Somebody who has never used such a tool must see at once what to press. So a page shows a few large things, and the text about each stands one step further.

- **The first page shows before it asks.** It says what the site is, has one machine that already runs with one slider, a search and the way to all models. Who the reader is comes after that. It is the first page for everyone, also for somebody who has been here before.
- **The page of a model says what to do first,** in one line under the title. The setting that it names is the first one, and the name leads to it. The settings stand beside the picture, in the first screen of a laptop. The model runs by itself, and only its play button has a triangle.
- **A name in the menu says what you do there.** The Studio is called "Make and teach".
- **A list has pictures and names, no paragraphs.** What a model is about stands on its page. On a phone cards stand in two columns.
- **The gallery starts with a row for each subject,** four models and the way to all of them. One flat list comes only after a search or with a topic.
- **To look for something there is one box:** the words first, then level and topic in the menus of the device, because everybody knows those. They have their names beside them.
- **A front page has at most four parts below the first screen.** Things to try share one part with tabs, and one is open at a time.
- **The header has what this reader needs.** On a phone it is the name, the search and the menu. Language and theme wait in the menu.

## Numbers

Every number on a page follows the rules of significant figures. `fmt` in `text.ts` writes them, and `figurecheck.ts` checks them.

1. A measured or computed value has exactly three significant figures, unless the author gives `digits`: 7.20, 0.0123, 1.23×10³, and never 1234. The same quantity has the same number of figures in the scene, the values, the legend, the chart, the story, the table and the equation. `digits: 1` or `2` gives fewer, but a value below 1000 is still written to the unit: 118, not 120.
2. A counted or exact whole number is written whole: 25, never 25.0. A counting slider and a formula made only of counted things are known by themselves. For any other formula the author writes `digits: 0`, or `{n:0}` in a text.
3. A setting is written with the decimals of the step of its slider, wherever it stands. Numbers at an axis are round marks and have the decimals of their step: 0, 0.5, 1.0.
4. A value is rounded only when it is written, never in a formula.
5. A value that is zero but for rounding is 0.
6. In a unit that the reader chose a value keeps its number of figures: 7.20 m/s is 25.9 km/h. A temperature has another zero, so there the place of the last figure stays, with one figure more at most: 20.0 °C is 293.2 K and 68.0 °F. What is whole is only whole in its own unit, so 5 m is 16.4 ft. A setting has the decimals that its step needs in the new unit.

While a run plays, a value below a tenth of the largest it has had keeps the last decimal of that tenth, so a swing through zero does not flicker between 0.12 and 1.2×10⁻⁴. It has fewer figures then, and never more. At rest it has all three.

## Values

| | Light | Dark |
| --- | --- | --- |
| Ground | `#f6f6f6` | `#1b1b1c` |
| Ink | `#1c1c1e` | `#f1f1f1` |
| Second text | `#5a5a5e` | `#b0b0b4` |
| Hairline | `#d2d2d4` | `#464649` |
| Band | `#e9e9eb` | `#29292b` |
| Card | `#ffffff` | `#242425` |
| Filled box | `#e8e8e9` | `#2d2d2f` |
| Main button | `#b93f17` | `#ff9361` |
| Copper underline | `#c4491b` | `#ff9361` |

- Type: B612, drawn for the screens of a cockpit. Code is in IBM Plex Mono (latin, weight 400, ligatures off), because B612 Mono draws round and square brackets almost alike. Formulas are in STIX Two or the nearest serif.
- Space: steps of 4 px, and 2 px inside a control. Corners: 6 px, less inside.
- Text on its ground has a contrast of at least 4.5 to 1.

The block takes its colours from the names shadcn/ui uses (`--background`, `--foreground`, `--primary` and so on), so in your project it looks like your project. The values above are those of this site.

## Motion on the site

What moves on the site is the subject itself: a machine, its text, or the place of a picture. Nothing fades in only because it was scrolled to.

- **The question becomes the page.** "What brings you here?" and the three front pages are one page. When an answer is given, the machine moves to its new place without stopping, and the answers become the switch in the header, in one movement of less than a second. Nothing else flies. With reduced motion the new page is there at once.
- **One great moment on each page.** On the front pages it is the way from the question to the answer. Below that, models wait for a hand. In the gallery a picture wakes when it is pointed at. From the gallery to a block the picture travels to its new place.
- **One live scene at a time** where there are many pictures. The others are stills that `apps/site/scripts/stills.ts` draws.
- **What can be taken says so, quietly.** The end of an arrow that a hand can move has a thin ring, with nothing to hover for. The ways it can go appear only while it is held.
- **The reader has priority.** Scrolling, dragging and clicking always win over a motion that runs by itself, and a scene that plays has its pause button beside it.
- **Two speeds.** `--quick` (0.14 s) answers a hand: hover, press, focus. `--step` (0.26 s) moves something to a new place. `--out` is for things that arrive, `--both` for things that go from one place to another. Longer motion belongs to the models only.
- Animate `transform`, `translate`, `scale` and `opacity`. Keep the room for what comes later, so nothing jumps.
- With `prefers-reduced-motion` there are no journeys: the engine is whole from the start, edits appear at once, and pictures stay still until somebody presses play.
- The theme changes behind an edge in the shape of the wave in the logo.

## Code on the site

Colours of code come from metals, not from an editor: steel for names of fields, patina for texts, brass for numbers, a quiet violet for words of the language. All of them are at least 4.5 to 1 on a filled box. They are the `--code-*` names in `packages/studio/src/styles/base.css`. A line that belongs to a part on the screen gets a bar in ink and one step of grey, never copper. Shiki colours code when the site is built. JSON that changes while the page runs uses the same classes (`apps/site/src/ui/json.ts`).

The largest type of the site is the first line of a page, up to 160 px. It is regular weight, like every heading.

## Logo

A block with rounded edges, cut in two by one sine wave, with the upper half lifted off. The wave crosses the whole block, and the gap reads as an S on its side. The cut face is copper, as in every model.

- `docs/logo-light.svg` and `docs/logo-dark.svg` hold the mark and the name, in B612 Bold.
- `apps/site/public/favicon.svg` has a wider gap and a higher wave. Use it at 32 px and below.
- On the page of the site the mark is grey (`apps/site/src/mark.tsx`), because copper has another meaning there.
- Do not turn it, close the gap, or put it in a box.

## Words

- Write for a student who reads English as a second language. Short sentences, common words, one idea in each.
- Name the thing, not "it". Say what a control sets: "Load position", not "Where it sits".
- The title of a block names the mechanism in plain words: "How a capacitor charges". It is never a question or a teaser. People come because a mechanism confuses them, so the name must say what is explained. Questions belong in `ask`.
- The `about` first says how the thing works, then what is on the screen.
- Numbers in a text come from the model (`{name}`), never typed by hand.
- An error says what is wrong and what to do.
- British spelling. No em dashes.
