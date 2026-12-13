/*
 * Phaser view for block-fill. All rules live in logic.ts/session.ts; this file
 * draws the grid and turns pointer, keyboard and pad input into path moves.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { BlockFillSession, formatTime, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const START = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const END = tokenColor("color-danger", "dark") ?? 0xf43f5e;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const TEXT = tokenValue("color-text-muted", "dark");

const CELL_FILL = 0x0f172a;
const WALL_FILL = 0x334155;
const WALL_INK = 0x94a3b8;
const START_SOFT = 0x0d2b22;
const END_SOFT = 0x2f111a;
const GHOST = 0xc7d2fe;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export interface BlockFillSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BlockFillScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockFillSceneHooks;
  private readonly session: BlockFillSession;
  private gridGfx: Phaser.GameObjects.Graphics | null = null;
  private pathGfx: Phaser.GameObjects.Graphics | null = null;
  private hintGfx: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintCell: number | null = null;
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 32 };
  private dragging = false;
  private heldCell = -1;

  constructor(shell: GameShell, hooks: BlockFillSceneHooks) {
    super("block-fill");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockFillSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.gridGfx = this.add.graphics().setDepth(0);
    this.pathGfx = this.add.graphics().setDepth(1);
    this.hintGfx = this.add.graphics().setDepth(2);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.clearHint();
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.tick();
    if (this.shell.consumePress(0, "up")) this.directionMove(0, -1);
    if (this.shell.consumePress(0, "down")) this.directionMove(0, 1);
    if (this.shell.consumePress(0, "left")) this.directionMove(-1, 0);
    if (this.shell.consumePress(0, "right")) this.directionMove(1, 0);
    if (this.shell.consumePress(0, "undo")) this.undoMove();
  }

  /* ------------------------------ public actions ----------------------------- */

  get ghostOn(): boolean {
    return this.session.ghost;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.next();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  undoMove(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
    if (this.shell.isDialogOpen()) return;
    if (this.session.undo()) this.drawPath();
    this.updateHud();
  }

  /* ---------------------------------- cheats --------------------------------- */

  toggleGhostCheat(): void {
    this.session.toggleGhost();
    this.drawPath();
  }

  hintCheat(): void {
    this.showHint();
  }

  solveCheat(): void {
    if (!this.session.solve()) {
      this.toast("Dead end - undo a few steps");
      return;
    }
    this.drawPath();
    this.updateHud();
  }

  clearCheat(): void {
    this.clearHint();
    this.session.clearPath();
    this.drawPath();
    this.updateHud();
  }

  skipCheat(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.skip();
    this.rebuild();
  }

  /* ---------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const level = this.session.level;
    const margin = 20;
    const cell = Math.max(
      10,
      Math.min((width - margin * 2) / level.width, (height - margin * 2) / level.height, 64),
    );
    const boardWidth = cell * level.width;
    const boardHeight = cell * level.height;
    this.metrics = {
      left: (width - boardWidth) / 2,
      top: (height - boardHeight) / 2,
      cell,
    };
    this.drawGrid();
    this.drawPath();
    this.drawHint();
    this.positionToast();
  }

  private cellRect(cell: number): { x: number; y: number; size: number } {
    const { left, top, cell: size } = this.metrics;
    const width = this.session.level.width;
    return {
      x: left + (cell % width) * size,
      y: top + Math.floor(cell / width) * size,
      size,
    };
  }

  private cellCenter(cell: number): { x: number; y: number } {
    const rect = this.cellRect(cell);
    return { x: rect.x + rect.size / 2, y: rect.y + rect.size / 2 };
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawGrid(): void {
    const g = this.gridGfx;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    const level = this.session.level;
    const boardWidth = cell * level.width;
    const boardHeight = cell * level.height;

    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(left - 8, top - 8, boardWidth + 16, boardHeight + 16, 14);
    g.lineStyle(1, EDGE, 0.9);
    g.strokeRoundedRect(left - 8, top - 8, boardWidth + 16, boardHeight + 16, 14);

    const walls = new Set(level.walls);
    const pad = Math.max(1, cell * 0.045);
    const radius = Math.max(2, cell * 0.14);
    for (let index = 0; index < level.width * level.height; index += 1) {
      const { x, y } = this.cellRect(index);
      if (walls.has(index)) {
        g.fillStyle(WALL_FILL, 1);
        g.fillRoundedRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, radius);
        g.lineStyle(Math.max(1, cell * 0.045), WALL_INK, 0.9);
        const inset = cell * 0.3;
        g.lineBetween(x + inset, y + inset, x + cell - inset, y + cell - inset);
        g.lineBetween(x + cell - inset, y + inset, x + inset, y + cell - inset);
      } else {
        const fill = index === level.start ? START_SOFT : index === level.end ? END_SOFT : CELL_FILL;
        g.fillStyle(fill, 1);
        g.fillRoundedRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, radius);
        g.lineStyle(1, EDGE, 0.85);
        g.strokeRoundedRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, radius);
      }
    }

    this.drawStartIcon(g);
    this.drawEndIcon(g);
  }

  private drawStartIcon(g: Phaser.GameObjects.Graphics): void {
    const level = this.session.level;
    if (level.walls.includes(level.start)) return;
    const { x, y } = this.cellCenter(level.start);
    const r = this.metrics.cell * 0.24;
    g.fillStyle(START, 1);
    g.fillCircle(x, y, r);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(x - r * 0.32, y - r * 0.55, x + r * 0.55, y, x - r * 0.32, y + r * 0.55);
  }

  private drawEndIcon(g: Phaser.GameObjects.Graphics): void {
    const level = this.session.level;
    if (level.walls.includes(level.end)) return;
    const { x, y } = this.cellCenter(level.end);
    const r = this.metrics.cell * 0.24;
    g.fillStyle(END, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(Math.max(1.5, this.metrics.cell * 0.05), 0xffffff, 1);
    g.lineBetween(x, y - r * 0.55, x, y + r * 0.6);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(x, y - r * 0.55, x + r * 0.6, y - r * 0.2, x, y + r * 0.1);
  }

  private drawPath(): void {
    const g = this.pathGfx;
    if (!g) return;
    g.clear();
    const { cell } = this.metrics;
    const path = this.session.path;

    if (this.session.ghost) this.drawGhost(g);

    if (path.length === 0) return;
    const pad = Math.max(2, cell * 0.12);
    for (const index of path) {
      const { x, y, size } = this.cellRect(index);
      g.fillStyle(ACCENT, 0.32);
      g.fillRoundedRect(x + pad, y + pad, size - pad * 2, size - pad * 2, Math.max(2, cell * 0.12));
    }

    g.lineStyle(Math.max(3, cell * 0.16), ACCENT, 0.95);
    g.beginPath();
    path.forEach((index, position) => {
      const { x, y } = this.cellCenter(index);
      if (position === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.strokePath();

    const head = path[path.length - 1];
    if (head !== undefined) {
      const { x, y } = this.cellCenter(head);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(x, y, Math.max(2.5, cell * 0.13));
      g.lineStyle(Math.max(1.5, cell * 0.045), ACCENT, 1);
      g.strokeCircle(x, y, Math.max(2.5, cell * 0.13));
    }
  }

  private drawGhost(g: Phaser.GameObjects.Graphics): void {
    const solution = this.session.level.solution;
    if (solution.length < 2) return;
    const dash = Math.max(3, this.metrics.cell * 0.12);
    const gap = Math.max(3, this.metrics.cell * 0.16);
    g.lineStyle(Math.max(2, this.metrics.cell * 0.09), GHOST, 0.9);
    for (let position = 1; position < solution.length; position += 1) {
      const from = solution[position - 1];
      const to = solution[position];
      if (from === undefined || to === undefined) continue;
      const a = this.cellCenter(from);
      const b = this.cellCenter(to);
      this.dashedLine(g, a.x, a.y, b.x, b.y, dash, gap);
    }
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: number,
    gap: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    if (length <= 0) return;
    const ux = dx / length;
    const uy = dy / length;
    for (let travelled = 0; travelled < length; travelled += dash + gap) {
      const end = Math.min(travelled + dash, length);
      g.lineBetween(x1 + ux * travelled, y1 + uy * travelled, x1 + ux * end, y1 + uy * end);
    }
  }

  private drawHint(): void {
    const g = this.hintGfx;
    if (!g) return;
    g.clear();
    if (this.hintCell === null) return;
    const { x, y, size } = this.cellRect(this.hintCell);
    const pad = Math.max(1, size * 0.08);
    g.lineStyle(Math.max(2, size * 0.08), HINT, 1);
    g.strokeRoundedRect(x + pad, y + pad, size - pad * 2, size - pad * 2, Math.max(3, size * 0.16));
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on("pointerup", () => this.onPointerUp());
    this.input.on("pointerupoutside", () => this.onPointerUp());

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.directionMove(-1, 0));
    keyboard.on("keydown-RIGHT", () => this.directionMove(1, 0));
    keyboard.on("keydown-UP", () => this.directionMove(0, -1));
    keyboard.on("keydown-DOWN", () => this.directionMove(0, 1));
    keyboard.on("keydown-BACKSPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.undoMove();
    });
    keyboard.on("keydown-DELETE", () => this.undoMove());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.on("keydown-N", () => {
      if (this.session.over && !this.shell.isDialogOpen()) this.nextLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,BACKSPACE,DELETE");
  }

  private cellAt(x: number, y: number): number {
    const { left, top, cell } = this.metrics;
    const col = Math.floor((x - left) / cell);
    const row = Math.floor((y - top) / cell);
    const level = this.session.level;
    if (col < 0 || row < 0 || col >= level.width || row >= level.height) return -1;
    return row * level.width + col;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.guardInput()) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell < 0) return;
    this.dragging = true;
    this.heldCell = cell;
    const path = this.session.path;
    const position = path.indexOf(cell);
    if (position >= 0) {
      if (position < path.length - 1 && this.session.rewind(position)) this.drawPath();
      return;
    }
    this.tryDrag(cell);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell < 0 || cell === this.heldCell) return;
    this.heldCell = cell;
    this.tryDrag(cell);
  }

  private onPointerUp(): void {
    this.dragging = false;
    this.heldCell = -1;
  }

  /** Click/drag a cell: extend, undo one step, or bridge a fast drag. */
  private tryDrag(cell: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const level = this.session.level;
    const path = this.session.path;
    if (path.length === 0) {
      if (cell === level.start) this.applyExtend(cell);
      return;
    }
    const head = path[path.length - 1];
    if (head === undefined || cell === head) return;
    if (path.length > 1 && cell === path[path.length - 2]) {
      if (this.session.undo()) this.drawPath();
      return;
    }
    if (this.applyExtend(cell)) return;

    /* Fast drags can skip cells: walk the straight line one cell at a time. */
    const headX = head % level.width;
    const headY = Math.floor(head / level.width);
    const targetX = cell % level.width;
    const targetY = Math.floor(cell / level.width);
    if (headX !== targetX && headY !== targetY) return;
    const stepX = Math.sign(targetX - headX);
    const stepY = Math.sign(targetY - headY);
    let x = headX;
    let y = headY;
    while (x !== targetX || y !== targetY) {
      x += stepX;
      y += stepY;
      if (!this.applyExtend(y * level.width + x)) return;
    }
  }

  private applyExtend(cell: number): boolean {
    if (!this.session.extend(cell)) return false;
    this.clearHint();
    this.drawPath();
    return true;
  }

  /** Arrow keys / D-pad move relative to the path head, like the legacy game. */
  private directionMove(dx: number, dy: number): void {
    if (!this.guardInput()) return;
    const level = this.session.level;
    const path = this.session.path;
    if (path.length === 0) {
      this.applyExtend(level.start);
      return;
    }
    const head = path[path.length - 1];
    if (head === undefined) return;
    const x = (head % level.width) + dx;
    const y = Math.floor(head / level.width) + dy;
    if (x < 0 || y < 0 || x >= level.width || y >= level.height) return;
    const cell = y * level.width + x;
    if (path.length > 1 && cell === path[path.length - 2]) {
      if (this.session.undo()) this.drawPath();
      return;
    }
    this.applyExtend(cell);
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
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

  /* ---------------------------------- hint ----------------------------------- */

  private showHint(): void {
    this.clearHint();
    if (!this.hintGfx) return;
    const next = this.session.hint();
    if (next === null) {
      this.toast("Dead end - undo a few steps");
      return;
    }
    this.hintCell = next;
    this.drawHint();
    this.hintTween = this.tweens.add({
      targets: this.hintGfx,
      alpha: 0.25,
      duration: 380,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        this.hintTween = null;
        this.hintGfx?.setAlpha(1);
      },
    });
    this.hintTimer = this.time.delayedCall(2800, () => {
      this.hintTimer = null;
      this.clearHint();
    });
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintCell = null;
    this.hintGfx?.clear();
    this.hintGfx?.setAlpha(1);
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelIndex > 100 ? `${session.levelIndex}/\u221e` : `${session.levelIndex}/100`);
    this.shell.setChip("filled", `${session.path.length}/${session.level.free}`);
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("best", session.best ? String(session.best.score) : "\u2014");
    this.shell.setChip("status", session.phase === "won" ? "WON" : session.ghost ? "GHOST" : "PLAYING");
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "12px",
          color: TEXT,
          backgroundColor: "#0f172a",
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.scale.height - 16);
  }

  /* --------------------------------- result ---------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(400, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const title = result.cheated
        ? "Level cleared (cheat)"
        : result.campaignComplete
          ? "Campaign complete!"
          : result.best
            ? "New best!"
            : "Level complete";
      const suffix = result.cheated ? " Cheat run: no best saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} - ${this.session.level.free} cells - ${formatTime(result.timeSec)} - ` +
          `score ${result.score}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private resetLocal(): void {
    this.dragging = false;
    this.heldCell = -1;
    this.clearHint();
  }

  private rebuild(): void {
    this.layout();
    this.updateHud();
  }
}
