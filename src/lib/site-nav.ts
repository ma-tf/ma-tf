import { previews } from "@lib/feature-flags";

type SiteNavLink = { label: string; href: string };

const sections = [
  { label: "Blog", href: "/blog", explore: true },
  { label: "Projects", href: "/projects", explore: false },
  { label: "Photography", href: "/photography", explore: true },
  { label: "Vignettes", href: "/vignettes", explore: true },
  { label: "Graphics", href: "/graphics", explore: previews.graphics },
  { label: "Music", href: "/music", explore: true },
];

export const sectionPaths: readonly string[] = sections.map(({ href }) => href);

export const exploreLinks: SiteNavLink[] = sections
  .filter((section) => section.explore)
  .map(({ label, href }) => ({ label, href }));

export const siteNavLinks: SiteNavLink[] = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "CV", href: "/cv" },
  ...exploreLinks,
  { label: "Contact", href: "/contact" },
  { label: "Developers", href: "/developers" },
  { label: "Privacy", href: "/privacy" },
];
