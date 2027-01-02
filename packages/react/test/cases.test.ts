import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CaseButtons } from "../src/cases.ts";

test("cases use named native buttons and announce only the selected observation", () => {
  const choices = ["Left", "Right"].map((label) => ({ id: label, label, watch: "Watch " + label }));
  const render = (active?: string) => renderToStaticMarkup(createElement(CaseButtons, { choices, active, name: "Settings", choose: () => {} }));
  assert.doesNotMatch(render(), /Watch|aria-pressed="true"/);
  const html = render("Right");
  assert.match(html, /role="group" aria-label="Settings"/);
  assert.match(html, /<button type="button" aria-pressed="true">Right/);
  assert.match(html, /role="status"[^>]*>Watch Right/);
  assert.doesNotMatch(html, /Watch Left/);
});
