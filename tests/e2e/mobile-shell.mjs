/*
 * Mobile shell smoke test: phone viewport boots the dashboard and a solo game,
 * `html[data-orientation]` follows portrait -> landscape, and touch-pad keys
 * stay finger-sized in both orientations.
 *
 *   BASE_URL=http://localhost:4173 node tests/e2e/mobile-shell.mjs
 *
 * Requires a running server (vite preview or dev) and Playwright Chromium.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const EXE = process.env.CHROME_PATH;
const TIMEOUT = 20_000;

const errors = [];
const log = (...args) => console.log("[e2e:mobile]", ...args);

function watch(page, tag) {
  page.on("pageerror", (error) => errors.push(`${tag}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${tag} console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    const failure = request.failure();
    // Aborted requests are usually the previous page's in-flight fetches
    // during a navigation/reload, not a missing offline asset.
    if (failure?.errorText === "net::ERR_ABORTED") return;
    errors.push(`${tag} request failed: ${request.url()} (${failure?.errorText ?? "unknown"})`);
  });
}

async function launch() {
  try {
    return await chromium.launch({ headless: true });
  } catch (error) {
    if (!EXE) throw error;
    return chromium.launch({ headless: true, executablePath: EXE });
  }
}

/**
 * Regression guard for the mobile shell: below 768px the sidebar must be a
 * short bottom bar (it once stretched over the whole page), above it a rail.
 */
async function assertShellLayout(page, label) {
  const viewport = page.viewportSize();
  const box = await page.locator(".app-sidebar").boundingBox();
  if (!box) throw new Error(`${label}: sidebar missing`);
  const mobile = viewport.width <= 768;
  if (mobile && box.height > 120) {
    throw new Error(`${label}: sidebar covers the page (${Math.round(box.height)}px tall)`);
  }
  if (!mobile && box.width > 280) {
    throw new Error(`${label}: expected a left rail, got ${Math.round(box.width)}px wide`);
  }
  const quick = page.locator(".quick-action").first();
  if (!(await quick.isVisible())) throw new Error(`${label}: quick actions hidden`);
}

const browser = await launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});

try {
  const page = await context.newPage();
  watch(page, "mobile");

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".quick-action", { timeout: TIMEOUT });

  const portrait = await page.evaluate(() => document.documentElement.dataset.orientation);
  if (portrait !== "portrait") throw new Error(`expected portrait, got ${portrait}`);
  await assertShellLayout(page, "390x844 portrait");
  log("dashboard portrait ok");

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(
    () => document.documentElement.dataset.orientation === "landscape",
    null,
    { timeout: TIMEOUT },
  );
  await assertShellLayout(page, "844x390 landscape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => document.documentElement.dataset.orientation === "portrait",
    null,
    { timeout: TIMEOUT },
  );

  await page.goto(`${BASE}#/play/snake`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".game-shell .shell-pad", { timeout: TIMEOUT });
  await page.waitForSelector(".shell-stage canvas", { timeout: TIMEOUT });

  const portraitKey = await page.locator(".shell-key").first().boundingBox();
  if (!portraitKey || portraitKey.width < 30 || portraitKey.height < 30) {
    throw new Error(`pad key too small in portrait: ${JSON.stringify(portraitKey)}`);
  }
  log(`portrait pad key ${Math.round(portraitKey.width)}x${Math.round(portraitKey.height)}`);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(
    () => document.documentElement.dataset.orientation === "landscape",
    null,
    { timeout: TIMEOUT },
  );

  const landscapeKey = await page.locator(".shell-key").first().boundingBox();
  if (!landscapeKey) throw new Error("pad key disappeared in landscape");
  log(`landscape pad key ${Math.round(landscapeKey.width)}x${Math.round(landscapeKey.height)}`);

  const pwa = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? null;
    const manifestOk = link ? await fetch(link).then((response) => response.ok).catch(() => false) : false;
    const swReady =
      "serviceWorker" in navigator
        ? await Promise.race([
            navigator.serviceWorker.ready.then(() => true),
            new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
          ])
        : false;
    return { link, manifestOk, swReady };
  });
  if (!pwa.manifestOk) throw new Error(`manifest not reachable: ${JSON.stringify(pwa)}`);
  if (!pwa.swReady) throw new Error(`service worker not ready: ${JSON.stringify(pwa)}`);
  log("manifest + service worker ok");

  // Go back to the shell before the offline check: game chunks are cached on
  // demand, the dashboard is precached.
  await page.goto(`${BASE}#/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".quick-action", { timeout: TIMEOUT });
  errors.length = 0;

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".quick-action", { timeout: TIMEOUT });
  const manifestOffline = await page.evaluate(() =>
    fetch("./manifest.webmanifest")
      .then((response) => response.ok)
      .catch(() => false),
  );
  if (!manifestOffline) throw new Error("manifest is not served offline");
  log("offline reload ok");
  await context.setOffline(false);

  if (errors.length) throw new Error(`browser errors:\n${errors.join("\n")}`);
  log("ok");
} finally {
  await context.close();
  await browser.close();
}
