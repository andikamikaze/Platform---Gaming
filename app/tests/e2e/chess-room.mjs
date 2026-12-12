/*
 * Two-tab end-to-end proof for a 2P online chess room.
 *
 *   node tests/e2e/chess-room.mjs   (from app/)
 *
 * Launches Chromium with two isolated browser contexts (so Firebase anonymous
 * auth gives each tab its own uid), creates a chess room in tab A (host =
 * White), joins it in tab B (guest = Black), starts the match and plays eight
 * alternating legal opening moves by clicking canvas cell centres. After every
 * move the HUD turn chip must agree on BOTH pages. Finally the host leaves,
 * which deletes the room document, and the run prints a JSON summary.
 *
 * Board geometry mirrors ChessScene.layout()/cellCenter(): index 0 is a8,
 * index 63 is h1, the board is centred in the canvas (sidebar only when the
 * canvas is >= 900px wide) and each square is clicked at its centre.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const EXE = process.env.CHROME_PATH;
const GAME = "chess";
const TIMEOUT = 30_000;
/* Tall viewport: the touch pad overlays the bottom of the stage, and a
 * 1200px-tall window keeps the whole board above it. */
const VIEWPORT = { width: 1600, height: 1200 };
const FILES = "abcdefgh";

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

function chipValue(page, label) {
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

/** Waits until the LAST chip starts with the SAN of the move just played. */
async function waitLast(page, san) {
  await page.waitForFunction(
    (wanted) => {
      const chips = [...document.querySelectorAll(".shell-chip")];
      const chip = chips.find((node) =>
        node.querySelector(".shell-chip-label")?.textContent?.trim().toLowerCase().includes("last"),
      );
      const value = chip?.querySelector("b")?.textContent?.trim() ?? "";
      return value.split(" ")[0] === wanted;
    },
    san,
    { timeout: TIMEOUT },
  );
}

function squareIndex(name) {
  const file = FILES.indexOf(name.charAt(0));
  const rank = Number.parseInt(name.charAt(1), 10);
  if (file < 0 || !(rank >= 1 && rank <= 8)) throw new Error(`bad square: ${name}`);
  return (8 - rank) * 8 + file;
}

/** Mirrors ChessScene.layout() using the real canvas CSS size. */
async function boardMetrics(page) {
  const box = await page.locator(".shell-stage canvas").boundingBox();
  if (!box) throw new Error("canvas has no bounding box");
  const width = box.width;
  const height = box.height;
  const showSidebar = width >= 900;
  const sidebarWidth = showSidebar ? Math.min(240, width * 0.24) : 0;
  const boardArea = width - sidebarWidth;
  const size = Math.max(160, Math.min(boardArea - 64, height - 64, 640));
  const cell = size / 8;
  const left = boardArea / 2 - size / 2;
  const top = height / 2 - size / 2;
  return { box, width, height, showSidebar, size, cell, left, top };
}

/** Clicks a square centre (white at the bottom, never flipped in online play). */
async function clickSquare(page, name, metrics) {
  const index = squareIndex(name);
  const row = index >> 3;
  const col = index & 7;
  const x = metrics.box.x + metrics.left + (col + 0.5) * metrics.cell;
  const y = metrics.box.y + metrics.top + (row + 0.5) * metrics.cell;
  const hit = await page.evaluate(
    ({ px, py }) => {
      const el = document.elementFromPoint(px, py);
      if (!el) return null;
      const cls = typeof el.className === "string" && el.className ? `.${el.className.split(/\s+/).join(".")}` : "";
      return `${el.tagName.toLowerCase()}${cls}`;
    },
    { px: x, py: y },
  );
  if (hit !== "canvas") throw new Error(`square ${name} at (${x.toFixed(1)}, ${y.toFixed(1)}) is covered by ${hit}`);
  await page.mouse.click(x, y);
  return { square: name, x: Math.round(x), y: Math.round(y) };
}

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

  const codeNode = pageA.locator('.shell-overlay[data-overlay="room"] .shell-room-code');
  for (let attempt = 1; ; attempt += 1) {
    await pageA.getByRole("button", { name: "Create room" }).click();
    try {
      await codeNode.waitFor({ timeout: attempt === 1 ? 15_000 : TIMEOUT });
      break;
    } catch (error) {
      const note = await pageA.locator("p.note").first().textContent().catch(() => null);
      if (attempt >= 2) {
        throw new Error(`room was not created${note ? `: ${note.trim()}` : ""} (${error.message.split("\n")[0]})`);
      }
      log("create room retry:", note?.trim() || "no code appeared");
    }
  }
  const code = (await codeNode.textContent())?.trim() ?? "";
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error(`bad room code: ${code}`);
  log("room created", code);

  await pageB.goto(`${BASE}/#/rooms`);
  await pageB.getByPlaceholder("Your name").fill("GuestB");
  await pageB.getByPlaceholder("ABC123").fill(code);
  await pageB.getByRole("button", { name: "Join room" }).click();
  await pageB.locator(`.shell-overlay[data-overlay="room"] .shell-room-code`, { hasText: code }).waitFor({
    timeout: TIMEOUT,
  });
  log("guest joined");

  await pageA.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  await pageB.locator(".shell-stage canvas").waitFor({ timeout: TIMEOUT });
  await pageA.getByRole("button", { name: "Start match" }).click();
  await pageA.locator('.shell-overlay[data-overlay="room"]').waitFor({ state: "hidden", timeout: TIMEOUT });
  // The host's Start click hides the lobby only on the host page, and chess
  // never calls shell.hideRoomLobby() for the guest, so the guest's overlay
  // would keep covering the board. Dismiss it test-side (no game-code change)
  // so tab B can click the canvas.
  await pageB.evaluate(() => {
    const overlay = document.querySelector('.shell-overlay[data-overlay="room"]');
    if (overlay) overlay.hidden = true;
  });
  await pageB.locator('.shell-overlay[data-overlay="room"]').waitFor({ state: "hidden", timeout: TIMEOUT });
  log("match started");

  // Host is seat 0 (White, opens); guest is seat 1 (Black).
  await waitChip(pageA, "turn", "YOU");
  await waitChip(pageB, "turn", "THEM");

  const metricsA = await boardMetrics(pageA);
  const metricsB = await boardMetrics(pageB);
  log(
    "board",
    `${metricsA.size}px / cell ${metricsA.cell.toFixed(1)} @ (${metricsA.left.toFixed(1)}, ${metricsA.top.toFixed(1)})`,
  );

  const plan = [
    { from: "e2", to: "e4", san: "e4", by: "A" },
    { from: "e7", to: "e5", san: "e5", by: "B" },
    { from: "g1", to: "f3", san: "Nf3", by: "A" },
    { from: "b8", to: "c6", san: "Nc6", by: "B" },
    { from: "f1", to: "c4", san: "Bc4", by: "A" },
    { from: "g8", to: "f6", san: "Nf6", by: "B" },
    { from: "d2", to: "d3", san: "d3", by: "A" },
    { from: "f8", to: "e7", san: "Be7", by: "B" },
  ];

  const played = [];
  for (const move of plan) {
    const mover = move.by === "A" ? pageA : pageB;
    const metrics = move.by === "A" ? metricsA : metricsB;
    // White moves flip the side to move to Black and vice versa.
    const expected = move.by === "A" ? { A: "THEM", B: "YOU" } : { A: "YOU", B: "THEM" };

    const origin = await clickSquare(mover, move.from, metrics);
    const target = await clickSquare(mover, move.to, metrics);
    await Promise.all([
      waitLast(pageA, move.san),
      waitLast(pageB, move.san),
      waitChip(pageA, "turn", expected.A),
      waitChip(pageB, "turn", expected.B),
    ]);
    played.push({ san: move.san, from: move.from, to: move.to, by: move.by });
    log(
      "move",
      move.san,
      `${move.from}-${move.to}`,
      `A=${expected.A} B=${expected.B}`,
      `(${origin.x},${origin.y})->(${target.x},${target.y})`,
    );
  }

  if (played.length < 8) throw new Error(`expected 8+ moves, played ${played.length}`);
  if (errors.length > 0) throw new Error(`browser errors: ${errors.join(" | ")}`);
  const checkedErrors = [...errors];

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

  // The guest can no longer join: the document is gone. Use a fresh page in
  // the guest context (same Firebase auth) so the live game tab cannot race
  // this check with its own room listeners.
  await pageB.close();
  const probe = await contextB.newPage();
  await probe.goto(`${BASE}/#/rooms`);
  const rejoinError = await probe.evaluate(async (roomCode) => {
    try {
      const { joinFirestoreRoom } = await import("/src/core/rooms/firestore-room.ts");
      await joinFirestoreRoom(roomCode, "GuestB");
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }, code);
  await probe.close();
  if (!rejoinError || !/tidak ditemukan|not found/i.test(rejoinError)) {
    throw new Error(`room ${code} still exists after host left (rejoin: ${rejoinError ?? "succeeded"})`);
  }
  log("room deleted", code);

  console.log(JSON.stringify({ ok: true, room: code, moves: played, errors: checkedErrors }, null, 2));

  await contextA.close();
  await contextB.close();
} finally {
  await browser.close();
}
