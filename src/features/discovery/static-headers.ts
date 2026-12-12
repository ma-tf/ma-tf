import { markdownMediaType, representationMap } from "../discovery/representations.ts";

export type StaticHeaderInputs = {
  security: Readonly<Record<string, string>>;
  linkHeader: string;
  resources: readonly { path: string; type: string }[];
};

type StaticHeaders = StaticHeaderInputs & {
  pages: readonly string[];
  csp: { name: string; value: string };
};

export const staticHeaderInputsPath = "/_static-header-inputs.json";

const buildAssetCache = {
  "Cache-Control": "public, max-age=31536000, immutable",
  "Netlify-CDN-Cache-Control": "public, s-maxage=31536000, immutable",
};

function block(path: string, headers: Readonly<Record<string, string>>): string {
  return [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`), ""].join(
    "\n",
  );
}

export function staticHeaders({
  security,
  linkHeader,
  resources,
  pages,
  csp,
}: StaticHeaders): string {
  const representationsOf = representationMap(resources);
  const discovery = { Link: linkHeader, Vary: "Accept" };

  const pageBlocks = pages.flatMap((path) => {
    const representations = representationsOf(path);
    if (representations.kind !== "page") {
      throw new Error(
        `The built page ${path} is not a page in the representation map but a ${representations.kind}`,
      );
    }

    return [
      block(path, discovery),
      block(representations.twin, { "Content-Type": markdownMediaType, ...discovery }),
    ];
  });

  const resourceBlocks = resources.flatMap(({ path }) => {
    const representations = representationsOf(path);

    return representations.kind === "resource" && representations.mediaType
      ? [block(path, { "Content-Type": representations.mediaType })]
      : [];
  });

  return [
    block("/*", { ...security, [csp.name]: csp.value }),
    block("/_astro/*", buildAssetCache),
    ...pageBlocks,
    ...resourceBlocks,
  ].join("\n");
}
