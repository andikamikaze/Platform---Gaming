/*
 * Phaser view for Reversi. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the board and wires pointer,
 * keyboard and touch-pad input.
 */
import Phaser from "phaser";
import {
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { BLACK, WHITE, type Move, type Player, legalMoves, objectiveText } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ReversiSession, type ReversiResult } from "./session";

const C = cartridge("reversi");
const BACKGROUND = C.fieldDeep;
const CELL_LIGHT = VGA.green;
const CELL_DARK = MIX.deepGreen;
const DISC_BLACK = VGA.black;
const DISC_BLACK_EDGE = MIX.inkMuted;
const DISC_WHITE = VGA.white;
const DISC_WHITE_EDGE = VGA.silver;
const CURSOR = VGA.yellow;
const HINT = VGA.yellow;

type Direction = "up" | "down" | "left" | "right";

interface CellNode {
  /** Invisible interactive rectangle; all visuals live in the board graphics. */
  base: Phaser.GameObjects.Rectangle;
}

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface ReversiSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class ReversiScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ReversiSceneHooks;
  readonly session: ReversiSession;
  private readonly cells: CellNode[][] = [];

  private boardFrame: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private popCells = new Set<string>();
  private popScale = 1;
  private popEdge: number = DISC_BLACK_EDGE;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private origin: BoardOrigin = { left: 0, top: 0, cell: 56 };
  private cursor = { row: 3, col: 3 };
  private cursorVisible = false;
  private lastMove: { row: number; col: number } | null = null;
  private onlineVersion = -1;

  constructor(shell: GameShell, hooks: ReversiSceneHooks) {
    super("reversi");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ReversiSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardFrame = this.add.graphics().setDepth(0);
    this.boardG = this.add.graphics().setDepth(1);
    this.buildCells();
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.black),
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.updateHud();
    this.refreshBoard();
    this.flushNotice();
  }

  update(): void {
    this.syncOnline();
    if (this.isFrozen()) return;

    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "place")) this.placeCursor();
    if (this.shell.consumePress(0, "hint")) this.toggleHint();
    if (this.shell.consumePress(0, "ai")) this.toggleDifficulty();

    if (this.session.onlineMode) return;
    if (this.session.awaiting === "ai" && !this.aiTimer) this.scheduleAi();
    if (this.session.awaiting === "player" && this.session.cheats.auto && !this.autoTimer) {
      this.scheduleAuto();
    }
  }

  private syncOnline(): void {
    const version = this.session.online?.version ?? -1;
    if (version === this.onlineVersion) return;
    this.onlineVersion = version;
    this.refreshBoard();
    this.updateHud();
    this.flushNotice();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.drainPad();
    this.tweens.killAll();
    this.session.restart();
    this.lastMove = null;
    this.cursor = { row: 3, col: 3 };
    this.refreshBoard();
    this.flushNotice();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.drainPad();
    this.tweens.killAll();
    this.session.next();
    this.lastMove = null;
    this.cursor = { row: 3, col: 3 };
    this.refreshBoard();
    this.flushNotice();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.drainPad();
    this.tweens.killAll();
    this.session.newGame();
    this.lastMove = null;
    this.cursor = { row: 3, col: 3 };
    this.refreshBoard();
    this.flushNotice();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.drainPad();
    this.tweens.killAll();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.lastMove = null;
    this.cursor = { row: 3, col: 3 };
    this.refreshBoard();
    this.flushNotice();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  get autoEnabled(): boolean {
    return this.session.cheats.auto;
  }

  get hintEnabled(): boolean {
    return this.session.cheats.hint;
  }

  toggleAutoCheat(): boolean {
    const on = this.session.toggleAuto();
    this.showToast(on ? "Auto-play on: your best move plays itself." : "Auto-play off.");
    return on;
  }

  toggleHintCheat(): boolean {
    const on = this.session.toggleHint();
    this.refreshBoard();
    this.showToast(on ? "Hint on: the best move is marked." : "Hint off.");
    return on;
  }

  flipCheat(): boolean {
    if (!this.session.cheatFlip()) {
      this.showToast("No AI discs to flip.");
      return false;
    }
    this.refreshBoard();
    this.showToast("One AI disc flipped to black.");
    return true;
  }

  winCheat(): void {
    this.shell.hideDialog("cheats");
    this.session.cheatWin();
    this.refreshBoard();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.moveCursor("up"));
    keyboard?.on("keydown-DOWN", () => this.moveCursor("down"));
    keyboard?.on("keydown-LEFT", () => this.moveCursor("left"));
    keyboard?.on("keydown-RIGHT", () => this.moveCursor("right"));
    keyboard?.on("keydown-ENTER", () => this.placeCursor());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.placeCursor();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-D", () => this.toggleDifficulty());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.session.over && this.session.lastResult?.met) this.nextLevel();
    });
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private moveCursor(direction: Direction): void {
    if (this.isFrozen()) return;
    let { row, col } = this.cursor;
    if (direction === "up") row = Math.max(0, row - 1);
    else if (direction === "down") row = Math.min(7, row + 1);
    else if (direction === "left") col = Math.max(0, col - 1);
    else col = Math.min(7, col + 1);
    this.cursor = { row, col };
    this.cursorVisible = true;
    this.refreshBoard();
  }

  private placeCursor(): void {
    if (this.isFrozen()) return;
    this.tapCell(this.cursor.row, this.cursor.col);
  }

  private tapCell(row: number, col: number): void {
    if (this.isFrozen()) return;
    this.cursor = { row, col };
    this.cursorVisible = true;
    if (this.session.awaiting !== "player") {
      this.refreshBoard();
      return;
    }
    const move = this.session.place(row, col);
    if (!move) {
      this.refreshBoard();
      return;
    }
    this.afterMove(move, this.session.myDisc);
  }

  private toggleHint(): void {
    if (this.isFrozen()) return;
    const on = this.session.toggleHint();
    this.refreshBoard();
    this.showToast(on ? "Hint on: the best move is marked." : "Hint off.");
  }

  private toggleDifficulty(): void {
    if (this.isFrozen()) return;
    const difficulty = this.session.toggleDifficulty();
    this.updateHud();
    this.showToast(`AI difficulty: ${difficulty === "greedy" ? "Greedy" : "Easy"}.`);
  }

  /* -------------------------------- turn flow ------------------------------- */

  private afterMove(move: Move, player: Player): void {
    this.lastMove = { row: move.row, col: move.col };
    this.refreshBoard();
    this.updateHud();
    this.flushNotice();
    this.animateMove(move, player);
  }

  private scheduleAi(): void {
    this.aiTimer = this.time.delayedCall(this.session.aiDelay, () => {
      this.aiTimer = null;
      if (this.isFrozen()) return;
      const move = this.session.playAi();
      if (move) this.afterMove(move, WHITE);
      else {
        this.refreshBoard();
        this.updateHud();
        this.flushNotice();
      }
    });
  }

  private scheduleAuto(): void {
    this.autoTimer = this.time.delayedCall(420, () => {
      this.autoTimer = null;
      if (this.isFrozen() || !this.session.cheats.auto) return;
      const move = this.session.playAuto();
      if (move) this.afterMove(move, BLACK);
    });
  }

  private cancelTimers(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
    this.autoTimer?.remove(false);
    this.autoTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /** Drops pad presses made while a dialog or the result was up. */
  private drainPad(): void {
    for (const control of ["up", "down", "left", "right", "place", "hint", "ai"]) {
      this.shell.consumePress(0, control);
    }
  }

  private flushNotice(): void {
    const notice = this.session.notice;
    if (!notice) return;
    this.session.notice = null;
    this.showToast(notice);
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  /* --------------------------------- board ---------------------------------- */

  private buildCells(): void {
    for (let row = 0; row < 8; row += 1) {
      const line: CellNode[] = [];
      for (let col = 0; col < 8; col += 1) {
        const base = this.add
          .rectangle(0, 0, 10, 10, VGA.black, 0)
          .setDepth(2)
          .setInteractive({ useHandCursor: true });
        base.on("pointerdown", () => this.tapCell(row, col));
        line.push({ base });
      }
      this.cells.push(line);
    }
  }

  private cellAt(row: number, col: number): CellNode | undefined {
    return this.cells[row]?.[col];
  }

  private cellCenter(row: number, col: number): { x: number; y: number } {
    const { left, top, cell } = this.origin;
    return { x: left + (col + 0.5) * cell, y: top + (row + 0.5) * cell };
  }

  private layout(): void {
    const { width, height } = this.scale;
    const available = Math.max(160, Math.min(width - 32, height - 56, 640));
    const cell = Math.max(16, Math.floor(available / 8));
    const size = cell * 8;
    this.origin = {
      left: Math.floor((width - size) / 2),
      top: Math.max(8, Math.floor((height - 32 - size) / 2)),
      cell,
    };

    this.boardFrame?.clear();
    if (this.boardFrame) {
      hardShadow(this.boardFrame, this.origin.left - 8, this.origin.top - 8, size + 16, size + 16, 2);
      bevelRect(this.boardFrame, this.origin.left - 8, this.origin.top - 8, size + 16, size + 16, {
        fill: VGA.silver,
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: 2,
      });
      bevelRect(this.boardFrame, this.origin.left - 4, this.origin.top - 4, size + 8, size + 8, {
        raised: false,
        fill: VGA.black,
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: 2,
      });
    }

    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const node = this.cellAt(row, col);
        if (!node) continue;
        const center = this.cellCenter(row, col);
        node.base.setPosition(center.x, center.y);
        node.base.setSize(cell, cell);
        // Shape.setSize does not resize the interactive hit area, so sync it.
        const input = node.base.input;
        if (input?.hitArea instanceof Phaser.Geom.Rectangle) {
          input.hitArea.setSize(cell, cell);
        }
      }
    }

    this.toastText?.setPosition(width / 2, height - 24);
    this.refreshBoard();
  }

  private refreshBoard(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();

    const { left, top, cell } = this.origin;
    const board = this.session.board;
    const playerTurn = this.session.awaiting === "player" && !this.session.over;
    const legal = new Set<string>();
    if (playerTurn) {
      for (const move of legalMoves(board, BLACK)) legal.add(`${move.row},${move.col}`);
    }
    const hint = this.session.cheats.hint && playerTurn ? this.session.hintMove : null;
    const hintKey = hint ? `${hint.row},${hint.col}` : "";

    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const x = left + col * cell;
        const y = top + row * cell;
        const cx = x + Math.floor(cell / 2);
        const cy = y + Math.floor(cell / 2);

        // Felt cell with a 1px seam.
        pixelRect(g, x, y, cell, cell, (row + col) % 2 === 0 ? CELL_LIGHT : CELL_DARK);
        pixelRect(g, x, y, cell, 1, MIX.deepGreen);
        pixelRect(g, x, y, 1, cell, MIX.deepGreen);

        const key = `${row},${col}`;
        const disc = board[row]?.[col] ?? 0;
        if (disc !== 0) {
          const black = disc === BLACK;
          const pop = this.popCells.has(key) ? this.popScale : 1;
          const rad = Math.max(3, Math.floor(cell * 0.34 * pop));
          pixelEllipse(g, cx, cy, rad, rad, black ? DISC_BLACK : DISC_WHITE);
          pixelEllipse(
            g,
            cx - 1,
            cy - 1,
            Math.max(1, rad - 3),
            Math.max(1, rad - 3),
            black ? MIX.deepGray : MIX.silverLight,
          );
          pixelEllipseOutline(g, cx, cy, rad, rad, black ? DISC_BLACK_EDGE : DISC_WHITE_EDGE, 2);
          if (this.popCells.has(key)) {
            pixelEllipseOutline(g, cx, cy, rad + 2, rad + 2, this.popEdge, 2);
          }
        }

        if (legal.has(key)) pixelRect(g, cx - 2, cy - 2, 4, 4, CURSOR);
        if (hintKey === key) {
          const hr = Math.max(3, Math.floor(cell * 0.3));
          pixelEllipseOutline(g, cx, cy, hr, hr, HINT, 2);
        }
        if (this.lastMove?.row === row && this.lastMove?.col === col) {
          pixelRect(g, x + 2, y + 2, 5, 2, VGA.magenta);
          pixelRect(g, x + 2, y + 2, 2, 5, VGA.magenta);
        }
      }
    }

    if (this.cursorVisible && !this.isFrozen()) {
      const x = left + this.cursor.col * cell;
      const y = top + this.cursor.row * cell;
      const t = 2;
      const len = Math.max(4, Math.floor(cell * 0.25));
      for (const [bx, by, bw, bh] of [
        [x, y, len, t],
        [x, y, t, len],
        [x + cell - len, y, len, t],
        [x + cell - t, y, t, len],
        [x, y + cell - t, len, t],
        [x, y + cell - len, t, len],
        [x + cell - len, y + cell - t, len, t],
        [x + cell - t, y + cell - len, t, len],
      ] as const) {
        pixelRect(g, bx, by, bw, bh, CURSOR);
      }
    }
  }

  private animateMove(move: Move, player: Player): void {
    this.popCells.clear();
    this.popCells.add(`${move.row},${move.col}`);
    for (const flip of move.flips) this.popCells.add(`${flip.row},${flip.col}`);
    this.popEdge = player === BLACK ? DISC_BLACK_EDGE : DISC_WHITE_EDGE;
    this.popScale = 1.35;
    this.tweens.add({
      targets: this,
      popScale: 1,
      duration: 180,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onUpdate: () => this.refreshBoard(),
      onComplete: () => {
        this.popCells.clear();
        this.popScale = 1;
        this.refreshBoard();
      },
    });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    if (session.onlineMode) {
      this.shell.setChip("level", "Online");
      this.shell.setChip("you", String(session.black));
      this.shell.setChip("ai", String(session.white));
      this.shell.setChip(
        "turn",
        session.over
          ? "Game over"
          : session.turnIsHuman
            ? "Your turn"
            : `P${session.onlineSeat === 0 ? 2 : 1} thinking`,
      );
      this.shell.setChip("objective", `Kamu: ${session.myDisc === BLACK ? "Black" : "White"}`);
      this.shell.setChip("best", `Room ${session.online?.code ?? ""}`);
      this.shell.setChip("skill", "Online");
      this.shell.setActiveSeat(session.onlineSeat as 0 | 1 | 2 | 3);
      return;
    }
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS
        ? `E${session.levelIndex - CAMPAIGN_LEVELS}`
        : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("you", String(session.black));
    this.shell.setChip("ai", String(session.white));
    this.shell.setChip(
      "turn",
      session.over ? "Game over" : session.awaiting === "player" ? "Your turn" : "AI thinking",
    );
    this.shell.setChip("objective", objectiveText(session.level.objective));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("skill", session.aiDifficulty === "greedy" ? "Greedy" : "Easy");
  }

  private handleWin(result: ReversiResult): void {
    this.updateHud();
    this.refreshBoard();
    if (this.session.onlineMode) {
      this.resultTimer?.remove(false);
      this.resultTimer = this.time.delayedCall(500, () => {
        this.resultTimer = null;
        const title = result.draw ? "Draw" : result.met ? "You win!" : "You lose";
        this.shell.showDialog("result", {
          title,
          body: `Room ${this.session.online?.code ?? ""}. Skor akhir: black ${result.black} - ${result.white} white.`,
          actions: [
            { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
            { label: "Close" },
          ],
        });
      });
      return;
    }
    const level = result.level;
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(750, () => {
      this.resultTimer = null;
      if (!this.session.over || this.session.levelIndex !== level) return;
      const title = result.met
        ? `Level ${level} clear!`
        : result.gameWon
          ? "Win, but objective missed"
          : result.draw
            ? "Draw"
            : "AI wins";
      const lines = [
        `Final score: you ${result.black} - ${result.white} AI.`,
        `Objective: ${objectiveText(result.objective)}`,
      ];
      if (result.best) lines.push(`New best margin: +${result.margin}.`);
      if (result.cheated) lines.push("Cheat run: no best score saved.");
      if (result.met && result.endless) lines.push("Endless level complete.");
      this.shell.showDialog("result", {
        title,
        body: lines.join(" "),
        actions: result.met
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
            ]
          : [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  /* --------------------------------- effects --------------------------------- */

  private showToast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(1800, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }
}
