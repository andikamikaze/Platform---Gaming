/*
 * Two-tab end-to-end proof for a 2P online dots-and-boxes room.
 *
 *   node tests/e2e/dots-and-boxes-room.mjs   (from app/)
 *
 * Launches Chromium with two isolated browser contexts (so Firebase anonymous
 * auth gives each tab its own uid), creates a room in tab A (host = seat 0 =
 * HostA, opens), joins it in tab B (guest = seat 1 = GuestB), starts the match
 * and plays eight alternating horizontal/vertical edges by clicking their
 * midpoints on the canvas. After every edge the HUD turn chip must show the
 * expected next player on BOTH pages. Two of the edges complete a box, and
 * completing a box keeps the turn, so the expected next player is sometimes
 * the same player again. Finally the host leaves, which deletes the room
 * document, and the run prints a JSON summary.
 *
 * Edge geometry mirrors DotsAndBoxesScene.layoutBoard()/edgeGeometry():
 *   padReserve     = min(88, height * 0.22)
 *   availableHeight = max(140, height - padReserve)
 *   gap    = clamp(min((width - 60) / size, (availableHeight - 60) / size), 26, 112)
 *   originX = (width - gap * size) / 2
 *   originY = max(15, (availableHeight - gap * size) / 2)
 *   "h-r-c" midpoint = (originX + (c + 0.5) * gap, originY + r * gap)
 *   "v-r-c" midpoint = (originX + c * gap, originY + (r + 0.5) * gap)
 * The online opening state is applySetup({ size: 4 }, 1) (online.ts), and the
 * canvas fills the shell stage in Phaser.Scale.RESIZE mode, so its CSS size is
 * the game size the scene lays out against.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const EXE = process.env.CHROME_PATH;
const GAME = "dots-and-boxes";
const TIMEOUT = 30_000;
/* createOnlineDotsState(): applySetup({ size: 4, ... }) -> 4x4 boxes, 5x5 dots. */
const BOARD_SIZE = 4;
const VIEWPORT = { width: 1440, height: 900 };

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
 * Clicks the midpoint of an edge ("h-row-col" / "v-row-col") computed with the
 * scene's layout formula. The hit point must resolve to the canvas, otherwise
 * an overlay would swallow the click.
 */
async function clickEdge(page, key) {
  const point = await page.evaluate(
    ({ edgeKey, size }) => {
      const canvas = document.querySelector(".shell-stage canvas");
      if (!(canvas instanceof HTMLCanvasElement)) throw new Error("dots-and-boxes canvas not found");
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const margin = 30;
      const padReserve = Math.min(88, height * 0.22);
      const availableHeight = Math.max(140, height - padReserve);
      const gap = Math.max(
        26,
        Math.min(
          112,
          Math.min((width - margin * 2) / size, (availableHeight - margin * 2) / size),
        ),
      );
      const originX = (width - gap * size) / 2;
      const originY = Math.max(margin / 2, (availableHeight - gap * size) / 2);
      const [kind, rowText, colText] = edgeKey.split("-");
      const row = Number(rowText);
      const col = Number(colText);
      const x = kind === "h" ? originX + (col + 0.5) * gap : originX + col * gap;
      const y = kind === "h" ? originY + row * gap : originY + (row + 0.5) * gap;
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + x, y: rect.top + y, gap, originX, originY };
    },
    { edgeKey: key, size: BOARD_SIZE },
  );

  const hit = await page.evaluate(
    ({ px, py }) => {
      const el = document.elementFromPoint(px, py);
      if (!el) return null;
      const cls =
        typeof el.className === "string" && el.className
          ? `.${el.className.trim().split(/\s+/).join(".")}`
          : "";
      return `${el.tagName.toLowerCase()}${cls}`;
    },
    { px: point.x, py: point.y },
  );
  if (hit !== "canvas") {
    throw new Error(`edge ${key} at (${point.x.toFixed(1)}, ${point.y.toFixed(1)}) is covered by ${hit}`);
  }
  await page.mouse.click(point.x, point.y);
  return point;
}

async function dumpChips(pageA, pageB) {
  const dump = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll(".shell-chip")].map((node) => [
        node.querySelector(".shell-chip-label")?.textContent?.trim(),
        node.querySelector("b")?.textContent?.trim(),
      ]),
    );
  console.log("[e2e] chips A:", JSON.stringify(await dump(pageA)));
  console.log("[e2e] chips B:", JSON.stringify(await dump(pageB)));
}

const summary = { ok: false, room: null, moves: [], errors };

const browser = await launch();
try {
  const contextA = await browser.newContext({ viewport: VIEWPORT });
  const contextB = await browser.newContext({ viewport: VIEWPORT });
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  watch(pageA, "A");
  watch(pageB, "B");

  await pageA.goto(`${BASE}/#/rooms`);
  await pageA.getByPlaceholder("Your name").fill("HostA");
  await pageA.locator("select.input").first().selectOption(GAME);
  await pageA.getByRole("button", { name: "Create room" }).click();

  const codeNode = pageA.locator('.shell-overlay[data-overlay="room"] .shell-room-code');
  await codeNode.waitFor({ timeout: TIMEOUT });
  const code = (await codeNode.textContent())?.trim() ?? "";
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error(`bad room code: ${code}`);
  summary.room = code;
  log("room created", code);

  await pageB.goto(`${BASE}/#/rooms`);
  await pageB.getByPlaceholder("Your name").fill("GuestB");
  await pageB.getByPlaceholder("ABC123").fill(code);
  await pageB.getByRole("button", { name: "Join room" }).click();
  await pageB
    .locator('.shell-overlay[data-overlay="room"] .shell-room-code', { hasText: code })
    .waitFor({ timeout: TIMEOUT });
  log("guest joined");

  await pageA.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  await pageB.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  log("canvases mounted");

  /*
   * Dots uses OnlineTurnRoom with the default autoStart, so the host publishes
   * the opening state as soon as the guest is seated and the lobby may already
   * be closed. Click Start only when it is still on screen.
   */
  const lobbyA = pageA.locator('.shell-overlay[data-overlay="room"]');
  if (await lobbyA.isVisible()) {
    await lobbyA
      .getByRole("button", { name: "Start match" })
      .click({ timeout: 5_000 })
      .catch(() => {});
  }
  await lobbyA.waitFor({ state: "hidden", timeout: TIMEOUT });
  // The lobby overlay is local to each tab; guests have no Start button, so
  // dismiss a lingering guest lobby the way the host's button does.
  const lobbyB = pageB.locator('.shell-overlay[data-overlay="room"]');
  if (await lobbyB.isVisible()) {
    await lobbyB.evaluate((el) => {
      el.hidden = true;
    });
  }
  await lobbyB.waitFor({ state: "hidden", timeout: TIMEOUT });
  log("match started");

  // Seat 0 (host A) opens.
  await waitChip(pageA, "turn", "HostA");
  await waitChip(pageB, "turn", "HostA");

  /*
   * Strictly alternating horizontal/vertical edges on the 4x4 box board:
   *   1. A h-0-0                     -> GuestB
   *   2. B v-0-0                     -> HostA
   *   3. A h-1-0                     -> GuestB
   *   4. B v-0-1  completes box 0,0   -> GuestB (box keeps the turn)
   *   5. B h-4-3                     -> HostA
   *   6. A v-3-4                     -> GuestB
   *   7. B h-3-3                     -> HostA
   *   8. A v-3-3  completes box 3,3   -> HostA (box keeps the turn)
   */
  const moves = [
    { by: "A", key: "h-0-0", next: "GuestB" },
    { by: "B", key: "v-0-0", next: "HostA" },
    { by: "A", key: "h-1-0", next: "GuestB" },
    { by: "B", key: "v-0-1", next: "GuestB" },
    { by: "B", key: "h-4-3", next: "HostA" },
    { by: "A", key: "v-3-4", next: "GuestB" },
    { by: "B", key: "h-3-3", next: "HostA" },
    { by: "A", key: "v-3-3", next: "HostA" },
  ];
  for (const move of moves) {
    const page = move.by === "A" ? pageA : pageB;
    const point = await clickEdge(page, move.key);
    log("clicked", `${move.by} ${move.key}`, `@ ${Math.round(point.x)},${Math.round(point.y)}`, "expect", move.next);
    try {
      await waitChip(pageA, "turn", move.next);
      await waitChip(pageB, "turn", move.next);
    } catch (error) {
      await dumpChips(pageA, pageB);
      throw error;
    }
    summary.moves.push(`${move.by} ${move.key} -> ${move.next}`);
  }

  if (summary.moves.length < 6) throw new Error(`expected 6+ moves, played ${summary.moves.length}`);
  if (errors.length > 0) throw new Error(`browser errors: ${errors.join(" | ")}`);

  // Host leaving deletes the room document.
  await pageA.evaluate(async () => {
    const { leaveActiveRoom } = await import("/src/core/stores/room.ts");
    await leaveActiveRoom();
  });
  const activeAfterLeave = await pageA.evaluate(async () => {
    const { roomStore } = await import("/src/core/stores/room.ts");
    return roomStore.getState().active;
  });
  if (activeAfterLeave !== null) throw new Error("host room session still active after leaving");

  // The guest can no longer join: the document is gone.
  const rejoinError = await pageB.evaluate(async (roomCode) => {
    try {
      const { joinFirestoreRoom } = await import("/src/core/rooms/firestore-room.ts");
      await joinFirestoreRoom(roomCode, "GuestB");
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }, code);
  if (!rejoinError || !/tidak ditemukan|not found/i.test(rejoinError)) {
    throw new Error(`room ${code} still exists after host left (rejoin: ${rejoinError ?? "succeeded"})`);
  }
  log("room deleted", code);

  await contextA.close();
  await contextB.close();
  summary.ok = true;
} catch (error) {
  errors.push(error instanceof Error ? error.message : String(error));
  console.error("[e2e] FAILED:", errors[errors.length - 1]);
  process.exitCode = 1;
} finally {
  await browser.close();
}

console.log(JSON.stringify(summary, null, 2));
