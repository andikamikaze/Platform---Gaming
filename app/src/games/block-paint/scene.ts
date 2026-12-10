/*
 * Phaser view for Block Paint. All rules live in logic.ts/session.ts; this
 * file draws the board and turns pointer, keyboard and pad input into slides.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { type Direction, type RouteStep } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BlockPaintSession, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const TEXT = tokenValue("color-text-muted", "dark") || "#94a3b8";

const WALL_FILL = 0x232838;
const CELL_FILL = 0x1a2030;
const ROUTE_INK = 0x0f172a;
const PUCK_INK = 0xffffff;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export interface BlockPaintSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BlockPaintScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockPaintSceneHooks;
  private readonly session: BlockPaintSession;

  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private paintGfx: Phaser.GameObjects.Graphics | null = null;
  private routeGfx: Phaser.GameObjects.Graphics | null = null;
  private hintGfx: Phaser.GameObjects.Graphics | null = null;
  private puck: Phaser.GameObjects.Container | null = null;
  private puckDot: Phaser.GameObjects.Arc | null = null;
  private routeNext: Phaser.GameObjects.Arc | null = null;
  private routeTween: Phaser.Tweens.Tween | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 48 };
  private routeShown = false;
  private routeSteps: RouteStep[] | null = null;
  private swipeStart: { x: number; y: number } | null = null;
  private swiped = false;

  constructor(shell: GameShell, hooks: BlockPaintSceneHooks) {
    super("block-paint");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockPaintSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardGfx = this.add.graphics().setDepth(0);
    this.paintGfx = this.add.graphics().setDepth(1);
    this.routeGfx = this.add.graphics().setDepth(2);
    this.hintGfx = this.add.graphics().setDepth(4);

    this.puckDot = this.add.circle(0, 0, 12, ACCENT).setStrokeStyle(2.5, PUCK_INK, 0.9);
    this.puck = this.add.container(0, 0, [this.puckDot]).setDepth(3);
    this.routeNext = this.add.circle(0, 0, 10, ACCENT).setDepth(5).setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.clearHint();
      this.stopRouteTween();
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    if (this.shell.consumePress(0, "up")) this.tryMove("up");
    if (this.shell.consumePress(0, "down")) this.tryMove("down");
    if (this.shell.consumePress(0, "left")) this.tryMove("left");
    if (this.shell.consumePress(0, "right")) this.tryMove("right");
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
  }

  /* ------------------------------ public actions ----------------------------- */

  get routeVisible(): boolean {
    return this.routeShown;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.clearRoute();
    this.clearHint();
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearRoute();
    this.clearHint();
    this.session.next();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ---------------------------------- cheats --------------------------------- */

  toggleRouteCheat(): void {
    if (this.shell.isPaused()) return;
    if (this.routeShown) {
      this.clearRoute();
      this.toast("Solution route hidden.");
      return;
    }
    const steps = this.session.route();
    if (!steps) {
      this.toast("No solvable route from this position.");
      return;
    }
    if (steps.length === 0) {
      this.toast("Already cleared.");
      return;
    }
    this.routeShown = true;
    this.routeSteps = steps;
    this.drawRoute();
    this.toast(`${steps.length} move${steps.length === 1 ? "" : "s"} to clear - follow the blinking arrow.`);
  }

  hintCheat(): void {
    if (!this.guardInput()) return;
    const dir = this.session.hint();
    if (!dir) {
      this.toast("No hint available.");
      return;
    }
    this.showHint(dir);
  }

  bestMoveCheat(): void {
    if (this.shell.isPaused() || this.session.over) return;
    const dir = this.session.bestMove();
    if (!dir) {
      this.toast("No move available.");
      return;
    }
    this.applyMove(dir);
  }

  paintCheat(): void {
    if (this.shell.isPaused() || this.session.over) return;
    const painted = this.session.paintSome(5);
    if (painted === 0) {
      this.toast("Nothing left to paint.");
      return;
    }
    this.afterMutation();
    this.toast(`Painted ${painted} cell${painted === 1 ? "" : "s"} (cheat).`);
  }

  paintAllCheat(): void {
    if (this.shell.isPaused() || this.session.over) return;
    this.session.paintAll();
    this.afterMutation();
  }

  skipCheat(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("result");
    this.clearRoute();
    this.clearHint();
    this.session.skip();
    this.rebuild();
  }

  /* -------------------------------- rendering -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 18;
    const level = this.session.level;
    const cell = Math.max(
      16,
      Math.min((width - margin * 2) / level.width, (height - margin * 2) / level.height, 84),
    );
    this.metrics = {
      left: Math.floor((width - cell * level.width) / 2),
      top: Math.floor((height - cell * level.height) / 2),
      cell,
    };

    const radius = Math.max(6, cell * 0.28);
    this.puckDot?.setRadius(radius);
    this.drawBoard();
    this.drawPaint();
    this.drawRoute();
    this.placePuck(false);
    this.positionToast();
  }

  private rebuild(): void {
    this.layout();
    this.updateHud();
  }

  private cellCenter(x: number, y: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return { x: left + (x + 0.5) * cell, y: top + (y + 0.5) * cell };
  }

  private drawBoard(): void {
    const g = this.boardGfx;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    const level = this.session.level;
    const boardWidth = cell * level.width;
    const boardHeight = cell * level.height;

    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(left - 10, top - 10, boardWidth + 20, boardHeight + 20, 16);
    g.lineStyle(1.5, EDGE, 0.9);
    g.strokeRoundedRect(left - 10, top - 10, boardWidth + 20, boardHeight + 20, 16);

    const walls = new Set(level.walls);
    const pad = Math.max(1.5, cell * 0.05);
    const radius = Math.max(3, cell * 0.16);
    for (let y = 0; y < level.height; y += 1) {
      for (let x = 0; x < level.width; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        if (walls.has(y * level.width + x)) {
          g.fillStyle(WALL_FILL, 1);
          g.fillRoundedRect(px + pad, py + pad, cell - pad * 2, cell - pad * 2, radius);
        } else {
          g.fillStyle(CELL_FILL, 1);
          g.fillRoundedRect(px + pad, py + pad, cell - pad * 2, cell - pad * 2, radius);
          g.lineStyle(1, EDGE, 0.7);
          g.strokeRoundedRect(px + pad, py + pad, cell - pad * 2, cell - pad * 2, radius);
        }
      }
    }
  }

  private drawPaint(): void {
    const g = this.paintGfx;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    const level = this.session.level;
    const pad = Math.max(1.5, cell * 0.05);
    const radius = Math.max(3, cell * 0.16);
    for (let index = 0; index < this.session.painted.length; index += 1) {
      if (this.session.painted[index] !== 1) continue;
      const x = index % level.width;
      const y = Math.floor(index / level.width);
      g.fillStyle(ACCENT, 0.4);
      g.fillRoundedRect(left + x * cell + pad, top + y * cell + pad, cell - pad * 2, cell - pad * 2, radius);
    }
  }

  private placePuck(animate: boolean): void {
    const puck = this.puck;
    if (!puck) return;
    const center = this.cellCenter(this.session.puck.x, this.session.puck.y);
    this.tweens.killTweensOf(puck);
    if (animate) {
      this.tweens.add({ targets: puck, x: center.x, y: center.y, duration: 180, ease: "Cubic.Out" });
    } else {
      puck.setPosition(center.x, center.y);
    }
  }

  /* ---------------------------------- route ---------------------------------- */

  private arrow(
    x: number,
    y: number,
    size: number,
    dir: Direction,
  ): [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }] {
    switch (dir) {
      case "up":
        return [
          { x, y: y - size },
          { x: x + size * 0.8, y: y + size * 0.6 },
          { x: x - size * 0.8, y: y + size * 0.6 },
        ];
      case "down":
        return [
          { x, y: y + size },
          { x: x + size * 0.8, y: y - size * 0.6 },
          { x: x - size * 0.8, y: y - size * 0.6 },
        ];
      case "left":
        return [
          { x: x - size, y },
          { x: x + size * 0.6, y: y + size * 0.8 },
          { x: x + size * 0.6, y: y - size * 0.8 },
        ];
      case "right":
        return [
          { x: x + size, y },
          { x: x - size * 0.6, y: y + size * 0.8 },
          { x: x - size * 0.6, y: y - size * 0.8 },
        ];
    }
  }

  private drawRoute(): void {
    const g = this.routeGfx;
    if (!g) return;
    g.clear();
    this.stopRouteTween();
    this.routeNext?.setVisible(false);
    if (!this.routeShown || !this.routeSteps || this.routeSteps.length === 0) return;

    const radius = Math.max(6, this.metrics.cell * 0.24);
    this.routeSteps.forEach((step, index) => {
      const center = this.cellCenter(step.x, step.y);
      const next = index === 0;
      g.fillStyle(next ? ACCENT : ROUTE_INK, next ? 1 : 0.72);
      g.fillCircle(center.x, center.y, radius);
      const [a, b, c] = this.arrow(center.x, center.y, radius * 0.5, step.dir);
      g.fillStyle(PUCK_INK, next ? 1 : 0.85);
      g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    });

    const first = this.routeSteps[0];
    const marker = this.routeNext;
    if (first && marker) {
      const center = this.cellCenter(first.x, first.y);
      const base = radius / 10;
      marker
        .setPosition(center.x, center.y)
        .setScale(base)
        .setAlpha(0.9)
        .setVisible(true)
        .setFillStyle(ACCENT, 0.35)
        .setStrokeStyle(2, ACCENT, 0.9);
      this.routeTween = this.tweens.add({
        targets: marker,
        scale: base * 1.45,
        alpha: 0.15,
        duration: 620,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });
    }
  }

  private stopRouteTween(): void {
    this.routeTween?.stop();
    this.routeTween = null;
  }

  private clearRoute(): void {
    this.routeShown = false;
    this.routeSteps = null;
    this.drawRoute();
  }

  /** Recompute the shown route from the new position after a move. */
  private refreshRoute(): void {
    if (!this.routeShown) return;
    if (this.session.over) {
      this.routeShown = false;
      this.routeSteps = null;
      this.drawRoute();
      return;
    }
    const steps = this.session.route();
    if (!steps || steps.length === 0) {
      this.routeShown = false;
      this.routeSteps = null;
      this.drawRoute();
      if (!steps) this.toast("No solvable route from here - restart or skip.");
      return;
    }
    this.routeSteps = steps;
    this.drawRoute();
  }

  /* ---------------------------------- hint ----------------------------------- */

  private showHint(dir: Direction): void {
    this.clearHint();
    const g = this.hintGfx;
    if (!g) return;
    const delta = dir === "up" ? { x: 0, y: -1 } : dir === "down" ? { x: 0, y: 1 } : dir === "left" ? { x: -1, y: 0 } : { x: 1, y: 0 };
    const level = this.session.level;
    const target = {
      x: Math.max(0, Math.min(level.width - 1, this.session.puck.x + delta.x)),
      y: Math.max(0, Math.min(level.height - 1, this.session.puck.y + delta.y)),
    };
    const center = this.cellCenter(target.x, target.y);
    const radius = Math.max(8, this.metrics.cell * 0.26);
    g.fillStyle(HINT, 0.28);
    g.fillCircle(center.x, center.y, radius);
    g.lineStyle(2, HINT, 0.95);
    g.strokeCircle(center.x, center.y, radius);
    const [a, b, c] = this.arrow(center.x, center.y, radius * 0.52, dir);
    g.fillStyle(HINT, 1);
    g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);

    this.hintTween = this.tweens.add({
      targets: g,
      alpha: 0.25,
      duration: 320,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        this.hintTween = null;
      },
    });
    this.hintTimer = this.time.delayedCall(2400, () => this.clearHint());
    this.toast(`Hint: slide ${dir}.`);
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintGfx?.clear();
    this.hintGfx?.setAlpha(1);
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.swipeStart = { x: pointer.x, y: pointer.y };
      this.swiped = false;
    });
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const move = (dir: Direction) => () => this.tryMove(dir);
    keyboard.on("keydown-UP", move("up"));
    keyboard.on("keydown-DOWN", move("down"));
    keyboard.on("keydown-LEFT", move("left"));
    keyboard.on("keydown-RIGHT", move("right"));
    keyboard.on("keydown-W", move("up"));
    keyboard.on("keydown-S", move("down"));
    keyboard.on("keydown-A", move("left"));
    keyboard.on("keydown-D", move("right"));
    keyboard.on("keydown-I", () => this.hintCheat());
    keyboard.on("keydown-R", () => {
      if (this.shell.isPaused()) return;
      if (this.shell.isDialogOpen() && !this.shell.isDialogOpen("result")) return;
      this.restartLevel();
    });
    keyboard.on("keydown-N", () => {
      if (this.session.over && !this.shell.isDialogOpen()) this.nextLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.swipeStart;
    this.swipeStart = null;
    if (!this.guardInput()) return;
    const dx = pointer.x - (start?.x ?? pointer.x);
    const dy = pointer.y - (start?.y ?? pointer.y);
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 14) {
      this.swiped = true;
      this.tryMove(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
      return;
    }
    if (this.swiped) {
      this.swiped = false;
      return;
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell) return;
    const offsetX = cell.x - this.session.puck.x;
    const offsetY = cell.y - this.session.puck.y;
    if (offsetX === 0 && offsetY === 0) return;
    this.tryMove(
      Math.abs(offsetX) >= Math.abs(offsetY) ? (offsetX > 0 ? "right" : "left") : offsetY > 0 ? "down" : "up",
    );
  }

  private cellAt(x: number, y: number): { x: number; y: number } | null {
    const { left, top, cell } = this.metrics;
    const level = this.session.level;
    const col = Math.floor((x - left) / cell);
    const row = Math.floor((y - top) / cell);
    if (col < 0 || row < 0 || col >= level.width || row >= level.height) return null;
    return { x: col, y: row };
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && !this.session.over;
  }

  private tryMove(dir: Direction): void {
    if (!this.guardInput()) return;
    this.applyMove(dir);
  }

  private applyMove(dir: Direction): void {
    if (!this.session.move(dir)) return;
    this.drawPaint();
    this.placePuck(true);
    this.refreshRoute();
    this.updateHud();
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

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    const session = this.session;
    const label =
      session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    this.shell.setChip("level", label);
    this.shell.setChip("painted", `${session.paintedTotal}/${session.level.free}`);
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("best", session.best ? `${session.best.moves} mv` : "\u2014");
    this.shell.setChip(
      "status",
      session.phase === "won" ? "CLEARED" : session.phase === "stuck" ? "STUCK" : "PAINT",
    );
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

  private afterMutation(): void {
    this.drawPaint();
    this.placePuck(false);
    this.refreshRoute();
    this.updateHud();
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(380, () => {
      if (this.session.phase === "playing" || this.session.levelIndex !== result.level) return;
      const title = result.cheated
        ? "Solved with cheat"
        : result.won
          ? result.campaignComplete
            ? "Campaign complete!"
            : result.best
              ? "New best!"
              : "Level cleared"
          : "Stuck";
      const body = result.won
        ? `Level ${result.level} \u00b7 ${result.moves} moves \u00b7 score ${result.score}.` +
          (result.cheated ? " Cheat run - no best saved." : "") +
          (result.campaignComplete ? " Endless mode unlocked from Level 101+." : "")
        : `No unpainted cell is reachable from here. Restart the level or skip it.`;
      this.shell.showDialog("result", {
        title,
        body,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          result.won
            ? { label: "Next level", variant: "primary", onClick: () => this.nextLevel() }
            : { label: "Skip level", variant: "primary", onClick: () => this.skipCheat() },
        ],
      });
    });
  }
}
