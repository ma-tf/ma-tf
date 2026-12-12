import { flagIn } from "@lib/server/node-flags";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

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

const entry = process.argv[1];
const runAsScript = entry ? import.meta.url === pathToFileURL(entry).href : false;
const { mode } = parseArgs({
  options: { mode: { type: "string", default: "production" } },
  strict: false,
}).values;
const privacyMode =
  runAsScript &&
  flagIn("PUBLIC_PRIVACY_MODE", String(mode), fileURLToPath(new URL("../", import.meta.url)));
const reuseCachedPdf =
  runAsScript && !privacyMode && process.env.CV_PDF_CACHE_HIT === "true" && existsSync(outputPath);

if (privacyMode) {
  await rm(outputPath, { force: true });
  console.log(`Privacy mode hides the CV; removed ${outputPath}.`);
}

if (reuseCachedPdf) console.log(`Reused cached ${outputPath}.`);

if (runAsScript && !privacyMode && !reuseCachedPdf) {
  const server = await startDevServer();

  try {
    await server.sitemap();
    const browser = await chromium.launch(process.env.CI ? { channel: "chrome" } : {});

    try {
      const page = await browser.newPage();
      await page.emulateMedia({ media: "print" });
      const cvUrl = new URL("/cv", server.origin).href;
      const response = await page.goto(cvUrl, { waitUntil: "networkidle" });
      if (!response?.ok()) throw new Error(`Could not render /cv (${response?.status()})`);
      await page.evaluate(() => document.fonts.ready);

      const pdf = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: { top: "16mm", right: "16mm", bottom: "16mm", left: "16mm" },
      });
      await mkdir(publicDirectory, { recursive: true });
      await writeFile(outputPath, pdf);
      console.log(`Wrote ${outputPath} (${pdf.byteLength} bytes).`);
    } finally {
      await browser.close();
    }
  } finally {
    await server.stop();
  }
}
