import { createRoot } from "react-dom/client";
import { StemBlock } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/slider-crank.json";

createRoot(document.getElementById("root")!).render(<StemBlock doc={doc} />);
