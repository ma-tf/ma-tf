const isExported = (node) =>
  node.parent?.type === "ExportNamedDeclaration" ||
  node.parent?.type === "ExportDefaultDeclaration";

const noSingleUseHelper = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow non-exported functions that are called from exactly one place.",
    },
    messages: {
      singleUse:
        "'{{name}}' is called once and has {{count}} statement(s); inline it at its call site.",
    },
    schema: [
      {
        type: "object",
        properties: { maxStatements: { type: "integer", minimum: 1 } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const maxStatements = context.options[0]?.maxStatements ?? Infinity;

    const check = (declaration, fn) => {
      const count = fn.body.type === "BlockStatement" ? fn.body.body.length : 1;
      if (count > maxStatements) return;
      for (const variable of context.sourceCode.getDeclaredVariables(declaration)) {
        if (/^(?:use)?[A-Z]/.test(variable.name)) continue;
        const reads = variable.references.filter((ref) => ref.isRead());
        const recursive = reads.some((ref) => {
          for (let current = ref.identifier; current; current = current.parent) {
            if (current === fn) return true;
          }
          return false;
        });
        if (recursive || reads.length !== 1) continue;
        const { identifier } = reads[0];
        const { parent } = identifier;
        if (parent.type !== "CallExpression" || parent.callee !== identifier) continue;
        context.report({
          node: declaration,
          messageId: "singleUse",
          data: { name: variable.name, count },
        });
      }
    };

    return {
      FunctionDeclaration(node) {
        if (!node.id || isExported(node)) return;
        check(node, node);
      },
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier") return;
        const init = node.init;
        if (init?.type !== "ArrowFunctionExpression" && init?.type !== "FunctionExpression") return;
        if (isExported(node.parent)) return;
        check(node, init);
      },
    };
  },
};

export default {
  meta: { name: "functions" },
  rules: {
    "no-single-use-helper": noSingleUseHelper,
  },
};
