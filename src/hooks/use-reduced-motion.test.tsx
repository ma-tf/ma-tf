// @vitest-environment happy-dom
import { useReducedMotion } from "@hooks/use-reduced-motion";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

const matchMedia = window.matchMedia.bind(window);

function prefer(reduced: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: reduced,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}

afterEach(() => {
  window.matchMedia = matchMedia;
});

describe("useReducedMotion", () => {
  it("renders without motion preferences on the server", () => {
    prefer(true);
    function Probe() {
      return <span>{String(useReducedMotion())}</span>;
    }

    expect(renderToString(<Probe />)).toBe("<span>false</span>");
  });

  it("reads the preference on the first client render", () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    prefer(true);
    const seen: boolean[] = [];
    function Probe() {
      seen.push(useReducedMotion());
      return null;
    }
    const host = document.createElement("div");
    const root = createRoot(host);

    act(() => root.render(<Probe />));

    expect(seen[0]).toBe(true);
    act(() => root.unmount());
  });
});
