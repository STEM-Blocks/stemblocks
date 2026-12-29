import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { sayAt } from "../site.ts";
import { Link } from "../ui/link.tsx";
import type { MetaArgs } from "react-router";

export const meta = (at: MetaArgs) => [{ title: `${sayAt(at)("No page here")} | StemBlocks` }, { name: "robots", content: "noindex" }];
export default function Lost() {
  const say = useSay();
  return (
    <main id="main" className="page" tabIndex={-1}>
      <div className="page-head">
        <h1>{say("There is no page at this address")}</h1>
        <p>{say("It may have moved. These are the places most people look for.")}</p>
      </div>
      <ul className="ways">
        <li><Link to="/docs">{say("Docs")}</Link></li>
        <li><Link to="/blocks">{say("All models")}</Link></li>
        <li><Link to="/elements">{say("All elements")}</Link></li>
        <li><Link to="/">{say("Home")}</Link></li>
      </ul>
    </main>
  );
}
