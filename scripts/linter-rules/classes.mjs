import fs from "node:fs";
import path from "node:path";

const { classAttributes, segmentEnd, templateStart } = await import(
  new URL("./tailwind.mjs", import.meta.url).href
);

const SNIPPET_LIMIT = 60;

function contextFilename(context) {
  return context.filename ?? context.physicalFilename ?? "";
}

function snippet(text) {
  const line = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return line.length > SNIPPET_LIMIT ? `${line.slice(0, SNIPPET_LIMIT - 1)}…` : line;
}

const childFields = {
  CallExpression: ["arguments"],
  ConditionalExpression: ["consequent", "alternate"],
  LogicalExpression: ["left", "right"],
  BinaryExpression: ["left", "right"],
  ArrayExpression: ["elements"],
  ParenthesizedExpression: ["expression"],
  TSAsExpression: ["expression"],
  TSSatisfiesExpression: ["expression"],
  TSNonNullExpression: ["expression"],
  TSTypeAssertion: ["expression"],
  TSInstantiationExpression: ["expression"],
  ChainExpression: ["expression"],
  AwaitExpression: ["argument"],
  SequenceExpression: ["expressions"],
  TaggedTemplateExpression: ["quasi"],
  SpreadElement: ["argument"],
};

function dynamicComposition(node) {
  if (!node) return false;
  if (node.type === "TemplateLiteral") return (node.expressions?.length ?? 0) > 0;
  if (node.type === "BinaryExpression" && node.operator === "+") return true;
  const children =
    node.type === "ObjectExpression"
      ? (node.properties ?? []).map((property) => property.value)
      : (childFields[node.type] ?? []).flatMap((field) =>
          Array.isArray(node[field]) ? node[field] : [node[field]],
        );
  return children.some((child) => dynamicComposition(child));
}

function dynamicClassExpression(source) {
  for (let i = 0; i < source.length; i = segmentEnd(source, i)) {
    if (source[i] === "+") return true;
    if (source[i] !== "`") continue;
    for (let j = i + 1; j < source.length && source[j] !== "`"; j++) {
      if (source[j] === "\\") j++;
      else if (source[j] === "$" && source[j + 1] === "{") return true;
    }
  }
  return false;
}

const noClassInterpolation = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow interpolated class names in JSX className attributes and Astro class markup.",
    },
    messages: {
      className:
        "This className is built with interpolation. Compose complete class strings with cn() instead.",
      astroClass:
        "This class attribute is built with interpolation. Use class:list so each class is a complete string.",
      astroList:
        "This class:list entry is built with interpolation. Use a complete class string instead of a template literal or concatenation.",
    },
  },
  createOnce(context) {
    return {
      Program(node) {
        const filename = contextFilename(context);
        if (!filename.endsWith(".astro")) return;
        let source;
        try {
          source = fs.readFileSync(path.resolve(filename), "utf-8");
        } catch {
          return;
        }
        const attributes = classAttributes(source.slice(templateStart(source)));
        for (const attribute of attributes) {
          if (attribute.kind !== "expression") continue;
          if (!dynamicClassExpression(attribute.value)) continue;
          context.report({
            node,
            messageId: attribute.name === "class:list" ? "astroList" : "astroClass",
            data: { snippet: snippet(attribute.value) },
          });
        }
      },
      JSXAttribute(node) {
        if (!/\.[jt]sx$/.test(contextFilename(context))) return;
        if (node.name?.type !== "JSXIdentifier" || node.name.name !== "className") return;
        if (node.value?.type !== "JSXExpressionContainer") return;
        const expression = node.value.expression;
        if (!dynamicComposition(expression)) return;
        context.report({
          node: expression,
          messageId: "className",
          data: { snippet: snippet(context.sourceCode?.getText(expression)) },
        });
      },
    };
  },
};

export { dynamicClassExpression, dynamicComposition };

export default {
  meta: { name: "classes" },
  rules: {
    "no-class-interpolation": noClassInterpolation,
  },
};
