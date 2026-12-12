import { cvRoutes } from "@features/cv/routes";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "cv-routes-"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

function injectedPatterns(): string[] {
  const injectRoute = vi.fn<(route: { pattern: string; entrypoint: string }) => void>();
  const setup = cvRoutes().hooks["astro:config:setup"] as unknown as (options: {
    command: string;
    config: { root: URL };
    injectRoute: typeof injectRoute;
  }) => void;

  setup({ command: "build", config: { root: pathToFileURL(`${root}/`) }, injectRoute });

  return injectRoute.mock.calls.map(([route]) => route.pattern);
}

describe("cvRoutes", () => {
  it("injects the CV and its guide while privacy mode is off", () => {
    vi.stubEnv("PUBLIC_PRIVACY_MODE", "false");

    expect(injectedPatterns()).toEqual(["/cv", "/cv/llms.txt"]);
  });

  it("injects nothing while privacy mode is on", () => {
    vi.stubEnv("PUBLIC_PRIVACY_MODE", "true");

    expect(injectedPatterns()).toEqual([]);
  });
});
