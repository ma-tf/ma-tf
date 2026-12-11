import { enabledVignettes, vignettesRedirect } from "@features/vignettes/vignettes-redirect";
import { describe, expect, it } from "vite-plus/test";

const listing = (slug: string, order: number, enabled = true) => ({ slug, order, enabled });

describe("enabledVignettes", () => {
  it("keeps the enabled vignettes in order", () => {
    const vignettes = [listing("c", 3), listing("a", 1, false), listing("b", 2)];

    expect(enabledVignettes(vignettes).map(({ slug }) => slug)).toEqual(["b", "c"]);
  });
});

describe("vignettesRedirect", () => {
  it("sends /vignettes to the first enabled vignette with a 301", () => {
    const vignettes = [listing("later", 2), listing("hidden", 0, false), listing("first", 1)];

    expect(vignettesRedirect(vignettes)).toEqual({
      "/vignettes": { status: 301, destination: "/vignettes/first" },
    });
  });

  it("fails when no vignette is enabled", () => {
    expect(() => vignettesRedirect([listing("hidden", 1, false)])).toThrow(/No enabled vignette/);
  });
});
