import { describe, expect, it } from "vite-plus/test";

import plugin from "@/scripts/linter-rules/functions.mjs";

type Node = { type: string; parent?: Node | undefined; [key: string]: unknown };

type Reference = { identifier: Node; isRead: () => boolean };

type Report = { node: Node; messageId: string; data: { name: string; count: number } };

type Visitor = {
  FunctionDeclaration: (node: Node) => void;
  VariableDeclarator: (node: Node) => void;
};

type RuleContext = {
  options: { maxStatements?: number }[];
  sourceCode: { getDeclaredVariables: (node: Node) => { name: string; references: Reference[] }[] };
  report: (report: Report) => void;
};

const rule = plugin.rules["no-single-use-helper"] as unknown as {
  create: (context: RuleContext) => Visitor;
};

type Use = "call" | "reference" | "recursive" | "write";

type Helper = {
  name?: string;
  form?: "declaration" | "arrow" | "expression-body";
  statements?: number;
  uses?: Use[];
  exported?: boolean;
  maxStatements?: number;
};

function node(type: string, parent: Node | undefined, fields: Record<string, unknown> = {}): Node {
  return { type, parent, ...fields };
}

function lint({
  name = "helper",
  form = "declaration",
  statements = 1,
  uses = ["call"],
  exported = false,
  maxStatements,
}: Helper): Report[] {
  const program = node("Program", undefined);
  const container = exported ? node("ExportNamedDeclaration", program) : program;
  const block = node("BlockStatement", undefined, {
    body: Array.from({ length: statements }, () => node("ExpressionStatement", undefined)),
  });
  const id = node("Identifier", undefined, { name });
  const body = form === "expression-body" ? node("CallExpression", undefined) : block;
  const fn = node("ArrowFunctionExpression", undefined, { body });
  body.parent = fn;
  let declaration = node("VariableDeclarator", node("VariableDeclaration", container), {
    id,
    init: fn,
  });
  fn.parent = declaration;
  if (form === "declaration") {
    Object.assign(fn, { type: "FunctionDeclaration", id, parent: container });
    declaration = fn;
  }
  const references: Reference[] = uses.map((use) => {
    const identifier = node("Identifier", undefined);
    const scope = use === "recursive" ? body : program;
    identifier.parent =
      use === "reference"
        ? node("CallExpression", scope, {
            callee: node("Identifier", scope),
            arguments: [identifier],
          })
        : node("CallExpression", scope, { callee: identifier, arguments: [] });
    return { identifier, isRead: () => use !== "write" };
  });
  const reports: Report[] = [];
  const visitor = rule.create({
    options: maxStatements === undefined ? [] : [{ maxStatements }],
    sourceCode: {
      getDeclaredVariables: (target) => (target === declaration ? [{ name, references }] : []),
    },
    report: (report) => reports.push(report),
  });
  visitor[declaration.type as keyof Visitor](declaration);
  return reports;
}

describe("no-single-use-helper", () => {
  it("flags a function declaration called from one place", () => {
    expect(lint({ statements: 2 })).toMatchObject([
      { messageId: "singleUse", data: { name: "helper", count: 2 } },
    ]);
  });

  it("flags an arrow function called from one place", () => {
    expect(lint({ form: "arrow", statements: 3 })).toMatchObject([
      { data: { name: "helper", count: 3 } },
    ]);
  });

  it("counts an expression body as one statement", () => {
    expect(lint({ form: "expression-body" })).toMatchObject([{ data: { count: 1 } }]);
  });

  it("ignores exported functions", () => {
    expect(lint({ exported: true })).toEqual([]);
    expect(lint({ form: "arrow", exported: true })).toEqual([]);
  });

  it("ignores recursive functions", () => {
    expect(lint({ uses: ["call", "recursive"] })).toEqual([]);
    expect(lint({ uses: ["recursive"] })).toEqual([]);
  });

  it("ignores PascalCase components and hooks", () => {
    expect(lint({ name: "Panel" })).toEqual([]);
    expect(lint({ name: "useHelper", form: "arrow" })).toEqual([]);
  });

  it("flags a name that only starts with use", () => {
    expect(lint({ name: "user" })).toHaveLength(1);
  });

  it("ignores functions passed by reference", () => {
    expect(lint({ uses: ["reference"] })).toEqual([]);
  });

  it("ignores functions called from two places", () => {
    expect(lint({ uses: ["call", "call"] })).toEqual([]);
  });

  it("ignores writes when counting callers", () => {
    expect(lint({ uses: ["call", "write"] })).toHaveLength(1);
  });

  it("ignores functions longer than maxStatements", () => {
    expect(lint({ statements: 3, maxStatements: 2 })).toEqual([]);
    expect(lint({ statements: 2, maxStatements: 2 })).toHaveLength(1);
  });

  it("skips anonymous declarations, patterns and non-function initialisers", () => {
    const visitor = rule.create({
      options: [],
      sourceCode: { getDeclaredVariables: () => [] },
      report: () => {
        throw new Error("unexpected report");
      },
    });
    visitor.FunctionDeclaration(node("FunctionDeclaration", undefined, { id: null }));
    visitor.VariableDeclarator(
      node("VariableDeclarator", undefined, { id: node("ObjectPattern", undefined) }),
    );
    visitor.VariableDeclarator(
      node("VariableDeclarator", undefined, {
        id: node("Identifier", undefined, { name: "value" }),
        init: node("Literal", undefined),
      }),
    );
  });
});
