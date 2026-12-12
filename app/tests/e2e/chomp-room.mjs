/*
 * Two-tab end-to-end proof for a 2P online room (chomp).
 *
 *   node tests/e2e/chomp-room.mjs   (from app/)
 *
 * Launches Chromium with two isolated browser contexts (so Firebase anonymous
 * auth gives each tab its own uid), creates a room in tab A, joins it in tab B,
 * starts the match and plays six alternating bites by clicking canvas cell
 * centers. After every bite the HUD turn chip must show the next player on
 * BOTH pages. Requires the Vite dev server and a configured .env.local.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const EXE = process.env.CHROME_PATH;
const GAME = "chomp";
const TIMEOUT = 30_000;

/*
 * Online Chomp opens on the fresh-profile campaign level (level 1: 3 rows x
 * 4 cols). Each browser context starts with empty localStorage, so both tabs
 * agree on this tray.
 */
const ROWS = 3;
const COLS = 4;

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

/**
 * Mirrors ChompScene.layout()/cellOrigin() from
 * app/src/games/chomp/scene.ts to turn a logical cell into a viewport point:
 *
 *   gap  = clamp(round(min(w, h) / 140), 3, 6)
 *   cell = clamp(min((w - 2*margin - gap*(cols-1)) / cols,
 *                    (h - 2*margin - gap*(rows-1)) / rows), 18, 76)
 *   left = (w - boardWidth) / 2,  top = (h - boardHeight) / 2
 *   x    = left + c * (cell + gap) + cell / 2
 *   y    = top + (rows - 1 - r) * (cell + gap) + cell / 2
 *
 * (r = 0 is the poison row at the bottom; the canvas fills the shell stage in
 * Phaser.Scale.RESIZE mode, so clientWidth/clientHeight are the game size.)
 */
async function clickCell(page, r, c) {
  const point = await page.evaluate(
    ({ row, col, rows, cols }) => {
      const canvas = document.querySelector(".shell-stage canvas");
      if (!(canvas instanceof HTMLCanvasElement)) throw new Error("chomp canvas not found");
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const margin = 16;
      const gap = Math.max(3, Math.min(6, Math.round(Math.min(width, height) / 140)));
      const cell = Math.max(
        18,
        Math.min(
          (width - margin * 2 - gap * (cols - 1)) / cols,
          (height - margin * 2 - gap * (rows - 1)) / rows,
          76,
        ),
      );
      const boardWidth = cell * cols + gap * (cols - 1);
      const boardHeight = cell * rows + gap * (rows - 1);
      const left = (width - boardWidth) / 2;
      const top = (height - boardHeight) / 2;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + left + col * (cell + gap) + cell / 2,
        y: rect.top + top + (rows - 1 - row) * (cell + gap) + cell / 2,
      };
    },
    { row: r, col: c, rows: ROWS, cols: COLS },
  );
  /*
   * First click previews the bite (pointermove sets the preview, pointerdown
   * confirms it); the second click is a no-op because a bitten cell is no
   * longer legal. Two clicks therefore always yield exactly one bite.
   */
  await page.mouse.click(point.x, point.y);
  await page.mouse.click(point.x, point.y);
  return point;
}

const summary = { ok: false, room: null, moves: [], errors };

const browser = await launch();
try {
  const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
  summary.room = code;
  log("room created", code);

  await pageB.goto(`${BASE}/#/rooms`);
  await pageB.getByPlaceholder("Your name").fill("GuestB");
  await pageB.getByPlaceholder("ABC123").fill(code);
  await pageB.getByRole("button", { name: "Join room" }).click();
  await pageB.locator("h2", { hasText: "Room " }).waitFor({ timeout: TIMEOUT });
  log("guest joined");

  await pageA.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  await pageB.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  log("canvases mounted");
  await pageA.locator('.shell-overlay[data-overlay="room"]').getByRole("button", { name: "Start match" }).click({ timeout: TIMEOUT });
  await pageA.locator('.shell-overlay[data-overlay="room"]').waitFor({ state: "hidden", timeout: TIMEOUT });
  log("host lobby closed");
  // Chomp's lobby only closes on the host side ("Start match" is hidden for
  // guests) and the full-stage overlay swallows canvas clicks. Dismiss it on
  // the guest tab exactly like GameShell.hideRoomLobby() does, so the guest
  // can bite by clicking the canvas.
  await pageB.locator('.shell-overlay[data-overlay="room"]').evaluate((el) => {
    el.hidden = true;
  });
  await pageB.locator('.shell-overlay[data-overlay="room"]').waitFor({ state: "hidden", timeout: TIMEOUT });
  log("guest lobby closed");

  // Seat 0 (host A) opens.
  await waitChip(pageA, "turn", "HostA");
  await waitChip(pageB, "turn", "HostA");

  /*
   * Alternating legal bites on the 3x4 tray (widths start [4,4,4]):
   *   1. A (2,3) -> [4,4,3]   2. B (1,2) -> [4,2,2]
   *   3. A (2,1) -> [4,2,1]   4. B (0,2) -> [2,2,1]
   *   5. A (2,0) -> [2,2,0]   6. B (1,1) -> [2,1,0]
   * None of them touches the poison (0,0) or leaves the poison alone, so the
   * match is still running after move 6 and it is host A's turn again.
   */
  const moves = [
    { page: pageA, tag: "A", r: 2, c: 3, next: "GuestB" },
    { page: pageB, tag: "B", r: 1, c: 2, next: "HostA" },
    { page: pageA, tag: "A", r: 2, c: 1, next: "GuestB" },
    { page: pageB, tag: "B", r: 0, c: 2, next: "HostA" },
    { page: pageA, tag: "A", r: 2, c: 0, next: "GuestB" },
    { page: pageB, tag: "B", r: 1, c: 1, next: "HostA" },
  ];
  const dumpChips = async () => {
    const dump = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll(".shell-chip")].map((node) => [
          node.querySelector(".shell-chip-label")?.textContent?.trim(),
          node.querySelector("b")?.textContent?.trim(),
        ]),
      );
    console.log("[e2e] chips A:", JSON.stringify(await dump(pageA)));
    console.log("[e2e] chips B:", JSON.stringify(await dump(pageB)));
  };
  for (const move of moves) {
    const point = await clickCell(move.page, move.r, move.c);
    const label = `${move.tag} r${move.r}c${move.c}`;
    log("clicked", label, `@ ${Math.round(point.x)},${Math.round(point.y)}`, "expect", move.next);
    try {
      await waitChip(pageA, "turn", move.next);
      await waitChip(pageB, "turn", move.next);
    } catch (error) {
      await dumpChips();
      throw error;
    }
    summary.moves.push(`${label} -> ${move.next}`);
  }

  if (errors.length > 0) throw new Error(`browser errors: ${errors.join(" | ")}`);

  // Host leaving deletes the room document.
  await pageA.evaluate(async () => {
    const { leaveActiveRoom } = await import("/src/core/stores/room.ts");
    await leaveActiveRoom();
  });
  await contextA.close();
  await contextB.close();
  summary.ok = true;
} catch (error) {
  summary.error = error instanceof Error ? error.message : String(error);
  console.error("[e2e] FAILED:", summary.error);
  process.exitCode = 1;
} finally {
  await browser.close();
}

console.log(JSON.stringify(summary, null, 2));
