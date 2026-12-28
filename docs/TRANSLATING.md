# Translating into Indonesian

The English is the source. A translation is a list from each English sentence to its Indonesian one, so a sentence that changes in English shows up as missing and readers see English until it is translated again.

| What | Where |
| --- | --- |
| A block | `blocks/id/<block>.id.json` |
| The site | `apps/site/src/i18n/id.json`, and `id-elements.json` for the elements |
| Pages of the docs | `apps/site/content/id/docs`, with the same file names as in English |
| Words of the block interface | `packages/react/src/indonesian.ts` |
| The Studio | `packages/studio/src/i18n/id.json` |

`node scripts/translations.ts` finds what is missing, out of date or broken. `node scripts/translations.ts todo <block>` prints the sentences of a block that wait, ready to fill in. `node scripts/translations.ts blocks <block>` checks one block.

## What must not change

- Values `{V:2}`, `{V/R:2|mA}`, the target of a link `[teks](capacitor)`, and maths between dollar signs. Copy them exactly. Their place in the sentence may change, and the words in the square brackets are translated.
- Words inside `\text{...}` are translated.
- Tags such as `<a>...</a>` stay, with their words translated.
- Names of fields, elements, files and commands.

## How it should read

- Write for an Indonesian student of 16 to 22 with a weak basis. Say what the English says in the way a good Indonesian teacher would. Do not follow the word order of the English.
- Speak to the reader as "kamu" (and "-mu"). Never "Anda". Headings and names go without "-mu": "Your projects" is "Proyek".
- Short, active sentences. No filler such as "Mari kita". No em dashes. A question that is answered by a choice must not give the answer away.
- Labels are short: a name, with a capital only at its start. They stand in a small scene, so keep them about as long as the English.
- Decimals in words have a comma: 0,5. Do not touch numbers in braces or maths.
- Use the terms of Indonesian textbooks (KBBI and what universities use). Keep a foreign word only when it is the usual one.

| English | Indonesian |
| --- | --- |
| block (of StemBlocks) | blok |
| block (a body), cart, ball, rod, beam | balok, kereta, bola, batang, balok (struktur) |
| force, torque, moment, stress, strain | gaya, torsi, momen, tegangan, regangan |
| voltage, current, resistance, charge | tegangan, arus, hambatan, muatan |
| speed, velocity, acceleration | kelajuan, kecepatan, percepatan |
| mass, weight, momentum, energy, work | massa, berat, momentum, energi, usaha |
| stiffness, damping, spring | kekakuan, redaman, pegas |
| heat, temperature, pressure, flow | kalor, suhu, tekanan, aliran |
| frequency, amplitude, phase, period | frekuensi, amplitudo, fase, periode |
| field, wave, slope, area, sample | medan, gelombang, kemiringan, luas, sampel |
| mean, standard deviation, variance | rata-rata, simpangan baku, varians |
| plot, chart; drag (with a hand) | grafik; seret |
| drag (of air) | hambatan udara |
