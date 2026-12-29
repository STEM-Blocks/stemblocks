# School levels

A block has one model and can have several levels: `sd` (ages 6 to 12), `smp` (12 to 15), `sma` (15 to 18), `s1` (bachelor) and `s2` (master). A reader who picks a level gets a block that speaks, asks and moves for that age, and that asks what the exams of that level ask.

`blocks/levels/<block>.json` holds them:

```json
{
  "own": "sma",
  "levels": {
    "smp": { "courses": ["Science, grade 8: pressure in liquids"], "patch": { "title": "...", "about": "...", "params": {}, "story": [] }, "try": { "say": "...", "patch": {} } },
    "sma": { "courses": ["Physics, grade 11: static fluids"] }
  }
}
```

- `own` is the level that `blocks/json/<block>.json` is written for. It has no patch. To improve it, change the document.
- `patch` is a [merge patch](https://www.rfc-editor.org/rfc/rfc7396): `null` deletes, an array replaces. It changes what this reader meets. It always brings its own `title`, `about` and `story`. The title names the mechanism in the words of that level and is never a question. The `about` first says how the thing works, then what is on the screen.
- `courses` says where it is taught, as a short English name: the subject and grade, or the course. No codes that only one university knows, no names of schools.
- `try` is one change worth trying. Leave it out rather than give a dull one.
- All texts are English and get their Indonesian in `blocks/id/<block>.id.json`, like the rest.

## Which levels a block gets

Only those where its main idea is really taught. A level is a promise to a teacher. Two good levels are better than five that say the same with other words. There is a test for it: would a teacher of that level use this block in the lesson, as it is? And one between two levels: could you swap their stories without anybody noticing? Then drop one.

## What changes with the level

| | SD | SMP | SMA | S1 | S2 |
| --- | --- | --- | --- | --- | --- |
| The question | What will happen? | Which one, and why? | How much? | How do you find it, and when does the formula hold? | When does the model fail, and what then? |
| Words | Things you can touch. No technical word without the thing beside it | The first technical words, each explained by what is seen | The words of the school book | The words of the course | The words of the field |
| Numbers | Counting, comparing, whole numbers with units from home: cm, kg, °C, seconds | Simple numbers and one relation, in words first | SI units, formulas with algebra, reading a graph | Derivation, assumptions, signs, numbers as in a written exam | Scales, dimensionless groups, limits, uncertainty |
| Controls | 1 or 2, best as a choice of things: ice, wood, stone | up to 3 | up to 5 | all that the method needs | those that move the regime |
| Charts, equations | none | 1 simple chart, 1 relation | up to 2 charts, the formulas of the book | the full chain, linked to the picture | comparison of models |
| Motion | Slow, one thing at a time, the end is seen clearly | Slow enough to compare two things | Real time where possible, slowed where a moment decides | As the analysis needs | Often a sweep over a parameter |
| In the picture | Big parts, few or no numbers, no symbols | Names and a few numbers | Arrows with values | Symbols as in the course | Only what differs between the regimes |
| Story | 2 to 4 beats, sentences of at most 14 words | up to 5 beats, at most 20 words | up to 6 beats, at most 26 words | as long as the method, in short steps | short, the reader knows the basics |

`node scripts/levels.ts` counts the controls, charts, equations, beats and words.

- **SD is not a simple S1.** Take one thing that a child can see and predict. Let the numbers, symbols and names of forces go. A child of 10 reads slowly, so the picture has to answer the question alone.
- **S1 is not SMA with integrals.** It asks what the exam asks: choose the system, state the assumption, set up the balance, get a number, judge it.
- **S2 changes the model or its limits.** When a deeper form needs new equations, add states or formulas in the patch. When there is no deeper form in this picture, there is no S2.
- Never say something false to make it simple. Leave it out instead.
- Never talk down. No "easy", no "just", no praise for a right answer.

## How to change it without copying

- Hide a control with `"params": { "g": { "hidden": true } }`. Make a slider a choice with `options`. Give another range with `min` and `max`.
- Take away with `null`: `"equations": null`, `"plots": null`, `"nodes": { "pTopArrows": null }`, one entry of a list by its position or `id`. What a check, a legend, a link in a text or another node needs has to stay or go with it.
- Change the pace with `"time": { "rate": 0.05 }`.
- The physics is checked for each level: `node scripts/levels.ts <block>`. To look at one, write it as a document and draw it: `node scripts/levels.ts write <folder> <block>`, then `pnpm stem render <folder>/<block>.<level>.json --beats -o out.png`.

## Exams

Exams of the last years show what is really asked. Take from them the kind of question, the quantities that are given and the step where people fail. Never copy a question, its numbers or its figure, and never name the exam.
