export type Node = {
  type: string;
  name?: string;
  value?: unknown;
  alt?: unknown;
  depth?: number;
  attributes?: unknown[];
  children?: Node[];
};

type File = {
  extname?: string;
  path?: string;
  data?: { astro?: { frontmatter?: { slug?: unknown } } };
};

const contentTypes = new Set([
  "blockquote",
  "code",
  "heading",
  "html",
  "list",
  "mdxJsxFlowElement",
  "paragraph",
  "table",
  "thematicBreak",
]);

function text(node: Node): string {
  if (typeof node.value === "string") return node.value;
  if (typeof node.alt === "string") return node.alt;
  return (node.children ?? []).map(text).join(" ");
}

function wordCount(node: Node): number {
  return text(node).trim().split(/\s+/).filter(Boolean).length;
}

export function postBirdBreakIndex(children: Node[]): number | undefined {
  const content = children.flatMap((node, index) =>
    contentTypes.has(node.type) ? [{ node, index }] : [],
  );
  if (content.length < 3) return undefined;

  const total = content.reduce((sum, { node }) => sum + wordCount(node), 0);
  if (total === 0) return undefined;

  let previous = content[0];
  if (previous === undefined) return undefined;

  let above = 0;
  let best: { index: number; distance: number } | undefined;

  for (const current of content.slice(1)) {
    above += wordCount(previous.node);
    if (previous.node.type !== "heading" && current.node.type !== "heading") {
      const distance = Math.abs(above * 2 - total);
      if (best === undefined || distance < best.distance) best = { index: current.index, distance };
    }
    previous = current;
  }

  return best?.index;
}

export function remarkPostBirdBreak() {
  return function (tree: { children: Node[] }, file: File): void {
    const isMdx = file.extname === ".mdx" || file.path?.endsWith(".mdx") === true;
    const isPublishedPost = isMdx && typeof file.data?.astro?.frontmatter?.slug === "string";

    if (!Array.isArray(tree.children) || !isPublishedPost) return;
    if (
      tree.children.some(
        (node) => node.type === "mdxJsxFlowElement" && node.name === "PostBirdBreak",
      )
    ) {
      return;
    }

    const index = postBirdBreakIndex(tree.children);
    if (index === undefined) return;

    tree.children.splice(index, 0, {
      type: "mdxJsxFlowElement",
      name: "PostBirdBreak",
      attributes: [],
      children: [],
    });
  };
}
