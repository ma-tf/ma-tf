import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vite-plus/test";

import plugin, {
  classCandidates,
  classAttributes,
  maskedChars,
  matchBrace,
  projectAt,
  segmentEnd,
  templateCandidates,
  unknownClasses,
} from "@/scripts/linter-rules/tailwind.mjs";

type Report = { messageId: string; data: { className: string } };

type RuleContext = {
  filename: string;
  cwd: string;
  report: (report: Report) => void;
};

const rule = plugin.rules["no-unknown-classes"] as unknown as {
  createOnce: (context: RuleContext) => {
    before?: () => void;
    Program: (node: unknown) => void;
  };
};

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function temporaryDirectory(prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  directories.push(directory);
  return directory;
}

function temporaryProject(files: Record<string, string>): string {
  const directory = temporaryDirectory("tailwind-rule-");
  for (const [relative, contents] of Object.entries(files)) {
    const full = join(directory, relative);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, contents);
  }
  symlinkSync(
    fileURLToPath(new URL("../../node_modules", import.meta.url)),
    join(directory, "node_modules"),
    "dir",
  );
  return directory;
}

const project = {
  "components.json": JSON.stringify({ tailwind: { css: "src/styles/global.css" } }),
  "src/styles/global.css": '@import "tailwindcss";\n',
};

function templateTokens(file: string): string[] {
  return templateCandidates(file).map((candidate: { token: string }) => candidate.token);
}

function visit(filename: string, visits: number, cwd: string): Report[] {
  const reports: Report[] = [];
  const context: RuleContext = {
    filename,
    cwd,
    report: (report) => reports.push(report),
  };
  const visitor = rule.createOnce(context);
  for (let index = 0; index < visits; index++) {
    visitor.before?.();
    visitor.Program({ type: "Program" });
  }
  return reports;
}

describe("maskedChars", () => {
  it("blanks quoted spans with spaces and keeps code-point length", () => {
    expect(maskedChars('<div class="p-4 flex">x</div>').join("")).toBe(
      "<div class=          >x</div>",
    );
  });

  it("keeps backtick templates inside expressions masked", () => {
    expect(maskedChars("<div class={cn(`p-4 ${x}`)}>y</div>").join("")).toBe(
      "<div class={cn(          )}>y</div>",
    );
  });

  it("keeps astral characters as single entries", () => {
    const masked = maskedChars('😀<div class="p-4">x</div>');
    expect(masked.length).toBe(25);
    expect(masked.join("")).toBe("😀<div class=  -4  x</div>");
  });

  it("leaves an escaped quote unmasked", () => {
    expect(maskedChars('<div class="p-4\\" tail">y</div>').join("")).toBe(
      "<div class=            >y</div>",
    );
  });
});

describe("classCandidates", () => {
  it("reads quoted attributes with code-point indices", () => {
    expect(classCandidates('<div class="p-4 flex">x</div>')).toEqual([
      { token: "p-4", index: 12 },
      { token: "flex", index: 16 },
    ]);
  });

  it("reads class:list expressions", () => {
    expect(classCandidates('<div class:list={["p-4", active && "flex"]}>x</div>')).toEqual([
      { token: "p-4", index: 19 },
      { token: "flex", index: 36 },
    ]);
  });

  it("shifts indices by code points for astral characters", () => {
    expect(classCandidates('😀<div class="p-4">x</div>')).toEqual([{ token: "p-4", index: 14 }]);
  });

  it("reads multiline attributes", () => {
    expect(classCandidates('<div\n  class="p-4\n    flex"\n></div>')).toEqual([
      { token: "p-4", index: 14 },
      { token: "flex", index: 22 },
    ]);
  });

  it("ignores non-string expressions", () => {
    expect(classCandidates('<div class={a("}")}>x</div>')).toEqual([]);
    expect(classCandidates('<div class={cn("a", cond ? { b: x } : "c")}>z</div>')).toEqual([
      { token: "a", index: 16 },
      { token: "c", index: 39 },
    ]);
  });
});

describe("segmentEnd", () => {
  it("skips strings, templates and comments as single segments", () => {
    expect(segmentEnd('"a\\"b" x', 0)).toBe(6);
    expect(segmentEnd("'a' x", 0)).toBe(3);
    expect(segmentEnd("`a ${ {b: `}`} } c` x", 0)).toBe(19);
    expect(segmentEnd("// note\nx", 0)).toBe(8);
    expect(segmentEnd("/* note */x", 0)).toBe(10);
    expect(segmentEnd("a / b", 2)).toBe(3);
    expect(segmentEnd("ab", 0)).toBe(1);
  });

  it("runs to the end of unterminated segments", () => {
    expect(segmentEnd("`a ${ b", 0)).toBe(7);
    expect(segmentEnd("`a \\` b", 0)).toBe(7);
    expect(segmentEnd("// note", 0)).toBe(7);
    expect(segmentEnd("/* note", 0)).toBe(7);
  });
});

describe("classAttributes", () => {
  it("reads quoted and braced attributes and skips unterminated ones", () => {
    const source =
      "<a class='p-4'></a><b class={cn(`x ${y ? '}' : \"z\"}`, /* } */ w)}></b><c class={open";
    expect(classAttributes(source)).toEqual([
      { name: "class", kind: "quoted", value: "p-4", start: 10, next: 14 },
      {
        name: "class",
        kind: "expression",
        value: "cn(`x ${y ? '}' : \"z\"}`, /* } */ w)",
        start: 29,
        next: 65,
      },
    ]);
    expect(classAttributes('<a class="open')).toEqual([]);
    expect(classAttributes("<a class=open>")).toEqual([]);
  });
});

describe("matchBrace", () => {
  it("skips a closing brace inside a string", () => {
    const source = '<div class={a("}")}>x</div>';
    expect(matchBrace(maskedChars(source), 11)).toBe(source.indexOf("}>"));
  });
});

describe("templateCandidates", () => {
  it("reads markup past the frontmatter and caches per file", () => {
    const directory = temporaryDirectory("tailwind-template-");
    const file = join(directory, "Test.astro");
    writeFileSync(
      file,
      '---\nconst className = "class=\\"nope\\"";\n---\n<div class="p-4 flex">x</div>\n',
    );

    const first = templateCandidates(file);
    expect(templateTokens(file)).toEqual(["p-4", "flex"]);
    expect(templateCandidates(file)).toEqual(first);
  });

  it("re-reads a file whose size changed", () => {
    const directory = temporaryDirectory("tailwind-template-");
    const file = join(directory, "Test.astro");
    writeFileSync(file, '<div class="p-4">x</div>\n');
    expect(templateTokens(file)).toEqual(["p-4"]);

    writeFileSync(file, '<div class="p-4 m-2 gap-1">x</div>\n');
    expect(templateTokens(file)).toEqual(["p-4", "m-2", "gap-1"]);
  });
});

describe("projectAt", () => {
  it("walks up to the nearest components.json and resolves its stylesheet", () => {
    const directory = temporaryProject({
      ...project,
      "src/deep/nested/file.astro": "",
      "legacy/components.json": JSON.stringify({ tailwind: { config: "tw.css" } }),
      "broken/components.json": "{",
      "bare/components.json": JSON.stringify({ tailwind: { css: "" } }),
    });

    expect(projectAt(join(directory, "src/deep/nested"))).toBe(
      join(directory, "src/styles/global.css"),
    );
    expect(projectAt(join(directory, "src/deep/nested"))).toBe(
      join(directory, "src/styles/global.css"),
    );
    expect(projectAt(join(directory, "legacy"))).toBe(join(directory, "legacy/tw.css"));
    expect(projectAt(join(directory, "broken"))).toBeNull();
    expect(projectAt(join(directory, "bare"))).toBeNull();
  });

  it("returns null when no components.json exists up to the filesystem root", () => {
    expect(projectAt(temporaryDirectory("tailwind-project-"))).toBeNull();
  });
});

describe("unknownClasses", () => {
  it("returns the tokens Tailwind generates no CSS for and memoises verdicts", () => {
    const directory = temporaryProject(project);
    const cssFile = join(directory, "src/styles/global.css");

    expect(unknownClasses(cssFile, ["p-4", "not-a-class"])).toEqual(["not-a-class"]);
    expect(unknownClasses(cssFile, ["not-a-class", "p-4"])).toEqual(["not-a-class"]);
    expect(unknownClasses(cssFile, ["flex"])).toEqual([]);
  });
});

describe("no-unknown-classes", () => {
  it("reports each unknown class once per file across fragment visits", async () => {
    const directory = temporaryProject({
      ...project,
      "src/Test.astro": '<div class="p-4 not-a-class also-not-a-class">x</div>\n',
    });

    const reports = visit(join(directory, "src/Test.astro"), 3, directory);

    expect(reports.map((report) => report.messageId)).toEqual(["unknownClass", "unknownClass"]);
    expect(reports.map((report) => report.data.className).sort()).toEqual([
      "also-not-a-class",
      "not-a-class",
    ]);
  });

  it("reports the same unknown class in another file", async () => {
    const directory = temporaryProject({
      ...project,
      "src/One.astro": '<div class="not-a-class">x</div>\n',
      "src/Two.astro": '<div class="not-a-class">y</div>\n',
    });

    expect(visit(join(directory, "src/One.astro"), 1, directory)).toHaveLength(1);
    expect(visit(join(directory, "src/Two.astro"), 1, directory)).toHaveLength(1);
  });
});
