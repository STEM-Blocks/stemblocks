// Every entry of the packages, so that a fault in a type that no page uses is found too (skipLibCheck is off)
import * as core from "@sulur/stemblocks";
import * as agent from "@sulur/stemblocks/agent";
import * as internal from "@sulur/stemblocks/internal";
import * as node from "@sulur/stemblocks/node";
import * as still from "@sulur/stemblocks/still";
import * as svg from "@sulur/stemblocks/svg";
import * as vocabs from "@sulur/stemblocks/vocabs";
import * as webgl from "@sulur/stemblocks/webgl";
import schema from "@sulur/stemblocks/schema.json" with { type: "json" };
import * as headless from "@sulur/stemblocks-react/headless";
import * as locale from "@sulur/stemblocks-react/locale";
import doc from "@sulur/stemblocks-blocks/gyroscope.json" with { type: "json" };
import docId from "@sulur/stemblocks-blocks/gyroscope.id.json" with { type: "json" };
import docLevels from "@sulur/stemblocks-blocks/gyroscope.levels.json" with { type: "json" };
import * as data from "@sulur/stemblocks-data";
import * as mcp from "@sulur/stemblocks-mcp";

for (const [name, entry] of Object.entries({ core, agent, internal, node, still, svg, vocabs, webgl, headless, locale, data, mcp })) if (!Object.keys(entry).length) throw new Error(`${name} exports nothing`);
if (!schema || doc.id !== "gyroscope") throw new Error("A JSON file is not what it should be");
if (!Object.keys(docId).length || !Object.keys(docLevels).length) throw new Error("A translation or levels JSON file is empty");
const block = core.compileBlock(doc as unknown as core.StemDoc);
if (!internal.compiled(block)) throw new Error("Gyroscope failed to compile");
if (!vocabs.vocabOf("resistor")) throw new Error("Built-in vocabularies are not loaded");
vocabs.registerVocab({ name: "Install Test", types: { __installTestNode: { doc: "Test", fields: {} } }, draw: () => {} });
if (core.validateDoc({ stem: 1, id: "t", title: "How a test runs", about: "A test.", nodes: { n: { type: "__installTestNode" } } }).some((i) => i.level === "error")) {
  throw new Error("Module state is duplicated between core and vocabs");
}
console.log("All entries load");
