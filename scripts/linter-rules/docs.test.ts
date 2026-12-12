import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";

import plugin from "@/scripts/linter-rules/docs.mjs";

type Finding = { file: string; chars: number; over: number; limit: number };

type Report = { messageId: string; data: Finding };

type RuleContext = {
  filename: string;
  options?: { limit?: unknown }[] | undefined;
  report: (report: Report) => void;
};

const rule = plugin.rules["max-chars"] as unknown as {
  create: (context: RuleContext) => { Program: (node: unknown) => void };
};

const SELF = fileURLToPath(new URL("./docs.mjs", import.meta.url));

function lint(filename: string, options?: { limit?: unknown }[]): Finding[] {
  const reports: Report[] = [];
  rule.create({ filename, options, report: (report) => reports.push(report) }).Program({
    type: "Program",
  });
  return reports.map((report) => report.data);
}

describe("max-chars", () => {
  it("only runs when linting its own file", () => {
    expect(
      lint(fileURLToPath(new URL("./functions.mjs", import.meta.url)), [{ limit: 1 }]),
    ).toEqual([]);
  });

  it("reports every agent markdown file over the limit, largest first", () => {
    const findings = lint(SELF, [{ limit: 1 }]);
    const files = findings.map((finding) => finding.file);
    expect(files).toContain("AGENTS.md");
    expect(files).toContain("README.md");
    expect(files).toContain("CODING_STANDARDS.md");
    expect(files).toContain("docs/lint.md");
    expect(files).not.toContain("docs/vite-plus.md");
    const sizes = findings.map((finding) => finding.chars);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    for (const finding of findings) {
      expect(finding).toMatchObject({ limit: 1, over: finding.chars - 1 });
    }
  });

  it("resolves a relative filename against the repository root", () => {
    expect(lint("scripts/linter-rules/docs.mjs", [{ limit: 1 }])).toEqual(
      lint(SELF, [{ limit: 1 }]),
    );
  });

  it("stays quiet under a generous limit", () => {
    expect(lint(SELF, [{ limit: Number.MAX_SAFE_INTEGER }])).toEqual([]);
  });

  it("falls back to the default limit for missing or invalid options", () => {
    const fallback = lint(SELF, [{ limit: 5000 }]);
    expect(lint(SELF)).toEqual(fallback);
    expect(lint(SELF, [{ limit: 0 }])).toEqual(fallback);
    expect(lint(SELF, [{ limit: "10" }])).toEqual(fallback);
  });
});
