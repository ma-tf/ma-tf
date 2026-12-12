import { staticHeaders } from "@features/discovery/static-headers";
import { describe, expect, it } from "vite-plus/test";

const inputs = {
  security: { "X-Frame-Options": "DENY" },
  linkHeader: '</llms.txt>; rel="describedby"',
  resources: [
    { path: "/.well-known/api-catalog", type: "application/linkset+json" },
    { path: "/llms.txt", type: "text/plain" },
  ],
  csp: { name: "Content-Security-Policy", value: "default-src 'self'" },
};

describe("static headers", () => {
  it("renders security, page, twin and resource rules in one pass", () => {
    expect(staticHeaders({ ...inputs, pages: ["/", "/posts/a"] })).toBe(
      [
        "/*",
        "  X-Frame-Options: DENY",
        "  Content-Security-Policy: default-src 'self'",
        "",
        "/",
        '  Link: </llms.txt>; rel="describedby"',
        "  Vary: Accept",
        "",
        "/index.md",
        "  Content-Type: text/markdown; charset=utf-8",
        '  Link: </llms.txt>; rel="describedby"',
        "  Vary: Accept",
        "",
        "/posts/a",
        '  Link: </llms.txt>; rel="describedby"',
        "  Vary: Accept",
        "",
        "/posts/a.md",
        "  Content-Type: text/markdown; charset=utf-8",
        '  Link: </llms.txt>; rel="describedby"',
        "  Vary: Accept",
        "",
        "/.well-known/api-catalog",
        "  Content-Type: application/linkset+json",
        "",
        "/llms.txt",
        "  Content-Type: text/plain; charset=utf-8",
        "",
      ].join("\n"),
    );
  });

  it("fails for a built page the representation map does not call a page", () => {
    expect(() => staticHeaders({ ...inputs, pages: ["/llms.txt"] })).toThrow(
      "/llms.txt is not a page",
    );
  });
});
