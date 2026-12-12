import type { Browser, Page } from "playwright";

import { chromium } from "playwright";

const DEV_RELAY_PORT = "8799";
const SENDER = { width: 1440, height: 900 };
const RECEIVER = { width: 800, height: 900 };
const FRACTION = { x: 0.25, y: 0.5 };
// Pointer parallax eases an anchor for a second or two after the pointer stops.
const SETTLE_MS = 3000;

const [base = "http://127.0.0.1:4321", ...flags] = process.argv.slice(2);
const flag = (name: string) =>
  flags.find((item) => item.startsWith(`--${name}=`))?.split("=")[1] ?? undefined;
const relayPort = flag("relay-port");
const path = flag("path") ?? "/privacy";
const nextPath = flag("next") ?? "/about";

async function open(browser: Browser, viewport: typeof SENDER) {
  const context = await browser.newContext({ viewport });
  // Lets the probe reach a relay on another port when the default one is taken.
  if (relayPort && relayPort !== DEV_RELAY_PORT) {
    await context.addInitScript(
      ([from, to]) => {
        const Native = window.WebSocket;
        window.WebSocket = class extends Native {
          constructor(url: string | URL, protocols?: string | string[]) {
            super(String(url).replace(`:${from}/`, `:${to}/`), protocols);
          }
        };
      },
      [DEV_RELAY_PORT, relayPort],
    );
  }
  const page = await context.newPage();
  const sockets: string[] = [];
  page.on("websocket", (socket) => sockets.push(socket.url()));
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  return { page, sockets };
}

async function dot(page: Page) {
  const locator = page.locator("[data-live-cursor]:not([hidden])");
  if ((await locator.count()) === 0) return null;
  const box = await locator.first().boundingBox();
  return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function anchorBox(page: Page) {
  const box = await page.locator("[data-cursor-anchor]").first().boundingBox();
  if (!box) throw new Error("No cursor anchor on the page");
  return box;
}

async function pointAt(page: Page, fraction: typeof FRACTION) {
  const box = await anchorBox(page);
  return { x: box.x + fraction.x * box.width, y: box.y + fraction.y * box.height };
}

async function fractionAt(page: Page, point: typeof FRACTION) {
  const box = await anchorBox(page);
  return { x: (point.x - box.x) / box.width, y: (point.y - box.y) / box.height };
}

const browser = await chromium.launch();
try {
  const sender = await open(browser, SENDER);
  const receiver = await open(browser, RECEIVER);
  await sender.page.waitForTimeout(1000);

  const target = await pointAt(sender.page, FRACTION);
  await sender.page.mouse.move(target.x - 40, target.y - 40);
  await sender.page.mouse.move(target.x, target.y, { steps: 5 });
  await receiver.page.waitForTimeout(SETTLE_MS);
  const settled = await fractionAt(sender.page, target);
  const expected = await pointAt(receiver.page, settled);
  const landed = await dot(receiver.page);

  await receiver.page.mouse.wheel(0, 120);
  await receiver.page.waitForTimeout(400);
  const expectedAfterScroll = await pointAt(receiver.page, await fractionAt(sender.page, target));
  const afterScroll = await dot(receiver.page);

  await sender.page.locator(`a[href="${nextPath}"]:visible`).first().click();
  await sender.page.waitForURL(`**${nextPath}`);
  await sender.page.waitForTimeout(800);
  const afterSenderLeft = await dot(receiver.page);

  const report = {
    senderFraction: settled,
    landed,
    expected,
    offPx: landed && Math.hypot(landed.x - expected.x, landed.y - expected.y),
    afterScroll,
    expectedAfterScroll,
    scrollOffPx:
      afterScroll &&
      Math.hypot(afterScroll.x - expectedAfterScroll.x, afterScroll.y - expectedAfterScroll.y),
    goneAfterSenderLeft: afterSenderLeft === null,
    senderSockets: sender.sockets,
    receiverSockets: receiver.sockets,
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
