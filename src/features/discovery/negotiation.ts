import { acceptsMediaType, getAcceptedQuality, prefersMarkdown } from "@lib/accept";
import { pagePathOfTwin } from "@lib/markdown-twin";

type Representation =
  | { kind: "html" }
  | { kind: "markdown-suffix"; target: URL }
  | { kind: "markdown-accept" };

export function prefersJson(accept: string | null): boolean {
  if (!accept) return false;

  const jsonQuality = getAcceptedQuality(accept, "application/json");
  const htmlQuality = getAcceptedQuality(accept, "text/html");

  return jsonQuality > 0 && jsonQuality >= htmlQuality;
}

const representableTypes = ["text/html", "text/markdown", "application/json"] as const;

export function acceptsSupportedRepresentation(accept: string | null): boolean {
  return representableTypes.some((mediaType) => acceptsMediaType(accept, mediaType));
}

export function prefersHtml(accept: string | null): boolean {
  return acceptsMediaType(accept, "text/html", { explicitOnly: true });
}

export function selectRepresentation(url: URL, accept: string | null): Representation {
  if (url.pathname.endsWith(".md")) {
    const target = new URL(url);
    target.pathname = pagePathOfTwin(target.pathname);

    return { kind: "markdown-suffix", target };
  }

  if (prefersMarkdown(accept)) return { kind: "markdown-accept" };

  return { kind: "html" };
}

export function appendVaryValue(headers: Headers, value: string): void {
  const values = (headers.get("Vary") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (!values.some((existing) => existing.toLowerCase() === value.toLowerCase())) {
    values.push(value);
  }

  headers.set("Vary", values.join(", "));
}
