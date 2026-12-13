/*
 * Phaser view for checkers. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the board and wires pointer,
 * keyboard and touch-pad input.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_SIZE,
  CELL_COUNT,
  type Piece,
  type StepMove,
  colorName,
  colorOf,
  isKing,
  movesFor,
  pieceAt,
} from "./logic";
import { CheckersSession, type CheckersResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;

/* Legacy board palette. */
const SQUARE_LIGHT = 0xf2dfbd;
const SQUARE_DARK = 0x78936f;
const RED_PIECE = 0xe05555;
const RED_EDGE = 0xb03e3e;
const RED_RING = 0xf6c6c2;
const BLACK_PIECE = 0x2f333c;
const BLACK_EDGE = 0x171a20;
const BLACK_RING = 0x9aa3b5;
const CROWN = 0xf2c14e;
const CROWN_EDGE = 0x8a5a12;

const AI_DELAY_MS = 380;
const AI_CHAIN_DELAY_MS = 340;
const AUTO_HOP_MS = 430;
const HINT_MS = 3200;

type Direction = "up" | "down" | "left" | "right";

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export interface CheckersSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CheckersScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CheckersSceneHooks;
  readonly session: CheckersSession;
  private readonly squares: Phaser.GameObjects.Rectangle[] = [];

  private boardFrame: Phaser.GameObjects.Graphics | null = null;
  private onlineVersion = -1;
  private highlight: Phaser.GameObjects.Graphics | null = null;
  private pieces: Phaser.GameObjects.Graphics | null = null;
  private cursorRect: Phaser.GameObjects.Rectangle | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 56 };
  private cursor = 40;
  private cursorVisible = false;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private aiStepTimer: Phaser.Time.TimerEvent | null = null;
  private aiQueue: StepMove[] = [];
  private hopTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: CheckersResult | null = null;

  constructor(shell: GameShell, hooks: CheckersSceneHooks) {
    super("checkers");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CheckersSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardFrame = this.add.graphics().setDepth(0);
    this.highlight = this.add.graphics().setDepth(2);
    this.pieces = this.add.graphics().setDepth(3);
    this.buildSquares();

    this.cursorRect = this.add
      .rectangle(0, 0, 10, 10, 0x000000, 0)
      .setStrokeStyle(3, ACCENT, 0.95)
      .setDepth(4)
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
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.updateHud();
    this.refresh();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncOnline();
  }

  private syncOnline(): void {
    const version = this.session.online?.version ?? -1;
    if (version === this.onlineVersion) return;
    this.onlineVersion = version;
    this.updateHud();
    this.refresh();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    this.cancelHop();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.restart();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  nextLevel(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.next();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  previousLevel(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.previousLevel();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  undoCheat(): void {
    this.cancelAi();
    this.cancelHop();
    if (this.session.undo()) {
      this.updateHud();
      this.refresh();
    }
  }

  cycleMode(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.cycleMode();
    this.updateHud();
    this.refresh();
  }

  cycleElo(): void {
    this.session.cycleElo();
    this.updateHud();
  }

  get modeLabel(): string {
    return this.session.modeLabel;
  }

  get aiLabel(): string {
    return this.session.aiLabel;
  }

  get removeEnabled(): boolean {
    return this.session.cheats.remove;
  }

  get freeEnabled(): boolean {
    return this.session.cheats.free;
  }

  get extraEnabled(): boolean {
    return this.session.cheats.extra;
  }

  toggleCheat(key: "remove" | "free" | "extra"): void {
    this.session.toggleCheat(key);
    this.refresh();
  }

  crownCheat(): void {
    if (this.session.cheatCrown()) this.refresh();
  }

  winCheat(): void {
    if (this.session.cheatWin()) this.refresh();
  }

  requestHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.showHint();
    if (!hint) {
      this.showToast("No hint available.");
      return;
    }
    this.refresh();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.session.clearHint();
      this.refresh();
    });
    this.showToast("Best move marked.");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.requestHint();
      return;
    }
    if (event.code === "KeyU") {
      event.preventDefault();
      this.undoCheat();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      this.nextLevel();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.previousLevel();
      return;
    }

    if (this.isFrozen()) return;
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight"
    ) {
      event.preventDefault();
      this.moveCursor(
        event.code === "ArrowUp"
          ? "up"
          : event.code === "ArrowDown"
            ? "down"
            : event.code === "ArrowLeft"
              ? "left"
              : "right",
      );
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.onSquare(this.cursor);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private pollPad(): void {
    if (this.isFrozen()) {
      this.drainPad();
      return;
    }
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "select")) this.onSquare(this.cursor);
    if (this.shell.consumePress(0, "hint")) this.requestHint();
    if (this.shell.consumePress(0, "undo")) this.undoCheat();
  }

  /** Drops pad presses made while a dialog or the pause overlay was up. */
  private drainPad(): void {
    for (const control of ["up", "down", "left", "right", "select", "hint", "undo"]) {
      this.shell.consumePress(0, control);
    }
  }

  private moveCursor(direction: Direction): void {
    let row = this.cursor >> 3;
    let col = this.cursor & 7;
    if (direction === "up") row = Math.max(0, row - 1);
    else if (direction === "down") row = Math.min(7, row + 1);
    else if (direction === "left") col = Math.max(0, col - 1);
    else col = Math.min(7, col + 1);
    this.cursor = row * 8 + col;
    this.cursorVisible = true;
    this.refresh();
  }

  private onSquare(index: number): void {
    if (this.isFrozen()) return;
    this.cursor = index;
    if (this.session.selectSquare(index)) this.afterMove();
    else this.refresh();
  }

  private afterMove(): void {
    this.updateHud();
    this.refresh();
    this.scheduleAutoHop();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* -------------------------------- turn flow ------------------------------- */

  private scheduleAutoHop(): void {
    this.cancelHop();
    const session = this.session;
    if (session.over || session.chain < 0 || !session.humanTurn) return;
    const options = movesFor(session.state).list;
    if (options.length !== 1) return;
    const move = options[0];
    if (!move) return;
    this.hopTimer = this.time.delayedCall(AUTO_HOP_MS, () => {
      this.hopTimer = null;
      if (this.isFrozen()) return;
      if (this.session.chain !== move.f || !this.session.humanTurn) return;
      if (this.session.applyMove(move.f, move.t)) this.afterMove();
    });
  }

  private updateAi(): void {
    if (this.isFrozen()) {
      this.cancelAi();
      return;
    }
    if (this.aiQueue.length > 0) return;
    if (this.aiTimer || this.aiStepTimer) return;
    if (!this.session.needsAi) return;
    this.aiTimer = this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.needsAi) return;
      const turn = this.session.chooseAiTurn();
      this.aiQueue = turn ? turn.steps.slice() : [];
      this.runAiStep();
    });
  }

  private runAiStep(): void {
    if (this.isFrozen()) {
      this.aiQueue = [];
      return;
    }
    const step = this.aiQueue.shift();
    if (!step) return;
    if (!this.session.applyMove(step.f, step.t, true)) {
      this.aiQueue = [];
      this.refresh();
      return;
    }
    this.updateHud();
    this.refresh();
    if (this.aiQueue.length > 0 && this.session.chain >= 0) {
      this.aiStepTimer = this.time.delayedCall(AI_CHAIN_DELAY_MS, () => {
        this.aiStepTimer = null;
        this.runAiStep();
      });
    } else {
      this.aiQueue = [];
    }
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
    this.aiStepTimer?.remove(false);
    this.aiStepTimer = null;
    this.aiQueue = [];
  }

  private cancelHop(): void {
    this.hopTimer?.remove(false);
    this.hopTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.cancelHop();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  private cancelAll(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.tweens.killAll();
  }

  /* --------------------------------- board ---------------------------------- */

  private buildSquares(): void {
    for (let index = 0; index < CELL_COUNT; index += 1) {
      const row = index >> 3;
      const col = index & 7;
      const square = this.add
        .rectangle(0, 0, 10, 10, (row + col) % 2 === 1 ? SQUARE_DARK : SQUARE_LIGHT)
        .setInteractive({ useHandCursor: true });
      square.on("pointerdown", () => this.onSquare(index));
      this.squares.push(square);
    }
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return { x: left + ((index & 7) + 0.5) * cell, y: top + ((index >> 3) + 0.5) * cell };
  }

  private layout(): void {
    const { width, height } = this.scale;
    const boardSize = Math.max(160, Math.min(width - 32, height - 32, 640));
    const cell = boardSize / BOARD_SIZE;
    this.metrics = {
      left: width / 2 - boardSize / 2,
      top: height / 2 - boardSize / 2,
      cell,
    };

    this.boardFrame?.clear();
    if (this.boardFrame) {
      this.boardFrame.fillStyle(PANEL, 0.9);
      this.boardFrame.fillRoundedRect(
        this.metrics.left - 12,
        this.metrics.top - 12,
        boardSize + 24,
        boardSize + 24,
        14,
      );
      this.boardFrame.lineStyle(1, BORDER, 0.9);
      this.boardFrame.strokeRoundedRect(
        this.metrics.left - 12,
        this.metrics.top - 12,
        boardSize + 24,
        boardSize + 24,
        14,
      );
    }

    this.squares.forEach((square, index) => {
      const center = this.cellCenter(index);
      square.setPosition(center.x, center.y);
      square.setSize(cell, cell);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = square.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) {
        input.hitArea.setSize(cell, cell);
      }
    });

    this.cursorRect?.setSize(cell - 6, cell - 6);
    this.toastText?.setPosition(width / 2, height - 22);
    this.refresh();
  }

  private refresh(): void {
    const highlight = this.highlight;
    const pieces = this.pieces;
    if (!highlight || !pieces) return;
    highlight.clear();
    pieces.clear();

    const session = this.session;
    const state = session.state;
    const cell = this.metrics.cell;

    if (state.last) {
      this.outline(highlight, state.last.f, WARNING, 2.5, 3);
      this.outline(highlight, state.last.t, WARNING, 2.5, 3);
    }

    const legal = session.legalNow();
    for (const index of legal.forced) {
      if (index !== session.selected) this.ring(highlight, index, WARNING, 3);
    }
    if (session.selected >= 0) this.outline(highlight, session.selected, ACCENT, 3, 2);

    if (session.humanTurn && session.selected >= 0) {
      for (const move of legal.list) {
        if (move.f !== session.selected) continue;
        if (move.mid !== undefined) this.ring(highlight, move.t, DANGER, 3);
        else this.dot(highlight, move.t);
      }
    }

    if (session.cheats.remove && session.humanTurn) {
      for (let index = 0; index < CELL_COUNT; index += 1) {
        const piece = pieceAt(state.board, index);
        if (piece && colorOf(piece) !== state.turn) this.ring(highlight, index, DANGER, 3);
      }
    }

    if (session.hint) {
      this.ring(highlight, session.hint.f, SUCCESS, 3);
      this.ring(highlight, session.hint.t, SUCCESS, 2);
    }

    for (let index = 0; index < CELL_COUNT; index += 1) {
      const piece = pieceAt(state.board, index);
      if (!piece) continue;
      const center = this.cellCenter(index);
      this.drawPiece(pieces, center.x, center.y, piece, cell);
    }

    const showCursor = this.cursorVisible && !this.isFrozen();
    this.cursorRect?.setVisible(showCursor);
    if (showCursor) {
      const center = this.cellCenter(this.cursor);
      this.cursorRect?.setPosition(center.x, center.y);
    }
  }

  private outline(
    graphics: Phaser.GameObjects.Graphics,
    index: number,
    color: number,
    width: number,
    inset: number,
  ): void {
    const { left, top, cell } = this.metrics;
    graphics.lineStyle(width, color, 0.95);
    graphics.strokeRect(
      left + (index & 7) * cell + inset,
      top + (index >> 3) * cell + inset,
      cell - inset * 2,
      cell - inset * 2,
    );
  }

  private ring(
    graphics: Phaser.GameObjects.Graphics,
    index: number,
    color: number,
    width: number,
  ): void {
    const center = this.cellCenter(index);
    graphics.lineStyle(width, color, 1);
    graphics.strokeCircle(center.x, center.y, this.metrics.cell * 0.42);
  }

  private dot(graphics: Phaser.GameObjects.Graphics, index: number): void {
    const center = this.cellCenter(index);
    graphics.fillStyle(ACCENT, 0.8);
    graphics.fillCircle(center.x, center.y, this.metrics.cell * 0.13);
  }

  private drawPiece(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    piece: Piece,
    cell: number,
  ): void {
    const red = colorOf(piece) === "r";
    const radius = cell * 0.32;

    graphics.fillStyle(0x000000, 0.25);
    graphics.fillCircle(x + 1.5, y + 2.5, radius);
    graphics.fillStyle(red ? RED_PIECE : BLACK_PIECE, 1);
    graphics.fillCircle(x, y, radius);
    graphics.lineStyle(2, red ? RED_EDGE : BLACK_EDGE, 1);
    graphics.strokeCircle(x, y, radius);

    if (isKing(piece)) {
      const scale = cell / 60;
      const crown = [
        [-8, 5],
        [-8, -2],
        [-4, 1.5],
        [0, -6],
        [4, 1.5],
        [8, -2],
        [8, 5],
      ].map(([px, py]) => new Phaser.Math.Vector2(x + (px ?? 0) * scale, y + (py ?? 0) * scale));
      graphics.fillStyle(CROWN, 1);
      graphics.fillPoints(crown, true);
      graphics.lineStyle(1.2, CROWN_EDGE, 1);
      graphics.strokePoints(crown, true);
    } else {
      graphics.lineStyle(1.5, red ? RED_RING : BLACK_RING, 0.55);
      graphics.strokeCircle(x, y, radius * 0.62);
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "turn",
      session.onlineMode ? (session.humanTurn ? "YOU" : "THEM") : colorName(session.turn).toUpperCase(),
    );
    this.shell.setChip("status", session.statusText());
    this.shell.setChip(
      "captured",
      `R ${session.capturedByRed} \u00b7 B ${session.capturedByBlack}`,
    );
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("objective", session.objectiveLabel);
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setActiveSeat((session.onlineMode ? session.onlineSeat : 0) as 0 | 1 | 2 | 3);
  }

  private handleResult(result: CheckersResult): void {
    this.pendingResult = result;
    this.updateHud();
    this.refresh();
    if (this.resultTimer) return;
    this.resultTimer = this.time.delayedCall(700, () => {
      this.resultTimer = null;
      const info = this.pendingResult;
      if (!info) return;
      this.pendingResult = null;
      this.showResult(info);
    });
  }

  private showResult(result: CheckersResult): void {
    if (this.session.onlineMode) {
      this.shell.showDialog("result", {
        title: result.title,
        body: `Room ${this.session.online?.code ?? ""}. ${result.detail}`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const lines = [result.detail];
    if (result.best) lines.push(`New best: ${result.moves} moves.`);
    if (result.cheated) lines.push("Cheat run: no best score saved.");
    const actions: DialogAction[] = [];
    if (result.mode === "campaign") {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push(
        result.winner === "r" && result.objectiveMet
          ? { label: "Next level", variant: "primary", onClick: () => this.nextLevel() }
          : { label: "Try again", variant: "primary", onClick: () => this.restartLevel() },
      );
    } else {
      actions.push({ label: "Play again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", {
      title: result.title,
      body: lines.join(" "),
      actions,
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
