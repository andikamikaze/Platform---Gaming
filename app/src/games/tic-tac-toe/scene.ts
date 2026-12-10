/*
 * Phaser view for Tic Tac Toe. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the 3x3 board and turns
 * pointer, keyboard and touch-pad input into moves.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { Player } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TicTacToeSession, levelLabel, markLabel, type RoundResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const GRID = tokenColor("color-border", "dark") ?? 0x2b3340;
const CURSOR = tokenColor("color-text-muted", "dark") ?? 0x9ca3af;

/** Legacy mark colours: blue X, red O. */
const X_COLOR = 0x2563eb;
const O_COLOR = 0xdc2626;

const AI_DELAY_MS = 480;
const RESULT_DELAY_MS = 650;
const HINT_MS = 2600;
const BOARD_CELLS = 9;

export interface TicTacToeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export class TicTacToeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TicTacToeSceneHooks;
  private readonly session: TicTacToeSession;

  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private marksLayer: Phaser.GameObjects.Container | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private readonly hitZones: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 64 };

  private hover = -1;
  private cursor = 4;
  private cursorVisible = false;
  private oneShotHint: number | null = null;
  private busy = false;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: RoundResult | null = null;

  constructor(shell: GameShell, hooks: TicTacToeSceneHooks) {
    super("tic-tac-toe");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TicTacToeSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardGraphics = this.add.graphics();
    this.marksLayer = this.add.container(0, 0);
    this.overlayGraphics = this.add.graphics();
    this.createHitZones();
    this.layout();
    this.rebuild(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild(true);
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild(true);
    this.updateHud();
  }

  newPuzzle(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.newPuzzle(101 + Math.floor(Math.random() * 300));
    this.rebuild(true);
    this.updateHud();
  }

  get hintEnabled(): boolean {
    return this.session.cheats.hint;
  }

  get skipArmed(): boolean {
    return this.session.skipAi;
  }

  get aiStrength(): "Easy" | "Perfect" {
    return this.session.difficulty === "easy" ? "Easy" : "Perfect";
  }

  toggleHintCheat(): void {
    this.session.toggleHint();
    this.redrawOverlay();
  }

  toggleSkipCheat(): void {
    this.session.toggleSkip();
    this.updateHud();
  }

  toggleDifficultyCheat(): void {
    this.session.toggleDifficulty();
    this.updateHud();
  }

  playBestCheat(): void {
    if (this.session.playBestCheat()) this.afterMove();
  }

  undoCheat(): void {
    if (!this.session.undo()) return;
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.rebuild(true);
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.busy;
  }

  private canPlay(cell: number): boolean {
    return (
      !this.isFrozen() &&
      !this.session.over &&
      this.session.turn === this.session.humanMark &&
      !this.session.board[cell]
    );
  }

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
      this.showHint();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      this.newPuzzle();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.isFrozen() || this.session.over || this.session.turn !== this.session.humanMark) return;
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      this.cursor = Number(event.key) - 1;
      this.cursorVisible = true;
      this.tryPlace(this.cursor);
      return;
    }
    if (
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight" ||
      event.code === "ArrowUp" ||
      event.code === "ArrowDown"
    ) {
      event.preventDefault();
      this.cursorVisible = true;
      this.moveCursor(event.code);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      if (this.cursorVisible) {
        event.preventDefault();
        this.tryPlace(this.cursor);
      }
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
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const place = this.shell.consumePress(0, "place");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (left) this.moveCursor("ArrowLeft");
    if (right) this.moveCursor("ArrowRight");
    if (up) this.moveCursor("ArrowUp");
    if (down) this.moveCursor("ArrowDown");
    if (place) this.tryPlace(this.cursor);
    if (hint) this.showHint();
  }

  private moveCursor(code: string): void {
    const row = Math.floor(this.cursor / 3);
    const col = this.cursor % 3;
    if (code === "ArrowLeft") this.cursor = row * 3 + ((col + 2) % 3);
    else if (code === "ArrowRight") this.cursor = row * 3 + ((col + 1) % 3);
    else if (code === "ArrowUp") this.cursor = ((row + 2) % 3) * 3 + col;
    else this.cursor = ((row + 1) % 3) * 3 + col;
    this.cursorVisible = true;
    this.redrawOverlay();
  }

  /* --------------------------------- board ---------------------------------- */

  private createHitZones(): void {
    for (let index = 0; index < BOARD_CELLS; index += 1) {
      const zone = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        this.hover = -1;
        this.cursorVisible = false;
        this.tryPlace(index);
      });
      zone.on("pointerover", () => {
        this.hover = index;
        this.cursorVisible = false;
        this.redrawOverlay();
      });
      zone.on("pointerout", () => {
        if (this.hover === index) this.hover = -1;
        this.redrawOverlay();
      });
      this.hitZones.push(zone);
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 18;
    const reserveTop = 40;
    const cell = Math.max(
      30,
      Math.min((width - margin * 2) / 3, (height - margin * 2 - reserveTop) / 3, 150),
    );
    const boardSize = cell * 3;
    const left = (width - boardSize) / 2;
    const top = Math.max(reserveTop, (height - boardSize) / 2 + reserveTop / 2);
    this.metrics = { left, top, cell };

    this.drawBoard();
    this.hitZones.forEach((zone, index) => {
      zone.setPosition(
        left + (index % 3 + 0.5) * cell,
        top + (Math.floor(index / 3) + 0.5) * cell,
      );
      zone.setSize(cell, cell);
    });
    this.rebuild(true);
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return {
      x: left + (index % 3 + 0.5) * cell,
      y: top + (Math.floor(index / 3) + 0.5) * cell,
    };
  }

  private drawBoard(): void {
    const graphics = this.boardGraphics;
    if (!graphics) return;
    const { left, top, cell } = this.metrics;
    const size = cell * 3;
    graphics.clear();
    graphics.fillStyle(BOARD, 1);
    graphics.fillRoundedRect(left - 8, top - 8, size + 16, size + 16, 18);
    graphics.lineStyle(1, GRID, 1);
    graphics.strokeRoundedRect(left - 8, top - 8, size + 16, size + 16, 18);
    graphics.lineStyle(2, GRID, 1);
    for (let line = 1; line < 3; line += 1) {
      const x = left + line * cell;
      graphics.lineBetween(x, top + 8, x, top + size - 8);
      const y = top + line * cell;
      graphics.lineBetween(left + 8, y, left + size - 8, y);
    }
  }

  /* ------------------------------- rendering -------------------------------- */

  private rebuild(instant: boolean): void {
    this.rebuildMarks(instant);
    this.redrawOverlay();
  }

  private rebuildMarks(instant: boolean): void {
    const layer = this.marksLayer;
    if (!layer) return;
    for (const child of layer.getAll()) this.tweens.killTweensOf(child);
    layer.removeAll(true);
    this.busy = false;

    const winLine = this.session.winLine;
    for (let index = 0; index < BOARD_CELLS; index += 1) {
      const mark = this.session.board[index];
      if (!mark) continue;
      const dimmed = this.session.over && winLine !== null && !winLine.includes(index);
      const container = this.makeMark(index, mark);
      if (dimmed) container.setAlpha(0.3);
      if (!instant && index === this.session.last) {
        container.setAlpha(0).setScale(0.6);
        this.busy = true;
        this.tweens.add({
          targets: container,
          alpha: dimmed ? 0.3 : 1,
          scaleX: 1,
          scaleY: 1,
          duration: 170,
          onComplete: () => {
            this.busy = false;
          },
        });
      }
    }
  }

  private makeMark(index: number, mark: Player): Phaser.GameObjects.Container {
    const center = this.cellCenter(index);
    const graphics = this.add.graphics();
    this.drawMarkShape(graphics, 0, 0, mark, this.metrics.cell * 0.26, 1, this.markWidth());
    const container = this.add.container(center.x, center.y, [graphics]);
    this.marksLayer?.add(container);
    return container;
  }

  private markWidth(): number {
    return Math.max(3, this.metrics.cell * 0.08);
  }

  private drawMarkShape(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    mark: Player,
    radius: number,
    alpha: number,
    width: number,
  ): void {
    if (mark === 1) {
      graphics.lineStyle(width, X_COLOR, alpha);
      graphics.lineBetween(x - radius, y - radius, x + radius, y + radius);
      graphics.lineBetween(x + radius, y - radius, x - radius, y + radius);
    } else {
      graphics.lineStyle(width, O_COLOR, alpha);
      graphics.strokeCircle(x, y, radius * 0.95);
    }
  }

  private redrawOverlay(): void {
    const graphics = this.overlayGraphics;
    if (!graphics) return;
    graphics.clear();
    const { cell } = this.metrics;

    const winLine = this.session.winLine;
    if (this.session.over && winLine && this.session.winner !== 0) {
      const start = this.cellCenter(winLine[0]);
      const end = this.cellCenter(winLine[2]);
      graphics.lineStyle(this.markWidth() * 0.9, this.session.winner === 1 ? X_COLOR : O_COLOR, 0.9);
      graphics.lineBetween(start.x, start.y, end.x, end.y);
    }

    const hint = this.currentHint();
    if (hint !== null) {
      const center = this.cellCenter(hint);
      const color = this.session.humanMark === 1 ? X_COLOR : O_COLOR;
      this.strokeDashedRect(
        graphics,
        center.x - cell * 0.42,
        center.y - cell * 0.42,
        cell * 0.84,
        cell * 0.84,
        color,
        2,
      );
    }

    const preview = this.hover >= 0 ? this.hover : this.cursorVisible ? this.cursor : -1;
    if (preview >= 0 && this.canPlay(preview)) {
      const center = this.cellCenter(preview);
      graphics.fillStyle(this.session.humanMark === 1 ? X_COLOR : O_COLOR, 0.08);
      graphics.fillRoundedRect(
        center.x - cell * 0.44,
        center.y - cell * 0.44,
        cell * 0.88,
        cell * 0.88,
        12,
      );
      this.drawMarkShape(
        graphics,
        center.x,
        center.y,
        this.session.humanMark,
        cell * 0.26,
        0.24,
        this.markWidth(),
      );
    }

    if (this.cursorVisible && !this.session.over) {
      const center = this.cellCenter(this.cursor);
      graphics.lineStyle(1.5, CURSOR, 0.85);
      this.strokeDashedRect(
        graphics,
        center.x - cell * 0.46,
        center.y - cell * 0.46,
        cell * 0.92,
        cell * 0.92,
        CURSOR,
        1.5,
      );
    }
  }

  private strokeDashedRect(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    lineWidth: number,
  ): void {
    graphics.lineStyle(lineWidth, color, 0.95);
    const dash = 8;
    const gap = 6;
    const edges: Array<[number, number, number, number]> = [
      [x, y, x + width, y],
      [x + width, y, x + width, y + height],
      [x + width, y + height, x, y + height],
      [x, y + height, x, y],
    ];
    for (const [x1, y1, x2, y2] of edges) {
      const length = Math.hypot(x2 - x1, y2 - y1);
      if (length === 0) continue;
      const ux = (x2 - x1) / length;
      const uy = (y2 - y1) / length;
      for (let offset = 0; offset < length; offset += dash + gap) {
        const end = Math.min(length, offset + dash);
        graphics.lineBetween(x1 + ux * offset, y1 + uy * offset, x1 + ux * end, y1 + uy * end);
      }
    }
  }

  private currentHint(): number | null {
    if (this.session.over) return null;
    if (this.oneShotHint !== null) return this.oneShotHint;
    if (this.session.cheats.hint && this.session.turn === this.session.humanMark) {
      return this.session.hintCell();
    }
    return null;
  }

  /* --------------------------------- actions -------------------------------- */

  private tryPlace(cell: number): void {
    if (!this.canPlay(cell)) return;
    if (this.session.place(cell, this.session.humanMark)) this.afterMove();
  }

  private afterMove(): void {
    this.oneShotHint = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.rebuild(false);
    this.updateHud();
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const cell = this.session.hintCell();
    if (cell === null) return;
    this.oneShotHint = cell;
    this.redrawOverlay();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.redrawOverlay();
    });
  }

  private updateAi(): void {
    if (this.aiTimer) {
      if (this.isFrozen() || !this.session.needsAi()) this.cancelAi();
      return;
    }
    if (this.isFrozen() || !this.session.needsAi()) return;
    this.aiTimer = this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.needsAi()) return;
      if (this.session.aiMove()) this.afterMove();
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
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.oneShotHint = null;
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("turn", session.over ? "OVER" : markLabel(session.turn));
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("you", `You: ${markLabel(session.humanMark)}`);
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip(
      "score",
      `${session.score.wins}W \u00b7 ${session.score.losses}L \u00b7 ${session.score.draws}D`,
    );
    this.shell.setChip("streak", String(session.streakCount));
    this.shell.setChip("best", session.bestStreak > 0 ? `${session.bestStreak}W` : "\u2014");
  }

  private statusText(): string {
    const session = this.session;
    if (session.over) {
      if (session.winner === 0) return "Draw";
      return session.winner === session.humanMark ? "You win" : "Bot wins";
    }
    return session.turn === session.humanMark ? "Your turn" : "Bot thinking";
  }

  private handleRoundEnd(result: RoundResult): void {
    this.updateHud();
    this.pendingResult = result;
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: RoundResult): void {
    const title = result.draw ? "Draw" : result.won ? "You win!" : "Bot wins";
    const parts: string[] = [];
    parts.push(
      result.practice
        ? `Practice puzzle ${result.level}.`
        : `Level ${result.level} \u00b7 ${result.name}.`,
    );
    parts.push(`Session ${result.score.wins}-${result.score.losses}-${result.score.draws}.`);
    if (result.won) {
      if (result.practice) parts.push("Practice puzzle solved.");
      else if (result.campaignComplete) parts.push("Campaign complete - endless levels unlocked.");
      else parts.push(`Level ${result.level + 1} unlocked.`);
    } else if (result.draw) {
      parts.push("Perfect defence holds a draw. Try again.");
    } else {
      parts.push("Try this level again.");
    }
    if (result.assisted) parts.push("Cheat-assisted - best streak not saved.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.practice
          ? "New puzzle"
          : result.level >= CAMPAIGN_LEVELS
            ? "Next endless"
            : "Next level",
        variant: "primary",
        onClick: () => {
          if (result.practice) this.newPuzzle();
          else this.nextLevel();
        },
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}
