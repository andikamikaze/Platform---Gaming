/*
 * Two-tab end-to-end proof for a 2P online room (connect-four).
 *
 *   npm run test:e2e
 *
 * Launches Chromium with two isolated browser contexts (so Firebase anonymous
 * auth gives each tab its own uid), creates a room in tab A, joins it in tab B,
 * starts the match and plays a full game to a win. Requires the Vite dev
 * server and a configured .env.local.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const EXE = process.env.CHROME_PATH;
const GAME = "connect-four";
const TIMEOUT = 20_000;

const errors = [];
const log = (...args) => console.log("[e2e]", ...args);

function watch(page, tag) {
  page.on("pageerror", (error) => errors.push(`${tag}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${tag} console: ${message.text()}`);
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

async function chip(page, label) {
  return page.evaluate((wanted) => {
    const chips = [...document.querySelectorAll(".shell-chip")];
    const chip = chips.find((node) =>
      node.querySelector(".shell-chip-label")?.textContent?.trim().toLowerCase().includes(wanted),
    );
    return chip?.querySelector("b")?.textContent?.trim() ?? null;
  }, label);
}

async function waitChip(page, label, expected) {
  await page.waitForFunction(
    ({ wanted, value }) => {
      const chips = [...document.querySelectorAll(".shell-chip")];
      const chip = chips.find((node) =>
        node.querySelector(".shell-chip-label")?.textContent?.trim().toLowerCase().includes(wanted),
      );
      return chip?.querySelector("b")?.textContent?.trim() === value;
    },
    { wanted: label, value: expected },
    { timeout: TIMEOUT },
  );
}

const browser = await launch();
try {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  watch(pageA, "A");
  watch(pageB, "B");

  await pageA.goto(`${BASE}/#/rooms`);
  await pageA.getByPlaceholder("Your name").fill("HostA");
  await pageA.locator("select.input").first().selectOption(GAME);
  await pageA.getByRole("button", { name: "Create room" }).click();
  const roomTitle = pageA.locator("h2", { hasText: "Room " });
  await roomTitle.waitFor({ timeout: TIMEOUT });
  const code = (await roomTitle.textContent())?.replace("Room ", "").trim() ?? "";
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error(`bad room code: ${code}`);
  log("room created", code);

  await pageB.goto(`${BASE}/#/rooms`);
  await pageB.getByPlaceholder("Your name").fill("GuestB");
  await pageB.getByPlaceholder("ABC123").fill(code);
  await pageB.getByRole("button", { name: "Join room" }).click();
  await pageB.locator("h2", { hasText: "Room " }).waitFor({ timeout: TIMEOUT });
  log("guest joined");

  await pageA.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  await pageB.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  await pageA.getByRole("button", { name: "Start match" }).click();
  await pageA.locator('.shell-overlay[data-overlay="room"]').waitFor({ state: "hidden", timeout: TIMEOUT });
  log("match started");

  await waitChip(pageA, "turn", "RED");
  await waitChip(pageB, "turn", "RED");

  // Host (Red, seat 0) wins vertically in column 1; guest fills column 2.
  const moves = [
    [pageA, "1", "BLUE"],
    [pageB, "2", "RED"],
    [pageA, "1", "BLUE"],
    [pageB, "2", "RED"],
    [pageA, "1", "BLUE"],
    [pageB, "2", "RED"],
    [pageA, "1", "OVER"],
  ];
  for (const [page, key, expected] of moves) {
    await page.keyboard.press(key);
    await waitChip(pageA, "turn", expected);
    await waitChip(pageB, "turn", expected);
    log("move", key, "->", expected);
  }

  await pageA.locator('.shell-overlay[data-overlay="dialog-result"]').waitFor({ timeout: TIMEOUT });
  const hostScore = await chip(pageA, "score");
  const guestTurn = await chip(pageB, "turn");
  if (hostScore !== "1W") throw new Error(`expected host score 1W, got ${hostScore}`);
  if (errors.length > 0) throw new Error(`browser errors: ${errors.join(" | ")}`);

  console.log(JSON.stringify({ ok: true, room: code, game: GAME, hostScore, guestTurn }, null, 2));

  // Host leaving deletes the room document.
  await pageA.evaluate(async () => {
    const { leaveActiveRoom } = await import("/src/core/stores/room.ts");
    await leaveActiveRoom();
  });
  await contextA.close();
  await contextB.close();
} finally {
  await browser.close();
}
