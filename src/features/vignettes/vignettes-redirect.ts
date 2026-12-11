type VignetteListing = { slug: string; order: number; enabled: boolean };

export const vignettesPath = "/vignettes";

export function enabledVignettes<T extends VignetteListing>(vignettes: readonly T[]): T[] {
  return vignettes.filter(({ enabled }) => enabled).toSorted((a, b) => a.order - b.order);
}

export function vignettesRedirect(vignettes: readonly VignetteListing[]) {
  const [first] = enabledVignettes(vignettes);
  if (!first) throw new Error(`No enabled vignette for ${vignettesPath} to redirect to`);

  return {
    [vignettesPath]: { status: 301, destination: `${vignettesPath}/${first.slug}` },
  } as const;
}
