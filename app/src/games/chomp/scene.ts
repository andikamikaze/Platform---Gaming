/*
 * Phaser view for Chomp. Rules, AI and campaign state live in logic.ts and
 * session.ts; this file draws the chocolate tray and turns pointer, keyboard
 * and touch-pad input into bites.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { type ChompMove, biteSize, isLegalMove } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ChompSession, levelLabel, type ChompResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x24140b;
const EDGE = tokenColor("color-border", "dark") ?? 0x3c1e0c;
const WARN = tokenColor("color-warning", "dark") ?? 0xfbbf24;

const CHOCO = 0x8b5a2b;
const CHOCO_LIGHT = 0xc68642;
const CHOCO_DARK = 0x5c3317;
const CHOCO_EDGE = 0x3c1e0c;
const POISON = 0x34d399;
const POISON_LIGHT = 0x86efac;
const POISON_DARK = 0x0f766e;
const POISON_EDGE = 0x134e4a;
const PREVIEW_TINT = 0xfff8dc;

const AI_DELAY_MS = 520;
const HINT_MS = 2800;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  gap: number;
}

export interface ChompSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class ChompScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ChompSceneHooks;
  readonly session: ChompSession;

  private trayGraphics: Phaser.GameObjects.Graphics | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private overlayLayer: Phaser.GameObjects.Container | null = null;
  private crumbLayer: Phaser.GameObjects.Container | null = null;
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 40, gap: 4 };

  private preview: ChompMove | null = null;
  private cursor: ChompMove = { r: 0, c: 1 };
  private cursorVisible = false;
  private hintMove: ChompMove | null = null;
  private status: string | null = null;
  private onlineVersion = -1;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: ChompResult | null = null;

  constructor(shell: GameShell, hooks: ChompSceneHooks) {
    super("chomp");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ChompSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.trayGraphics = this.add.graphics();
    this.boardLayer = this.add.container(0, 0);
    this.overlayLayer = this.add.container(0, 0);
    this.crumbLayer = this.add.container(0, 0);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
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
    this.afterMove();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
    this.layout();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
    this.layout();
  }

  prevLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
    this.layout();
  }

  get modeLabel(): string {
    return this.session.mode === "soloBot" ? "Vs Bot" : "2 Players";
  }

  get difficultyLabel(): string {
    return this.session.difficulty === "hard" ? "Hard" : "Easy";
  }

  toggleMode(): void {
    this.session.toggleMode();
    this.resetView();
    this.updateHud();
  }

  toggleDifficulty(): void {
    this.session.toggleDifficulty();
    this.updateHud();
  }

  hintCheat(): void {
    if (!this.canAct()) return;
    const move = this.session.hint();
    if (!move) {
      this.setStatus("No moves left. The poison is unavoidable.");
      return;
    }
    this.hintMove = move;
    this.preview = move;
    this.cursor = move;
    this.cursorVisible = true;
    this.setStatus(`Hint: bite row ${move.r + 1}, column ${move.c + 1}.`);
    this.drawOverlays();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.hintMove = null;
      this.drawOverlays();
    });
  }

  undoCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) {
      this.setStatus("No move to undo.");
      return;
    }
    this.preview = null;
    this.hintMove = null;
    this.cursorVisible = false;
    this.status = null;
    this.renderBoard();
    this.drawOverlays();
    this.updateHud();
  }

  autoCheat(): void {
    if (!this.canAct()) return;
    const oldWidths = [...this.session.widths];
    if (!this.session.autoMove()) return;
    const move = this.session.lastMove;
    if (move) this.spawnCrumbs(oldWidths, move.r, move.c);
    this.afterMove();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canAct(): boolean {
    if (this.isFrozen() || this.session.over) return false;
    if (this.session.onlineMode) return this.session.turnIsHuman;
    return this.session.mode === "versusLocal" || this.session.turn === 0;
  }

  private resetView(): void {
    this.preview = null;
    this.hintMove = null;
    this.cursor = { r: 0, c: 1 };
    this.cursorVisible = false;
    this.status = null;
  }

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
  }

  /* --------------------------------- input ---------------------------------- */

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0) return;
    if (!this.canAct()) return;
    const cell = this.cellFromPointer(pointer.x, pointer.y);
    if (!cell) return;
    this.cursor = cell;
    this.cursorVisible = true;
    this.activateCell(cell.r, cell.c);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.wasTouch) return;
    if (!this.canAct()) return;
    const cell = this.cellFromPointer(pointer.x, pointer.y);
    if (!cell) return;
    if (this.preview && this.preview.r === cell.r && this.preview.c === cell.c) return;
    this.preview = cell;
    this.cursor = cell;
    const count = biteSize(this.session.widths, cell.r, cell.c);
    const poison = cell.r === 0 && cell.c === 0 ? " This is the poison square." : "";
    this.setStatus(`Preview: bite ${count} square${count === 1 ? "" : "s"}.${poison}`);
    this.drawOverlays();
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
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
      this.hintCheat();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (!this.canAct()) return;
    if (event.code === "ArrowUp") {
      event.preventDefault();
      this.moveCursor(1, 0);
      return;
    }
    if (event.code === "ArrowDown") {
      event.preventDefault();
      this.moveCursor(-1, 0);
      return;
    }
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.moveCursor(0, -1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.moveCursor(0, 1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.activateCell(this.cursor.r, this.cursor.c);
    }
  }

  private pollPad(): void {
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const bite = this.shell.consumePress(0, "bite");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (up) this.moveCursor(1, 0);
    if (down) this.moveCursor(-1, 0);
    if (left) this.moveCursor(0, -1);
    if (right) this.moveCursor(0, 1);
    if (bite && this.canAct()) this.activateCell(this.cursor.r, this.cursor.c);
    if (hint) this.hintCheat();
  }

  private moveCursor(dr: number, dc: number): void {
    const rows = this.session.rows;
    this.cursorVisible = true;
    this.preview = null;

    let r = this.cursor.r;
    if (dr !== 0) {
      r = Phaser.Math.Clamp(r + dr, 0, rows - 1);
      let guard = 0;
      while ((this.session.widths[r] ?? 0) === 0 && guard < rows) {
        const next = Phaser.Math.Clamp(r + dr, 0, rows - 1);
        if (next === r) break;
        r = next;
        guard += 1;
      }
      if ((this.session.widths[r] ?? 0) === 0) r = this.cursor.r;
    }
    const maxC = Math.max(0, (this.session.widths[r] ?? 1) - 1);
    const c = dr === 0 ? Phaser.Math.Clamp(this.cursor.c + dc, 0, maxC) : Math.min(this.cursor.c, maxC);
    this.cursor = { r, c };
    this.setStatus(`Row ${r + 1}, column ${c + 1}. Press Bite to preview.`);
    this.drawOverlays();
  }

  private activateCell(r: number, c: number): void {
    if (!this.canAct() || !isLegalMove(this.session.widths, r, c)) return;
    if (this.preview && this.preview.r === r && this.preview.c === c) {
      this.tryBite(r, c);
      return;
    }
    this.preview = { r, c };
    this.cursor = { r, c };
    this.cursorVisible = true;
    const count = biteSize(this.session.widths, r, c);
    const poison = r === 0 && c === 0 ? " This is the poison square." : "";
    this.setStatus(`Preview: bite ${count} square${count === 1 ? "" : "s"}.${poison} Tap again to confirm.`);
    this.drawOverlays();
  }

  private tryBite(r: number, c: number): void {
    if (!this.canAct() || !isLegalMove(this.session.widths, r, c)) return;
    const oldWidths = [...this.session.widths];
    if (!this.session.humanBite(r, c)) return;
    this.spawnCrumbs(oldWidths, r, c);
    this.afterMove();
  }

  private afterMove(): void {
    this.preview = null;
    this.hintMove = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.status = null;
    this.renderBoard();
    this.drawOverlays();
    this.updateHud();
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
      const oldWidths = [...this.session.widths];
      if (!this.session.aiMove()) return;
      const move = this.session.lastMove;
      if (move) this.spawnCrumbs(oldWidths, move.r, move.c);
      this.afterMove();
    });
  }

  /* --------------------------------- board ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const rows = this.session.rows;
    const cols = this.session.cols;
    const margin = 16;
    const gap = Math.max(3, Math.min(6, Math.round(Math.min(width, height) / 140)));
    const cell = Math.max(
      18,
      Math.min(
        (width - margin * 2 - gap * (cols - 1)) / cols,
        (height - margin * 2 - gap * (rows - 1)) / rows,
        76,
      ),
    );
    const boardWidth = cell * cols + gap * (cols - 1);
    const boardHeight = cell * rows + gap * (rows - 1);
    this.metrics = {
      left: (width - boardWidth) / 2,
      top: (height - boardHeight) / 2,
      cell,
      gap,
    };
    this.drawTray();
    this.renderBoard();
    this.drawOverlays();
    this.updateHud();
  }

  private drawTray(): void {
    const graphics = this.trayGraphics;
    if (!graphics) return;
    const { left, top, cell, gap } = this.metrics;
    const width = cell * this.session.cols + gap * (this.session.cols - 1);
    const height = cell * this.session.rows + gap * (this.session.rows - 1);
    graphics.clear();
    graphics.fillStyle(0x000000, 0.24);
    graphics.fillRoundedRect(left - 8, top - 8, width + 16, height + 16, 16);
    graphics.lineStyle(1, EDGE, 0.9);
    graphics.strokeRoundedRect(left - 8, top - 8, width + 16, height + 16, 16);
  }

  private cellOrigin(r: number, c: number): { x: number; y: number } {
    const { left, top, cell, gap } = this.metrics;
    return {
      x: left + c * (cell + gap),
      y: top + (this.session.rows - 1 - r) * (cell + gap),
    };
  }

  private cellFromPointer(x: number, y: number): ChompMove | null {
    const { left, top, cell, gap } = this.metrics;
    const col = Math.floor((x - left) / (cell + gap));
    const visualRow = Math.floor((y - top) / (cell + gap));
    if (col < 0 || col >= this.session.cols) return null;
    if (visualRow < 0 || visualRow >= this.session.rows) return null;
    const r = this.session.rows - 1 - visualRow;
    if (col >= (this.session.widths[r] ?? 0)) return null;
    return { r, c: col };
  }

  private renderBoard(): void {
    const layer = this.boardLayer;
    if (!layer) return;
    layer.removeAll(true);
    const { cell } = this.metrics;
    const radius = Math.max(5, Math.min(10, cell * 0.22));
    for (let r = 0; r < this.session.rows; r += 1) {
      for (let c = 0; c < (this.session.widths[r] ?? 0); c += 1) {
        const { x, y } = this.cellOrigin(r, c);
        const poison = r === 0 && c === 0;
        const graphics = this.add.graphics();
        this.drawCell(graphics, cell, radius, poison);
        graphics.setPosition(x, y);
        layer.add(graphics);
      }
    }
  }

  private drawCell(
    graphics: Phaser.GameObjects.Graphics,
    cell: number,
    radius: number,
    poison: boolean,
  ): void {
    graphics.fillStyle(0x000000, 0.25);
    graphics.fillRoundedRect(1.5, 2.5, cell, cell, radius);
    graphics.fillStyle(poison ? POISON_DARK : CHOCO_DARK, 1);
    graphics.fillRoundedRect(0, 0, cell, cell, radius);
    graphics.fillStyle(poison ? POISON : CHOCO, 1);
    graphics.fillRoundedRect(0, 0, cell, cell * 0.85, radius);
    graphics.fillStyle(poison ? POISON_LIGHT : CHOCO_LIGHT, 1);
    graphics.fillRoundedRect(0, 0, cell, cell * 0.45, radius);
    graphics.fillStyle(0xffffff, poison ? 0.16 : 0.1);
    graphics.fillRoundedRect(cell * 0.08, cell * 0.06, cell * 0.84, cell * 0.18, radius * 0.6);
    graphics.lineStyle(1, poison ? POISON_EDGE : CHOCO_EDGE, 0.95);
    graphics.strokeRoundedRect(0.5, 0.5, cell - 1, cell - 1, radius);
    if (poison) this.drawSkull(graphics, cell);
  }

  private drawSkull(graphics: Phaser.GameObjects.Graphics, cell: number): void {
    graphics.fillStyle(0xdcfce7, 0.95);
    graphics.fillCircle(cell * 0.5, cell * 0.42, cell * 0.2);
    graphics.fillRoundedRect(cell * 0.37, cell * 0.52, cell * 0.26, cell * 0.16, cell * 0.05);
    graphics.fillStyle(POISON_EDGE, 1);
    graphics.fillCircle(cell * 0.42, cell * 0.4, cell * 0.05);
    graphics.fillCircle(cell * 0.58, cell * 0.4, cell * 0.05);
    graphics.lineStyle(Math.max(1, cell * 0.02), POISON_EDGE, 1);
    graphics.lineBetween(cell * 0.44, cell * 0.56, cell * 0.44, cell * 0.64);
    graphics.lineBetween(cell * 0.5, cell * 0.56, cell * 0.5, cell * 0.64);
    graphics.lineBetween(cell * 0.56, cell * 0.56, cell * 0.56, cell * 0.64);
  }

  private drawOverlays(): void {
    const layer = this.overlayLayer;
    if (!layer) return;
    layer.removeAll(true);
    const { cell } = this.metrics;
    const radius = Math.max(5, Math.min(10, cell * 0.22));

    if (this.preview) {
      const { r: pr, c: pc } = this.preview;
      for (let r = pr; r < this.session.rows; r += 1) {
        for (let c = pc; c < (this.session.widths[r] ?? 0); c += 1) {
          const { x, y } = this.cellOrigin(r, c);
          const poison = r === 0 && c === 0;
          const graphics = this.add.graphics();
          graphics.fillStyle(PREVIEW_TINT, 0.2);
          graphics.fillRoundedRect(x, y, cell, cell, radius);
          graphics.lineStyle(2, poison ? WARN : PREVIEW_TINT, 0.85);
          graphics.strokeRoundedRect(x + 1, y + 1, cell - 2, cell - 2, radius);
          layer.add(graphics);
        }
      }
    }

    if (this.hintMove) {
      const { r, c } = this.hintMove;
      if (c < (this.session.widths[r] ?? 0)) {
        const { x, y } = this.cellOrigin(r, c);
        const graphics = this.add.graphics();
        graphics.lineStyle(3, WARN, 0.95);
        graphics.strokeRoundedRect(x + 2, y + 2, cell - 4, cell - 4, radius);
        layer.add(graphics);
      }
    }

    if (this.cursorVisible) {
      const { r, c } = this.cursor;
      if (c < (this.session.widths[r] ?? 0)) {
        const { x, y } = this.cellOrigin(r, c);
        const graphics = this.add.graphics();
        graphics.lineStyle(2.5, WARN, 0.95);
        graphics.strokeRoundedRect(x + 2, y + 2, cell - 4, cell - 4, radius);
        layer.add(graphics);
      }
    }
  }

  private spawnCrumbs(oldWidths: readonly number[], r: number, c: number): void {
    const layer = this.crumbLayer;
    if (!layer) return;
    const { cell } = this.metrics;
    const radius = Math.max(4, Math.min(9, cell * 0.2));
    for (let row = r; row < oldWidths.length; row += 1) {
      for (let col = c; col < (oldWidths[row] ?? 0); col += 1) {
        const { x, y } = this.cellOrigin(row, col);
        const poison = row === 0 && col === 0;
        const graphics = this.add.graphics();
        graphics.fillStyle(poison ? POISON_LIGHT : CHOCO_LIGHT, 0.95);
        graphics.fillRoundedRect(-cell / 2, -cell / 2, cell, cell, radius);
        graphics.lineStyle(1, poison ? POISON_EDGE : CHOCO_EDGE, 0.8);
        graphics.strokeRoundedRect(-cell / 2 + 0.5, -cell / 2 + 0.5, cell - 1, cell - 1, radius);
        graphics.setPosition(x + cell / 2, y + cell / 2);
        layer.add(graphics);
        this.tweens.add({
          targets: graphics,
          alpha: 0,
          scaleX: 0.35,
          scaleY: 0.35,
          y: graphics.y + cell * 0.5,
          duration: 260,
          ease: "Cubic.easeIn",
          onComplete: () => graphics.destroy(),
        });
      }
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private derivedStatus(): string {
    const session = this.session;
    if (session.onlineMode) {
      if (session.over) {
        return session.winner === null ? "Game over" : `${session.playerLabel(session.winner)} wins`;
      }
      return session.turnIsHuman ? "Your turn" : `${session.playerLabel(session.turn)} thinking\u2026`;
    }
    if (session.over) {
      return session.winner === null ? "Game over" : `${session.playerLabel(session.winner)} wins`;
    }
    if (session.mode === "soloBot" && session.turn === 1) return "Bot thinking\u2026";
    return `${session.playerLabel(session.turn)} to move`;
  }

  private setStatus(text: string | null): void {
    this.status = text;
    this.shell.setChip("status", text ?? this.derivedStatus());
  }

  private updateHud(): void {
    const session = this.session;
    const online = session.onlineMode;
    this.shell.setChip("turn", session.over ? "OVER" : session.playerLabel(session.turn));
    this.shell.setChip("status", this.status ?? this.derivedStatus());
    this.shell.setChip("level", online ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip(
      "score",
      online
        ? `${session.online?.state.scores[session.onlineSeat] ?? 0}W`
        : `${session.score.wins}W \u00b7 ${session.score.losses}L`,
    );
    this.shell.setChip("best", online ? `Room ${session.online?.code ?? ""}` : session.bestLabel);
    this.shell.setChip(
      "mode",
      online ? "Online" : session.mode === "soloBot" ? `Vs Bot \u00b7 ${session.difficulty}` : "2 Players",
    );
    this.shell.setActiveSeat((online ? session.onlineSeat : session.mode === "versusLocal" ? session.turn : 0) as 0 | 1 | 2 | 3);
  }

  /* --------------------------------- dialogs -------------------------------- */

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

  private handleRoundEnd(result: ChompResult): void {
    this.pendingResult = result;
    this.updateHud();
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(650, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: ChompResult): void {
    if (this.session.onlineMode) {
      const title = result.humanWon ? "You win!" : "You lose";
      this.shell.showDialog("result", {
        title,
        body: `Room ${this.session.online?.code ?? ""}. ${result.turns} bites.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title =
      result.mode === "versusLocal"
        ? `${result.winner === 0 ? "P1" : "P2"} wins!`
        : result.humanWon
          ? "You win!"
          : "Bot wins";
    const parts = [
      `Level ${result.level} \u00b7 ${result.name}.`,
      `${result.turns} bite${result.turns === 1 ? "" : "s"}.`,
    ];
    if (result.assisted) parts.push("Assisted round - the campaign did not advance.");
    else if (result.humanWon) parts.push("Campaign advanced.");
    else parts.push("Try this level again.");
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.humanWon) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}
