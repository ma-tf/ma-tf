import { privacyMode } from "@lib/feature-flags";

export const cvPath = "/cv";

export const cvGuidePath = "/cv/llms.txt";

export const cvPdfPath = "/cv.pdf";

export const cvPublished = !privacyMode;

const siteHost = "m4t.tf";

const markdownLink = /!?\[[^\]]*\]\(([^)\s]*)(?:\s+"[^"]*")?\)/g;

const siteUrlInText = /https?:\/\/m4t\.tf[^\s)`"]*/g;

const emptyListItem = /^\s*(?:[*+-]|\d+\.)?\s*$/;

function isCvPath(path: string): boolean {
  return (
    path === cvPath ||
    path === cvPdfPath ||
    path === `${cvPath}.md` ||
    path.startsWith(`${cvPath}/`)
  );
}

export function isCvUrl(url: string): boolean {
  const parsed = URL.parse(url, `https://${siteHost}`);

  return parsed?.hostname === siteHost && isCvPath(parsed.pathname);
}

export function withoutCvPaths<T>(items: readonly T[], pathOf: (item: T) => string): readonly T[] {
  return cvPublished ? items : items.filter((item) => !isCvPath(pathOf(item)));
}

function withoutCvLine(line: string): string[] {
  const cvLinks = [...line.matchAll(markdownLink)]
    .filter(([, target]) => isCvUrl(target ?? ""))
    .map(([link]) => link);
  const mentionsCv = cvLinks.length > 0 || (line.match(siteUrlInText) ?? []).some(isCvUrl);
  if (!mentionsCv) return [line];

  const linksOnly = emptyListItem.test(line.replace(markdownLink, ""));
  if (!linksOnly) return [];

  const kept = cvLinks.reduce((rest, link) => rest.replace(link, ""), line);
  return emptyListItem.test(kept) ? [] : [kept];
}

export function withoutCv(text: string): string {
  if (cvPublished) return text;

  return text
    .split("\n")
    .flatMap(withoutCvLine)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

export function withoutCvEntries<
  T extends Record<Url | Text, string>,
  Url extends string,
  Text extends string,
>(entries: readonly T[], urlKey: Url, textKey: Text): T[] {
  if (cvPublished) return [...entries];

  return entries
    .filter((entry) => !isCvUrl(entry[urlKey]))
    .map((entry) => ({ ...entry, [textKey]: withoutCv(entry[textKey]) }));
}
