import { cspHeaderName } from "@lib/server/content-security-policy";
import {
  applyContentSecurityPolicy,
  applySecurityHeaders,
  securityHeaders,
} from "@lib/server/request-pipeline";
import { describe, expect, it } from "vite-plus/test";

describe("applySecurityHeaders", () => {
  it("sets every security header on the response", () => {
    const response = applySecurityHeaders(new Response("ok"));

    for (const [name, value] of Object.entries(securityHeaders)) {
      expect(response.headers.get(name)).toBe(value);
    }
  });

  it("keeps the status, existing headers and body", async () => {
    const original = new Response("missing", {
      status: 404,
      statusText: "Not Found",
      headers: { "Content-Type": "text/html; charset=utf-8", Link: "</x>; rel=y" },
    });

    const response = applySecurityHeaders(original);

    expect(response.status).toBe(404);
    expect(response.statusText).toBe("Not Found");
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Link")).toBe("</x>; rel=y");
    expect(await response.text()).toBe("missing");
  });

  it("works on a redirect, whose headers are immutable", () => {
    const response = applySecurityHeaders(Response.redirect("https://m4t.tf/about", 301));

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("https://m4t.tf/about");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  });
});

describe("applyContentSecurityPolicy", () => {
  it("sets a policy that names the page's inline scripts on an HTML response", async () => {
    const html = "<!doctype html><script>boot()</script><h1>Missing</h1>";
    const original = new Response(html, {
      status: 404,
      statusText: "Not Found",
      headers: { "Content-Type": "text/html; charset=utf-8", "Content-Length": "999" },
    });

    const response = await applyContentSecurityPolicy(original);

    expect(response.status).toBe(404);
    expect(response.statusText).toBe("Not Found");
    expect(response.headers.get("Content-Length")).toBeNull();
    expect(response.headers.get(cspHeaderName)).toMatch(/script-src [^;]*'sha256-[^']+'/);
    expect(await response.text()).toBe(html);
  });

  it("leaves a streaming non-HTML response unread", async () => {
    const stream = new ReadableStream<Uint8Array>({ start() {} });
    const original = new Response(stream, { headers: { "Content-Type": "text/event-stream" } });

    const response = await applyContentSecurityPolicy(original);

    expect(response).toBe(original);
    expect(response.bodyUsed).toBe(false);
    expect(response.headers.get(cspHeaderName)).toBeNull();
  });

  it("leaves an HTML response without a body alone", async () => {
    const original = new Response(null, {
      status: 304,
      headers: { "Content-Type": "text/html" },
    });

    expect(await applyContentSecurityPolicy(original)).toBe(original);
  });
});
