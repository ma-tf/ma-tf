import { siteUrl } from "@features/discovery/catalog";
import { cvPath, cvPublished } from "@lib/cv";
import { withOwnerName } from "@lib/owner";
import { mcpServerPagePath, pageOf } from "@lib/page-inventory";
import { profile } from "@lib/profile";

export const siteIdentity = {
  name: profile.name,
  homeTitle: `${profile.name} | Personal Website`,
  description: profile.description,
  jobTitle: profile.title,
  email: profile.email,
  github: profile.github,
  linkedin: profile.linkedin,
  bandcamp: profile.bandcamp,
  addressCountry: "LU",
  ogImagePath: "graphics/old house.png",
} as const;

export const service = {
  name: "Full-stack software development",
  description:
    "I build across the full stack, from interfaces and APIs to infrastructure and databases, with TypeScript, React, Go, SQL, Azure, Kubernetes, and OpenTofu.",
  contactPath: "/contact",
} as const;

const pageDescriptions: Record<string, string> = {
  "/": `The personal site of ${profile.name}, a full-stack developer, collecting his software projects, writing, photography, graphics, and music.`,
  "/about": `About ${profile.name}, a full-stack developer, and the work and interests collected on this site.`,
  "/blog": "Writing about web development, creative coding, and things learned along the way.",
  "/contact": `How to contact ${profile.name} about his work, projects, or professional experience.`,
  ...(cvPublished && {
    [cvPath]: `The curriculum vitae of ${profile.name}: professional experience, technical strengths, projects, and education.`,
  }),
  "/developers":
    "The machine-readable interface of m4t.tf: its discovery resources, API behaviour, errors, and versioning for developers and agents.",
  [mcpServerPagePath]:
    "The m4t.tf MCP server: its Streamable HTTP endpoint, the ask_site tool, the resources it serves, its rate limit, and how to connect a client.",
  "/graphics": `Graphic design and visual work by ${profile.name}.`,
  "/music": `Music by ${profile.name}, including DJ recordings and released tracks, with notes on how they were made.`,
  "/photography": `Photography by ${profile.name} of quiet, overlooked places, shot on film and digital cameras.`,
  "/privacy":
    "How m4t.tf handles privacy: no first-party analytics or tracking, and the third-party services embedded in some pages.",
  "/vignettes": `Short films and video vignettes by ${profile.name}.`,
};

export function pageNameFor(pathname: string): string | undefined {
  return pageOf(pathname)?.label;
}

export function pageDescriptionFor(pathname: string): string | undefined {
  const page = pageOf(pathname);
  return page && pageDescriptions[page.path];
}

export function siteJsonLd(
  imageUrl: string,
  pathname = "/",
  faqAnswers: { question: string; text: string }[] = [],
) {
  const personId = `${siteUrl}/#person`;
  const canonicalUrl = new URL(pathname, `${siteUrl}/`).href;
  const isHome = canonicalUrl === `${siteUrl}/`;
  const breadcrumbs = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: `${siteUrl}/`,
    },
  ];

  const page = pageOf(pathname);
  const parent = page?.kind === "supplementary" && page.parent ? pageOf(page.parent) : undefined;
  for (const crumb of [parent, page]) {
    if (!crumb || crumb.kind === "homepage") continue;
    breadcrumbs.push({
      "@type": "ListItem",
      position: breadcrumbs.length + 1,
      name: crumb.label,
      item: `${siteUrl}${crumb.path}`,
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: siteIdentity.name,
        alternateName: siteIdentity.homeTitle.replace(" | ", " "),
        description: siteIdentity.description,
        publisher: { "@id": personId },
      },
      {
        "@type": "Person",
        "@id": personId,
        name: siteIdentity.name,
        description: siteIdentity.description,
        url: siteUrl,
        email: siteIdentity.email,
        jobTitle: siteIdentity.jobTitle,
        sameAs: [siteIdentity.github, siteIdentity.linkedin, siteIdentity.bandcamp].filter(
          (url) => url !== undefined,
        ),
        image: imageUrl,
        address: {
          "@type": "PostalAddress",
          addressCountry: siteIdentity.addressCountry,
        },
      },
      ...(isHome
        ? [
            {
              "@type": "FAQPage",
              "@id": `${siteUrl}/#faq`,
              mainEntity: faqAnswers.map((faq) => ({
                "@type": "Question",
                name: faq.question,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: withOwnerName(faq.text),
                },
              })),
            },
            {
              "@type": "Service",
              "@id": `${siteUrl}/#service`,
              name: service.name,
              description: service.description,
              serviceType: service.name,
              provider: { "@id": personId },
              url: `${siteUrl}${service.contactPath}`,
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        "@id": `${canonicalUrl}#breadcrumb`,
        itemListElement: breadcrumbs,
      },
    ],
  };
}
