import type { PublishedPage } from "@features/ask/published-page";

type GatePage = { url: string; title: string; excerpt: string };

type GateState = { visitor_question: string; published_pages: GatePage[] };

const stateBudget = 48000;

const frontmatter = /^---\n([\s\S]*?)\n---\n?/;

const linkOrImage = /!?\[[^\][]*\]\([^()]*\)/g;

const tagMarker = "\n## Invisible tags\n";

function clip(text: string, budget: number): string {
  if (text.length <= budget) return text;

  const cut = text.slice(0, budget);
  const boundary = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" "));

  return `${cut.slice(0, boundary > 0 ? boundary : budget).trimEnd()}…`;
}

export function pageExcerpt(page: PublishedPage, budget: number): string {
  const field = page.content.match(frontmatter)?.[1]?.match(/^description:\s*(.+)$/m)?.[1];
  let description: string | undefined;

  if (field) {
    try {
      const parsed: unknown = JSON.parse(field);
      if (typeof parsed === "string") description = parsed.trim();
    } catch {
      description = field.trim();
    }
  }

  const lines = page.content.replace(frontmatter, "").split("\n");
  let start = 0;

  while (start < lines.length) {
    let stripped = lines[start]!.trim();

    for (let previous = ""; stripped !== previous;) {
      previous = stripped;
      stripped = stripped.replace(linkOrImage, "");
    }

    if (stripped.trim() !== "") break;

    start += 1;
  }

  const lead = [description, lines.slice(start).join("\n").trim()]
    .filter((part): part is string => Boolean(part))
    .join("\n\n");
  const at = page.content.indexOf(tagMarker);
  const tagBlock = at === -1 ? undefined : page.content.slice(at + 1).trim();

  if (!tagBlock) return clip(lead, budget);

  const room = Math.max(budget - tagBlock.length - 2, 0);

  return `${clip(lead, room)}\n\n${tagBlock}`;
}

export function buildGateState(question: string, pages: PublishedPage[]): GateState {
  const budget = Math.floor(stateBudget / Math.max(pages.length, 1));

  return {
    visitor_question: question,
    published_pages: pages.map((page) => ({
      url: page.url,
      title: page.title,
      excerpt: pageExcerpt(page, budget),
    })),
  };
}
