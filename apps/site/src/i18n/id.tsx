/** Indonesian. Only its pages load this. */
import { indonesian, StemLocale } from "@sulur/stemblocks-react/locale";
import blocks from "virtual:titles.id";
import { Frame } from "./frame.tsx";
import words from "./id.json";
import { bring } from "./pack.ts";

bring("id", { words, blocks });
export default function Indonesian() {
  return <StemLocale locale="id" strings={indonesian}><Frame /></StemLocale>;
}
