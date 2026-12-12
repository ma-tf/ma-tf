import { buildRobotsTxt } from "@features/discovery/documents/robots";
import { describe, expect, it } from "vite-plus/test";

describe("buildRobotsTxt", () => {
  it("points the Agentmap and schemamap directives at their catalogues", () => {
    const text = buildRobotsTxt();

    expect(text).toContain("Agentmap: https://m4t.tf/.well-known/ard.json");
    expect(text).toContain("schemamap: https://m4t.tf/schemamap.xml");
  });
});
