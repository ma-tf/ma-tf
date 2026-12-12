import {
  advanceWindow,
  clientIp,
  clientKey,
  enforceRateLimit,
  store,
} from "@lib/server/rate-limit-middleware";
import { askRateLimit } from "@lib/server/rate-limits";
import { getDeployStore, getStore } from "@netlify/blobs";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@netlify/blobs", () => ({
  getStore: vi.fn(),
  getDeployStore: vi.fn(),
}));

const getStoreMock = vi.mocked(getStore);
const getDeployStoreMock = vi.mocked(getDeployStore);

const windowMs = askRateLimit.windowSeconds * 1000;
const start = 1_000_000;

describe("advanceWindow", () => {
  it("allows the first request and starts a window", () => {
    expect(advanceWindow(null, start, askRateLimit)).toEqual({
      allowed: true,
      entry: { count: 1, windowStart: start },
      retryAfter: 0,
    });
  });

  it("increments requests inside the window", () => {
    expect(advanceWindow({ count: 3, windowStart: start }, start + 1000, askRateLimit)).toEqual({
      allowed: true,
      entry: { count: 4, windowStart: start },
      retryAfter: 0,
    });
  });

  it("allows the last request in the window and refuses the next", () => {
    const allowed = advanceWindow(
      { count: askRateLimit.quota - 1, windowStart: start },
      start + 1000,
      askRateLimit,
    );

    expect(allowed.allowed).toBe(true);
    expect(allowed.entry.count).toBe(askRateLimit.quota);

    const refused = advanceWindow(allowed.entry, start + 1000, askRateLimit);

    expect(refused.allowed).toBe(false);
    expect(refused.retryAfter).toBe(Math.ceil((windowMs - 1000) / 1000));
  });

  it("starts a new window once the old one expires", () => {
    expect(
      advanceWindow(
        { count: askRateLimit.quota, windowStart: start },
        start + windowMs,
        askRateLimit,
      ),
    ).toEqual({
      allowed: true,
      entry: { count: 1, windowStart: start + windowMs },
      retryAfter: 0,
    });
  });
});

describe("clientKey", () => {
  it("is stable for one client and different across clients", () => {
    expect(clientKey("203.0.113.7", "salt")).toBe(clientKey("203.0.113.7", "salt"));
    expect(clientKey("203.0.113.7", "salt")).not.toBe(clientKey("203.0.113.8", "salt"));
  });
});

describe("clientIp", () => {
  it("prefers the visitor address Cloudflare forwards", () => {
    const request = new Request("https://m4t.tf/ask", {
      headers: {
        "cf-connecting-ip": "203.0.113.7",
        "x-nf-client-connection-ip": "198.51.100.9",
        "x-forwarded-for": "203.0.113.8",
      },
    });

    expect(clientIp(request)).toBe("203.0.113.7");
  });

  it("falls back to the Netlify connection address", () => {
    const request = new Request("https://m4t.tf/ask", {
      headers: {
        "x-nf-client-connection-ip": "198.51.100.9",
        "x-forwarded-for": "203.0.113.8",
      },
    });

    expect(clientIp(request)).toBe("198.51.100.9");
  });

  it("falls back to the first forwarded address", () => {
    const request = new Request("https://m4t.tf/ask", {
      headers: { "x-forwarded-for": " 203.0.113.8 , 10.0.0.1" },
    });

    expect(clientIp(request)).toBe("203.0.113.8");
  });

  it("returns undefined when no address header is present", () => {
    expect(clientIp(new Request("https://m4t.tf/ask"))).toBeUndefined();
  });
});

describe("store", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    getStoreMock.mockClear();
    getDeployStoreMock.mockClear();
  });

  it("uses the global store for a deployed function", async () => {
    vi.stubEnv("DEPLOY_ID", "deploy-123");

    await store(askRateLimit);

    expect(getStoreMock).toHaveBeenCalledWith({
      name: `rate-limit-${askRateLimit.name}`,
      consistency: "strong",
    });
    expect(getDeployStoreMock).not.toHaveBeenCalled();
  });

  it("uses the deploy store outside a deploy", async () => {
    vi.stubEnv("DEPLOY_ID", "");

    await store(askRateLimit);

    expect(getDeployStoreMock).toHaveBeenCalledWith({
      name: `rate-limit-${askRateLimit.name}`,
      consistency: "strong",
    });
    expect(getStoreMock).not.toHaveBeenCalled();
  });
});

describe("enforceRateLimit", () => {
  const request = new Request("https://m4t.tf/ask", {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.7" },
  });

  function stubStore(entry: { count: number; windowStart: number } | null) {
    const blobs = { get: vi.fn().mockResolvedValue(entry), setJSON: vi.fn() };
    getStoreMock.mockReturnValue(blobs as unknown as ReturnType<typeof getStore>);
    return blobs;
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    getStoreMock.mockReset();
  });

  function deployed() {
    vi.stubEnv("DEV", false);
    vi.stubEnv("DEPLOY_ID", "deploy-123");
    vi.stubEnv("RATE_LIMIT_SALT", "salt");
    vi.useFakeTimers({ now: start + 15_000 });
  }

  it("returns the RateLimit fields on an allowed request", async () => {
    deployed();
    stubStore({ count: 3, windowStart: start });

    const { limited, headers } = await enforceRateLimit(request, askRateLimit);

    expect(limited).toBeNull();
    expect(headers.get("RateLimit")).toBe(`"ask";r=${askRateLimit.quota - 4};t=45`);
    expect(headers.get("RateLimit-Policy")).toBe(
      `"ask";q=${askRateLimit.quota};w=${askRateLimit.windowSeconds}`,
    );
    expect(headers.get("Retry-After")).toBeNull();
  });

  it("refuses an over-quota request with 429, Retry-After and the RateLimit fields", async () => {
    deployed();
    const blobs = stubStore({ count: askRateLimit.quota, windowStart: start });

    const { limited } = await enforceRateLimit(request, askRateLimit);

    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toBe("45");
    expect(limited?.headers.get("RateLimit")).toBe(`"ask";r=0;t=45`);
    expect(limited?.headers.get("RateLimit-Remaining")).toBe("0");
    expect(blobs.setJSON).not.toHaveBeenCalled();
  });
});
