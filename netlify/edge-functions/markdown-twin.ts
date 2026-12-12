import {
  edgeExcludedPaths,
  representationMap,
} from "../../src/features/discovery/representations.ts";
import { prefersMarkdown } from "../../src/lib/accept.ts";

const representationsOf = representationMap([]);

export default function markdownTwin(request: Request): URL | undefined {
  if (!prefersMarkdown(request.headers.get("Accept"))) return undefined;

  const representations = representationsOf(new URL(request.url).pathname);
  if (representations.kind !== "page") return undefined;

  return new URL(representations.twin, request.url);
}

export const config = {
  path: "/*",
  excludedPath: [...edgeExcludedPaths],
  method: ["GET"],
  header: { accept: "text/markdown" },
  onError: "bypass",
};
