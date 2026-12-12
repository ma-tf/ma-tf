import { useReducedMotion } from "@hooks/use-reduced-motion";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

describe("useReducedMotion", () => {
  it("renders without motion preferences on the server", () => {
    function Probe() {
      return <span>{String(useReducedMotion())}</span>;
    }

    expect(renderToString(<Probe />)).toBe("<span>false</span>");
  });
});
