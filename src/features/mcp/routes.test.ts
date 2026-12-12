import { mcpRoutes } from "@features/mcp/routes";
import { mcpServerPagePath } from "@lib/page-inventory";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "mcp-routes-"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

function injectedPatterns({ api = true, command = "build" } = {}): string[] {
  const injectRoute = vi.fn<(route: { pattern: string; entrypoint: string }) => void>();
  const setup = mcpRoutes({ api }).hooks["astro:config:setup"] as unknown as (options: {
    command: string;
    config: { root: URL };
    injectRoute: typeof injectRoute;
  }) => void;

  setup({ command, config: { root: pathToFileURL(`${root}/`) }, injectRoute });

  return injectRoute.mock.calls.map(([route]) => route.pattern);
}

describe("mcpRoutes", () => {
  it("injects the MCP server page while the ask flag is on", () => {
    vi.stubEnv("PUBLIC_ASK_ENABLED", "true");

    expect(injectedPatterns()).toEqual([mcpServerPagePath]);
  });

  it("injects nothing while the ask flag is off", () => {
    vi.stubEnv("PUBLIC_ASK_ENABLED", "false");

    expect(injectedPatterns()).toEqual([]);
  });

  it("injects nothing on a target without the API, whatever the ask flag", () => {
    vi.stubEnv("PUBLIC_ASK_ENABLED", "true");

    expect(injectedPatterns({ api: false })).toEqual([]);
  });

  it("injects the resource catalogue under astro dev only", () => {
    vi.stubEnv("PUBLIC_ASK_ENABLED", "false");

    expect(injectedPatterns({ api: false, command: "dev" })).toEqual(["/mcp-catalogue.json"]);
  });
});
