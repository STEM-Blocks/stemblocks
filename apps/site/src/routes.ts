import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  // One page that stays while the answer changes
  layout("routes/front.tsx", [
    index("routes/ask.tsx"),
    route("students", "routes/students.tsx"),
    route("teachers", "routes/teachers.tsx"),
    route("developers", "routes/developers.tsx"),
  ]),
  route("docs/*", "routes/docs.tsx"),
  route("blocks", "routes/blocks.tsx"),
  route("blocks/:id", "routes/block.tsx"),
  route("elements", "routes/elements.tsx"),
  route("elements/:type", "routes/element.tsx"),
  route("studio", "routes/studio.tsx"),
  route("download", "routes/download.tsx"),
  route("changelog", "routes/changelog.tsx"),
  route("skills", "routes/skills.tsx"),
  route("404", "routes/lost.tsx", { id: "lost" }),
  route("*", "routes/lost.tsx", { id: "lost-anywhere" }),
] satisfies RouteConfig;
