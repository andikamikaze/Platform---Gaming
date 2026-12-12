/*
 * Phaser view for chess. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the board and wires pointer,
 * keyboard and touch-pad input.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  FILES,
  type Color,
  type PieceType,
  inCheck,
  kingSquare,
  pieceColor,
  pieceType,
} from "./logic";
import { ChessSession, CLASS_LABELS, type ChessResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;

/* Legacy chess palette. */
const SQUARE_LIGHT = 0xeef0f3;
const SQUARE_DARK = 0x9faab8;
const PIECE_WHITE = "#fbfbf9";
const PIECE_WHITE_EDGE = "#39404d";
const PIECE_BLACK = "#39404d";
const PIECE_BLACK_EDGE = "#e7e9ee";

const GLYPHS: Record<PieceType, string> = {
  p: "\u265f",
  n: "\u265e",
  b: "\u265d",
  r: "\u265c",
  q: "\u265b",
  k: "\u265a",
};

const AI_DELAY_MS = 420;
const HINT_MS = 3200;

type Direction = "up" | "down" | "left" | "right";

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
  sidebarX: number;
  sidebarWidth: number;
  showSidebar: boolean;
}

export interface ChessSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class ChessScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ChessSceneHooks;
  readonly session: ChessSession;
  private readonly squares: Phaser.GameObjects.Rectangle[] = [];
  private readonly pieceTexts: Phaser.GameObjects.Text[] = [];
  private readonly rankTexts: Phaser.GameObjects.Text[] = [];
  private readonly fileTexts: Phaser.GameObjects.Text[] = [];

  private boardFrame: Phaser.GameObjects.Graphics | null = null;
  private onlineVersion = -1;
  private highlight: Phaser.GameObjects.Graphics | null = null;
  private cursorRect: Phaser.GameObjects.Rectangle | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private movesText: Phaser.GameObjects.Text | null = null;
  private infoText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = {
    left: 0,
    top: 0,
    cell: 56,
    size: 448,
    sidebarX: 0,
    sidebarWidth: 0,
    showSidebar: false,
  };
  private cursor = 52;
  private cursorVisible = false;
  private flipped = false;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: ChessResult | null = null;

  constructor(shell: GameShell, hooks: ChessSceneHooks) {
    super("chess");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ChessSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardFrame = this.add.graphics().setDepth(0);
    this.highlight = this.add.graphics().setDepth(2);
    this.buildSquares();
    this.buildPieces();
    this.buildCoordinates();
    this.buildSidebar();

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

    this.syncOrientation();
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
    this.maybeAi();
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
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.shell.hideDialog("result");
    this.session.restart();
    this.syncOrientation();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.shell.hideDialog("result");
    this.session.next();
    this.syncOrientation();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  previousLevel(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.shell.hideDialog("result");
    this.session.previousLevel();
    this.syncOrientation();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  cycleMode(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.shell.hideDialog("result");
    this.session.cycleMode();
    this.syncOrientation();
    this.updateHud();
    this.refresh();
  }

  cycleElo(): void {
    this.session.cycleElo();
    this.updateHud();
  }

  cycleNext(): void {
    if (this.session.mode !== "campaign") {
      this.restartLevel();
      return;
    }
    if (this.session.levelIndex < this.session.unlocked) this.nextLevel();
    else this.restartLevel();
  }

  undoCheat(): void {
    this.cancelAi();
    this.shell.hideDialog("result");
    if (this.session.undo()) {
      this.updateHud();
      this.refresh();
    }
  }

  cheatSkip(): void {
    this.cancelAi();
    if (this.session.cheatSkip()) {
      this.updateHud();
      this.refresh();
    }
  }

  flipBoard(): void {
    this.flipped = !this.flipped;
    this.layout();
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

  toggleFreeze(): boolean {
    const frozen = this.session.toggleFreeze();
    if (frozen) this.cancelAi();
    this.refresh();
    return frozen;
  }

  armCheat(kind: "remove" | "promote"): void {
    this.session.armCheat(kind);
    this.refresh();
  }

  get freezeEnabled(): boolean {
    return this.session.cheats.freeze;
  }

  get modeLabel(): string {
    return this.session.modeLabel;
  }

  get aiLabel(): string {
    return this.session.aiLabel;
  }

  get pendingCheat(): string | null {
    return this.session.pendingCheat;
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
    const code = event.code;

    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyI") {
      event.preventDefault();
      this.requestHint();
      return;
    }
    if (code === "KeyU") {
      event.preventDefault();
      this.undoCheat();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyN") {
      event.preventDefault();
      this.cycleNext();
      return;
    }
    if (code === "KeyB") {
      event.preventDefault();
      this.previousLevel();
      return;
    }
    if (code === "KeyF") {
      event.preventDefault();
      this.flipBoard();
      return;
    }

    if (this.isFrozen()) return;
    if (target instanceof HTMLElement && target.closest("button")) {
      if (event.code !== "ArrowUp" && event.code !== "ArrowDown" && event.code !== "ArrowLeft" && event.code !== "ArrowRight") {
        return;
      }
    }

    if (code === "ArrowUp" || code === "ArrowDown" || code === "ArrowLeft" || code === "ArrowRight") {
      event.preventDefault();
      this.moveCursor(
        code === "ArrowUp" ? "up" : code === "ArrowDown" ? "down" : code === "ArrowLeft" ? "left" : "right",
      );
      return;
    }
    if (code === "Enter" || code === "Space") {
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
    if (this.shell.consumePress(0, "flip")) this.flipBoard();
  }

  private drainPad(): void {
    for (const control of ["up", "down", "left", "right", "select", "hint", "undo", "flip"]) {
      this.shell.consumePress(0, control);
    }
  }

  private moveCursor(direction: Direction): void {
    let display = this.flipped ? 63 - this.cursor : this.cursor;
    let row = display >> 3;
    let col = display & 7;
    if (direction === "up") row = Math.max(0, row - 1);
    else if (direction === "down") row = Math.min(7, row + 1);
    else if (direction === "left") col = Math.max(0, col - 1);
    else col = Math.min(7, col + 1);
    display = row * 8 + col;
    this.cursor = this.flipped ? 63 - display : display;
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
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* -------------------------------- turn flow ------------------------------- */

  private maybeAi(): void {
    if (this.isFrozen() || this.session.cheats.freeze) {
      this.cancelAi();
      return;
    }
    if (this.aiTimer || !this.session.needsAi) return;
    this.updateHud();
    this.aiTimer = this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiTimer = null;
      if (this.isFrozen() || this.session.cheats.freeze || !this.session.needsAi) return;
      const move = this.session.chooseAiMove();
      if (move) {
        this.session.applyMove(move.f, move.t, true);
        this.updateHud();
        this.refresh();
      }
    });
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  /* --------------------------------- board ---------------------------------- */

  private buildSquares(): void {
    for (let index = 0; index < 64; index += 1) {
      const row = index >> 3;
      const col = index & 7;
      const square = this.add
        .rectangle(0, 0, 10, 10, (row + col) % 2 === 1 ? SQUARE_DARK : SQUARE_LIGHT)
        .setDepth(0)
        .setInteractive({ useHandCursor: true });
      square.on("pointerdown", () => this.onSquare(index));
      this.squares.push(square);
    }
  }

  private buildPieces(): void {
    for (let index = 0; index < 64; index += 1) {
      const text = this.add
        .text(0, 0, "", {
          fontFamily: '"Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", serif',
          fontSize: "40px",
          color: PIECE_BLACK,
        })
        .setOrigin(0.5)
        .setDepth(3)
        .setVisible(false);
      this.pieceTexts.push(text);
    }
  }

  private buildCoordinates(): void {
    for (let index = 0; index < 8; index += 1) {
      this.rankTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: "monospace", fontSize: "11px", color: TEXT })
          .setOrigin(0.5)
          .setAlpha(0.75)
          .setDepth(1),
      );
      this.fileTexts.push(
        this.add
          .text(0, 0, "", { fontFamily: "monospace", fontSize: "11px", color: TEXT })
          .setOrigin(0.5)
          .setAlpha(0.75)
          .setDepth(1),
      );
    }
  }

  private buildSidebar(): void {
    this.movesText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: TEXT,
        lineSpacing: 4,
      })
      .setDepth(1);
    this.infoText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: TEXT,
        lineSpacing: 4,
      })
      .setDepth(1);
  }

  private displayIndex(index: number): number {
    return this.flipped ? 63 - index : index;
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    const display = this.displayIndex(index);
    return {
      x: left + ((display & 7) + 0.5) * cell,
      y: top + ((display >> 3) + 0.5) * cell,
    };
  }

  private syncOrientation(): void {
    const player: Color = this.session.mode === "campaign" ? this.session.level.player : "w";
    this.flipped = player === "b";
    this.cursor = this.flipped ? 11 : 52;
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const showSidebar = width >= 900;
    const sidebarWidth = showSidebar ? Math.min(240, width * 0.24) : 0;
    const boardArea = width - sidebarWidth;
    const size = Math.max(160, Math.min(boardArea - 64, height - 64, 640));
    const cell = size / 8;
    const left = boardArea / 2 - size / 2;
    const top = height / 2 - size / 2;
    this.metrics = {
      left,
      top,
      cell,
      size,
      sidebarX: boardArea + 16,
      sidebarWidth: sidebarWidth - 32,
      showSidebar,
    };

    this.boardFrame?.clear();
    if (this.boardFrame) {
      this.boardFrame.fillStyle(PANEL, 0.9);
      this.boardFrame.fillRoundedRect(left - 12, top - 12, size + 24, size + 24, 14);
      this.boardFrame.lineStyle(1, BORDER, 0.9);
      this.boardFrame.strokeRoundedRect(left - 12, top - 12, size + 24, size + 24, 14);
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

    for (let dr = 0; dr < 8; dr += 1) {
      const rank = this.rankTexts[dr];
      rank?.setText(String(this.flipped ? dr + 1 : 8 - dr));
      rank?.setPosition(left - 16, top + (dr + 0.5) * cell);
    }
    for (let dc = 0; dc < 8; dc += 1) {
      const file = this.fileTexts[dc];
      file?.setText(FILES[this.flipped ? 7 - dc : dc] ?? "");
      file?.setPosition(left + (dc + 0.5) * cell, top + size + 16);
    }

    this.cursorRect?.setSize(cell - 6, cell - 6);
    this.toastText?.setPosition(width / 2, height - 22);
    this.movesText
      ?.setPosition(this.metrics.sidebarX, top)
      .setWordWrapWidth(Math.max(80, this.metrics.sidebarWidth))
      .setVisible(showSidebar);
    this.infoText
      ?.setPosition(this.metrics.sidebarX, top + size - 120)
      .setWordWrapWidth(Math.max(80, this.metrics.sidebarWidth))
      .setVisible(showSidebar);
    this.refresh();
  }

  private refresh(): void {
    const highlight = this.highlight;
    if (!highlight) return;
    highlight.clear();

    const session = this.session;
    const state = session.state;
    const cell = this.metrics.cell;

    if (state.last) {
      this.outline(highlight, state.last.f, WARNING, 2.5, 3);
      this.outline(highlight, state.last.t, WARNING, 2.5, 3);
    }
    if (inCheck(state.b, state.turn)) {
      this.outline(highlight, kingSquare(state.b, state.turn), DANGER, 3, 2);
    }
    if (session.selected >= 0) this.outline(highlight, session.selected, ACCENT, 3, 2);

    if (session.humanTurn && session.selected >= 0) {
      for (const move of session.legalNow()) {
        if (move.f !== session.selected) continue;
        if (state.b[move.t] || move.flag === "ep") this.ring(highlight, move.t, DANGER, 3);
        else this.dot(highlight, move.t);
      }
    }

    if (session.pendingCheat) {
      for (let index = 0; index < 64; index += 1) {
        const piece = state.b[index];
        if (!piece) continue;
        const enemy = pieceColor(piece) !== state.turn && pieceType(piece) !== "k";
        const pawn = pieceColor(piece) === state.turn && pieceType(piece) === "p";
        if ((session.pendingCheat === "remove" && enemy) || (session.pendingCheat === "promote" && pawn)) {
          this.ring(highlight, index, DANGER, 2.5);
        }
      }
    }

    if (session.hint) {
      this.outline(highlight, session.hint.f, SUCCESS, 3, 2);
      this.outline(highlight, session.hint.t, SUCCESS, 3, 2);
    }

    for (let index = 0; index < 64; index += 1) {
      const text = this.pieceTexts[index];
      const piece = state.b[index];
      if (!text) continue;
      if (!piece) {
        text.setVisible(false);
        continue;
      }
      const center = this.cellCenter(index);
      const white = pieceColor(piece) === "w";
      text
        .setText(GLYPHS[pieceType(piece)])
        .setFontSize(Math.round(cell * 0.78))
        .setColor(white ? PIECE_WHITE : PIECE_BLACK)
        .setStroke(white ? PIECE_WHITE_EDGE : PIECE_BLACK_EDGE, 2)
        .setPosition(center.x, center.y)
        .setVisible(true);
    }

    this.movesText?.setText(this.moveListText());
    this.infoText?.setText(this.infoTextValue());

    const showCursor = this.cursorVisible && !this.isFrozen();
    this.cursorRect?.setVisible(showCursor);
    if (showCursor) {
      const center = this.cellCenter(this.cursor);
      this.cursorRect?.setPosition(center.x, center.y);
    }
  }

  private moveListText(): string {
    const moves = this.session.state.moves;
    if (!moves.length) return "No moves yet";
    const start = Math.max(0, (Math.floor((moves.length - 18) / 2) * 2) | 0);
    const lines: string[] = [];
    if (start > 0) lines.push("\u2026");
    for (let index = start; index < moves.length; index += 2) {
      const number = index / 2 + 1;
      const whiteMove = moves[index];
      const blackMove = moves[index + 1];
      const white = whiteMove ? `${whiteMove.san}${CLASS_LABELS[whiteMove.cls].symbol}` : "";
      const black = blackMove ? `${blackMove.san}${CLASS_LABELS[blackMove.cls].symbol}` : "";
      lines.push(`${number}. ${white}${black ? ` ${black}` : ""}`);
    }
    return lines.join("\n");
  }

  private infoTextValue(): string {
    const session = this.session;
    const whiteTray = session.state.capW.map((piece) => GLYPHS[pieceType(piece)]).join("") || "none";
    const blackTray = session.state.capB.map((piece) => GLYPHS[pieceType(piece)]).join("") || "none";
    const lines = [
      `Level ${session.levelIndex} \u00b7 ${session.level.name}`,
      `Material ${session.materialLabel()}`,
      `Captured ${session.capturedLabel()}`,
      `W took ${whiteTray}`,
      `B took ${blackTray}`,
      `Last ${session.lastMoveLabel()}`,
      `Bot ${session.aiLabel}`,
    ];
    if (session.cheats.freeze) lines.push("Bot frozen");
    return lines.join("\n");
  }

  private outline(
    graphics: Phaser.GameObjects.Graphics,
    index: number,
    color: number,
    width: number,
    inset: number,
  ): void {
    const { left, top, cell } = this.metrics;
    const display = this.displayIndex(index);
    graphics.lineStyle(width, color, 0.95);
    graphics.strokeRect(
      left + (display & 7) * cell + inset,
      top + (display >> 3) * cell + inset,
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

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "turn",
      session.onlineMode ? (session.humanTurn ? "YOU" : "THEM") : session.turnLabel,
    );
    this.shell.setChip("status", session.statusText());
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("objective", session.objectiveLabel);
    this.shell.setChip("eval", session.evalLabel());
    this.shell.setChip("last", session.lastMoveLabel());
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setActiveSeat((session.onlineMode ? session.onlineSeat : 0) as 0 | 1 | 2 | 3);
  }

  private handleResult(result: ChessResult): void {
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

  private showResult(result: ChessResult): void {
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
        result.objectiveMet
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
