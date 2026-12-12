import { siteUrl } from "@features/discovery/catalog";
import {
  pageDescriptionFor,
  pageNameFor,
  service,
  siteIdentity,
  siteJsonLd,
} from "@features/seo/site-metadata";
import { askToolName } from "@lib/server/rate-limits";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  askEnabled: true,
}));

type Node = Record<string, unknown>;

const faqAnswers = [
  { question: "Who am I?", text: "A fixture answer." },
  { question: "How can you contact me?", text: "Another fixture answer." },
];

function graphFor(pathname = "/"): Node[] {
  return siteJsonLd(`${siteUrl}/graphics/old house.png`, pathname, faqAnswers)[
    "@graph"
  ] as unknown as Node[];
}

function nodeOfType(nodes: Node[], type: string): Node {
  const node = nodes.find((candidate) => candidate["@type"] === type);

  if (!node) throw new Error(`No node of type "${type}"`);

  return node;
}

describe("siteJsonLd", () => {
  const imageUrl = `${siteUrl}/graphics/old house.png`;

  it("declares website and person nodes with stable ids", () => {
    const [website, person] = graphFor();
    expect(website?.["@type"]).toBe("WebSite");
    expect(person?.["@type"]).toBe("Person");
    expect(website?.["@id"]).toBe(`${siteUrl}/#website`);
    expect(person?.["@id"]).toBe(`${siteUrl}/#person`);
  });

  it("uses the absolute site url for the identity nodes", () => {
    const [website, person] = graphFor();
    expect(website?.["url"]).toBe(siteUrl);
    expect(person?.["url"]).toBe(siteUrl);
  });

  it("describes the person with the image, authority profiles, and a country-only address", () => {
    const person = nodeOfType(graphFor(), "Person");
    expect(person["image"]).toBe(imageUrl);
    expect(person["sameAs"]).toEqual([
      siteIdentity.github,
      siteIdentity.linkedin,
      siteIdentity.bandcamp,
    ]);
    expect(person["address"]).toEqual({
      "@type": "PostalAddress",
      addressCountry: siteIdentity.addressCountry,
    });
  });

  it("links the website to the person", () => {
    const website = nodeOfType(graphFor(), "WebSite");
    expect(website["publisher"]).toEqual({ "@id": `${siteUrl}/#person` });
  });

  it("adds FAQ, service, and breadcrumb nodes to the homepage", () => {
    expect(graphFor().map((node) => node["@type"])).toEqual([
      "WebSite",
      "Person",
      "FAQPage",
      "Service",
      "BreadcrumbList",
    ]);
  });

  it("omits FAQ and service nodes away from the homepage", () => {
    expect(graphFor("/about").map((node) => node["@type"])).toEqual([
      "WebSite",
      "Person",
      "BreadcrumbList",
    ]);
  });

  it("mirrors the supplied FAQ answers", () => {
    const mainEntity = nodeOfType(graphFor(), "FAQPage")["mainEntity"] as Node[];
    expect(mainEntity.map((entry) => entry["name"])).toEqual(
      faqAnswers.map((answer) => answer.question),
    );
    expect(mainEntity[0]?.["acceptedAnswer"]).toEqual({
      "@type": "Answer",
      text: faqAnswers[0]?.text,
    });
  });

  it("describes the service with the person as provider", () => {
    const serviceNode = nodeOfType(graphFor(), "Service");
    expect(serviceNode["serviceType"]).toBe(service.name);
    expect(serviceNode["provider"]).toEqual({ "@id": `${siteUrl}/#person` });
    expect(serviceNode["url"]).toBe(`${siteUrl}${service.contactPath}`);
  });

  it("builds breadcrumbs from parent sections and pages and skips dynamic slugs", () => {
    expect(nodeOfType(graphFor(), "BreadcrumbList")["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
    ]);

    expect(nodeOfType(graphFor("/about"), "BreadcrumbList")["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "About", item: `${siteUrl}/about` },
    ]);

    expect(
      nodeOfType(graphFor("/posts/20260908-1-llms-are-tactical-programmers"), "BreadcrumbList")[
        "itemListElement"
      ],
    ).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${siteUrl}/blog` },
    ]);

    expect(nodeOfType(graphFor("/blog/design"), "BreadcrumbList")["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${siteUrl}/blog` },
    ]);

    expect(nodeOfType(graphFor("/projects"), "BreadcrumbList")["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "Projects", item: `${siteUrl}/projects` },
    ]);

    expect(nodeOfType(graphFor("/developers/mcp"), "BreadcrumbList")["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "Developers", item: `${siteUrl}/developers` },
      { "@type": "ListItem", position: 3, name: "MCP server", item: `${siteUrl}/developers/mcp` },
    ]);

    expect(nodeOfType(graphFor("/nothing-here"), "BreadcrumbList")["itemListElement"]).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
    ]);
  });
});

const NAMED_PATHS = {
  "/about": "About",
  "/blog": "Blog",
  "/blog/design": "Blog",
  "/posts/20260908-1-llms-are-tactical-programmers": "Blog",
  "/contact": "Contact",
  "/cv": "CV",
  "/developers": "Developers",
  "/developers/mcp": "MCP server",
  "/graphics": "Graphics",
  "/music": "Music",
  "/photography": "Photography",
  "/privacy": "Privacy",
  "/projects": "Projects",
  "/vignettes": "Vignettes",
  "/vignettes/bolex": "Vignettes",
};

describe("pageNameFor", () => {
  it("names every inventory page and its dynamic children", () => {
    for (const [path, name] of Object.entries(NAMED_PATHS)) expect(pageNameFor(path)).toBe(name);
  });

  it("names the mapped sections, including dynamic children", () => {
    expect(pageNameFor("/about")).toBe("About");
    expect(pageNameFor("/developers")).toBe("Developers");
    expect(pageNameFor("/vignettes/bolex")).toBe("Vignettes");
    expect(pageNameFor("/posts/20260908-1-llms-are-tactical-programmers")).toBe("Blog");
  });

  it("names the homepage and returns undefined for unknown paths", () => {
    expect(pageNameFor("/")).toBe("Home");
    expect(pageNameFor("/nothing-here")).toBeUndefined();
  });
});

describe("pageDescriptionFor", () => {
  it("describes the mapped sections, including dynamic children", () => {
    expect(pageDescriptionFor("/about")).toContain("Matt Fehrenbach");
    expect(pageDescriptionFor("/developers")).toContain("machine-readable");
    expect(pageDescriptionFor("/developers/mcp")).toContain(`the ${askToolName} tool`);
    expect(pageDescriptionFor("/vignettes/bolex")).toBeDefined();
    expect(pageDescriptionFor("/posts/20260908-1-llms-are-tactical-programmers")).toBe(
      pageDescriptionFor("/blog"),
    );
  });

  it("describes the homepage and returns undefined for unknown paths", () => {
    expect(pageDescriptionFor("/")).toContain("Matt Fehrenbach");
    expect(pageDescriptionFor("/nothing-here")).toBeUndefined();
  });

  it("describes every named page but Projects, and children as their page", () => {
    for (const path of Object.keys(NAMED_PATHS)) {
      if (path === "/projects") expect(pageDescriptionFor(path)).toBeUndefined();
      else expect(pageDescriptionFor(path)?.length).toBeGreaterThan(0);
    }
    expect(pageDescriptionFor("/blog/design")).toBe(pageDescriptionFor("/blog"));
    expect(pageDescriptionFor("/vignettes/bolex")).toBe(pageDescriptionFor("/vignettes"));
  });
});
