export const apiPaths: ReadonlySet<string> = new Set([
  "/api/hits",
  "/api/presence",
  "/ask",
  "/mcp",
]);

export function isApiPath(pathname: string): boolean {
  return apiPaths.has(pathname);
}
