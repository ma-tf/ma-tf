import { describe, expect, it, vi } from "vite-plus/test";

async function ownerWith(privacyMode: boolean) {
  vi.resetModules();
  vi.doMock("@lib/feature-flags", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@lib/feature-flags")>()),
    privacyMode,
  }));

  return { ...(await import("@lib/owner")), ...(await import("@lib/profile")) };
}

describe("owner with privacy mode off", () => {
  it("names the owner in full", async () => {
    const { ownerName, profile } = await ownerWith(false);

    expect(ownerName).toBe("Matt Fehrenbach");
    expect(profile.name).toBe("Matt Fehrenbach");
    expect(profile.description).toContain("Matt Fehrenbach");
  });

  it("leaves text naming the owner unchanged", async () => {
    const { withOwnerName, withOwnerNameIn } = await ownerWith(false);

    expect(withOwnerName("I'm Matt Fehrenbach.")).toBe("I'm Matt Fehrenbach.");
    expect(withOwnerNameIn({ pages: [{ title: "Matt Fehrenbach" }] })).toEqual({
      pages: [{ title: "Matt Fehrenbach" }],
    });
  });
});

describe("owner with privacy mode on", () => {
  it("names the owner by first name and initial", async () => {
    const { ownerName, profile } = await ownerWith(true);

    expect(ownerName).toBe("Matt F");
    expect(profile.name).toBe("Matt F");
    expect(profile.description).toContain("Matt F,");
    expect(JSON.stringify(profile)).not.toMatch(/fehrenbach/i);
  });

  it("replaces every full name in text and nested values", async () => {
    const { withOwnerName, withOwnerNameIn } = await ownerWith(true);

    expect(withOwnerName("Matt Fehrenbach and Matt Fehrenbach's blog")).toBe(
      "Matt F and Matt F's blog",
    );
    expect(withOwnerNameIn({ pages: [{ title: "About | Matt Fehrenbach", order: 1 }] })).toEqual({
      pages: [{ title: "About | Matt F", order: 1 }],
    });
  });

  it("keeps other people named Matt", async () => {
    const { withOwnerName } = await ownerWith(true);

    expect(withOwnerName("built by Matt Pocock")).toBe("built by Matt Pocock");
  });
});
