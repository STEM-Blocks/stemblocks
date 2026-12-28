/** The links of the router, in the language of the page. An address is written without its language everywhere. */
import { Link as Plain, NavLink as PlainNav, useNavigate as usePlain, useViewTransitionState, type NavigateOptions, type To } from "react-router";
import type { ComponentProps } from "react";
import { inLang, type Lang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";

const own = (to: To, lang: Lang): To => {
  if (typeof to !== "string") return to.pathname?.[0] === "/" ? { ...to, pathname: inLang(to.pathname, lang) } : to;
  if (to[0] !== "/") return to;
  const [, path, rest] = /^([^?#]*)(.*)$/.exec(to)!;
  return inLang(path, lang) + rest;
};
export const Link = ({ to, ...props }: ComponentProps<typeof Plain>) => <Plain to={own(to, useLang())} {...props} />;
export const NavLink = ({ to, ...props }: ComponentProps<typeof PlainNav>) => <PlainNav to={own(to, useLang())} {...props} />;
export const useGoing = (to: To): boolean => useViewTransitionState(own(to, useLang()));
export function useNavigate() {
  const go = usePlain();
  const lang = useLang();
  return (to: To, options?: NavigateOptions) => go(own(to, lang), options);
}
