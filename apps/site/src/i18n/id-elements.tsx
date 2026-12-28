/** The words of the elements and their fields. They are many, so only the pages with them load them. */
import { Outlet } from "react-router";
import words from "./id-elements.json";
import { bring } from "./pack.ts";

bring("id", { words });
export default Outlet;
