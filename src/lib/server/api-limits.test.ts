import { apiRateLimitForRequest, decodeMcpName } from "@lib/server/api-limits";
import { askRateLimit } from "@lib/server/rate-limits";
import { describe, expect, it } from "vite-plus/test";

describe("decodeMcpName", () => {
  it("returns null for a missing header", () => {
    expect(decodeMcpName(null)).toBeNull();
  });

  it("passes a plain name through", () => {
    expect(decodeMcpName("ask_site")).toBe("ask_site");
  });

  it("decodes a base64 sentinel", () => {
    expect(decodeMcpName("=?base64?YXNrX3NpdGU=?=")).toBe("ask_site");
  });

  it("rejects a non-canonical base64 payload", () => {
    expect(decodeMcpName("=?base64?YXNrX3NpdGU?=")).toBeNull();
  });

  it("rejects a payload that is not UTF-8", () => {
    expect(decodeMcpName("=?base64?//4=?=")).toBeNull();
  });
});

describe("apiRateLimitForRequest", () => {
  const mcp = (init: RequestInit) => new Request("https://m4t.tf/mcp", init);

  it("uses the path limit outside /mcp", async () => {
    expect(await apiRateLimitForRequest("/ask", new Request("https://m4t.tf/ask"))).toBe(
      askRateLimit,
    );
    expect(
      await apiRateLimitForRequest("/api/hits", new Request("https://m4t.tf/api/hits")),
    ).toBeUndefined();
  });

  it("limits an ask_site call named in the headers", async () => {
    const request = mcp({
      method: "POST",
      headers: { "Mcp-Method": "tools/call", "Mcp-Name": "=?base64?YXNrX3NpdGU=?=" },
    });

    expect(await apiRateLimitForRequest("/mcp", request)).toBe(askRateLimit);
  });

  it("limits a legacy ask_site call in the body", async () => {
    const request = mcp({
      method: "POST",
      body: JSON.stringify([{ method: "tools/call", params: { name: "ask_site" } }]),
    });

    expect(await apiRateLimitForRequest("/mcp", request)).toBe(askRateLimit);
  });

  it("leaves other calls unlimited", async () => {
    expect(await apiRateLimitForRequest("/mcp", mcp({ method: "GET" }))).toBeUndefined();
    expect(
      await apiRateLimitForRequest("/mcp", mcp({ method: "POST", body: "not json" })),
    ).toBeUndefined();
    expect(
      await apiRateLimitForRequest(
        "/mcp",
        mcp({ method: "POST", body: JSON.stringify({ method: "tools/list" }) }),
      ),
    ).toBeUndefined();
  });
});
