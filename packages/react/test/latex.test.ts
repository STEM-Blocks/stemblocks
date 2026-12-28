import assert from "node:assert/strict";
import { test } from "node:test";
import { latexEscape } from "../src/latex.ts";

test("every sign that LaTeX reads itself is written as a sign", () => {
  assert.equal(latexEscape("a\\b"), "a\\textbackslash{}b");
  assert.equal(latexEscape("50% of x_1^2 ~ {A&B} #3 $"), "50\\% of x\\_1\\textasciicircum{}2 \\textasciitilde{} \\{A\\&B\\} \\#3 \\$");
});
