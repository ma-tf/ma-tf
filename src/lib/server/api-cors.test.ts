import {
  allowedApiOrigin,
  corsPreflightResponse,
  crossOriginApiClients,
  withCors,
} from "@lib/server/api-cors";
import { describe, expect, it } from "vite-plus/test";

const mirror = "https://ma-tf.neocities.org";
const renamedMirror = "https://xn--6t8h.neocities.org";

function request(method: string, origin?: string): Request {
  return new Request("https://m4t.tf/ask", {
    method,
    headers: origin ? { Origin: origin } : {},
  });
}

describe("allowedApiOrigin", () => {
  it("allows only the mirror, under either name, in production", () => {
    expect(crossOriginApiClients).toEqual([mirror, renamedMirror]);
    expect(allowedApiOrigin(mirror, false)).toBe(mirror);
    expect(allowedApiOrigin(renamedMirror, false)).toBe(renamedMirror);
    expect(allowedApiOrigin(`${renamedMirror}.evil.example`, false)).toBeNull();
    expect(allowedApiOrigin("https://m4t.tf", false)).toBeNull();
    expect(allowedApiOrigin("https://neocities.org", false)).toBeNull();
    expect(allowedApiOrigin(`${mirror}.evil.example`, false)).toBeNull();
    expect(allowedApiOrigin("http://localhost:4321", false)).toBeNull();
    expect(allowedApiOrigin(null, false)).toBeNull();
  });

  it("adds loopback origins in development", () => {
    expect(allowedApiOrigin("http://localhost:4321", true)).toBe("http://localhost:4321");
    expect(allowedApiOrigin("http://127.0.0.1:8080", true)).toBe("http://127.0.0.1:8080");
    expect(allowedApiOrigin("http://localhost.evil.example", true)).toBeNull();
  });
});

describe("withCors", () => {
  it("echoes an allowed origin and varies on Origin", () => {
    const response = withCors(
      "/ask",
      request("POST", mirror),
      new Response("{}", { headers: { Vary: "Accept" } }),
      false,
    );

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(mirror);
    expect(response.headers.get("Vary")).toBe("Accept, Origin");
    expect(response.headers.get("Access-Control-Allow-Credentials")).toBeNull();
  });

  it("keeps the allowed origin on an error such as a 429", () => {
    const limited = new Response(null, { status: 429, headers: { "Retry-After": "30" } });
    const response = withCors("/ask", request("POST", mirror), limited, false);

    expect(response.status).toBe(429);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(mirror);
  });

  it("gives any other origin no Access-Control-Allow-Origin", () => {
    const response = withCors(
      "/api/hits",
      request("POST", "https://evil.example"),
      new Response(null),
      false,
    );

    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(response.headers.get("Vary")).toBe("Origin");
  });

  it("leaves /mcp to its own origin validation", () => {
    const response = withCors("/mcp", request("POST", mirror), new Response(null), false);

    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(response.headers.get("Vary")).toBeNull();
  });
});

describe("corsPreflightResponse", () => {
  it("answers OPTIONS /ask with 204, allowing POST and the client's headers", () => {
    const response = corsPreflightResponse("/ask", request("OPTIONS", mirror), false);

    expect(response?.status).toBe(204);
    expect(response?.headers.get("Access-Control-Allow-Origin")).toBe(mirror);
    expect(response?.headers.get("Access-Control-Allow-Methods")).toBe("POST");
    expect(response?.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type, Accept");
    expect(response?.headers.get("Vary")).toBe("Origin");
  });

  it("answers a preflight from another origin without CORS headers", () => {
    const response = corsPreflightResponse(
      "/ask",
      request("OPTIONS", "https://evil.example"),
      false,
    );

    expect(response?.status).toBe(204);
    expect(response?.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(response?.headers.get("Access-Control-Allow-Methods")).toBeNull();
  });

  it("passes other methods and paths through", () => {
    expect(corsPreflightResponse("/ask", request("POST", mirror), false)).toBeNull();
    expect(corsPreflightResponse("/mcp", request("OPTIONS", mirror), false)).toBeNull();
  });
});
