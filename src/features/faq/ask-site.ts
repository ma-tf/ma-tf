import { apiOrigin } from "@lib/feature-flags";
import { siteUrl } from "@lib/site";

export type AskSource = { title: string; url: string };

export type AskAnswer =
  | { kind: "answer"; text: string; sources: AskSource[] }
  | { kind: "refusal"; text: string };

const REFUSAL_TEXT =
  "I can only answer from what's published on this site, and that isn't covered. Try asking about my work or my writing.";

const THROTTLED_TEXT = "That's a lot of questions at once. Give it a minute and try again.";

type Document =
  | { results: [{ text: string }, ...{ name: string; url: string }[]] }
  | { error: { code: string } };

function normalisePath(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

export function sitePath(url: string): string {
  if (!URL.canParse(url)) return url;

  const parsed = new URL(url);
  return parsed.origin === siteUrl ? parsed.href.slice(parsed.origin.length) : url;
}

export async function askSite(question: string, signal: AbortSignal): Promise<AskAnswer> {
  const response = await fetch(`${apiOrigin ?? ""}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: { text: question }, prefer: { mode: "summarize" } }),
    signal,
  });

  if (response.status === 429) return { kind: "refusal", text: THROTTLED_TEXT };

  if (!response.ok) throw new Error(`Ask failed with ${response.status}`);

  const body = (await response.json()) as Document;

  if ("error" in body) {
    if (body.error.code === "NO_RESULTS") return { kind: "refusal", text: REFUSAL_TEXT };

    throw new Error(`Ask failed with ${body.error.code}`);
  }

  const [summary, ...pages] = body.results;

  return {
    kind: "answer",
    text: summary.text,
    sources: pages
      .filter(({ url }) => {
        if (typeof window === "undefined" || typeof window.location === "undefined") return true;

        try {
          return (
            normalisePath(new URL(url, window.location.origin).pathname) !==
            normalisePath(window.location.pathname)
          );
        } catch {
          return true;
        }
      })
      .map(({ name, url }) => ({ title: name, url: sitePath(url) })),
  };
}
