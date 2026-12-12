import { vignettesPath } from "../../src/features/vignettes/vignettes-redirect.ts";
import { prefersMarkdown } from "../../src/lib/accept.ts";
import { markdownTwinPath } from "../../src/lib/markdown-twin.ts";

export default function markdownTwin(request: Request): URL | undefined {
  if (!prefersMarkdown(request.headers.get("Accept"))) return undefined;

  return new URL(markdownTwinPath(new URL(request.url).pathname), request.url);
}

export const config = {
  path: "/*",
  excludedPath: ["/api/*", "/_astro/*", "/ask", "/mcp", vignettesPath, "/*.*"],
  method: ["GET"],
  header: { accept: "text/markdown" },
  onError: "bypass",
};
