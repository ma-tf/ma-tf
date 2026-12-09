function headField(html: string, pattern: RegExp): string | undefined {
  return html.match(pattern)?.[1]?.trim() || undefined;
}

export async function htmlToMarkdown(html: string): Promise<string> {
  const { default: TurndownService } = await import("turndown");
  const title = headField(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  let frontmatter = "";

  if (title) {
    const fields = [`title: ${JSON.stringify(title)}`];
    const description = headField(html, /<meta[^>]*\bname="description"[^>]*\bcontent="([^"]*)"/i);
    if (description) fields.push(`description: ${JSON.stringify(description)}`);
    const canonical = headField(html, /<link[^>]*\brel="canonical"[^>]*\bhref="([^"]*)"/i);
    if (canonical) fields.push(`canonical: ${canonical}`);

    frontmatter = `---\n${fields.join("\n")}\n---\n\n`;
  }

  const body = (html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "");

  const service = new TurndownService();
  service.remove((node) => node.nodeType === 1 && node.hasAttribute("data-markdown-skip"));
  return frontmatter + service.turndown(body);
}
