/** One moment as a picture, for the page a server sends before any script runs. */
import type { Stem } from "./stem.ts";
import { toSvg } from "./svg.ts";

export const still = (stem: Stem): string => {
  const items = stem.items(true);
  const cam = stem.camera();
  return toSvg([...stem.runs(true), ...stem.comparison(items, cam, true), ...items], cam, { env: stem.env, theme: stem.theme, locale: stem.locale });
};
