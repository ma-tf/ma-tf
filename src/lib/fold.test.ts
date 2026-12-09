import { foldPlace, settleFold } from "@lib/fold";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

type Box = { top: number; bottom: number };

type FakeNode = {
  dataset: Record<string, string>;
  parentElement: FakeNode | null;
  overflowY: string;
  translate: string;
  box: Box;
  getBoundingClientRect: () => Box;
  getAnimations?: (options?: { subtree?: boolean }) => Array<{ animationName?: string }>;
};

function node(box: Box, options: { animations?: string[]; parent?: FakeNode | null } = {}) {
  const fake: FakeNode = {
    dataset: { fold: "" },
    parentElement: options.parent ?? null,
    overflowY: "visible",
    translate: "none",
    box,
    getBoundingClientRect: () => fake.box,
    getAnimations: () => (options.animations ?? []).map((animationName) => ({ animationName })),
  };
  return fake;
}

function page(candidates: FakeNode[], innerHeight = 900) {
  return {
    querySelectorAll: () => candidates,
    defaultView: {
      innerHeight,
      getComputedStyle: (element: FakeNode) => ({
        overflowY: element.overflowY,
        translate: element.translate,
      }),
    },
  } as unknown as Document;
}

describe("foldPlace", () => {
  const viewport = { top: 0, bottom: 900 };

  it("places a box that starts inside the viewport above the fold", () => {
    expect(foldPlace({ top: 880, bottom: 1200 }, viewport)).toBe("above");
  });

  it("places a box that starts at or past the viewport bottom below the fold", () => {
    expect(foldPlace({ top: 900, bottom: 1000 }, viewport)).toBe("below");
    expect(foldPlace({ top: 1400, bottom: 1500 }, viewport)).toBe("below");
  });

  it("places a box scrolled out above the viewport below the fold", () => {
    expect(foldPlace({ top: -300, bottom: 0 }, viewport)).toBe("below");
  });
});

describe("settleFold", () => {
  it("keeps the entrance of candidates in view and converts the rest", () => {
    const first = node({ top: 100, bottom: 300 }, { animations: ["fadeUpFade", "fadeUpMove"] });
    const second = node({ top: 800, bottom: 1000 }, { animations: ["flickerIn"] });
    const third = node({ top: 1200, bottom: 1400 }, { animations: ["fadeUpFade"] });

    settleFold(page([first, second, third]));

    expect([first, second, third].map((candidate) => candidate.dataset.fold)).toEqual([
      "above",
      "above",
      "below",
    ]);
  });

  it("settles a settle candidate out of view and keeps one in view", () => {
    const shown = node({ top: 100, bottom: 300 }, { animations: ["fadeUpFade"] });
    const hidden = node({ top: 1200, bottom: 1400 }, { animations: ["fadeUpFade"] });
    shown.dataset.fold = "settle";
    hidden.dataset.fold = "settle";

    settleFold(page([shown, hidden]));

    expect(shown.dataset.fold).toBe("above");
    expect(hidden.dataset.fold).toBe("settled");
  });

  it("leaves a candidate with no running entrance alone", () => {
    const still = node({ top: 1200, bottom: 1400 }, { animations: ["iconCrossfade"] });
    const gated = node({ top: 1200, bottom: 1400 });

    settleFold(page([still, gated]));

    expect(still.dataset.fold).toBe("");
    expect(gated.dataset.fold).toBe("");
  });

  it("counts a descendant's entrance through a subtree query", () => {
    const wrapper = node({ top: 1200, bottom: 1400 });
    let asked: { subtree?: boolean } | undefined;
    wrapper.getAnimations = (options) => {
      asked = options;
      return [{ animationName: "fadeUpFade" }];
    };

    settleFold(page([wrapper]));

    expect(asked).toEqual({ subtree: true });
    expect(wrapper.dataset.fold).toBe("below");
  });

  it("measures a candidate inside a scroller against the scroller's clip", () => {
    const scroller = node({ top: 200, bottom: 600 });
    scroller.overflowY = "auto";
    const shown = node({ top: 300, bottom: 400 }, { animations: ["fadeUpFade"], parent: scroller });
    const clipped = node(
      { top: 650, bottom: 750 },
      { animations: ["fadeUpFade"], parent: scroller },
    );

    settleFold(page([shown, clipped]));

    expect(shown.dataset.fold).toBe("above");
    expect(clipped.dataset.fold).toBe("below");
  });

  it("measures a candidate without the offset of its own fade-up", () => {
    const edge = node({ top: 912, bottom: 990 }, { animations: ["fadeUpFade"] });
    edge.translate = "0px 16px";

    settleFold(page([edge]));

    expect(edge.dataset.fold).toBe("above");
  });

  it("does nothing where the browser cannot list animations", () => {
    const { getAnimations: _, ...candidate } = node({ top: 1200, bottom: 1400 });

    settleFold(page([candidate]));

    expect(candidate.dataset.fold).toBe("");
  });
});

describe("entrances under the motion control", () => {
  const css = readFileSync("src/styles/global.css", "utf8");
  const entranceRule = (motion: string) =>
    new RegExp(`html\\[data-motion="${motion}"\\] &[^{]*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";

  it("finish at once on a revisit, so the fold still sees them", () => {
    const rule = entranceRule("revisit");

    expect(rule).toMatch(/animation-duration:\s*0s/);
    expect(rule).toMatch(/animation-delay:\s*0s/);
    expect(rule).not.toMatch(/animation:\s*none/);
  });

  it("stay off below the fold and once settled", () => {
    const rule = /:is\(([^)]*)\) & \{\s*animation:\s*none/.exec(css)?.[1] ?? "";

    for (const place of ["below", "revealed", "settled"]) {
      expect(rule).toContain(`[data-fold="${place}"]`);
    }
  });

  it("stay off after a skip, so the fold is inert", () => {
    expect(entranceRule("skipped")).toMatch(/animation:\s*none/);
  });
});
