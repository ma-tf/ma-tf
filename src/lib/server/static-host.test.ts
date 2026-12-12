import { policyForPages } from "@lib/server/content-security-policy";
import { frameBuster, metaPolicy, withPagePolicy } from "@lib/server/static-host";
import { describe, expect, it } from "vite-plus/test";

describe("metaPolicy", () => {
  it("drops frame-ancestors, which a meta policy cannot carry", async () => {
    const policy = metaPolicy(await policyForPages([]));

    expect(policy).not.toContain("frame-ancestors");
    expect(policy).toContain("default-src 'self'");
  });

  it("adds the API origin to connect-src and nowhere else", async () => {
    const policy = metaPolicy(await policyForPages([]), ["https://m4t.tf"]);
    const connect = policy.split("; ").find((entry) => entry.startsWith("connect-src "));

    expect(connect?.split(" ")).toContain("https://m4t.tf");
    expect(policy.split(" ").filter((source) => source.startsWith("https://m4t.tf"))).toHaveLength(
      1,
    );
  });
});

describe("withPagePolicy", () => {
  it("puts the policy and the frame-buster before the first hoisted script", () => {
    const page = withPagePolicy(
      "<!DOCTYPE html><script>a()</script><html><head></head></html>",
      "x",
    );

    expect(page).toBe(
      `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="x"><script>${frameBuster}</script><script>a()</script><html><head></head></html>`,
    );
  });

  it("leads a page that has no doctype", () => {
    expect(withPagePolicy("<title>t</title>", "x")).toMatch(
      /^<meta http-equiv="Content-Security-Policy" content="x">/,
    );
  });
});
