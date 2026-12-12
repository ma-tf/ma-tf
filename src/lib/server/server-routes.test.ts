import { apiPaths } from "@lib/server/api-paths";
import { serverRouteEntrypoints, serverRoutes } from "@lib/server/server-routes";
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vite-plus/test";

describe("serverRoutes", () => {
  it("injects every metered API path", () => {
    const injectRoute = vi.fn<(route: { pattern: string; entrypoint: string }) => void>();
    const setup = serverRoutes().hooks["astro:config:setup"] as unknown as (options: {
      injectRoute: typeof injectRoute;
    }) => void;

    setup({ injectRoute });

    const patterns = injectRoute.mock.calls.map(([route]) => route.pattern);
    expect(patterns).toEqual(expect.arrayContaining([...apiPaths]));
  });

  it("names entrypoints that exist", () => {
    for (const entrypoint of Object.values(serverRouteEntrypoints)) {
      expect(existsSync(entrypoint), entrypoint).toBe(true);
    }
  });
});
