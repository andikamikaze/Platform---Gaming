/*
 * Phaser view for online Tic Tac Toe. Rules and host authority live in
 * online.ts / online-controller.ts; this scene only renders the shared state
 * and forwards local input as room actions.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import type { Player } from "./logic";
import type { TicTacToeOnline } from "./online-controller";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const GRID = tokenColor("color-border", "dark") ?? 0x2b3340;
const CURSOR = tokenColor("color-text-muted", "dark") ?? 0x9ca3af;
const X_COLOR = 0x2563eb;
const O_COLOR = 0xdc2626;
const BOARD_CELLS = 9;
const RESULT_DELAY_MS = 450;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

function markLabel(mark: Player): "X" | "O" {
  return mark === 1 ? "X" : "O";
}

export interface TicTacToeOnlineHooks {
  onHelp: () => void;
}

export class TicTacToeOnlineScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly online: TicTacToeOnline;
  private readonly hooks: TicTacToeOnlineHooks;

  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private marksLayer: Phaser.GameObjects.Container | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private readonly hitZones: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 64 };

  private hover = -1;
  private cursor = 4;
  private cursorVisible = false;
  private lastVersion = -1;
  private shownRound = -1;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, online: TicTacToeOnline, hooks: TicTacToeOnlineHooks) {
    super("tic-tac-toe-online");
    this.shell = shell;
    this.online = online;
    this.hooks = hooks;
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
      this.resultTimer?.remove(false);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.updateHud();
  }

  update(): void {
    this.pollPad();
    if (this.online.version === this.lastVersion) return;
    this.lastVersion = this.online.version;
    this.shell.hideRoomLobby();
    this.rebuild(true);
    this.updateHud();
    this.scheduleResult();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.online.send({ type: "rematch" });
  }

  /* ------------------------------- rendering -------------------------------- */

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

  private rebuild(instant: boolean): void {
    const layer = this.marksLayer;
    if (!layer) return;
    for (const child of layer.getAll()) this.tweens.killTweensOf(child);
    layer.removeAll(true);

    const state = this.online.state;
    for (let index = 0; index < BOARD_CELLS; index += 1) {
      const mark = state.board[index];
      if (!mark) continue;
      const dimmed = state.over && state.line !== null && !state.line.includes(index);
      const container = this.makeMark(index, mark);
      if (dimmed) container.setAlpha(0.3);
      if (!instant && index === state.last) {
        container.setAlpha(0).setScale(0.6);
        this.tweens.add({
          targets: container,
          alpha: dimmed ? 0.3 : 1,
          scaleX: 1,
          scaleY: 1,
          duration: 160,
        });
      }
    }
    this.redrawOverlay();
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
    const state = this.online.state;
    const { cell } = this.metrics;

    if (state.over && state.line && state.winner !== 0) {
      const start = this.cellCenter(state.line[0]);
      const end = this.cellCenter(state.line[2]);
      graphics.lineStyle(this.markWidth() * 0.9, state.winner === 1 ? X_COLOR : O_COLOR, 0.9);
      graphics.lineBetween(start.x, start.y, end.x, end.y);
    }

    const preview = this.hover >= 0 ? this.hover : this.cursorVisible ? this.cursor : -1;
    if (preview >= 0 && this.canPlay(preview)) {
      const center = this.cellCenter(preview);
      const mark = this.online.myMark;
      graphics.fillStyle(mark === 1 ? X_COLOR : O_COLOR, 0.08);
      graphics.fillRoundedRect(
        center.x - cell * 0.44,
        center.y - cell * 0.44,
        cell * 0.88,
        cell * 0.88,
        12,
      );
      this.drawMarkShape(graphics, center.x, center.y, mark, cell * 0.26, 0.24, this.markWidth());
    }

    if (this.cursorVisible && !state.over) {
      const center = this.cellCenter(this.cursor);
      graphics.lineStyle(1.5, CURSOR, 0.85);
      graphics.strokeRoundedRect(
        center.x - cell * 0.46,
        center.y - cell * 0.46,
        cell * 0.92,
        cell * 0.92,
        10,
      );
    }
  }

  /* --------------------------------- input ---------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canPlay(cell: number): boolean {
    return (
      !this.isFrozen() &&
      this.online.isMyTurn &&
      !this.online.state.board[cell]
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
      this.hooks.onHelp();
      return;
    }
    if (this.isFrozen() || this.online.state.over || !this.online.isMyTurn) return;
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

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const place = this.shell.consumePress(0, "place");
    if (this.isFrozen()) return;
    if (left) this.moveCursor("ArrowLeft");
    if (right) this.moveCursor("ArrowRight");
    if (up) this.moveCursor("ArrowUp");
    if (down) this.moveCursor("ArrowDown");
    if (place) this.tryPlace(this.cursor);
  }

  private tryPlace(cell: number): void {
    if (!this.canPlay(cell)) return;
    this.online.send({ type: "move", cell });
  }

  /* --------------------------------- result --------------------------------- */

  private scheduleResult(): void {
    const state = this.online.state;
    if (!state.over || state.round === this.shownRound || this.resultTimer) return;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      this.showResult();
    });
  }

  private showResult(): void {
    const state = this.online.state;
    if (!state.over || state.round === this.shownRound) return;
    this.shownRound = state.round;
    const title =
      state.winner === 0
        ? "Draw"
        : state.winner === this.online.myMark
          ? "You win!"
          : "You lose";
    const body = `Round ${state.round}. Score X ${state.score.p1} - ${state.score.p2} O, ${state.score.draws} draw.`;
    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        {
          label: "Rematch",
          variant: "primary",
          onClick: () => this.online.send({ type: "rematch" }),
        },
        { label: "Close" },
      ],
    });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.online.state;
    this.shell.setChip("turn", state.over ? "OVER" : markLabel(state.turn));
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("you", `You: ${markLabel(this.online.myMark)}`);
    this.shell.setChip("level", "Online");
    this.shell.setChip(
      "score",
      `X ${state.score.p1} \u00b7 O ${state.score.p2} \u00b7 D ${state.score.draws}`,
    );
    this.shell.setChip("streak", `R${state.round}`);
    this.shell.setChip("best", this.online.code);
    this.shell.setActiveSeat((this.online.seat === 1 ? 1 : 0) as 0 | 1);
  }

  private statusText(): string {
    const state = this.online.state;
    if (state.over) {
      if (state.winner === 0) return "Draw";
      return state.winner === this.online.myMark ? "You win" : "You lose";
    }
    if (state.turn === this.online.myMark) return "Your turn";
    return `P${state.turn === 1 ? 1 : 2} thinking`;
  }
}
