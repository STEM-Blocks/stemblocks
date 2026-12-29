import assert from "node:assert/strict";
import { test } from "node:test";
import { parse, write } from "../../../scripts/changelog.ts";

const file = (date: string, kind: string, text: string, more = "") => `---\ndate: ${date}\nkind: ${kind}\nwhere: site, studio\n${more}---\n\n${text}\n`;
const of = (date: string, name: string, kind: string, more = "") => {
  const { change, bad } = parse(`${date}-${name}.md`, file(date, kind, `About\n${name}.`, more));
  assert.deepEqual(bad, []);
  return change;
};

test("the newest month comes first, then breaking changes, then the newest day", () => {
  const text = write([of("2026-12-30", "a", "new"), of("2027-01-02", "b", "fixed", "pull: 7, 9\n"), of("2027-01-01", "c", "breaking"), of("2027-01-03", "d", "fixed"), of("2027-01-02", "a", "fixed")]);
  assert.deepEqual(text.match(/^(?:##+ .*|- .*)$/gm), [
    "## January 2027", "### Breaking", "- **Site, Studio:** About c. (1 Jan)",
    "### Repaired", "- **Site, Studio:** About d. (3 Jan)", "- **Site, Studio:** About a. (2 Jan)", "- **Site, Studio:** About b. (2 Jan, [#7](https://github.com/sulurdotdev/stemblocks/pull/7), [#9](https://github.com/sulurdotdev/stemblocks/pull/9))",
    "## December 2026", "### New", "- **Site, Studio:** About a. (30 Dec)",
  ]);
});
test("the order of the files does not matter", () => {
  const all = [of("2026-12-30", "a", "new"), of("2026-12-30", "b", "new"), of("2027-01-02", "c", "new")];
  assert.equal(write(all), write(all.toReversed()));
});
test("a malformed file is named with what is wrong", () => {
  const wrong = (name: string, src: string, what: RegExp) => assert.match(parse(name, src).bad.join("\n"), what);
  wrong("2027-01-01-a.md", "No fields.", /has to start with/);
  wrong("2027-02-30-a.md", file("2027-02-30", "new", "A."), /"date" has to be a day/);
  wrong("2027-01-02-a.md", file("2027-01-01", "new", "A."), /name has to start with the date/);
  wrong("2027-01-01-a.md", file("2027-01-01", "nice", "A."), /"kind" has to be one of breaking, new/);
  wrong("2027-01-01-a.md", file("2027-01-01", "new", "A.").replace("studio", "moon"), /"where" has to be/);
  wrong("2027-01-01-a.md", file("2027-01-01", "new", "A.", "pull: soon\n"), /"pull" has to be/);
  wrong("2027-01-01-a.md", file("2027-01-01", "new", "A.", "author: me\n"), /unknown field "author"/);
  wrong("2027-01-01-a.md", file("2027-01-01", "new", ""), /has no text/);
  wrong("2027-01-01-a.md", file("2027-01-01", "new", "a ".repeat(400)), /600 are the most/);
  wrong("2027-01-01-a.md", file("2027-01-01", "new", "- One\n- Two"), /without lists/);
  wrong("2027-01-01-a.md", file("2027-01-01", "new", "See [this](docs/x.md)."), /whole address/);
});
