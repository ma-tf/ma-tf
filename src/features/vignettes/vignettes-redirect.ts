import vignettes from "../../content/vignettes.json" with { type: "json" };

type VignetteListing = { slug: string; order: number; enabled: boolean };

export const vignettesPath = "/vignettes";

export function enabledVignettes<T extends VignetteListing>(listings: readonly T[]): T[] {
  return listings.filter(({ enabled }) => enabled).toSorted((a, b) => a.order - b.order);
}

export function vignettesRedirect(listings: readonly VignetteListing[]) {
  const [first] = enabledVignettes(listings);
  if (!first) throw new Error(`No enabled vignette for ${vignettesPath} to redirect to`);

  return {
    [vignettesPath]: { status: 301, destination: `${vignettesPath}/${first.slug}` },
  } as const;
}

export function linkTarget(path: string): string {
  return path === vignettesPath ? vignettesRedirect(vignettes)[vignettesPath].destination : path;
}
