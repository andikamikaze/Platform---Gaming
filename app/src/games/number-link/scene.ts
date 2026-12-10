/*
 * Phaser view for Number Link. All rules live in logic.ts/session.ts; this
 * file draws the grid, endpoints and drawn paths, and turns pointer, keyboard
 * and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  type Cell,
  isPairComplete,
} from "./logic";
import { CAMPAIGN_LEVEL_COUNT, tierLabel } from "./levels";
import { NumberLinkSession, formatTime, levelLabel, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1220;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111a2e;
const CELL = tokenColor("color-surface-muted", "dark") ?? 0x1a2440;
const EDGE = tokenColor("color-border", "dark") ?? 0x3b4a6b;
const BLOCK = 0x05070d;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const TEXT = tokenValue("color-text", "dark") || "#e8edf7";

/** Legacy dark palette, one colour per pair number. */
const PALETTE = [0xf87171, 0xfbbf24, 0x4ade80, 0x60a5fa, 0xc084fc, 0xf472b6, 0x2dd4bf, 0xfb923c];

const pairColor = (number: number): number => PALETTE[(number - 1) % PALETTE.length] ?? 0x60a5fa;
const colorText = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

interface EndNode {
  cell: Cell;
  circle: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
}

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface NumberLinkSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Number Link; rules and campaign state live in logic/session. */
export class NumberLinkScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NumberLinkSceneHooks;
  private readonly session: NumberLinkSession;

  private gridGraphics: Phaser.GameObjects.Graphics | null = null;
  private pathGraphics: Phaser.GameObjects.Graphics | null = null;
  private cursorBox: Phaser.GameObjects.Rectangle | null = null;
  private flashBox: Phaser.GameObjects.Rectangle | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private readonly endNodes = new Map<number, EndNode[]>();

  private origin: BoardOrigin = { left: 0, top: 0, cell: 48 };
  private pointerId: number | null = null;
  private cursor: Cell = [0, 0];
  private cursorVisible = false;

  constructor(shell: GameShell, hooks: NumberLinkSceneHooks) {
    super("number-link");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NumberLinkSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.gridGraphics = this.add.graphics().setDepth(0);
    this.pathGraphics = this.add.graphics().setDepth(2);

    this.cursorBox = this.add.rectangle(0, 0, 10, 10).setDepth(6).setVisible(false);
    this.flashBox = this.add.rectangle(0, 0, 10, 10, DANGER, 0.55).setDepth(5).setVisible(false);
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

    this.buildLevel();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (this.shell.consumePress(0, "up")) this.moveCursor(-1, 0);
    if (this.shell.consumePress(0, "down")) this.moveCursor(1, 0);
    if (this.shell.consumePress(0, "left")) this.moveCursor(0, -1);
    if (this.shell.consumePress(0, "right")) this.moveCursor(0, 1);
    if (this.shell.consumePress(0, "act")) this.padAct();
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "reset")) this.restartLevel();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (this.session.undo()) this.render();
  }

  hint(): void {
    if (this.isFrozen()) return;
    if (this.session.hint() !== null) this.render();
  }

  revealPath(): void {
    if (this.isFrozen()) return;
    if (this.session.revealPath() !== null) this.render();
  }

  showSolution(): void {
    if (this.isFrozen()) return;
    if (!this.session.showSolution()) return;
    this.shell.hideDialog("cheats");
    this.toast("Solution shown - this run earns one star.");
    this.render();
  }

  resetProgress(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.session.resetProgress();
    this.rebuild();
    this.toast("Progress reset.");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over || this.session.solutionShown;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard?.on("keydown-U", () => this.undo());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard?.on("keydown-ENTER", () => this.confirmKey());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerUp, this);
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

  private confirmKey(): void {
    for (const name of ["help", "cheats", "result", "reset-progress"]) {
      if (this.shell.isDialogOpen(name)) {
        this.shell.hideDialog(name);
        return;
      }
    }
    if (this.shell.isPaused()) this.shell.setPaused(false);
  }

  /* --------------------------------- layout ---------------------------------- */

  private rebuild(): void {
    this.pointerId = null;
    this.cursorVisible = false;
    this.buildLevel();
    this.updateHud();
  }

  private buildLevel(): void {
    for (const nodes of this.endNodes.values()) {
      for (const node of nodes) {
        node.circle.destroy();
        node.label.destroy();
      }
    }
    this.endNodes.clear();

    for (const pair of this.session.level.pairs) {
      const nodes: EndNode[] = [];
      for (const cell of [pair.a, pair.b]) {
        const circle = this.add.circle(0, 0, 10, pairColor(pair.number), 0.16).setDepth(3);
        const label = this.add
          .text(0, 0, String(pair.number), {
            fontFamily: "monospace",
            fontSize: "14px",
            fontStyle: "bold",
            color: colorText(pairColor(pair.number)),
          })
          .setOrigin(0.5)
          .setDepth(4);
        nodes.push({ cell, circle, label });
      }
      this.endNodes.set(pair.number, nodes);
    }
    this.layout();
  }

  private layout(): void {
    const { width, height } = this.scale;
    const size = this.session.level.size;
    const margin = 20;
    const side = Math.max(80, Math.min(width - margin * 2, height - margin * 2, 720));
    this.origin = {
      left: Math.floor((width - side) / 2),
      top: Math.floor((height - side) / 2),
      cell: side / size,
    };
    this.render();
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.drawGrid();
    this.drawPaths();
    this.positionEndpoints();
    this.updateFx();
    this.updateHud();
  }

  private cellCenter(cell: Cell): { x: number; y: number } {
    const { left, top, cell: size } = this.origin;
    return { x: left + (cell[1] + 0.5) * size, y: top + (cell[0] + 0.5) * size };
  }

  private drawGrid(): void {
    const graphics = this.gridGraphics;
    if (!graphics) return;
    const { left, top, cell } = this.origin;
    const size = this.session.level.size;
    const blocked = new Set(this.session.level.blocked.map((cell) => `${cell[0]},${cell[1]}`));
    graphics.clear();
    graphics.fillStyle(PANEL, 1);
    graphics.fillRoundedRect(left - 10, top - 10, size * cell + 20, size * cell + 20, 16);
    graphics.lineStyle(1.5, EDGE, 0.9);
    graphics.strokeRoundedRect(left - 10, top - 10, size * cell + 20, size * cell + 20, 16);

    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        const x = left + column * cell + 2;
        const y = top + row * cell + 2;
        const w = cell - 4;
        const isBlocked = blocked.has(`${row},${column}`);
        graphics.fillStyle(isBlocked ? BLOCK : CELL, isBlocked ? 1 : 0.92);
        graphics.fillRoundedRect(x, y, w, w, Math.max(4, cell * 0.14));
        graphics.lineStyle(1, EDGE, isBlocked ? 0.9 : 0.35);
        graphics.strokeRoundedRect(x, y, w, w, Math.max(4, cell * 0.14));
      }
    }
  }

  private drawPaths(): void {
    const graphics = this.pathGraphics;
    if (!graphics) return;
    graphics.clear();
    const active = this.session.dragging ? this.session.active : null;
    const entries = Object.entries(this.session.paths)
      .map(([number, path]) => ({ number: Number(number), path }))
      .sort((a, b) => (a.number === active ? 1 : b.number === active ? -1 : a.number - b.number));

    for (const { number, path } of entries) {
      if (path.length === 0) continue;
      const color = pairColor(number);
      const hot = number === active;
      const points = path.map((cell) => this.cellCenter(cell));
      const width = this.origin.cell * (hot ? 0.34 : 0.28);

      graphics.lineStyle(width + 4, color, hot ? 0.22 : 0.1);
      this.strokeSegments(graphics, points);
      graphics.fillStyle(color, hot ? 0.22 : 0.1);
      this.fillJoints(graphics, points, (width + 4) / 2);

      graphics.lineStyle(width, color, hot ? 1 : 0.82);
      this.strokeSegments(graphics, points);
      graphics.fillStyle(color, hot ? 1 : 0.82);
      this.fillJoints(graphics, points, width / 2);
    }
  }

  private strokeSegments(
    graphics: Phaser.GameObjects.Graphics,
    points: readonly { x: number; y: number }[],
  ): void {
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      if (!from || !to) continue;
      graphics.lineBetween(from.x, from.y, to.x, to.y);
    }
  }

  private fillJoints(
    graphics: Phaser.GameObjects.Graphics,
    points: readonly { x: number; y: number }[],
    radius: number,
  ): void {
    for (const point of points) graphics.fillCircle(point.x, point.y, radius);
  }

  private positionEndpoints(): void {
    const radius = Math.max(8, this.origin.cell * 0.32);
    for (const pair of this.session.level.pairs) {
      const nodes = this.endNodes.get(pair.number) ?? [];
      const path = this.session.paths[pair.number];
      const done = isPairComplete(pair, path);
      const targeting = this.session.dragging && this.session.active === pair.number && !done;
      const color = pairColor(pair.number);

      for (const node of nodes) {
        const center = this.cellCenter(node.cell);
        node.circle.setPosition(center.x, center.y);
        node.circle.setRadius(radius);
        node.circle.setFillStyle(color, done ? 1 : 0.16);
        node.circle.setStrokeStyle(targeting ? 3 : 1.5, targeting ? 0xffffff : color, targeting ? 0.95 : 0.7);
        node.label.setPosition(center.x, center.y);
        node.label.setFontSize(Math.max(10, Math.round(this.origin.cell * 0.36)));
        node.label.setColor(done ? "#0b1220" : colorText(color));
      }
    }
  }

  private updateFx(): void {
    const box = this.cursorBox;
    if (!box) return;
    if (!this.cursorVisible || this.isFrozen()) {
      box.setVisible(false);
      return;
    }
    const center = this.cellCenter(this.cursor);
    const size = this.origin.cell;
    box.setPosition(center.x, center.y)
      .setSize(size - 8, size - 8)
      .setStrokeStyle(2.5, ACCENT, 1)
      .setFillStyle(ACCENT, 0.08)
      .setVisible(true);
  }

  /* ---------------------------------- input ---------------------------------- */

  private cellFromPointer(pointer: Phaser.Input.Pointer): Cell | null {
    const { left, top, cell } = this.origin;
    const column = Math.floor((pointer.x - left) / cell);
    const row = Math.floor((pointer.y - top) / cell);
    const size = this.session.level.size;
    if (row < 0 || column < 0 || row >= size || column >= size) return null;
    return [row, column];
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    const outcome = this.session.begin(cell);
    if (outcome === "blocked") {
      this.flash(cell);
      this.toast("Blocked cell.");
      return;
    }
    if (outcome !== "started") return;
    this.pointerId = pointer.id;
    this.cursorVisible = false;
    this.render();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.session.dragging || pointer.id !== this.pointerId) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    const outcome = this.session.stepTo(cell);
    if (outcome === "invalid") {
      this.flash(cell);
      this.cameras.main.shake(120, 0.004);
    }
    this.render();
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.session.dragging) return;
    if (this.pointerId !== null && pointer.id !== this.pointerId) return;
    this.pointerId = null;
    this.session.end();
    this.render();
  }

  private moveCursor(dr: number, dc: number): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    const size = this.session.level.size;
    this.cursor = [
      Math.max(0, Math.min(size - 1, this.cursor[0] + dr)),
      Math.max(0, Math.min(size - 1, this.cursor[1] + dc)),
    ];
    if (this.session.dragging) this.session.stepTo(this.cursor);
    this.render();
  }

  private padAct(): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    if (this.session.dragging) {
      this.session.end();
      this.render();
      return;
    }
    const outcome = this.session.begin(this.cursor);
    if (outcome === "blocked") {
      this.flash(this.cursor);
      this.toast("Blocked cell.");
    }
    this.render();
  }

  /* --------------------------------- effects --------------------------------- */

  private flash(cell: Cell): void {
    const box = this.flashBox;
    if (!box) return;
    const center = this.cellCenter(cell);
    const size = this.origin.cell;
    this.tweens.killTweensOf(box);
    box
      .setPosition(center.x, center.y)
      .setSize(size - 4, size - 4)
      .setAlpha(0.55)
      .setVisible(true);
    this.tweens.add({
      targets: box,
      alpha: 0,
      duration: 320,
      onComplete: () => box.setVisible(false),
    });
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text || !message) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    text.setPosition(this.scale.width / 2, this.scale.height - 24);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("tier", tierLabel(session.level.tier));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("linked", `${session.linked}/${session.totalPairs}`);
    this.shell.setChip("hints", String(session.hintsUsed));
    this.shell.setChip("best", `\u2605 ${session.totalStars}`);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(400, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const stars = "\u2605".repeat(result.stars) + "\u2606".repeat(3 - result.stars);
      const campaignNote =
        level === CAMPAIGN_LEVEL_COUNT ? " Level 100 cleared - endless levels unlocked!" : "";
      const cheatNote = result.cheated ? " Cheat run - one star." : "";
      this.shell.showDialog("result", {
        title: result.best ? "New best!" : result.cheated ? "Solved with cheat" : "Level complete",
        body:
          `${stars}  Level ${level} \u00b7 ${result.moves} moves \u00b7 ${result.hintsUsed} hints \u00b7 ` +
          `${formatTime(result.timeSec)}.${campaignNote}${cheatNote}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }
}
