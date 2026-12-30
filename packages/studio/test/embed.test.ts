import assert from "node:assert/strict";
import { test } from "node:test";
import { embedSnippet, embedUrl } from "../src/model/embed.ts";

test("embedUrl builds canonical /embed/ and /id/embed/ URLs for library blocks", () => {
  assert.equal(
    embedUrl("https://stemblocks.org/blocks/capacitor/", { block: "capacitor" }),
    "https://stemblocks.org/embed/?block=capacitor",
  );
  assert.equal(
    embedUrl("https://stemblocks.org/blocks/capacitor/", { block: "capacitor", level: "sma", theme: "dark" }),
    "https://stemblocks.org/embed/?block=capacitor&level=sma&theme=dark",
  );
  assert.equal(
    embedUrl("https://stemblocks.org/blocks/capacitor/", { block: "capacitor", lang: "id", theme: "light" }),
    "https://stemblocks.org/id/embed/?block=capacitor&theme=light",
  );
  assert.equal(
    embedUrl("https://stemblocks.org/id/blocks/capacitor/", { block: "capacitor", lang: "en" }),
    "https://stemblocks.org/embed/?block=capacitor",
  );
});

test("embedUrl preserves base paths and strips existing query or hash", () => {
  assert.equal(
    embedUrl("https://sulurdotdev.github.io/stemblocks/blocks/spring-mass/?level=smp#top", {
      block: "spring-mass",
      level: "sma",
    }),
    "https://sulurdotdev.github.io/stemblocks/embed/?block=spring-mass&level=sma",
  );
  assert.equal(
    embedUrl("https://sulurdotdev.github.io/stemblocks/id/studio/?foo=1#doc=old", {
      packed: "1.abc_DEF-09",
    }),
    "https://sulurdotdev.github.io/stemblocks/id/embed/#doc=1.abc_DEF-09",
  );
  assert.equal(
    embedUrl("https://example.com/physics/app/", { block: "pendulum", lang: "id" }),
    "https://example.com/physics/app/id/embed/?block=pendulum",
  );
  assert.equal(
    embedUrl("https://example.com/physics/embed/?block=old", { block: "new" }),
    "https://example.com/physics/embed/?block=new",
  );
  assert.equal(
    embedUrl("https://example.org/docs/studio/", { packed: "1.abc" }),
    "https://example.org/docs/embed/#doc=1.abc",
  );
  assert.equal(
    embedUrl("https://example.org/docs/id/studio/", { packed: "1.abc" }),
    "https://example.org/docs/id/embed/#doc=1.abc",
  );
  assert.equal(
    embedUrl("https://example.org/blocks/studio/", { packed: "1.abc" }),
    "https://example.org/blocks/embed/#doc=1.abc",
  );
  assert.equal(
    embedUrl("https://example.org/docs/blocks/capacitor/", { block: "capacitor" }),
    "https://example.org/docs/embed/?block=capacitor",
  );
  assert.equal(
    embedUrl("https://example.org/studio/", { base: "/studio/", block: "capacitor" }),
    "https://example.org/studio/embed/?block=capacitor",
  );
  assert.equal(
    embedUrl("https://example.org/docs/", { base: "/docs/", block: "capacitor", lang: "id" }),
    "https://example.org/docs/id/embed/?block=capacitor",
  );
  assert.equal(
    embedUrl("https://stemblocks.org/studio/", { packed: "1.desktop123" }),
    "https://stemblocks.org/embed/#doc=1.desktop123",
  );
});

test("embedUrl encodes packed documents in the hash without query clutter", () => {
  assert.equal(
    embedUrl("https://stemblocks.org/studio#doc=old", { packed: "1.xyz123", theme: "dark" }),
    "https://stemblocks.org/embed/?theme=dark#doc=1.xyz123",
  );
  assert.equal(
    embedUrl("https://stemblocks.org/id/studio", { packed: "1.xyz123", lang: "id" }),
    "https://stemblocks.org/id/embed/#doc=1.xyz123",
  );
});

test("embedSnippet builds a clean responsive iframe and escapes HTML attributes", () => {
  const url = "https://stemblocks.org/embed/?block=capacitor&level=sma&theme=dark";
  assert.equal(
    embedSnippet(url, "How a capacitor charges"),
    `<iframe src="https://stemblocks.org/embed/?block=capacitor&amp;level=sma&amp;theme=dark" title="How a capacitor charges" width="100%" height="560" style="border:0;border-radius:6px" loading="lazy" allowfullscreen></iframe>`,
  );

  assert.equal(
    embedSnippet("https://stemblocks.org/embed/?block=a&b=<x>", `Heat "1" & '2' <script>`, 640),
    `<iframe src="https://stemblocks.org/embed/?block=a&amp;b=&lt;x&gt;" title="Heat &quot;1&quot; &amp; &#39;2&#39; &lt;script&gt;" width="100%" height="640" style="border:0;border-radius:6px" loading="lazy" allowfullscreen></iframe>`,
  );

  assert.match(embedSnippet(url, "Fallback height", -10), /height="560"/);
  assert.match(embedSnippet(url, "Rounded height", 480.4), /height="480"/);
});
