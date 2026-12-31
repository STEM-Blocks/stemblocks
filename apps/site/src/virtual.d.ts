/// <reference types="vite/client" />
declare module "virtual:vocabularies" {
  /** For the vocabularies that are not there from the start */
  export const of: import("./numbers.ts").Numbers;
  export const load: (which: number[]) => Promise<void>;
}
declare module "virtual:blocks" {
  const list: import("../build/content.ts").BlockMeta[];
  export default list;
}
declare module "virtual:credits" {
  const map: import("./credits.ts").CreditsMap;
  export default map;
}
declare module "virtual:docs" {
  const list: import("../build/content.ts").DocMeta[];
  export default list;
}
declare module "virtual:elements" {
  const list: import("../build/content.ts").ElementMeta[];
  export default list;
}
declare module "virtual:fields" {
  const all: { common: import("../build/content.ts").FieldRow[]; sections: import("../build/content.ts").FieldRow[] };
  export default all;
}
declare module "virtual:search" {
  const list: import("../build/content.ts").Entry[];
  export default list;
}
declare module "virtual:changelog" {
  const list: import("../build/content.ts").Month[];
  export default list;
}
declare module "virtual:skill" {
  const text: string;
  export default text;
}
declare module "virtual:site" {
  const site: { base: string; origin: string };
  export default site;
}
declare module "virtual:counts" {
  const counts: { laws: number; questions: number };
  export default counts;
}
declare module "virtual:docs.id" {
  const list: import("../build/content.ts").DocMeta[];
  export default list;
}
declare module "virtual:search.id" {
  const list: import("../build/content.ts").Entry[];
  export default list;
}
declare module "virtual:titles.id" {
  const titles: import("./i18n/pack.ts").Titles;
  export default titles;
}
declare module "virtual:levels" {
  const titles: import("../build/content.ts").LevelTitles;
  export default titles;
}
declare module "virtual:levels.id" {
  const titles: import("../build/content.ts").LevelTitles;
  export default titles;
}
