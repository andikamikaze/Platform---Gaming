/*
 * Phaser view for Agriculture Empire. Rules live in logic.ts and campaign
 * state in session.ts; this file draws the 6x6 field, the seed palette and
 * the level header, and turns pointer, keyboard and touch-pad input into
 * session actions.
 */
import Phaser from "phaser";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  COLS,
  CROPS,
  ROWS,
  TOOL_IDS,
  cellReady,
  effectiveCost,
  growthMsFor,
  type AgricultureLevel,
  type CheatId,
  type CropId,
  type EmpireCell,
  type ToolId,
} from "./logic";
import { AgricultureSession, type EmpireResultInfo } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

/* Game art palette; the shell owns every piece of chrome around the stage. */
const BACKDROP = 0xf3edda;
const BACKDROP_DOT = 0xe6dcc0;
const BOARD_WOOD = 0x7a5230;
const BOARD_WOOD_EDGE = 0x5d3d22;
const SOIL_EMPTY = 0x9c6b3d;
const SOIL_PLANTED = 0x855a30;
const SOIL_LINE = 0x6b4523;
const PANEL = 0xfffdf7;
const PANEL_EDGE = 0xd9cdb4;
const INK = "#3d2c1e";
const MUTED = "#7c6b57";
const ACCENT_BG = 0xb45309;
const ACCENT_EDGE = 0x8a3f06;
const CURSOR = 0x2563eb;
const READY_RING = 0xfff7e0;

const TOOL_KEYS: Record<string, ToolId> = {
  wheat: "wheat",
  corn: "corn",
  tomato: "tomato",
  harvest: "harvest",
};

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
  toolbarY: number;
  toolbarH: number;
}

export interface EmpireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

const cropColor = (crop: CropId): number => Number.parseInt(CROPS[crop].color.slice(1), 16);

export class AgricultureEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: EmpireSceneHooks;
  private readonly session: AgricultureSession;

  private root: Phaser.GameObjects.Container | null = null;
  private dynGfx: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private metrics: BoardMetrics | null = null;
  private cursor = { x: 0, y: 0 };
  private hover: { x: number; y: number } | null = null;
  private hudSignature = "";
  private ready = false;

  constructor(shell: GameShell, hooks: EmpireSceneHooks) {
    super("agriculture-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AgricultureSession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onResult: (info) => {
        if (this.ready) this.handleResult(info);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKDROP);
    this.dynGfx = this.add.graphics().setDepth(2);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "12px",
        fontStyle: "bold",
        color: INK,
        backgroundColor: "#fffdf7f2",
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setDepth(6)
      .setAlpha(0);
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!blocked) this.session.tick(Math.min(100, delta));
    this.redrawDynamic();
    this.updateHud();
    this.consumePad();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    if (this.session.state.result?.won && !this.session.state.cheated) this.session.next();
    else this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  runCheat(id: CheatId): void {
    this.session.applyCheat(id);
    this.renderAll();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("gameout", this.onPointerLeave, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,SPACE,ENTER");
  }

  private onShutdown(): void {
    this.scale.off("resize", this.onResize, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.off("pointermove", this.onPointerMove, this);
    this.input.off("gameout", this.onPointerLeave, this);
    this.input.keyboard?.removeAllListeners();
    this.toastTimer?.remove(false);
    this.toastTimer = null;
  }

  private guardInput(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.state.phase !== "play";
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.guardInput()) return;
    const cell = this.cellAtPointer(pointer);
    if (!cell) return;
    this.cursor = cell;
    this.interactAt(cell.x, cell.y);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.wasTouch) return;
    this.hover = this.cellAtPointer(pointer);
  }

  private onPointerLeave(): void {
    this.hover = null;
  }

  private cellAtPointer(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const metrics = this.metrics;
    if (!metrics) return null;
    const x = Math.floor((pointer.worldX - metrics.left) / metrics.cell);
    const y = Math.floor((pointer.worldY - metrics.top) / metrics.cell);
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
    return { x, y };
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (event.code === "KeyR") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "Enter" || event.code === "KeyN") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    switch (event.code) {
      case "Digit1":
        this.selectTool("wheat");
        break;
      case "Digit2":
        this.selectTool("corn");
        break;
      case "Digit3":
        this.selectTool("tomato");
        break;
      case "Digit4":
        this.selectTool("harvest");
        break;
      case "ArrowUp":
      case "KeyW":
        this.moveCursor(0, -1);
        break;
      case "ArrowDown":
      case "KeyS":
        this.moveCursor(0, 1);
        break;
      case "ArrowLeft":
      case "KeyA":
        this.moveCursor(-1, 0);
        break;
      case "ArrowRight":
      case "KeyD":
        this.moveCursor(1, 0);
        break;
      case "Enter":
      case "Space":
        this.interactAt(this.cursor.x, this.cursor.y);
        break;
      case "KeyH":
        this.hooks.onHelp();
        break;
      case "KeyC":
        this.hooks.onCheats();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private moveCursor(dx: number, dy: number): void {
    this.cursor = {
      x: clamp(this.cursor.x + dx, 0, COLS - 1),
      y: clamp(this.cursor.y + dy, 0, ROWS - 1),
    };
  }

  private selectTool(tool: ToolId): void {
    if (this.guardInput()) return;
    this.session.selectTool(tool);
    this.renderAll();
  }

  private interactAt(x: number, y: number): void {
    if (this.guardInput()) return;
    const result = this.session.interactAt(y * COLS + x);
    if (!result.ok) {
      if (result.msg) this.toast(result.msg);
      return;
    }
    if (result.msg) this.toast(result.msg);
    if (result.sold) this.floatText(x, y, `+Rp ${result.sold}`, "#b45309");
    this.updateHud();
  }

  private consumePad(): void {
    if (this.guardInput()) return;
    if (this.shell.consumePress(0, "up")) this.moveCursor(0, -1);
    if (this.shell.consumePress(0, "down")) this.moveCursor(0, 1);
    if (this.shell.consumePress(0, "left")) this.moveCursor(-1, 0);
    if (this.shell.consumePress(0, "right")) this.moveCursor(1, 0);
    for (const [control, tool] of Object.entries(TOOL_KEYS)) {
      if (this.shell.consumePress(0, control)) this.selectTool(tool);
    }
    if (this.shell.consumePress(0, "ok")) this.interactAt(this.cursor.x, this.cursor.y);
  }

  /* -------------------------------- effects -------------------------------- */

  private toast(message: string, ms = 1800): void {
    if (!this.toastText) return;
    this.toastText.setText(message).setAlpha(1);
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(ms, () => this.toastText?.setAlpha(0));
  }

  private floatText(x: number, y: number, message: string, color: string): void {
    const metrics = this.metrics;
    if (!metrics) return;
    const node = this.add
      .text(metrics.left + (x + 0.5) * metrics.cell, metrics.top + (y + 0.4) * metrics.cell, message, {
        fontFamily: UI_FONT,
        fontSize: "13px",
        fontStyle: "bold",
        color,
        stroke: "#fffdf7",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(7);
    this.tweens.add({
      targets: node,
      y: node.y - 30,
      alpha: 0,
      duration: 900,
      ease: "Power2",
      onComplete: () => node.destroy(),
    });
  }

  /* -------------------------------- rendering ------------------------------- */

  private onResize(): void {
    this.renderAll();
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 10;
    const headerH = 44;
    const toolbarH = clamp(Math.round(height * 0.075), 38, 48);
    const availableW = width - margin * 2;
    const availableH = height - headerH - toolbarH - margin * 2;
    const cell = clamp(Math.floor(Math.min(availableW / COLS, availableH / ROWS)), 18, 92);
    const size = cell * COLS;
    const left = (width - size) / 2;
    const top = headerH + Math.max(0, (availableH - size) / 2);
    return { left, top, cell, size, toolbarY: top + size + 10, toolbarH };
  }

  private renderAll(): void {
    if (!this.root) this.root = this.add.container(0, 0);
    else this.root.removeAll(true);

    const metrics = this.computeMetrics();
    this.metrics = metrics;
    const g = this.add.graphics();
    this.root.add(g);

    g.fillStyle(BACKDROP_DOT, 0.7);
    for (let y = 14; y < this.scale.height; y += 26) {
      for (let x = 14; x < this.scale.width; x += 26) g.fillCircle(x, y, 1.2);
    }

    g.fillStyle(BOARD_WOOD, 1);
    g.fillRoundedRect(metrics.left - 8, metrics.top - 8, metrics.size + 16, metrics.size + 16, 16);
    g.lineStyle(2, BOARD_WOOD_EDGE, 1);
    g.strokeRoundedRect(metrics.left - 8, metrics.top - 8, metrics.size + 16, metrics.size + 16, 16);

    this.drawHeader();
    this.drawToolbar(g, metrics);
    this.toastText?.setPosition(metrics.left + metrics.size / 2, metrics.top + 6);
    this.redrawDynamic();
  }

  private drawHeader(): void {
    const metrics = this.metrics;
    if (!metrics) return;
    const level = this.session.level;
    const title = this.session.endless
      ? `Endless ${this.session.levelIndex} · ${level.name}`
      : `Level ${this.session.levelIndex}/${CAMPAIGN_LEVELS} · ${level.name}`;
    this.label(metrics.left, 4, title, 14, INK);
    const note = level.note.length > 112 ? `${level.note.slice(0, 109)}…` : level.note;
    this.label(metrics.left, 24, note, 10, MUTED);
  }

  private drawToolbar(g: Phaser.GameObjects.Graphics, metrics: BoardMetrics): void {
    const gap = 6;
    const width = (metrics.size - gap * (TOOL_IDS.length - 1)) / TOOL_IDS.length;
    TOOL_IDS.forEach((tool, index) => {
      const x = metrics.left + index * (width + gap);
      const y = metrics.toolbarY;
      const active = this.session.state.tool === tool;
      g.fillStyle(active ? ACCENT_BG : PANEL, active ? 1 : 0.96);
      g.fillRoundedRect(x, y, width, metrics.toolbarH, 9);
      g.lineStyle(1.5, active ? ACCENT_EDGE : PANEL_EDGE, 1);
      g.strokeRoundedRect(x, y, width, metrics.toolbarH, 9);
      const name = tool === "harvest" ? "Harvest" : CROPS[tool].name;
      const sub = tool === "harvest" ? "sell ready" : `Rp ${effectiveCost(this.session.level, tool)}`;
      this.label(x + width / 2, y + 6, name, 11, active ? "#ffffff" : INK, 0.5, 0);
      this.label(x + width / 2, y + 23, sub, 9, active ? "#ffe4c7" : MUTED, 0.5, 0);
      const zone = this.add.zone(x, y, width, metrics.toolbarH).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.selectTool(tool));
      this.root?.add(zone);
    });
  }

  private redrawDynamic(): void {
    const g = this.dynGfx;
    const metrics = this.metrics;
    if (!g || !metrics) return;
    g.clear();
    const state = this.session.state;
    const level = this.session.level;
    const { left, top, cell } = metrics;

    for (let index = 0; index < state.grid.length; index += 1) {
      const plot = state.grid[index];
      const px = left + (index % COLS) * cell;
      const py = top + Math.floor(index / COLS) * cell;
      g.fillStyle(plot?.type ? SOIL_PLANTED : SOIL_EMPTY, 1);
      g.fillRoundedRect(px + 2, py + 2, cell - 4, cell - 4, Math.max(3, cell * 0.09));
      g.lineStyle(1, SOIL_LINE, 0.7);
      g.strokeRoundedRect(px + 2, py + 2, cell - 4, cell - 4, Math.max(3, cell * 0.09));
      if (plot?.type) this.drawCrop(g, plot, plot.type, level, px, py, cell);
    }

    g.lineStyle(2.5, CURSOR, 0.95);
    g.strokeRoundedRect(left + this.cursor.x * cell + 1, top + this.cursor.y * cell + 1, cell - 2, cell - 2, 5);
    if (this.hover && (this.hover.x !== this.cursor.x || this.hover.y !== this.cursor.y)) {
      g.lineStyle(1.5, CURSOR, 0.45);
      g.strokeRoundedRect(
        left + this.hover.x * cell + 1,
        top + this.hover.y * cell + 1,
        cell - 2,
        cell - 2,
        5,
      );
    }
  }

  private drawCrop(
    g: Phaser.GameObjects.Graphics,
    plot: EmpireCell,
    crop: CropId,
    level: AgricultureLevel,
    px: number,
    py: number,
    cell: number,
  ): void {
    const state = this.session.state;
    const ready = cellReady(plot, level, state.elapsedMs);
    const progress = ready ? 1 : clamp((state.elapsedMs - plot.plantedAt) / growthMsFor(level, crop), 0, 1);
    const cx = px + cell / 2;
    const cy = py + cell / 2;

    if (ready) {
      g.fillStyle(cropColor(crop), 1);
      g.fillCircle(cx, cy, cell * 0.29);
      g.fillStyle(0xffffff, 0.45);
      g.fillCircle(cx - cell * 0.08, cy - cell * 0.09, cell * 0.08);
      if (state.tool === "harvest") {
        g.lineStyle(3, READY_RING, 0.95);
        g.strokeRoundedRect(px + 3, py + 3, cell - 6, cell - 6, 5);
      }
      return;
    }

    const stem = cell * (0.08 + 0.2 * progress);
    g.lineStyle(Math.max(2, cell * 0.045), 0x2f7d32, 1);
    g.lineBetween(cx, cy + cell * 0.16, cx, cy + cell * 0.16 - stem);
    g.fillStyle(0x4caf50, 1);
    g.fillCircle(cx - cell * 0.11, cy + cell * 0.02, cell * (0.05 + 0.04 * progress));
    g.fillCircle(cx + cell * 0.11, cy - cell * 0.04, cell * (0.05 + 0.04 * progress));

    const barW = cell * 0.72;
    const barH = Math.max(3, cell * 0.055);
    const barX = px + (cell - barW) / 2;
    const barY = py + cell - barH - 4;
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(barX, barY, barW, barH, barH / 2);
    if (progress > 0.02) {
      g.fillStyle(0x22c55e, 1);
      g.fillRoundedRect(barX, barY, barW * progress, barH, barH / 2);
    }
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${size}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const level = this.session.level;
    const values: Record<string, string> = {
      level: this.session.endless
        ? `${this.session.levelIndex}+`
        : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
      money: `Rp ${state.money}`,
      target: `Rp ${level.targetMoney}`,
      time: `${this.session.remainSec}s`,
      tool: state.tool === "harvest" ? "Harvest" : CROPS[state.tool].name,
      best: this.session.best === null ? "–" : `Rp ${this.session.best}`,
    };
    const signature = Object.values(values).join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    for (const [key, value] of Object.entries(values)) this.shell.setChip(key, value);
  }

  /* --------------------------------- result --------------------------------- */

  private handleResult(info: EmpireResultInfo): void {
    this.updateHud();
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    const title = info.won ? (info.cheated ? "Level complete (assisted)" : "Level complete!") : "Time up";
    const notes: string[] = [];
    if (info.won) {
      notes.push(`Reached Rp ${info.target} with Rp ${info.money} and ${info.remainingSec}s left.`);
      if (info.best !== null) notes.push(`Best Rp ${info.best}.`);
      if (info.newBest) notes.push("New best!");
      if (info.cheated) notes.push("Assisted run - progress and best earnings are not saved.");
    } else {
      notes.push(
        `You collected Rp ${info.money} of the Rp ${info.target} target. Try faster crops or more plots.`,
      );
    }
    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Replay", onClick: () => this.restartLevel() },
    ];
    if (info.won && !info.cheated) {
      actions.push({
        label: info.level >= CAMPAIGN_LEVELS ? "Start endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body: notes.join(" "), actions });
  }
}
