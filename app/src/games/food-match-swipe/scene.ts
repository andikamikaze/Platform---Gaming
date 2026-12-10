/*
 * Phaser view for Food Match Swipe. All rules live in logic.ts/session.ts;
 * this file draws the 7x7 treat board, animates cascades and routes pointer,
 * keyboard and touch-pad input into the session.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { SIZE, foodAt, type Move } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FoodMatchSession, type FoodMatchResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD_BG = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const DRAG_THRESHOLD = 24;
const HINT_MS = 2600;

function hexToNumber(hex: string, fallback = 0x94a3b8): number {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

interface TileNode {
  container: Phaser.GameObjects.Container;
  art: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  t: number;
  r: number;
  c: number;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

interface CellPoint {
  r: number;
  c: number;
}

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  r: number;
  c: number;
  moved: boolean;
}

export interface FoodMatchSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Food Match Swipe; rules and campaign state live in logic/session. */
export class FoodMatchSwipeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FoodMatchSceneHooks;
  private readonly session: FoodMatchSession;
  private readonly tileNodes = new Map<number, TileNode>();

  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private marks: Phaser.GameObjects.Graphics | null = null;
  private hintGfx: Phaser.GameObjects.Graphics | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 48 };
  private cursor: CellPoint = { r: 3, c: 3 };
  private selected: CellPoint | null = null;
  private showCursor = false;
  private drag: DragState | null = null;

  private hintMove: Move | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resolveTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: FoodMatchSceneHooks) {
    super("food-match-swipe");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FoodMatchSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.graphics();
    this.marks = this.add.graphics();
    this.hintGfx = this.add.graphics();
    this.messageText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: MUTED,
        align: "center",
        wordWrap: { width: 320 },
      })
      .setOrigin(0.5);

    this.layout();
    this.syncBoard(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointercancel", this.onPointerCancel, this);
      this.hintTimer?.remove(false);
      this.resolveTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.hintTween?.stop();
    });
  }

  update(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      ok: this.shell.consumePress(0, "ok"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.up) this.padDirection(-1, 0);
    if (pressed.down) this.padDirection(1, 0);
    if (pressed.left) this.padDirection(0, -1);
    if (pressed.right) this.padDirection(0, 1);
    if (pressed.ok) this.padOk();
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResolve();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetBoard();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelResolve();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.shell.hideDialog("result");
    this.session.next();
    this.resetBoard();
    this.updateHud();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const move = this.session.hint();
    if (!move) return;
    this.clearHint();
    this.hintMove = move;
    this.drawHint();
    this.hintTween = this.tweens.add({
      targets: this.hintGfx,
      alpha: 0.25,
      duration: 480,
      yoyo: true,
      repeat: 4,
    });
    this.hintTimer = this.time.delayedCall(HINT_MS, () => this.clearHint());
  }

  cheatMoves(): void {
    this.session.addMoves();
    this.updateHud();
  }

  cheatGoal(): void {
    this.session.addGoal();
    this.syncBoard();
    this.updateHud();
  }

  cheatUnlimited(): void {
    this.session.toggleUnlimited();
    this.updateHud();
  }

  cheatShuffle(): void {
    this.session.shuffleCheat();
    this.syncBoard();
    this.updateHud();
  }

  cheatWin(): void {
    this.session.winCheat();
    this.syncBoard();
    this.updateHud();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused();
  }

  private resetBoard(): void {
    this.clearHint();
    this.selected = null;
    this.drag = null;
    this.cursor = { r: 3, c: 3 };
    this.showCursor = false;
    for (const node of this.tileNodes.values()) {
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.tileNodes.clear();
    this.syncBoard(true);
    this.drawMarks();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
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
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "Enter" || code === "Space") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (!this.isFrozen()) {
        this.padOk();
        event.preventDefault();
      }
      return;
    }
    if (code === "Escape") {
      this.selected = null;
      this.drawMarks();
      return;
    }
    if (this.isFrozen()) return;

    if (code === "ArrowUp" || code === "KeyW") this.padDirection(-1, 0);
    else if (code === "ArrowDown" || code === "KeyS") this.padDirection(1, 0);
    else if (code === "ArrowLeft" || code === "KeyA") this.padDirection(0, -1);
    else if (code === "ArrowRight" || code === "KeyD") this.padDirection(0, 1);
    else if (code === "KeyK") this.hint();
    else return;
    event.preventDefault();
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

  private padDirection(dr: number, dc: number): void {
    if (this.selected) {
      const start = this.selected;
      this.selected = null;
      this.attemptSwap(start.r, start.c, start.r + dr, start.c + dc);
      this.drawMarks();
      return;
    }
    this.showCursor = true;
    this.cursor = {
      r: clamp(this.cursor.r + dr, 0, SIZE - 1),
      c: clamp(this.cursor.c + dc, 0, SIZE - 1),
    };
    this.drawMarks();
  }

  private padOk(): void {
    if (this.selected && this.selected.r === this.cursor.r && this.selected.c === this.cursor.c) {
      this.selected = null;
    } else if (
      this.selected &&
      Math.abs(this.selected.r - this.cursor.r) + Math.abs(this.selected.c - this.cursor.c) === 1
    ) {
      const start = this.selected;
      this.selected = null;
      this.attemptSwap(start.r, start.c, this.cursor.r, this.cursor.c);
    } else {
      this.selected = { r: this.cursor.r, c: this.cursor.c };
    }
    this.drawMarks();
  }

  private attemptSwap(r1: number, c1: number, r2: number, c2: number): void {
    if (this.isFrozen() || this.session.phase !== "playing") return;
    if (r2 < 0 || c2 < 0 || r2 >= SIZE || c2 >= SIZE) return;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    this.selected = null;
    this.clearHint();
    const outcome = this.session.swap(r1, c1, r2, c2);
    if (outcome === "rejected") {
      this.shakeCells([
        [r1, c1],
        [r2, c2],
      ]);
      this.updateHud();
      this.drawMarks();
      return;
    }
    if (outcome !== "ok") return;
    this.syncBoard();
    this.updateHud();
    this.drawMarks();
    this.scheduleResolve(260);
  }

  private pointerDownTile(tileId: number, pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellOf(tileId);
    if (!cell) return;
    this.drag = { pointerId: pointer.id, x: pointer.x, y: pointer.y, r: cell.r, c: cell.c, moved: false };
    this.cursor = cell;
    this.showCursor = true;
    this.drawMarks();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const drag = this.drag;
    if (drag && pointer.id === drag.pointerId) {
      if (drag.moved) return;
      const dx = pointer.x - drag.x;
      const dy = pointer.y - drag.y;
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      const dr = Math.abs(dx) > Math.abs(dy) ? 0 : dy > 0 ? 1 : -1;
      const dc = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : -1) : 0;
      this.attemptSwap(drag.r, drag.c, drag.r + dr, drag.c + dc);
      return;
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell && (cell.r !== this.cursor.r || cell.c !== this.cursor.c)) {
      this.cursor = cell;
      this.drawMarks();
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    const wasDrag = drag.moved;
    const start: CellPoint = { r: drag.r, c: drag.c };
    this.drag = null;
    if (wasDrag || this.isFrozen()) return;

    if (this.selected && this.selected.r === start.r && this.selected.c === start.c) {
      this.selected = null;
    } else if (
      this.selected &&
      Math.abs(this.selected.r - start.r) + Math.abs(this.selected.c - start.c) === 1
    ) {
      const from = this.selected;
      this.selected = null;
      this.attemptSwap(from.r, from.c, start.r, start.c);
    } else {
      this.selected = start;
    }
    this.drawMarks();
  }

  private onPointerCancel(): void {
    this.drag = null;
  }

  private cellOf(tileId: number): CellPoint | null {
    for (let r = 0; r < SIZE; r += 1) {
      const row = this.session.board[r];
      if (!row) continue;
      for (let c = 0; c < SIZE; c += 1) {
        if (row[c]?.id === tileId) return { r, c };
      }
    }
    return null;
  }

  private cellAt(x: number, y: number): CellPoint | null {
    const { left, top, cell } = this.metrics;
    if (x < left || y < top) return null;
    const c = Math.floor((x - left) / cell);
    const r = Math.floor((y - top) / cell);
    if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return null;
    return { r, c };
  }

  /* -------------------------------- resolving -------------------------------- */

  private scheduleResolve(delay: number): void {
    this.resolveTimer?.remove(false);
    this.resolveTimer = this.time.delayedCall(delay, () => this.runResolve());
  }

  private cancelResolve(): void {
    this.resolveTimer?.remove(false);
    this.resolveTimer = null;
  }

  private runResolve(): void {
    this.resolveTimer = null;
    if (this.isFrozen()) {
      this.scheduleResolve(180);
      return;
    }
    const step = this.session.resolveStep();
    this.syncBoard();
    this.updateHud();
    if (step.done) this.drawMarks();
    else this.scheduleResolve(330);
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const padding = 16;
    const footer = 26;
    const boardSize = Math.max(140, Math.min(width - padding * 2, height - footer - padding * 2, 640));
    this.metrics = {
      left: (width - boardSize) / 2,
      top: padding + Math.max(0, (height - footer - padding * 2 - boardSize) / 2),
      cell: boardSize / SIZE,
    };

    const bg = this.boardBg;
    if (bg) {
      bg.clear();
      bg.fillStyle(BOARD_BG, 1);
      bg.fillRoundedRect(this.metrics.left, this.metrics.top, boardSize, boardSize, 16);
      bg.lineStyle(1, BORDER, 1);
      bg.strokeRoundedRect(this.metrics.left, this.metrics.top, boardSize, boardSize, 16);
      bg.lineStyle(1, BORDER, 0.35);
      for (let i = 1; i < SIZE; i += 1) {
        const x = this.metrics.left + i * this.metrics.cell;
        const y = this.metrics.top + i * this.metrics.cell;
        bg.lineBetween(x, this.metrics.top, x, this.metrics.top + boardSize);
        bg.lineBetween(this.metrics.left, y, this.metrics.left + boardSize, y);
      }
    }

    for (const node of this.tileNodes.values()) {
      const center = this.cellCenter(node.r, node.c);
      node.container.setPosition(center.x, center.y);
      node.hit.setScale(this.metrics.cell / 10);
      this.drawTile(node);
    }

    this.messageText
      ?.setPosition(width / 2, this.metrics.top + boardSize + footer / 2)
      .setWordWrapWidth(Math.max(200, boardSize));
    this.drawMarks();
    this.drawHint();
    if (this.marks) this.children.bringToTop(this.marks);
    if (this.hintGfx) this.children.bringToTop(this.hintGfx);
    if (this.messageText) this.children.bringToTop(this.messageText);
  }

  private cellCenter(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return { x: left + (c + 0.5) * cell, y: top + (r + 0.5) * cell };
  }

  /* -------------------------------- rendering -------------------------------- */

  private syncBoard(instant = false): void {
    const desired = new Map<number, { r: number; c: number; t: number }>();
    const newPerColumn = new Array<number>(SIZE).fill(0);
    for (let r = 0; r < SIZE; r += 1) {
      const row = this.session.board[r];
      if (!row) continue;
      for (let c = 0; c < SIZE; c += 1) {
        const tile = row[c];
        if (!tile) continue;
        desired.set(tile.id, { r, c, t: tile.t });
        if (!this.tileNodes.has(tile.id)) newPerColumn[c] = (newPerColumn[c] ?? 0) + 1;
      }
    }

    for (const [id, node] of [...this.tileNodes]) {
      if (desired.has(id)) continue;
      this.tileNodes.delete(id);
      if (instant) {
        node.container.destroy();
        continue;
      }
      this.tweens.add({
        targets: node.container,
        scaleX: 1.35,
        scaleY: 1.35,
        alpha: 0,
        duration: 180,
        onComplete: () => node.container.destroy(),
      });
    }

    for (const [id, cell] of desired) {
      const existing = this.tileNodes.get(id);
      if (!existing) {
        const spawnRow = cell.r - (newPerColumn[cell.c] ?? 0);
        this.createTile(id, cell.t, cell.r, cell.c, spawnRow, instant);
        continue;
      }
      if (existing.t !== cell.t) {
        existing.t = cell.t;
        this.drawTile(existing);
      }
      existing.r = cell.r;
      existing.c = cell.c;
      const target = this.cellCenter(cell.r, cell.c);
      if (instant) existing.container.setPosition(target.x, target.y);
      else {
        this.tweens.add({
          targets: existing.container,
          x: target.x,
          y: target.y,
          duration: 220,
          ease: "Cubic.easeOut",
        });
      }
    }

    if (this.marks) this.children.bringToTop(this.marks);
    if (this.hintGfx) this.children.bringToTop(this.hintGfx);
    if (this.messageText) this.children.bringToTop(this.messageText);
  }

  private createTile(id: number, t: number, r: number, c: number, spawnRow: number, instant: boolean): void {
    const art = this.add.graphics();
    const hit = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.pointerDownTile(id, pointer));
    const container = this.add.container(0, 0, [art, hit]);
    hit.setScale(this.metrics.cell / 10);

    const node: TileNode = { container, art, hit, t, r, c };
    this.tileNodes.set(id, node);
    this.drawTile(node);

    const target = this.cellCenter(r, c);
    const spawn = this.cellCenter(spawnRow, c);
    container.setPosition(instant ? target.x : spawn.x, instant ? target.y : spawn.y);
    if (!instant) {
      this.tweens.add({
        targets: container,
        x: target.x,
        y: target.y,
        duration: 260,
        delay: 90,
        ease: "Cubic.easeOut",
      });
    }
  }

  private drawTile(node: TileNode): void {
    const cell = this.metrics.cell;
    const size = Math.max(10, cell * 0.84);
    const food = foodAt(node.t);
    const color = hexToNumber(food.color);
    const g = node.art;
    g.clear();
    g.fillStyle(color, 0.13);
    g.fillRoundedRect(-size / 2, -size / 2, size, size, size * 0.22);
    g.lineStyle(Math.max(1, cell * 0.02), color, 0.45);
    g.strokeRoundedRect(-size / 2, -size / 2, size, size, size * 0.22);

    const radius = cell * 0.24;
    const edge = Math.max(1.5, cell * 0.03);
    g.fillStyle(color, 1);
    g.lineStyle(edge, 0x0b1020, 0.45);

    switch (food.shape) {
      case "circle": {
        g.fillCircle(0, 0, radius);
        g.strokeCircle(0, 0, radius);
        break;
      }
      case "diamond": {
        const points = [
          new Phaser.Math.Vector2(0, -radius * 1.15),
          new Phaser.Math.Vector2(radius * 1.15, 0),
          new Phaser.Math.Vector2(0, radius * 1.15),
          new Phaser.Math.Vector2(-radius * 1.15, 0),
        ];
        g.fillPoints(points, true);
        g.strokePoints(points, true);
        break;
      }
      case "triangle": {
        const points = [
          new Phaser.Math.Vector2(0, -radius * 1.1),
          new Phaser.Math.Vector2(radius * 1.1, radius * 0.9),
          new Phaser.Math.Vector2(-radius * 1.1, radius * 0.9),
        ];
        g.fillPoints(points, true);
        g.strokePoints(points, true);
        break;
      }
      case "square": {
        const half = radius * 0.88;
        g.fillRoundedRect(-half, -half, half * 2, half * 2, radius * 0.4);
        g.strokeRoundedRect(-half, -half, half * 2, half * 2, radius * 0.4);
        break;
      }
      case "pentagon": {
        const points = Array.from({ length: 5 }, (_, index) => {
          const angle = -Math.PI / 2 + (index * Math.PI * 2) / 5;
          return new Phaser.Math.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
        });
        g.fillPoints(points, true);
        g.strokePoints(points, true);
        break;
      }
    }
  }

  private drawMarks(): void {
    const g = this.marks;
    if (!g) return;
    const { cell } = this.metrics;
    g.clear();
    if (this.selected) {
      g.lineStyle(2.5, 0xffffff, 0.9);
      g.strokeRoundedRect(
        this.metrics.left + this.selected.c * cell + 3,
        this.metrics.top + this.selected.r * cell + 3,
        cell - 6,
        cell - 6,
        cell * 0.22,
      );
    }
    if (this.showCursor) {
      g.lineStyle(1.5, 0xffffff, 0.35);
      g.strokeRoundedRect(
        this.metrics.left + this.cursor.c * cell + 5,
        this.metrics.top + this.cursor.r * cell + 5,
        cell - 10,
        cell - 10,
        cell * 0.18,
      );
    }
  }

  private drawHint(): void {
    const g = this.hintGfx;
    if (!g) return;
    g.clear();
    if (!this.hintMove) return;
    const { cell } = this.metrics;
    g.lineStyle(3, HINT, 1);
    for (const point of [
      { r: this.hintMove.r1, c: this.hintMove.c1 },
      { r: this.hintMove.r2, c: this.hintMove.c2 },
    ]) {
      g.strokeRoundedRect(
        this.metrics.left + point.c * cell + 3,
        this.metrics.top + point.r * cell + 3,
        cell - 6,
        cell - 6,
        cell * 0.22,
      );
    }
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintMove = null;
    if (this.hintGfx) {
      this.hintGfx.clear().setAlpha(1);
    }
  }

  private shakeCells(cells: readonly (readonly [number, number])[]): void {
    for (const [r, c] of cells) {
      const tile = this.session.board[r]?.[c];
      if (!tile) continue;
      const node = this.tileNodes.get(tile.id);
      if (!node) continue;
      const baseX = node.container.x;
      this.tweens.add({
        targets: node.container,
        x: baseX - 4,
        duration: 50,
        yoyo: true,
        repeat: 2,
        onComplete: () => node.container.setX(baseX),
      });
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex} ∞` : String(session.levelIndex));
    this.shell.setChip("goal", `${foodAt(session.target).name} ${session.collected}/${session.goal}`);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("moves", session.unlimited ? "∞" : String(session.movesLeft));
    this.shell.setChip("status", session.status);
    this.messageText?.setText(session.message);
  }

  private handleResult(result: FoodMatchResult): void {
    this.updateHud();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(420, () => this.showResult(result));
  }

  private showResult(result: FoodMatchResult): void {
    this.resultTimer = null;
    if (this.shell.isDialogOpen()) {
      this.resultTimer = this.time.delayedCall(300, () => this.showResult(result));
      return;
    }

    const isLast = result.level === CAMPAIGN_LEVELS;
    const title = result.won ? (isLast ? "Campaign complete!" : "Level clear!") : "Out of moves";
    const parts = [
      `Level ${result.level}${result.level > CAMPAIGN_LEVELS ? " (Endless)" : ""} · ` +
        `${result.collected}/${result.goal} goal treats · ${result.score} pts · best ${this.session.bestScore}.`,
    ];
    if (result.cheated) parts.push("Cheat run: progress was not saved.");
    if (result.campaignComplete) parts.push("Endless levels 101+ are open!");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: isLast ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}
