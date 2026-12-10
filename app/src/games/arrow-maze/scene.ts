/*
 * Phaser view for arrow-maze. All rules live in logic.ts/session.ts; this file
 * draws the winding arrows, animates them sliding out along their own rails,
 * and turns pointer/keyboard/pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  DIR_VECTORS,
  PALETTE,
  type BoardArrow,
  type Direction,
  type FireOutcome,
  type Point,
  dirOfVector,
  isRemovable,
  railCumulative,
  railSlice,
} from "./logic";
import { ArrowMazeSession, formatTime, type LoseResult, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT_MUTED = tokenColor("color-text-muted", "dark") ?? 0x9aa4b5;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

interface Flyer {
  graphics: Phaser.GameObjects.Graphics;
  rail: Point[];
  cumulative: number[];
  total: number;
  bodyLength: number;
  dir: Direction;
  palette: number;
  progress: number;
  duration: number;
  elapsed: number;
}

export interface ArrowMazeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for arrow-maze. */
export class ArrowMazeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ArrowMazeSceneHooks;
  private readonly session: ArrowMazeSession;
  private readonly arrowNodes = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly flyers: Flyer[] = [];
  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private cursorGraphics: Phaser.GameObjects.Graphics | null = null;
  private boardZone: Phaser.GameObjects.Zone | null = null;
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 32 };
  private cursor = { x: 0, y: 0 };
  private hotId = 0;
  private hintId: number | null = null;

  constructor(shell: GameShell, hooks: ArrowMazeSceneHooks) {
    super("arrow-maze");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ArrowMazeSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
    });
  }

  get cheats(): ArrowMazeSession["cheats"] {
    return this.session.cheats;
  }

  get hintsLeft(): number {
    return this.session.hints;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardPanel = this.add.graphics().setDepth(0);
    this.cursorGraphics = this.add.graphics().setDepth(8);
    this.boardZone = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(10);

    this.boardZone.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.pointerFire(pointer));
    this.boardZone.on("pointermove", (pointer: Phaser.Input.Pointer) => this.pointerHover(pointer));

    this.cursor = {
      x: Math.floor(this.session.board.w / 2),
      y: Math.floor(this.session.board.h / 2),
    };
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
      for (const flyer of this.flyers) flyer.graphics.destroy();
      this.flyers.length = 0;
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.session.tick(delta);
    this.updateFlyers(delta);

    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      fire: this.shell.consumePress(0, "fire"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (!this.guard()) return;
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.fire) this.fireCursor();
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  restartCampaign(): void {
    this.shell.hideDialog("result");
    this.session.restartCampaign();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  toggleFreeze(): void {
    this.session.cheat("freeze");
  }

  toggleReveal(): void {
    this.session.cheat("reveal");
    this.redrawArrows();
  }

  toggleSafe(): void {
    this.session.cheat("safe");
  }

  addTime(): void {
    this.session.cheat("time");
  }

  fireBest(): void {
    const outcome = this.session.fireBest();
    if (outcome.kind === "removed") {
      this.redrawArrows();
      this.spawnFlyer(outcome);
    }
  }

  skipBoard(): void {
    this.session.cheat("skip");
    this.redrawArrows();
  }

  hint(): void {
    if (!this.guard()) return;
    const result = this.session.hint();
    if (!result) return;
    this.hintId = result.id;
    this.pulseRing(result.cell, HINT);
    this.redrawArrows();
    this.time.delayedCall(1900, () => {
      if (this.hintId !== result.id) return;
      this.hintId = null;
      this.redrawArrows();
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private guard(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-UP", () => this.moveCursor(0, -1));
    keyboard.on("keydown-DOWN", () => this.moveCursor(0, 1));
    keyboard.on("keydown-LEFT", () => this.moveCursor(-1, 0));
    keyboard.on("keydown-RIGHT", () => this.moveCursor(1, 0));
    keyboard.on("keydown-W", () => this.moveCursor(0, -1));
    keyboard.on("keydown-S", () => this.moveCursor(0, 1));
    keyboard.on("keydown-A", () => this.moveCursor(-1, 0));
    keyboard.on("keydown-D", () => this.moveCursor(1, 0));
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.fireCursor();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.fireCursor();
    });
    keyboard.on("keydown-I", () => this.hint());
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE,ENTER");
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
    if (this.shell.isDialogOpen() || this.session.over) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const board = this.session.board;
    const margin = 16;
    const cell = Math.max(12, Math.min((width - margin * 2) / board.w, (height - margin * 2) / board.h, 64));
    const boardWidth = cell * board.w;
    const boardHeight = cell * board.h;
    this.metrics = {
      left: (width - boardWidth) / 2,
      top: (height - boardHeight) / 2,
      cell,
    };

    this.boardPanel?.clear();
    if (this.boardPanel) {
      this.boardPanel.fillStyle(PANEL, 1);
      this.boardPanel.fillRoundedRect(
        this.metrics.left - 6,
        this.metrics.top - 6,
        boardWidth + 12,
        boardHeight + 12,
        12,
      );
      this.boardPanel.lineStyle(1, EDGE, 0.9);
      this.boardPanel.strokeRoundedRect(
        this.metrics.left - 6,
        this.metrics.top - 6,
        boardWidth + 12,
        boardHeight + 12,
        12,
      );
    }

    this.boardZone?.setPosition(width / 2, height / 2).setSize(boardWidth, boardHeight);
    const hitArea = this.boardZone?.input?.hitArea;
    if (hitArea instanceof Phaser.Geom.Rectangle) {
      hitArea.width = boardWidth;
      hitArea.height = boardHeight;
    }

    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x, 0, board.w - 1),
      y: Phaser.Math.Clamp(this.cursor.y, 0, board.h - 1),
    };
    this.redrawArrows();
    this.drawCursor();
  }

  private rebuild(): void {
    this.hintId = null;
    this.hotId = 0;
    this.cursor = {
      x: Math.floor(this.session.board.w / 2),
      y: Math.floor(this.session.board.h / 2),
    };
    this.layout();
    this.updateHud();
  }

  /* -------------------------------- rendering -------------------------------- */

  private redrawArrows(): void {
    for (const node of this.arrowNodes.values()) node.destroy();
    this.arrowNodes.clear();
    for (const arrow of this.session.board.arrows.values()) {
      const graphics = this.add.graphics().setDepth(5);
      this.drawArrow(graphics, arrow);
      this.arrowNodes.set(arrow.id, graphics);
    }
  }

  private drawArrow(graphics: Phaser.GameObjects.Graphics, arrow: BoardArrow): void {
    const points = arrow.cells.map((cell) => this.cellCenter(cell));
    const open = this.session.cheats.reveal && isRemovable(this.session.board, arrow.id);
    const hot = this.hotId === arrow.id;
    const hinted = this.hintId === arrow.id;
    const width = this.metrics.cell * 0.17;

    if (open || hot || hinted) {
      const alpha = hinted ? 0.5 : hot ? 0.4 : 0.22;
      graphics.lineStyle(width + 3, 0xffffff, alpha);
      this.strokeSegments(graphics, points);
      graphics.fillStyle(0xffffff, alpha);
      this.fillJoints(graphics, points, (width + 3) / 2);
    }

    this.drawPolyline(graphics, points, arrow.palette, 1);
    const head = points[points.length - 1];
    if (head) this.drawHead(graphics, head, arrow.dir, this.metrics.cell, arrow.palette);
  }

  private drawPolyline(
    graphics: Phaser.GameObjects.Graphics,
    points: readonly Point[],
    palette: number,
    alpha: number,
  ): void {
    if (points.length === 0) return;
    const color = PALETTE[palette] ?? PALETTE[0];
    const width = this.metrics.cell * 0.17;

    graphics.lineStyle(width * 2.6, color, 0.16 * alpha);
    this.strokeSegments(graphics, points);
    graphics.fillStyle(color, 0.16 * alpha);
    this.fillJoints(graphics, points, width * 1.3);

    graphics.lineStyle(width, color, alpha);
    this.strokeSegments(graphics, points);
    graphics.fillStyle(color, alpha);
    this.fillJoints(graphics, points, width / 2);
  }

  private strokeSegments(graphics: Phaser.GameObjects.Graphics, points: readonly Point[]): void {
    for (let i = 1; i < points.length; i += 1) {
      const from = points[i - 1];
      const to = points[i];
      if (!from || !to) continue;
      graphics.lineBetween(from.x, from.y, to.x, to.y);
    }
  }

  private fillJoints(graphics: Phaser.GameObjects.Graphics, points: readonly Point[], radius: number): void {
    for (const point of points) graphics.fillCircle(point.x, point.y, radius);
  }

  private drawHead(
    graphics: Phaser.GameObjects.Graphics,
    tip: Point,
    dir: Direction,
    cell: number,
    palette: number,
  ): void {
    const [dx, dy] = DIR_VECTORS[dir] ?? [0, -1];
    const color = PALETTE[palette] ?? PALETTE[0];
    const nose = { x: tip.x + dx * cell * 0.36, y: tip.y + dy * cell * 0.36 };
    const base = { x: tip.x - dx * cell * 0.08, y: tip.y - dy * cell * 0.08 };
    const px = -dy;
    const py = dx;
    graphics.fillStyle(color, 1);
    graphics.fillTriangle(
      nose.x,
      nose.y,
      base.x + px * cell * 0.3,
      base.y + py * cell * 0.3,
      base.x - px * cell * 0.3,
      base.y - py * cell * 0.3,
    );
  }

  private drawCursor(): void {
    const graphics = this.cursorGraphics;
    if (!graphics) return;
    graphics.clear();
    const rect = this.cellRect(this.cursor.y * this.session.board.w + this.cursor.x);
    graphics.lineStyle(2, TEXT_MUTED, 0.9);
    graphics.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 4);
  }

  private cellCenter(index: number): Point {
    const { left, top, cell } = this.metrics;
    const w = this.session.board.w;
    return {
      x: left + ((index % w) + 0.5) * cell,
      y: top + (Math.floor(index / w) + 0.5) * cell,
    };
  }

  private cellRect(index: number): { x: number; y: number; w: number; h: number } {
    const { left, top, cell } = this.metrics;
    const w = this.session.board.w;
    return {
      x: left + (index % w) * cell + 1,
      y: top + Math.floor(index / w) * cell + 1,
      w: cell - 2,
      h: cell - 2,
    };
  }

  /* ---------------------------------- input ---------------------------------- */

  private cellAt(x: number, y: number): number | null {
    const { left, top, cell } = this.metrics;
    const board = this.session.board;
    if (x < left || y < top) return null;
    const col = Math.floor((x - left) / cell);
    const row = Math.floor((y - top) / cell);
    if (col < 0 || col >= board.w || row < 0 || row >= board.h) return null;
    return row * board.w + col;
  }

  private pointerFire(pointer: Phaser.Input.Pointer): void {
    if (!this.guard()) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell !== null) this.fireAt(cell);
  }

  private pointerHover(pointer: Phaser.Input.Pointer): void {
    if (!this.guard()) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell === null) return;
    const x = cell % this.session.board.w;
    const y = Math.floor(cell / this.session.board.w);
    if (x === this.cursor.x && y === this.cursor.y) return;
    this.cursor = { x, y };
    this.drawCursor();
    this.syncHot();
  }

  private moveCursor(dx: number, dy: number): void {
    if (!this.guard()) return;
    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x + dx, 0, this.session.board.w - 1),
      y: Phaser.Math.Clamp(this.cursor.y + dy, 0, this.session.board.h - 1),
    };
    this.drawCursor();
    this.syncHot();
  }

  private syncHot(): void {
    const id = this.session.board.grid[this.cursor.y * this.session.board.w + this.cursor.x] ?? 0;
    if (id === this.hotId) return;
    this.hotId = id;
    this.redrawArrows();
  }

  private fireCursor(): void {
    if (!this.guard()) return;
    this.fireAt(this.cursor.y * this.session.board.w + this.cursor.x);
  }

  private fireAt(cell: number): void {
    if (!this.guard()) return;
    this.cursor = { x: cell % this.session.board.w, y: Math.floor(cell / this.session.board.w) };
    this.drawCursor();
    const outcome = this.session.fire(cell);
    if (outcome.kind === "removed") {
      this.redrawArrows();
      this.spawnFlyer(outcome);
      this.syncHot();
    } else if (outcome.kind === "blocked") {
      this.bumpArrow(outcome.id);
      this.fadeRing(cell, DANGER);
    }
  }

  /* --------------------------------- effects --------------------------------- */

  private bumpArrow(id: number): void {
    const graphics = this.arrowNodes.get(id);
    const arrow = this.session.board.arrows.get(id);
    if (!graphics || !arrow) return;
    const [dx, dy] = DIR_VECTORS[arrow.dir] ?? [0, 0];
    this.tweens.add({
      targets: graphics,
      x: dx * 4,
      y: dy * 4,
      duration: 45,
      yoyo: true,
      repeat: 2,
      onComplete: () => graphics.setPosition(0, 0),
    });
  }

  private fadeRing(cell: number, color: number): void {
    const rect = this.cellRect(cell);
    const graphics = this.add.graphics().setDepth(30);
    graphics.lineStyle(2.5, color, 1);
    graphics.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 5);
    this.tweens.add({
      targets: graphics,
      alpha: 0,
      duration: 520,
      ease: "Quad.easeOut",
      onComplete: () => graphics.destroy(),
    });
  }

  private pulseRing(cell: number, color: number): void {
    const rect = this.cellRect(cell);
    const graphics = this.add.graphics().setDepth(30);
    graphics.lineStyle(2.5, color, 1);
    graphics.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 5);
    graphics.setAlpha(0.15);
    this.tweens.add({
      targets: graphics,
      alpha: 1,
      duration: 210,
      yoyo: true,
      repeat: 4,
      onComplete: () => graphics.destroy(),
    });
  }

  private spawnFlyer(outcome: Extract<FireOutcome, { kind: "removed" }>): void {
    const points = outcome.cells.map((cell) => this.cellCenter(cell));
    const head = points[points.length - 1];
    if (!head) return;
    const board = this.session.board;
    const headCell = outcome.cells[outcome.cells.length - 1] ?? 0;
    const hx = headCell % board.w;
    const hy = Math.floor(headCell / board.w);
    const [dx, dy] = DIR_VECTORS[outcome.dir] ?? [0, -1];
    const steps = dx === 1 ? board.w - 1 - hx : dx === -1 ? hx : dy === 1 ? board.h - 1 - hy : hy;
    const rail = [...points];
    for (let step = 1; step <= steps + 2; step += 1) {
      rail.push({ x: head.x + dx * step * this.metrics.cell, y: head.y + dy * step * this.metrics.cell });
    }
    const cumulative = railCumulative(rail);
    const total = cumulative[cumulative.length - 1] ?? 0;
    const graphics = this.add.graphics().setDepth(20);
    this.flyers.push({
      graphics,
      rail,
      cumulative,
      total,
      bodyLength: Math.max(0, (outcome.cells.length - 1) * this.metrics.cell),
      dir: outcome.dir,
      palette: outcome.palette,
      progress: 0,
      duration: Math.min(950, 420 + outcome.cells.length * 55),
      elapsed: 0,
    });
  }

  private updateFlyers(delta: number): void {
    for (let index = this.flyers.length - 1; index >= 0; index -= 1) {
      const flyer = this.flyers[index];
      if (!flyer) continue;
      flyer.elapsed += delta;
      flyer.progress = Math.min(1, flyer.elapsed / flyer.duration);
      this.drawFlyer(flyer);
      if (flyer.progress >= 1) {
        flyer.graphics.destroy();
        this.flyers.splice(index, 1);
      }
    }
  }

  private drawFlyer(flyer: Flyer): void {
    const graphics = flyer.graphics;
    graphics.clear();
    const distance = flyer.total * flyer.progress * flyer.progress;
    const visible = railSlice(
      flyer.rail,
      flyer.cumulative,
      distance,
      Math.min(distance + flyer.bodyLength, flyer.total),
    );
    const tip = visible[visible.length - 1];
    if (!tip) return;
    let dir = flyer.dir;
    if (visible.length >= 2) {
      const previous = visible[visible.length - 2];
      if (previous) dir = dirOfVector(previous, tip);
      this.drawPolyline(graphics, visible, flyer.palette, 1);
    }
    this.drawHead(graphics, tip, dir, this.metrics.cell, flyer.palette);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level =
      session.levelIndex > CAMPAIGN_LEVELS ? `Endless ${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    this.shell.setChip("level", level);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("time", formatTime(session.timeLeft));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("arrows", String(session.remaining));
    this.shell.setChip("cheat", cheatLabel(session));
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(380, () => {
      if (this.session.phase !== "clear" || this.session.levelIndex !== result.level) return;
      const title = result.skipped
        ? "Board skipped"
        : result.campaignComplete
          ? "Campaign complete!"
          : "Board cleared";
      const body = result.skipped
        ? `Skipped level ${result.level}. Progress was not unlocked.`
        : `Level ${result.level} cleared · score ${result.score} · ${result.lives} ${
            result.lives === 1 ? "life" : "lives"
          } left.`;
      this.shell.showDialog("result", {
        title,
        body,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Start endless" : "Next board",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    this.time.delayedCall(480, () => {
      if (this.session.phase !== "over" || this.session.levelIndex !== result.level) return;
      const reason = result.reason === "time" ? "The clock ran out" : "Out of lives";
      this.shell.showDialog("result", {
        title: result.reason === "time" ? "Time up" : "Game over",
        body: `${reason} on level ${result.level} · score ${result.score} · best ${this.session.best}.`,
        actions: [
          { label: "Restart campaign", onClick: () => this.restartCampaign() },
          { label: "Retry board", variant: "primary", onClick: () => this.restartLevel() },
        ],
      });
    });
  }
}

function cheatLabel(session: ArrowMazeSession): string {
  const active = [
    session.cheats.freeze ? "FREEZE" : "",
    session.cheats.reveal ? "REVEAL" : "",
    session.cheats.safe ? "SAFE" : "",
  ].filter(Boolean);
  return active.length > 0 ? active.join("+") : "OFF";
}
