import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { argvIfRunDirectly } from "@/scripts/argv.mts";

const script = "/repo/scripts/tool.mts";
const url = pathToFileURL(script).href;
const savedArgv = process.argv;

afterEach(() => {
  process.argv = savedArgv;
  vi.restoreAllMocks();
});

describe("argvIfRunDirectly", () => {
  it("returns the arguments after the script when the script is run directly", () => {
    process.argv = ["node", script, "http://127.0.0.1", "--out=shots"];
    expect(argvIfRunDirectly(url, "help")).toEqual(["http://127.0.0.1", "--out=shots"]);
  });

  it("returns null when the module is imported rather than run", () => {
    process.argv = ["node", "/repo/scripts/other.mts"];
    expect(argvIfRunDirectly(url, "help")).toBeNull();
  });

  it("returns null when there is no script path", () => {
    process.argv = ["node"];
    expect(argvIfRunDirectly(url, "help")).toBeNull();
  });

  it("prints the help and exits on --help", () => {
    process.argv = ["node", script, "--help"];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("exit");
    });
    expect(() => argvIfRunDirectly(url, "usage text")).toThrow("exit");
    expect(log).toHaveBeenCalledWith("usage text");
    expect(exit).toHaveBeenCalledWith(0);
  });
});
