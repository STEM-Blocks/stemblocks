import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sources } from "../../data/src/index.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");

/** A section of SOURCES.md, from its heading to the next one. */
function section(name: string): string {
  const found = read("data/SOURCES.md").split(/^(?=## )/m).find((part) => part.startsWith(`## ${name}\n`));
  assert.ok(found, `SOURCES.md has no section ${name}`);
  return found.trim();
}

// Both packages are built with the values of packages/data inside, so both must carry the notices.
for (const name of ["core", "mcp"]) {
  test(`${name} ships the notices of the data it holds`, () => {
    const notices = read(`${name}/THIRD-PARTY.md`);
    for (const source of ["OpenStax", "CoolProp", "Buildings"]) {
      assert.ok(notices.includes(section(source)), `${name}/THIRD-PARTY.md lacks the ${source} section of data/SOURCES.md`);
    }
    for (const { title, url, licence } of Object.values(sources)) {
      if (licence.startsWith("CC BY")) assert.ok(notices.includes(url), `${name}/THIRD-PARTY.md lacks the link to "${title}"`);
    }
    const { files } = JSON.parse(read(`${name}/package.json`)) as { files: string[] };
    assert.ok(files.includes("THIRD-PARTY.md"), `"files" of ${name} lacks THIRD-PARTY.md`);
  });
}
