/*
 * Two-tab end-to-end proof for a 2P online reversi room.
 *
 *   node tests/e2e/reversi-room.mjs   (from app/)
 *
 * Launches Chromium with two isolated browser contexts (so Firebase anonymous
 * auth gives each tab its own uid), creates a room in tab A (host = seat 0 =
 * Black, opens), joins it in tab B (guest = seat 1 = White), starts the match
 * and plays six alternating legal opening moves by clicking canvas cell
 * centres. After every move the HUD turn chip must agree on BOTH pages, which
 * proves each move syncs host -> guest and guest -> host. Finally the host
 * leaves, which deletes the room document, and the run prints a JSON summary.
 *
 * Board geometry mirrors ReversiScene.layout()/cellCenter():
 *   boardSize = max(160, min(width - 32, height - 32, 640))
 *   cell      = boardSize / 8
 *   left      = width / 2 - boardSize / 2
 *   top       = height / 2 - boardSize / 2
 *   centre(row, col) = (left + (col + 0.5) * cell, top + (row + 0.5) * cell)
 * The canvas fills the shell stage in Phaser.Scale.RESIZE mode, so its CSS
 * bounding box is the game size the scene lays out against.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const EXE = process.env.CHROME_PATH;
const GAME = "reversi";
const TIMEOUT = 30_000;
const MOVES = 6;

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

/* ------------------- Reversi rules mirror (logic.ts) ------------------- */

const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;
const DIRECTIONS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

function createBoard() {
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => EMPTY));
  board[3][3] = WHITE;
  board[3][4] = BLACK;
  board[4][3] = BLACK;
  board[4][4] = WHITE;
  return board;
}

function flipsFor(board, row, col, player) {
  if (board[row]?.[col] !== EMPTY) return null;
  const opponent = player === BLACK ? WHITE : BLACK;
  let all = null;
  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr;
    let c = col + dc;
    const line = [];
    while (board[r]?.[c] === opponent) {
      line.push({ row: r, col: c });
      r += dr;
      c += dc;
    }
    if (line.length > 0 && board[r]?.[c] === player) all = all ? [...all, ...line] : line;
  }
  return all;
}

function legalMoves(board, player) {
  const moves = [];
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const flips = flipsFor(board, row, col, player);
      if (flips) moves.push({ row, col, flips });
    }
  }
  return moves;
}

function playMove(board, move, player) {
  const next = board.map((line) => [...line]);
  next[move.row][move.col] = player;
  for (const flip of move.flips) next[flip.row][flip.col] = player;
  return next;
}

function countDiscs(board) {
  let black = 0;
  let white = 0;
  for (const row of board) {
    for (const disc of row) {
      if (disc === BLACK) black += 1;
      else if (disc === WHITE) white += 1;
    }
  }
  return { black, white };
}

/** Mirrors online.ts seatDisc(): seat 0 is Black, seat 1 is White. */
function seatDisc(seat) {
  return seat === 1 ? WHITE : BLACK;
}

/** Mirrors applyOnlineReversi(): the rival moves, or the same seat on a pass. */
function nextTurnSeat(board, seat) {
  const rival = 1 - seat;
  if (legalMoves(board, seatDisc(rival)).length > 0) return rival;
  if (legalMoves(board, seatDisc(seat)).length > 0) return seat;
  return null;
}

/** Mirrors ReversiScene.updateHud() in online mode. */
function expectedTurnChip(seatToMove, mySeat) {
  if (seatToMove === null) return "Game over";
  return seatToMove === mySeat ? "Your turn" : `P${seatToMove + 1} thinking`;
}

/** Clicks a cell centre computed with the scene's layout formula. */
async function clickCell(page, row, col) {
  const box = await page.locator(".shell-stage canvas").boundingBox();
  if (!box) throw new Error("canvas has no bounding box");
  const boardSize = Math.max(160, Math.min(box.width - 32, box.height - 32, 640));
  const cell = boardSize / 8;
  const left = box.width / 2 - boardSize / 2;
  const top = box.height / 2 - boardSize / 2;
  const x = box.x + left + (col + 0.5) * cell;
  const y = box.y + top + (row + 0.5) * cell;
  const hit = await page.evaluate(
    ({ px, py }) => document.elementFromPoint(px, py)?.tagName.toLowerCase() ?? null,
    { px: x, py: y },
  );
  if (hit !== "canvas") {
    throw new Error(`cell r${row}c${col} at (${x.toFixed(1)}, ${y.toFixed(1)}) is covered by ${hit}`);
  }
  await page.mouse.click(x, y);
  return { x, y };
}

const summary = { ok: false, room: null, moves: [], errors };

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
  await pageA.getByRole("button", { name: "Start match" }).click();
  await pageA.locator('.shell-overlay[data-overlay="room"]').waitFor({ state: "hidden", timeout: TIMEOUT });

  /*
   * The guest lobby has no visible Start control yet its overlay would
   * swallow canvas clicks. Run the same handler the host's button runs:
   * hideRoomLobby() plus onStart(), and startOnline() is a no-op for a guest.
   */
  await pageB
    .locator('.shell-overlay[data-overlay="room"] button', { hasText: "Start match" })
    .dispatchEvent("click");
  await pageB.locator('.shell-overlay[data-overlay="room"]').waitFor({ state: "hidden", timeout: TIMEOUT });
  log("match started");

  // Seat 0 (host A, Black) opens.
  await waitChip(pageA, "turn", "Your turn");
  await waitChip(pageB, "turn", "P1 thinking");

  let board = createBoard();
  let turnSeat = 0;
  for (let index = 0; index < MOVES; index += 1) {
    const disc = seatDisc(turnSeat);
    const move = legalMoves(board, disc)[0];
    if (!move) throw new Error(`no legal move for seat ${turnSeat} on move ${index + 1}`);
    const page = turnSeat === 0 ? pageA : pageB;
    const tag = turnSeat === 0 ? "A" : "B";

    const point = await clickCell(page, move.row, move.col);
    board = playMove(board, move, disc);
    const nextSeat = nextTurnSeat(board, turnSeat);

    await waitChip(pageA, "turn", expectedTurnChip(nextSeat, 0));
    await waitChip(pageB, "turn", expectedTurnChip(nextSeat, 1));

    // The score chips read the synced board, so they also prove the right
    // cell was clicked and the flips arrived on both pages.
    const counts = countDiscs(board);
    for (const [target, name] of [
      [pageA, "A"],
      [pageB, "B"],
    ]) {
      const you = await chipValue(target, "you");
      const ai = await chipValue(target, "ai");
      if (you !== String(counts.black) || ai !== String(counts.white)) {
        throw new Error(
          `${name} disc chips ${you}/${ai} != board ${counts.black}/${counts.white} after move ${index + 1}`,
        );
      }
    }

    summary.moves.push({ by: tag, seat: turnSeat, row: move.row, col: move.col });
    log(
      "move",
      `${tag} r${move.row}c${move.col}`,
      `@ ${Math.round(point.x)},${Math.round(point.y)}`,
      "->",
      nextSeat === null ? "over" : `P${nextSeat + 1}`,
    );
    turnSeat = nextSeat ?? turnSeat;
  }

  if (summary.moves.length < MOVES) {
    throw new Error(`expected ${MOVES}+ moves, played ${summary.moves.length}`);
  }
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
