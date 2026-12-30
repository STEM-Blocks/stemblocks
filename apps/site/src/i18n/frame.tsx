/** What stands around every page, in its language. */
import { Said, WordsProvider } from "@sulur/stemblocks-studio/ui/words";
import { Outlet, useLocation } from "react-router";
import { Footer, Header } from "../ui/shell.tsx";
import { packOf, useLang } from "./pack.ts";

export function Frame() {
  const { pathname } = useLocation();
  const embed = /\/embed\/?$/.test(pathname);
  const wide = /\/studio\/?$/.test(pathname);
  if (embed) {
    return (
      <WordsProvider say={packOf(useLang()).say}>
        <Outlet />
      </WordsProvider>
    );
  }
  return (
    <WordsProvider say={packOf(useLang()).say}>
      <a className="skip" href="#main"><Said of="Skip to the content" with={{}} /></a>
      <Header />
      <Outlet />
      {!wide && <Footer />}
    </WordsProvider>
  );
}
