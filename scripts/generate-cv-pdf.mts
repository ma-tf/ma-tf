import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type Browser, chromium } from "playwright";

import { startDevServer } from "@/scripts/dev-server.mts";

const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));
const outputPath = fileURLToPath(new URL("../public/cv.pdf", import.meta.url));
const renderOnlyAskKeys = {
  TYPESAFE_API_KEY: "render-only",
  OPENAI_API_KEY: "render-only",
};

for (const [name, value] of Object.entries(renderOnlyAskKeys)) {
  process.env[name] ??= value;
}

function cachedPdfIsReusable(): boolean {
  return process.env.CV_PDF_CACHE_HIT === "true" && existsSync(outputPath);
}

function launchBrowser(): Promise<Browser> {
  return chromium.launch(process.env.CI ? { channel: "chrome" } : {});
}

async function printCv(browser: Browser, origin: string): Promise<Buffer> {
  const page = await browser.newPage();
  await page.emulateMedia({ media: "print" });
  const response = await page.goto(new URL("/cv", origin).href, { waitUntil: "networkidle" });
  if (!response?.ok()) throw new Error(`Could not render /cv (${response?.status()})`);
  await page.evaluate(() => document.fonts.ready);

  return page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "16mm", right: "16mm", bottom: "16mm", left: "16mm" },
  });
}

async function renderPdf(origin: string): Promise<void> {
  const browser = await launchBrowser();

  try {
    const pdf = await printCv(browser, origin);
    await mkdir(publicDirectory, { recursive: true });
    await writeFile(outputPath, pdf);
    console.log(`Wrote ${outputPath} (${pdf.byteLength} bytes).`);
  } finally {
    await browser.close();
  }
}

async function main(): Promise<void> {
  if (cachedPdfIsReusable()) {
    console.log(`Reused cached ${outputPath}.`);
    return;
  }

  const server = await startDevServer();

  try {
    await server.sitemap();
    await renderPdf(server.origin);
  } finally {
    await server.stop();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
