import { stagger } from "@lib/stagger";
import { describe, expect, it } from "vite-plus/test";

describe("stagger", () => {
  it("delays each index one step after the last, from the start", () => {
    expect([0, 1, 5].map(stagger(250, 75))).toEqual(["250ms", "325ms", "625ms"]);
  });

  it("holds every index past the cap at the cap's delay", () => {
    const delay = stagger(3500, 210, 9);

    expect(delay(9)).toBe("5390ms");
    expect(delay(14)).toBe("5390ms");
  });

  it("counts from zero for an offset added to an element's own delay", () => {
    expect([0, 1, 2, 5].map(stagger(0, 150, 2))).toEqual(["0ms", "150ms", "300ms", "300ms"]);
  });
});
