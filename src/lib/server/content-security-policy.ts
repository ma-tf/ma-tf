export const cspHeaderName = "Content-Security-Policy";

export async function policyForPages(pages: readonly string[]): Promise<string> {
  const bodies = new Set<string>();
  for (const page of pages) {
    for (const [, attributes = "", body = ""] of page.matchAll(
      /<script(\s[^>]*)?>([\s\S]*?)<\/script\s*>/gi,
    )) {
      if (/(?:^|\s)src\s*=/i.test(attributes)) continue;
      const type = /(?:^|\s)type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attributes);
      const value = (type?.[1] ?? type?.[2] ?? type?.[3] ?? "").trim().toLowerCase();
      if (
        [
          "",
          "module",
          "importmap",
          "speculationrules",
          "text/javascript",
          "application/javascript",
        ].includes(value)
      ) {
        bodies.add(body);
      }
    }
  }

  const hashes = await Promise.all(
    [...bodies].map(async (body) => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
      return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
    }),
  );

  return [
    ["default-src", "'self'"],
    [
      "script-src",
      "'self'",
      "'wasm-unsafe-eval'",
      ...hashes.sort(),
      "https://static.cloudflareinsights.com",
      "https://www.gstatic.com/cv/js/sender/",
      "https://www.gstatic.com/cast/sdk/",
      "https://www.gstatic.com/eureka/clank/",
    ],
    ["style-src", "'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    [
      "img-src",
      "'self'",
      "data:",
      "https://cdn.m4t.tf",
      "https://image.mux.com",
      "https://*.litix.io",
    ],
    ["font-src", "'self'", "https://fonts.gstatic.com", "https://cdn.m4t.tf"],
    [
      "connect-src",
      "'self'",
      "https://cdn.m4t.tf",
      "https://*.mux.com",
      "https://*.litix.io",
      "https://cloudflareinsights.com",
      "wss://cursors.m4t.tf",
    ],
    ["media-src", "'self'", "blob:", "https://cdn.m4t.tf", "https://*.mux.com"],
    ["worker-src", "'self'", "blob:"],
    ["frame-src", "https://bandcamp.com", "https://player-widget.mixcloud.com"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
  ]
    .map((directive) => directive.join(" "))
    .join("; ");
}
