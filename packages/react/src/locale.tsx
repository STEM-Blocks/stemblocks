"use client";
/** The language of all blocks in a page. It has an entry of its own, so that a layout can use it without loading the blocks. */
import { createContext, type ReactNode } from "react";
import type { Strings } from "./root.tsx";

export { indonesian } from "./indonesian.ts";
export type StemLocaleProps = { /** Such as "id" */ locale: string; /** The words of the interface in it */ strings?: Partial<Strings> };
export const LocaleContext = createContext<StemLocaleProps | null>(null);

/** <StemLocale locale="id" strings={indonesian}>: every block inside speaks it, unless the block says otherwise. */
export function StemLocale({ locale, strings, children }: StemLocaleProps & { children: ReactNode }) {
  return <LocaleContext value={{ locale, strings }}>{children}</LocaleContext>;
}
