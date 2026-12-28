/** The titles and headings of the docs, and the words of the fields that some of the pages list. */
import docs from "virtual:docs.id";
import { Outlet } from "react-router";
import words from "./id-elements.json";
import { bring } from "./pack.ts";

bring("id", { words, docs });
export default Outlet;
