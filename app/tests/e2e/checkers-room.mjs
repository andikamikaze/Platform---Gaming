/*
 * Two-tab end-to-end proof for a 2P online checkers room.
 *
 *   node tests/e2e/checkers-room.mjs   (from app/)
 *
 * Launches Chromium with two isolated browser contexts (so Firebase anonymous
 * auth gives each tab its own uid), creates a checkers room in tab A (host =
 * Red, seat 0), joins it in tab B (guest = Black, seat 1), starts the match
 * and plays six alternating legal opening plies by clicking canvas cell
 * centres. Moves are picked and replayed with the game's own rules module
 * (src/games/checkers/logic.ts) served by Vite, and after every step the HUD
 * turn chip must agree on BOTH pages. Finally the host leaves, which deletes
 * the room document, and the run prints a JSON summary.
 *
 * Board geometry mirrors CheckersScene.layout()/cellCenter(): the board is
 * centred in the canvas, sized min(width - 32, height - 32, 640), 8x8 cells,
 * index 0 = row 0 col 0 (top-left). Red sits on rows 5-7 and moves up toward
 * row 0; Black sits on rows 0-2 and moves down toward row 7. Seat 0 (host) is
 * Red and opens.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const EXE = process.env.CHROME_PATH;
const GAME = "checkers";
const TIMEOUT = 30_000;
const PLIES = 6;
/* Tall viewport: the touch pad overlays the bottom of the stage, and a
 * 1200px-tall window keeps the whole board above it. */
const VIEWPORT = { width: 1600, height: 1200 };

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

/** Mirrors CheckersScene.layout() using the real canvas CSS size. */
async function boardMetrics(page) {
  const box = await page.locator(".shell-stage canvas").boundingBox();
  if (!box) throw new Error("canvas has no bounding box");
  const width = box.width;
  const height = box.height;
  const boardSize = Math.max(160, Math.min(width - 32, height - 32, 640));
  const cell = boardSize / 8;
  return {
    box,
    width,
    height,
    boardSize,
    cell,
    left: width / 2 - boardSize / 2,
    top: height / 2 - boardSize / 2,
  };
}

/** Clicks the centre of a board cell (index = row * 8 + col). */
async function clickSquare(page, index, metrics) {
  const x = metrics.box.x + metrics.left + ((index & 7) + 0.5) * metrics.cell;
  const y = metrics.box.y + metrics.top + ((index >> 3) + 0.5) * metrics.cell;
  const hit = await page.evaluate(
    ({ px, py }) => {
      const el = document.elementFromPoint(px, py);
      if (!el) return null;
      const cls = typeof el.className === "string" && el.className ? `.${el.className.split(/\s+/).join(".")}` : "";
      return `${el.tagName.toLowerCase()}${cls}`;
    },
    { px: x, py: y },
  );
  if (hit !== "canvas") {
    throw new Error(`cell ${index} at (${x.toFixed(1)}, ${y.toFixed(1)}) is covered by ${hit}`);
  }
  await page.mouse.click(x, y);
  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * Replays the steps played so far with the game's rules, then plans one full
 * turn: prefer moves that do not hand the opponent a forced jump, then the
 * most advanced piece. Jump chains are expanded into single clickable steps
 * with the turn expected after each of them.
 */
async function planTurn(page, played) {
  return page.evaluate(async (history) => {
    const logic = await import("/src/games/checkers/logic.ts");
    let state = logic.initialState(logic.standardBoard(), "r");
    for (const step of history) {
      const legal = logic.movesFor(state).list.find((m) => m.f === step.f && m.t === step.t);
      if (!legal) throw new Error(`replay rejected ${step.f}->${step.t}`);
      state = logic.applySingleStep(state, legal, false);
    }
    if (state.result) throw new Error("match ended early");
    const legal = logic.movesFor(state);

    const ranked = legal.list
      .map((move) => {
        const after = logic.applySingleStep(state, move, false);
        const safe = Boolean(after.result) || logic.movesFor(after).type !== "jump";
        const progress = state.turn === "r" ? 7 - (move.t >> 3) : move.t >> 3;
        return { move, safe, progress };
      })
      .sort((a, b) => Number(b.safe) - Number(a.safe) || b.progress - a.progress);
    const first = ranked[0]?.move;
    if (!first) throw new Error("no legal move");

    const steps = [];
    let cursor = state;
    let wanted = first;
    while (wanted) {
      const move = logic.movesFor(cursor).list.find((m) => m.f === wanted.f && m.t === wanted.t);
      if (!move) throw new Error(`planner rejected ${wanted.f}->${wanted.t}`);
      const mover = cursor.turn;
      const after = logic.applySingleStep(cursor, move, false);
      steps.push({ f: move.f, t: move.t, mover, turn: after.turn });
      cursor = after;
      if (cursor.chain < 0 || cursor.result) break;
      wanted = logic.movesFor(cursor).list[0];
    }
    return steps;
  }, played);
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
  await pageA.getByRole("button", { name: "Create room" }).click();

  const codeNode = pageA.locator('.shell-overlay[data-overlay="room"] .shell-room-code');
  await codeNode.waitFor({ timeout: TIMEOUT });
  const code = (await codeNode.textContent())?.trim() ?? "";
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error(`bad room code: ${code}`);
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
  // The lobby overlay is local to each tab and only the host tab has a visible
  // Start button, so nothing closes it on the guest side and it would swallow
  // the canvas clicks the guest needs to make. Dismiss it the way the host's
  // button does.
  await pageB.evaluate(() => {
    const overlay = document.querySelector('.shell-overlay[data-overlay="room"]');
    if (overlay instanceof HTMLElement) overlay.hidden = true;
  });
  log("match started");

  // Host is seat 0 (Red, opens); guest is seat 1 (Black).
  await waitChip(pageA, "turn", "YOU");
  await waitChip(pageB, "turn", "THEM");

  const metricsA = await boardMetrics(pageA);
  const metricsB = await boardMetrics(pageB);
  log(
    "board",
    `${metricsA.boardSize}px / cell ${metricsA.cell.toFixed(1)} @ (${metricsA.left.toFixed(1)}, ${metricsA.top.toFixed(1)})`,
  );

  const played = [];
  const moves = [];
  while (played.length < PLIES) {
    const plan = await planTurn(pageA, played);
    for (const step of plan) {
      const mover = step.mover === "r" ? pageA : pageB;
      const metrics = step.mover === "r" ? metricsA : metricsB;
      const origin = await clickSquare(mover, step.f, metrics);
      const target = await clickSquare(mover, step.t, metrics);
      played.push({ f: step.f, t: step.t });

      // Red to move shows YOU on the host tab and THEM on the guest tab.
      const expectedA = step.turn === "r" ? "YOU" : "THEM";
      const expectedB = step.turn === "r" ? "THEM" : "YOU";
      await Promise.all([
        waitChip(pageA, "turn", expectedA),
        waitChip(pageB, "turn", expectedB),
      ]);
      moves.push({ ply: played.length, by: step.mover, from: step.f, to: step.t, turn: step.turn });
      log(
        "move",
        `${step.mover} ${step.f}->${step.t}`,
        `A=${expectedA} B=${expectedB}`,
        `(${origin.x},${origin.y})->(${target.x},${target.y})`,
      );
    }
  }

  if (played.length < PLIES) throw new Error(`expected ${PLIES}+ plies, played ${played.length}`);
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

  console.log(JSON.stringify({ ok: true, room: code, moves, errors: checkedErrors }, null, 2));

  await contextA.close();
  await contextB.close();
} finally {
  await browser.close();
}
