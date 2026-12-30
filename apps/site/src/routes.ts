import { index, layout, route, type RouteConfig, type RouteConfigEntry } from "@react-router/dev/routes";

/** The pages once for each language. What only some of them need comes with a layout of their own. */
const pages = (lang: string, own: { docs: (r: RouteConfigEntry[]) => RouteConfigEntry[]; elements: (r: RouteConfigEntry[]) => RouteConfigEntry[] }) => {
  const id = (name: string) => ({ id: `${lang}-${name}` });
  return [
    // One page that stays while the answer changes
    layout("routes/front.tsx", id("front"), [
      index("routes/ask.tsx", id("ask")),
      route("students", "routes/students.tsx", id("students")),
      route("teachers", "routes/teachers.tsx", id("teachers")),
      route("developers", "routes/developers.tsx", id("developers")),
    ]),
    ...own.docs([route("docs/*", "routes/docs.tsx", id("docs"))]),
    route("blocks", "routes/blocks.tsx", id("blocks")),
    route("blocks/:id", "routes/block.tsx", id("block")),
    route("embed", "routes/embed.tsx", id("embed")),
    route("subjects/:slug", "routes/subject.tsx", id("subject")),
    ...own.elements([
      route("elements", "routes/elements.tsx", id("elements")),
      route("elements/:type", "routes/element.tsx", id("element")),
    ]),
    route("studio", "routes/studio.tsx", id("studio")),
    route("download", "routes/download.tsx", id("download")),
    route("changelog", "routes/changelog.tsx", id("changelog")),
    route("skills", "routes/skills.tsx", id("skills")),
    route("contributors", "routes/contributors.tsx", id("contributors")),
    route("*", "routes/lost.tsx", id("lost-anywhere")),
  ];
};
const same = (r: RouteConfigEntry[]) => r;

export default [
  layout("i18n/en.tsx", [route("404", "routes/lost.tsx", { id: "lost" }), ...pages("en", { docs: same, elements: same })]),
  route("id", "i18n/id.tsx", pages("id", {
    docs: (r) => [layout("i18n/id-docs.tsx", r)],
    elements: (r) => [layout("i18n/id-elements.tsx", r)],
  })),
] satisfies RouteConfig;
