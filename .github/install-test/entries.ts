// Every entry of the packages, so that a fault in a type that no page uses is found too (skipLibCheck is off)
import * as core from "@sulur/stemblocks";
import * as agent from "@sulur/stemblocks/agent";
import * as node from "@sulur/stemblocks/node";
import * as still from "@sulur/stemblocks/still";
import * as svg from "@sulur/stemblocks/svg";
import * as webgl from "@sulur/stemblocks/webgl";
import schema from "@sulur/stemblocks/schema.json" with { type: "json" };
import doc from "@sulur/stemblocks-blocks/gyroscope.json" with { type: "json" };
import * as data from "@sulur/stemblocks-data";
import * as mcp from "@sulur/stemblocks-mcp";

for (const [name, entry] of Object.entries({ core, agent, node, still, svg, webgl, data, mcp })) if (!Object.keys(entry).length) throw new Error(`${name} exports nothing`);
if (!schema || doc.id !== "gyroscope") throw new Error("A JSON file is not what it should be");
console.log("All entries load");
