import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aggregateContributors, reviewIssueUrl, validateCredits, type CreditsMap } from "../src/credits.ts";

const VALID_BLOCKS = ["rc-circuit", "heat-exchanger", "coupled-carts"];

describe("validateCredits", () => {
  it("accepts an empty registry", () => {
    assert.deepEqual(validateCredits({}, VALID_BLOCKS), []);
  });

  it("accepts valid entries with all optional fields", () => {
    const credits: CreditsMap = {
      "rc-circuit": {
        authors: [{ name: "Budi Santoso", affiliation: "ITB", github: "budisantoso" }],
        reviewers: [{ name: "Siti Rahma", affiliation: "SMA Negeri 1 Bandung", github: "siti-rahma", reviewedAt: "2026-12-31", levels: ["sma", "s1"] }],
        levels: [{ name: "A", github: "a", levels: ["sd", "smp"] }],
        translators: [{ name: "Dewi Lestari", reviewedAt: "2024-02-29" }],
      },
    };
    assert.deepEqual(validateCredits(credits, VALID_BLOCKS), []);
  });

  it("rejects non-object root", () => {
    assert.ok(validateCredits([], VALID_BLOCKS).length > 0);
    assert.ok(validateCredits(null, VALID_BLOCKS).length > 0);
  });

  it("rejects unknown block IDs", () => {
    const errors = validateCredits({ "no-such-block": { reviewers: [{ name: "Ada" }] } }, VALID_BLOCKS);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /unknown block "no-such-block"/);
  });

  it("rejects invalid roles", () => {
    const errors = validateCredits({ "rc-circuit": { editors: [{ name: "Ada" }] } }, VALID_BLOCKS);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /invalid role "editors"/);
  });

  it("rejects missing, empty, or overly long names and affiliations", () => {
    const errors = validateCredits({
      "rc-circuit": {
        reviewers: [
          { name: "" },
          { name: "   " },
          { name: "a".repeat(121) },
          { name: "Valid Name", affiliation: "b".repeat(161) },
          { name: "Valid Name", affiliation: "   " },
        ],
      },
    }, VALID_BLOCKS);
    assert.equal(errors.length, 5);
  });

  it("rejects invalid GitHub usernames including URLs, @ prefix, and injection", () => {
    const badHandles = [
      "@octocat",
      "https://github.com/octocat",
      "-leading",
      "trailing-",
      "has space",
      "bad_underscore",
      "a".repeat(40),
      "",
    ];
    const errors = validateCredits({
      "rc-circuit": {
        reviewers: badHandles.map((github) => ({ name: "Tester", github })),
      },
    }, VALID_BLOCKS);
    assert.equal(errors.length, badHandles.length);
  });

  it("rejects invalid calendar dates like 2026-02-30", () => {
    const badDates = ["2026-02-30", "2026-02-29", "2026-13-01", "2026-00-10", "26-12-31", "2026/12/31", "not-a-date"];
    const errors = validateCredits({
      "rc-circuit": {
        reviewers: badDates.map((reviewedAt) => ({ name: "Tester", reviewedAt })),
      },
    }, VALID_BLOCKS);
    assert.equal(errors.length, badDates.length);
  });

  it("rejects invalid school levels", () => {
    const errors = validateCredits({
      "rc-circuit": {
        levels: [
          { name: "Tester", levels: ["s3" as never] },
          { name: "Tester", levels: [] },
        ],
      },
    }, VALID_BLOCKS);
    assert.equal(errors.length, 2);
  });

  it("rejects unknown fields on a person object", () => {
    const errors = validateCredits({
      "rc-circuit": {
        reviewers: [{ name: "Tester", website: "https://example.com" }],
      },
    }, VALID_BLOCKS);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /unknown field "website"/);
  });

  it("handles non-string values with null toString safely across github, reviewedAt, and levels", () => {
    const hostile = { toString: null };
    const errors = validateCredits({
      "rc-circuit": {
        reviewers: [
          { name: "Tester", github: hostile },
          { name: "Tester", reviewedAt: hostile },
          { name: "Tester", levels: [hostile] },
        ],
      },
    }, VALID_BLOCKS);
    assert.equal(errors.length, 3);
    assert.match(errors[0], /\.github: \{"toString":null\}/);
    assert.match(errors[1], /\.reviewedAt: \{"toString":null\}/);
    assert.match(errors[2], /\.levels: invalid level \{"toString":null\}/);
  });
});

describe("aggregateContributors", () => {
  it("returns an empty list for empty credits", () => {
    assert.deepEqual(aggregateContributors({}), []);
  });

  it("merges contributions by lowercase github handle across blocks and roles", () => {
    const credits: CreditsMap = {
      "rc-circuit": {
        reviewers: [{ name: "Siti Rahma", affiliation: "SMA 1", github: "SitiRahma" }],
        translators: [{ name: "Siti Rahma", github: "sitirahma" }],
      },
      "heat-exchanger": {
        levels: [{ name: "Siti Rahma", github: "sitirahma", levels: ["sma"] }],
      },
    };
    const list = aggregateContributors(credits);
    assert.equal(list.length, 1);
    assert.deepEqual(list[0], {
      name: "Siti Rahma",
      affiliation: "SMA 1",
      github: "SitiRahma",
      roles: ["reviewers", "levels", "translators"],
      blocks: ["heat-exchanger", "rc-circuit"],
    });
  });

  it("merges by name and affiliation when github is absent, and separates different affiliations", () => {
    const credits: CreditsMap = {
      "rc-circuit": {
        reviewers: [{ name: "Budi", affiliation: "SMP 2" }],
      },
      "coupled-carts": {
        reviewers: [{ name: "budi", affiliation: "smp 2" }],
        authors: [{ name: "Budi", affiliation: "SMA 5" }],
      },
    };
    const list = aggregateContributors(credits);
    assert.equal(list.length, 2);
    assert.equal(list[0].affiliation, "SMP 2");
    assert.deepEqual(list[0].blocks, ["coupled-carts", "rc-circuit"]);
    assert.equal(list[1].affiliation, "SMA 5");
    assert.deepEqual(list[1].blocks, ["coupled-carts"]);
  });

  it("joins a handle-less entry to a handled person with the same name and affiliation when unique", () => {
    const credits: CreditsMap = {
      "rc-circuit": {
        reviewers: [{ name: "Siti Rahma", affiliation: "SMA 1" }],
      },
      "heat-exchanger": {
        translators: [{ name: "siti rahma", affiliation: "sma 1", github: "sitirahma" }],
      },
    };
    const list = aggregateContributors(credits);
    assert.equal(list.length, 1);
    assert.deepEqual(list[0], {
      name: "siti rahma",
      affiliation: "sma 1",
      github: "sitirahma",
      roles: ["reviewers", "translators"],
      blocks: ["heat-exchanger", "rc-circuit"],
    });
  });

  it("never merges two different handles and leaves a handle-less entry unmerged when ambiguous", () => {
    const credits: CreditsMap = {
      "rc-circuit": {
        reviewers: [
          { name: "Budi", affiliation: "ITB", github: "budi-1" },
          { name: "Budi", affiliation: "ITB", github: "budi-2" },
        ],
      },
      "heat-exchanger": {
        translators: [{ name: "Budi", affiliation: "ITB" }],
      },
    };
    const list = aggregateContributors(credits);
    assert.equal(list.length, 3);
    assert.deepEqual(
      list.map((c) => c.github ?? null).sort(),
      ["budi-1", "budi-2", null],
    );
  });

  it("does not collide keys containing pipe characters between name and affiliation", () => {
    const credits: CreditsMap = {
      "rc-circuit": {
        reviewers: [
          { name: "A|B", affiliation: "C" },
          { name: "A", affiliation: "B|C" },
        ],
      },
    };
    const list = aggregateContributors(credits);
    assert.equal(list.length, 2);
  });
});

describe("reviewIssueUrl", () => {
  it("builds a prefilled issue URL with block and optional level", () => {
    assert.equal(
      reviewIssueUrl("https://github.com/sulurdotdev/stemblocks", "rc-circuit"),
      "https://github.com/sulurdotdev/stemblocks/issues/new?template=6-review.yml&block=rc-circuit",
    );
    assert.equal(
      reviewIssueUrl("https://github.com/sulurdotdev/stemblocks/", "heat-exchanger", "sma"),
      "https://github.com/sulurdotdev/stemblocks/issues/new?template=6-review.yml&block=heat-exchanger&level=sma",
    );
  });

  it("properly URL-encodes special characters", () => {
    const url = reviewIssueUrl("https://github.com/sulurdotdev/stemblocks", "a&b=c", "s1");
    assert.equal(
      url,
      "https://github.com/sulurdotdev/stemblocks/issues/new?template=6-review.yml&block=a%26b%3Dc&level=s1",
    );
  });
});
