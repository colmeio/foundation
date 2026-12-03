import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { mdToHtml } from "./src/docs/render.js";

const VIRTUAL = "virtual:content/";
const PREFIX = "\0" + VIRTUAL;
const diagrams = ["cast", "week", "born", "ship"];

export default {
  base: "./",
  plugins: [
    {
      name: "foundation-content",
      resolveId(id) {
        if (id.startsWith(VIRTUAL)) return PREFIX + id.slice(VIRTUAL.length);
        return null;
      },
      async load(id) {
        if (!id.startsWith(PREFIX)) return null;
        const file = id.slice(PREFIX.length);
        if (file !== "agentic-docs.md") return null;
        const root = process.cwd();
        const md = await readFile(resolve(root, "content", "agentic-docs.md"), "utf8");
        const svgs = {};
        for (const name of diagrams) {
          svgs[name + ".svg"] = await readFile(resolve(root, "content", "diagrams", name + ".svg"), "utf8");
        }
        const resolveImage = (url) => {
          const svg = svgs[url.replace(/^diagrams\//, "")];
          if (!svg) throw new Error("unknown diagram " + url);
          return svg;
        };
        const { title, intro, sections, toc } = mdToHtml(md, resolveImage);
        return (
          "export const title = " +
          JSON.stringify(title) +
          ";\nexport const intro = " +
          JSON.stringify(intro) +
          ";\nexport const sections = " +
          JSON.stringify(sections) +
          ";\nexport const toc = " +
          JSON.stringify(toc) +
          ";\n"
        );
      },
    },
  ],
};
