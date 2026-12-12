import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

import {
  argvIfRunDirectly,
  formatHelp,
  parseArgs,
  readValue,
  readValues,
} from "@/scripts/argv.mts";

type Size = { width: number; height: number };

export type Route = {
  name: string;
  path: string;
  check: "page" | "title" | "palette";
};

export type Case = { route: Route; size: Size };

type Box = { top: number; bottom: number; left: number; right: number };

export type Measurement = {
  scrollWidth: number;
  clientWidth: number;
  title?: { text: Box; header: Box; cue: Box | null } | null;
  palette?: Box | null;
};

type Outcome = { case: Case; failures: string[] };

export const SIZES: readonly Size[] = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 640, height: 480 },
  { width: 1280, height: 800 },
];

export const ROUTES: readonly Route[] = [
  { name: "home", path: "/", check: "page" },
  { name: "greeting", path: "/greeting", check: "page" },
  { name: "about", path: "/about", check: "title" },
  { name: "contact", path: "/contact", check: "title" },
  { name: "privacy", path: "/privacy", check: "title" },
  { name: "developers", path: "/developers", check: "title" },
  { name: "blog", path: "/blog", check: "page" },
  { name: "palette", path: "/", check: "palette" },
];

// Sub-pixel layout rounding must not read as an overflow.
const TOLERANCE = 0.5;

function formatSize(size: Size): string {
  return `${size.width}x${size.height}`;
}

export function parseSize(value: string): Size {
  const match = value.match(/^(\d+)x(\d+)$/);
  if (!match) throw new Error(`A size must look like 390x844, got "${value}"`);
  return { width: Number(match[1]), height: Number(match[2]) };
}

export function buildMatrix(
  routes: readonly Route[],
  sizes: readonly Size[],
  filter: { routes: string[]; sizes: string[] } = { routes: [], sizes: [] },
): Case[] {
  const unknownRoute = filter.routes.find((name) => !routes.some((route) => route.name === name));
  if (unknownRoute) {
    throw new Error(
      `Unknown route "${unknownRoute}"; expected one of ${routes.map((r) => r.name).join(", ")}`,
    );
  }
  const wantedSizes = filter.sizes.map((value) => formatSize(parseSize(value)));
  const chosenRoutes = filter.routes.length
    ? routes.filter((route) => filter.routes.includes(route.name))
    : routes;
  const chosenSizes = wantedSizes.length ? wantedSizes.map(parseSize) : sizes;
  return chosenRoutes.flatMap((route) => chosenSizes.map((size) => ({ route, size })));
}

export function shotName(entry: Case): string {
  return `${entry.route.name}-${formatSize(entry.size)}.png`;
}

function px(value: number): string {
  return `${Math.round(value * 10) / 10}px`;
}

const CHECKS: Record<Route["check"], (measured: Measurement, size: Size) => string[]> = {
  page: () => [],
  title: ({ title }, { height }) => {
    if (!title) return ["title: no .title-fit inside a header"];
    const bottom = title.text.bottom;
    return [
      bottom > title.header.bottom + TOLERANCE &&
        `title: bottom ${px(bottom)} below header bottom ${px(title.header.bottom)}`,
      bottom > height + TOLERANCE && `title: bottom ${px(bottom)} below viewport ${height}px`,
      title.cue &&
        bottom > title.cue.top + TOLERANCE &&
        `title: bottom ${px(bottom)} covers scroll cue at ${px(title.cue.top)}`,
    ].filter((failure): failure is string => typeof failure === "string");
  },
  palette: ({ palette: box }, { width, height }) => {
    if (!box) return ["palette: did not open"];
    const outside = [
      box.top < -TOLERANCE && `top ${px(box.top)}`,
      box.left < -TOLERANCE && `left ${px(box.left)}`,
      box.bottom > height + TOLERANCE && `bottom ${px(box.bottom)} > ${height}px`,
      box.right > width + TOLERANCE && `right ${px(box.right)} > ${width}px`,
    ].filter((failure): failure is string => typeof failure === "string");
    return outside.length ? [`palette: outside viewport (${outside.join(", ")})`] : [];
  },
};

export function assess(entry: Case, measured: Measurement): string[] {
  const scroll =
    measured.scrollWidth > measured.clientWidth + TOLERANCE
      ? [`horizontal scroll: ${measured.scrollWidth}px wide in ${measured.clientWidth}px`]
      : [];
  return [...scroll, ...CHECKS[entry.route.check](measured, entry.size)];
}

export function formatTable(outcomes: readonly Outcome[], sizes: readonly Size[]): string {
  const routes = [...new Set(outcomes.map((outcome) => outcome.case.route.name))];
  const labels = sizes.map(formatSize);
  const header = ["route", ...labels];
  const rows = routes.map((route) => [
    route,
    ...labels.map((label) => {
      const outcome = outcomes.find(
        (entry) => entry.case.route.name === route && formatSize(entry.case.size) === label,
      );
      if (!outcome) return "-";
      return outcome.failures.length ? "FAIL" : "pass";
    }),
  ]);
  const widths = header.map((_, index) =>
    Math.max(...[header, ...rows].map((row) => (row[index] ?? "").length)),
  );
  const line = (row: string[]) =>
    `| ${row.map((value, index) => value.padEnd(widths[index] ?? 0)).join(" | ")} |`;
  const rule = `| ${widths.map((size) => "-".repeat(size)).join(" | ")} |`;
  return [line(header), rule, ...rows.map(line)].join("\n");
}

export function formatFailures(outcomes: readonly Outcome[]): string {
  return outcomes
    .filter((outcome) => outcome.failures.length)
    .flatMap((outcome) =>
      outcome.failures.map(
        (failure) => `${outcome.case.route.name} @ ${formatSize(outcome.case.size)}: ${failure}`,
      ),
    )
    .join("\n");
}

const OPTIONS = [
  {
    name: "--out",
    placeholder: "<dir>",
    description: "Directory for the <route>-<width>x<height>.png screenshots (required)",
  },
  {
    name: "--route",
    placeholder: "<name>",
    description: `Limit to a route, repeatable: ${ROUTES.map((route) => route.name).join(", ")}`,
  },
  {
    name: "--size",
    placeholder: "<width>x<height>",
    description: "Limit to a size, repeatable; any size is allowed",
  },
];

const HELP = formatHelp(
  "node --import ./scripts/alias-loader.mjs scripts/viewport-sweep.mts <base-url> --out=<dir> [options]",
  OPTIONS,
);

const argv = argvIfRunDirectly(import.meta.url, HELP);
if (argv) {
  const args = parseArgs(argv, OPTIONS, HELP);
  const [base] = args.positionals;
  if (!base) throw new Error(`A base URL is required\n\n${HELP}`);
  const out = readValue(args, "--out");
  if (!out) throw new Error(`--out is required\n\n${HELP}`);

  const matrix = buildMatrix(ROUTES, SIZES, {
    routes: readValues(args, "--route"),
    sizes: readValues(args, "--size"),
  });
  const sizes = [...new Map(matrix.map((entry) => [formatSize(entry.size), entry.size])).values()];
  await mkdir(out, { recursive: true });

  const browser = await chromium.launch();
  const outcomes: Outcome[] = [];
  try {
    for (const entry of matrix) {
      const context = await browser.newContext({ viewport: entry.size, reducedMotion: "reduce" });
      const page = await context.newPage();
      try {
        await page.goto(new URL(entry.route.path, base).href, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        // Astro drops `ssr` once an island hydrates; `client-render-time` is set only in dev.
        await page
          .waitForFunction(
            () =>
              [...document.querySelectorAll('astro-island[client="load"]')].every(
                (island) => !island.hasAttribute("ssr"),
              ),
            null,
            { timeout: 8000 },
          )
          .catch(() => {});
        await page.waitForTimeout(250);

        if (entry.route.check === "palette") {
          await page.keyboard.press("Control+k");
          await page
            .locator('[data-slot="dialog-content"][role="dialog"]')
            .waitFor({ timeout: 5000 })
            .catch(() => {});
          await page.waitForTimeout(300);
        }

        const measured = await page.evaluate((check): Measurement => {
          const box = ({ top, bottom, left, right }: DOMRect) => ({ top, bottom, left, right });
          const measure: Record<Route["check"], () => Partial<Measurement>> = {
            page: () => ({}),
            title: () => {
              const title = document.querySelector("header .title-fit");
              const header = title?.closest("header");
              if (!title || !header) return { title: null };
              // Glyphs can overflow the h1 box, so measure the visible text.
              const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
              const rects: DOMRect[] = [];
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                const range = document.createRange();
                range.selectNodeContents(node);
                if (!node.parentElement?.closest(".sr-only")) rects.push(...range.getClientRects());
              }
              const cue = header.querySelector(".animate-scroll-cue");
              const cueVisible = cue && getComputedStyle(cue).display !== "none";
              return {
                title: {
                  text: {
                    ...box(title.getBoundingClientRect()),
                    top: Math.min(...rects.map((rect) => rect.top)),
                    bottom: Math.max(...rects.map((rect) => rect.bottom)),
                  },
                  header: box(header.getBoundingClientRect()),
                  cue: cueVisible ? box(cue.getBoundingClientRect()) : null,
                },
              };
            },
            palette: () => {
              const dialog = document.querySelector('[data-slot="dialog-content"][role="dialog"]');
              return { palette: dialog && box(dialog.getBoundingClientRect()) };
            },
          };
          return {
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            ...measure[check](),
          };
        }, entry.route.check);
        await page.screenshot({ path: join(out, shotName(entry)) });
        outcomes.push({ case: entry, failures: assess(entry, measured) });
      } catch (error) {
        outcomes.push({ case: entry, failures: [`error: ${(error as Error).message}`] });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  console.log(formatTable(outcomes, sizes));
  const failures = formatFailures(outcomes);
  if (failures) console.log(`\n${failures}`);
  console.log(`\nScreenshots: ${out}`);
  process.exitCode = failures ? 1 : 0;
}
