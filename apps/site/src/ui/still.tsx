import type { CSSProperties } from "react";
import { useHydrated } from "@sulur/stemblocks-studio/ui/hooks";
import { url } from "../site.ts";
import { DARK, useChoice } from "@sulur/stemblocks-studio/ui/theme";
import type { Lang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";

/** The names in a picture of a block or an element are words, so each language has its own pictures. See scripts/stills.ts. */
const told = (name: string, lang: Lang) => (lang === "en" || /^(hero$|doc-)/.test(name) ? name : `${lang}-${name}`);
const file = (name: string, theme: string) => url(`/stills/${name}-${theme}.webp`);
/**
 * A picture of a block ("gyroscope") or an element ("el-spring"), in the open theme. It is one image, and not one for each
 * theme with one of them hidden: on a slow network a browser asks for both before it knows the styles.
 */
export function Still({ name, alt = "", aspect, className = "", now }: { name: string; alt?: string; aspect: number; className?: string; /** In the first screen: before the others */ now?: boolean }) {
  const own = told(name, useLang());
  const [w, h] = [960, Math.round(960 / aspect)];
  return (
    <span className={`still ${className}`} style={{ aspectRatio: aspect }}>
      <picture>
        <source suppressHydrationWarning media={DARK[useChoice()]} srcSet={file(own, "dark")} />
        <img src={file(own, "light")} width={w} height={h} alt={alt} loading="lazy" fetchPriority={now ? "high" : undefined} decoding="async" />
      </picture>
    </span>
  );
}
/** The same picture behind a live scene, until that has drawn itself. */
export const behind = (picture: string, lang: Lang): CSSProperties => {
  const name = told(picture, lang);
  return { "--still-light": `url(${file(name, "light")})`, "--still-dark": `url(${file(name, "dark")})` } as CSSProperties;
};
export { useHydrated };
