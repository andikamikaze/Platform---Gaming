/*
 * Phaser view for Reversi. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the board and wires pointer,
 * keyboard and touch-pad input.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { BLACK, WHITE, type Move, type Player, legalMoves, objectiveText } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ReversiSession, type ReversiResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;

const CELL_LIGHT = 0x3a8a5f;
const CELL_DARK = 0x357f56;
const DISC_BLACK = 0x0d1526;
const DISC_BLACK_EDGE = 0x33415e;
const DISC_WHITE = 0xf4f6fb;
const DISC_WHITE_EDGE = 0xb9c2d4;
const CURSOR = 0xfde047;

type Direction = "up" | "down" | "left" | "right";

interface CellNode {
  container: Phaser.GameObjects.Container;
  base: Phaser.GameObjects.Rectangle;
  ring: Phaser.GameObjects.Arc;
  hint: Phaser.GameObjects.Arc;
  disc: Phaser.GameObjects.Arc;
  marker: Phaser.GameObjects.Arc;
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
  private cursorRect: Phaser.GameObjects.Rectangle | null = null;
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
    this.buildCells();
    this.cursorRect = this.add
      .rectangle(0, 0, 10, 10, 0x000000, 0)
      .setStrokeStyle(3, CURSOR, 0.95)
      .setDepth(3)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: TEXT,
        backgroundColor: "#0f172a",
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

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
          .rectangle(0, 0, 10, 10, (row + col) % 2 === 0 ? CELL_LIGHT : CELL_DARK)
          .setInteractive({ useHandCursor: true });
        base.on("pointerdown", () => this.tapCell(row, col));
        const ring = this.add.circle(0, 0, 4, 0xffffff, 0.9).setVisible(false);
        const hint = this.add.circle(0, 0, 4, HINT, 0.95).setVisible(false);
        const disc = this.add
          .circle(0, 0, 10, DISC_BLACK)
          .setStrokeStyle(2, DISC_BLACK_EDGE)
          .setVisible(false);
        const marker = this.add.circle(0, 0, 3, CURSOR, 1).setVisible(false);
        const container = this.add.container(0, 0, [base, ring, hint, disc, marker]);
        line.push({ container, base, ring, hint, disc, marker });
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
    const boardSize = Math.max(160, Math.min(width - 32, height - 32, 640));
    const cell = boardSize / 8;
    this.origin = {
      left: width / 2 - boardSize / 2,
      top: height / 2 - boardSize / 2,
      cell,
    };

    this.boardFrame?.clear();
    if (this.boardFrame) {
      this.boardFrame.fillStyle(PANEL, 0.9);
      this.boardFrame.fillRoundedRect(this.origin.left - 12, this.origin.top - 12, boardSize + 24, boardSize + 24, 14);
      this.boardFrame.lineStyle(1, BORDER, 0.9);
      this.boardFrame.strokeRoundedRect(this.origin.left - 12, this.origin.top - 12, boardSize + 24, boardSize + 24, 14);
    }

    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const node = this.cellAt(row, col);
        if (!node) continue;
        const center = this.cellCenter(row, col);
        node.container.setPosition(center.x, center.y);
        node.base.setSize(cell - 2, cell - 2);
        // Shape.setSize does not resize the interactive hit area, so sync it.
        const input = node.base.input;
        if (input?.hitArea instanceof Phaser.Geom.Rectangle) {
          input.hitArea.setSize(cell - 2, cell - 2);
        }
        node.ring.setRadius(Math.max(3, cell * 0.11));
        node.hint.setRadius(Math.max(3, cell * 0.1));
        node.disc.setRadius(cell * 0.34);
        node.marker.setRadius(Math.max(2, cell * 0.07));
      }
    }

    this.cursorRect?.setSize(cell - 6, cell - 6);
    this.toastText?.setPosition(width / 2, height - 24);
    this.refreshBoard();
  }

  private refreshBoard(): void {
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
        const node = this.cellAt(row, col);
        if (!node) continue;
        const disc = board[row]?.[col] ?? 0;
        node.disc.setVisible(disc !== 0);
        if (disc !== 0) {
          const black = disc === BLACK;
          node.disc
            .setFillStyle(black ? DISC_BLACK : DISC_WHITE)
            .setStrokeStyle(2, black ? DISC_BLACK_EDGE : DISC_WHITE_EDGE);
        }
        node.ring.setVisible(legal.has(`${row},${col}`));
        node.hint.setVisible(hintKey === `${row},${col}`);
        node.marker.setVisible(this.lastMove?.row === row && this.lastMove?.col === col);
      }
    }

    const showCursor = this.cursorVisible && !this.isFrozen();
    this.cursorRect?.setVisible(showCursor);
    if (showCursor) {
      const center = this.cellCenter(this.cursor.row, this.cursor.col);
      this.cursorRect?.setPosition(center.x, center.y);
    }
  }

  private animateMove(move: Move, player: Player): void {
    const placed = this.cellAt(move.row, move.col);
    if (placed) {
      placed.disc.setScale(0.2);
      this.tweens.add({
        targets: placed.disc,
        scaleX: 1,
        scaleY: 1,
        duration: 180,
        ease: "Back.Out",
      });
    }
    move.flips.forEach((flip, index) => {
      const node = this.cellAt(flip.row, flip.col);
      if (!node) return;
      const black = player === BLACK;
      node.disc.setFillStyle(black ? DISC_BLACK : DISC_WHITE);
      this.tweens.add({
        targets: node.disc,
        scaleX: 1.35,
        scaleY: 1.35,
        duration: 110,
        delay: index * 40,
        yoyo: true,
        onComplete: () => node.disc.setScale(1),
      });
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
