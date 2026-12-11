export function markdownTwinPath(pagePath: string): string {
  return `${pagePath.replace(/\/+$/, "") || "/index"}.md`;
}

export function pagePathOfTwin(twinPath: string): string {
  return twinPath === "/index.md" ? "/" : twinPath.slice(0, -".md".length) || "/";
}
