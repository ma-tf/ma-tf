import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SELF = fileURLToPath(new URL("./docs.mjs", import.meta.url));
const DEFAULT_LIMIT = 5000;
const ROOT_FILES = ["AGENTS.md", "CODING_STANDARDS.md", "README.md"];
const GENERATED = new Set([path.join(ROOT, "docs", "vite-plus.md")]);

const maxChars = {
  meta: {
    type: "problem",
    docs: {
      description: "Cap the size of the markdown files agents read.",
    },
    messages: {
      maxChars: "{{file}} is {{chars}} characters, {{over}} over the {{limit}} limit.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: { limit: { minimum: 1, type: "number" } },
        type: "object",
      },
    ],
  },
  create(context) {
    const option = (context.options ?? [])[0]?.limit;
    const limit = typeof option === "number" && option > 0 ? option : DEFAULT_LIMIT;

    return {
      Program(node) {
        const filename = path.isAbsolute(context.filename)
          ? context.filename
          : path.resolve(ROOT, context.filename);

        if (filename !== SELF) return;

        const files = fs
          .readdirSync(path.join(ROOT, "docs"), { withFileTypes: true, recursive: true })
          .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
          .map((entry) => path.join(entry.parentPath, entry.name))
          .concat(ROOT_FILES.map((name) => path.join(ROOT, name)));
        const findings = files
          .filter((file) => !GENERATED.has(file))
          .map((file) => ({ file, chars: fs.readFileSync(file, "utf8").length }))
          .filter(({ chars }) => chars > limit)
          .sort((a, b) => b.chars - a.chars)
          .map(({ file, chars }) => ({
            file: path.relative(ROOT, file).split(path.sep).join("/"),
            chars,
            over: chars - limit,
            limit,
          }));

        for (const finding of findings) {
          context.report({ node, messageId: "maxChars", data: finding });
        }
      },
    };
  },
};

export default {
  meta: { name: "docs" },
  rules: {
    "max-chars": maxChars,
  },
};
