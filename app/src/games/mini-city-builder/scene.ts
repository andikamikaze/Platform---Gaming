/*
 * Phaser view for Mini City Builder. Rules live in logic.ts and campaign
 * state in session.ts; this file draws the city grid, the demand/palette
 * panel and the HUD, and turns pointer, keyboard and touch-pad input into
 * session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  BUILDINGS,
  BUILDING_TYPES,
  GRID,
  ZONES,
  canPlace,
  cellAt,
  economy,
  type BuildingType,
  type Grid,
  type ZoneKey,
} from "./logic";
import { MiniCitySession, type CityResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";

const BOARD_BG = 0x0b1220;
const GROUND = 0x1b2536;
const GROUND_LINE = 0x263247;
const ROAD = 0x3b4658;
const ROAD_MARK = 0xcbd5e1;
const WATER = 0x123a5c;
const WATER_WAVE = 0x3b82f6;
const OK_TINT = 0x14532d;
const NO_TINT = 0x7f1d1d;
const HINT = 0xf59e0b;
const CURSOR = 0x38bdf8;
const ZONE_COLORS: Record<ZoneKey, number> = {
  R: 0x3b82f6,
  C: 0x10b981,
  I: 0xf59e0b,
  O: 0x8b5cf6,
};

const PAD_CONTROLS = ["up", "down", "left", "right", "cycle", "ok", "del", "pass", "hint"] as const;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
  compact: boolean;
  panelLeft: number;
  panelTop: number;
  panelWidth: number;
  panelHeight: number;
}

interface PanelButton {
  label: string;
  enabled: boolean;
  active?: boolean;
  onClick: () => void;
}

export interface CitySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export class MiniCityBuilderScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CitySceneHooks;
  private readonly session: MiniCitySession;
  private root: Phaser.GameObjects.Container | null = null;
  private selected: BuildingType = "house";
  private demolishMode = false;
  private cursor = { x: 4, y: 4 };
  private hintCell: { x: number; y: number } | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private padsVisible = true;
  private boardBounds: { left: number; top: number; size: number; cell: number } | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: CitySceneHooks) {
    super("mini-city-builder");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MiniCitySession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.root = this.add.container(0, 0);
    this.bindKeyboard();
    this.input.on("wheel", this.onWheel);
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.input.off("wheel", this.onWheel);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(): void {
    const pressed = new Set<string>();
    for (const control of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) pressed.add(control);
    }
    if (pressed.size === 0 || this.keysBlocked()) return;
    if (pressed.has("up")) this.moveCursor(0, -1);
    if (pressed.has("down")) this.moveCursor(0, 1);
    if (pressed.has("left")) this.moveCursor(-1, 0);
    if (pressed.has("right")) this.moveCursor(1, 0);
    if (pressed.has("cycle")) this.cycleType(1);
    if (pressed.has("ok")) this.primaryAction();
    if (pressed.has("del")) this.tryDemolish(this.cursor.x, this.cursor.y);
    if (pressed.has("pass")) this.passTurn();
    if (pressed.has("hint")) this.showHint();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.hintCell = null;
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.hintCell = null;
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  cheat(id: Parameters<MiniCitySession["cheat"]>[0]): void {
    this.session.cheat(id);
    this.renderAll();
  }

  showHint(): void {
    if (this.keysBlocked()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.toast("No hint right now.");
      return;
    }
    this.toast(hint.text);
    this.hintCell =
      hint.action.t === "build" || hint.action.t === "demolish"
        ? { x: hint.action.x, y: hint.action.y }
        : null;
    this.renderAll();
  }

  /* --------------------------------- input ---------------------------------- */

  private readonly onWheel = (
    pointer: Phaser.Input.Pointer,
    _over: unknown,
    _dx: number,
    dy: number,
  ): void => {
    if (this.keysBlocked()) return;
    const bounds = this.boardBounds;
    if (!bounds) return;
    const inside =
      pointer.worldX >= bounds.left &&
      pointer.worldX <= bounds.left + bounds.size &&
      pointer.worldY >= bounds.top &&
      pointer.worldY <= bounds.top + bounds.size;
    if (!inside) return;
    this.cycleType(dy > 0 ? 1 : -1);
  };

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const move = (dx: number, dy: number) => (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.moveCursor(dx, dy);
    };
    keyboard.on("keydown-UP", move(0, -1));
    keyboard.on("keydown-DOWN", move(0, 1));
    keyboard.on("keydown-LEFT", move(-1, 0));
    keyboard.on("keydown-RIGHT", move(1, 0));
    keyboard.on("keydown-W", move(0, -1));
    keyboard.on("keydown-S", move(0, 1));
    keyboard.on("keydown-A", move(-1, 0));
    keyboard.on("keydown-D", () => this.toggleDemolish());
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.primaryAction();
    });
    keyboard.on("keydown-SPACE", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.passTurn();
    });
    keyboard.on("keydown-X", () => this.tryDemolish(this.cursor.x, this.cursor.y));
    keyboard.on("keydown-DELETE", () => this.tryDemolish(this.cursor.x, this.cursor.y));
    keyboard.on("keydown-BACKSPACE", () => this.tryDemolish(this.cursor.x, this.cursor.y));
    keyboard.on("keydown-Q", () => this.cycleType(-1));
    keyboard.on("keydown-E", () => this.cycleType(1));
    keyboard.on("keydown-V", () => this.togglePad());
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, () => this.selectBuilding(index));
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,W,A,S,D,SPACE,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private moveCursor(dx: number, dy: number): void {
    if (this.keysBlocked()) return;
    this.cursor = {
      x: clamp(this.cursor.x + dx, 0, GRID - 1),
      y: clamp(this.cursor.y + dy, 0, GRID - 1),
    };
    this.renderAll();
  }

  private selectBuilding(index: number): void {
    if (this.keysBlocked()) return;
    const type = BUILDING_TYPES[index];
    if (!type) return;
    this.selected = type;
    this.demolishMode = false;
    this.toast(`${BUILDINGS[type].label} - cost ${BUILDINGS[type].cost}.`);
    this.renderAll();
  }

  private cycleType(direction: number): void {
    if (this.keysBlocked()) return;
    const index = BUILDING_TYPES.indexOf(this.selected);
    const next = (index + direction + BUILDING_TYPES.length) % BUILDING_TYPES.length;
    const type = BUILDING_TYPES[next];
    if (!type) return;
    this.selected = type;
    this.demolishMode = false;
    this.toast(`${BUILDINGS[type].label} - cost ${BUILDINGS[type].cost}.`);
    this.renderAll();
  }

  private toggleDemolish(): void {
    if (this.keysBlocked()) return;
    this.demolishMode = !this.demolishMode;
    this.toast(this.demolishMode ? "Demolish mode: tap a building (half refund)." : "Demolish mode off.");
    this.renderAll();
  }

  private togglePad(): void {
    if (this.keysBlocked()) return;
    this.padsVisible = !this.padsVisible;
    this.shell.setPadsVisible(this.padsVisible);
    this.toast(this.padsVisible ? "Touch pad on." : "Touch pad off.");
    this.renderAll();
  }

  private primaryAction(): void {
    if (this.keysBlocked()) return;
    const match = this.session.match;
    if (match.phase === "over") {
      if (match.result?.won) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.demolishMode) this.tryDemolish(this.cursor.x, this.cursor.y);
    else this.tryBuild(this.cursor.x, this.cursor.y);
  }

  private tryBuild(x: number, y: number): void {
    if (this.keysBlocked()) return;
    const result = this.session.apply({ type: "build", building: this.selected, x, y });
    if (!result.ok) {
      this.toast(result.msg);
      return;
    }
    this.cursor = { x, y };
    this.hintCell = null;
    this.renderAll();
  }

  private tryDemolish(x: number, y: number): void {
    if (this.keysBlocked()) return;
    const result = this.session.apply({ type: "demolish", x, y });
    if (!result.ok) {
      this.toast(result.msg);
      return;
    }
    this.cursor = { x, y };
    this.hintCell = null;
    this.renderAll();
  }

  private passTurn(): void {
    if (this.keysBlocked()) return;
    const result = this.session.apply({ type: "pass" });
    if (!result.ok) this.toast(result.msg);
    else this.renderAll();
  }

  private handleBoardPointer(pointer: Phaser.Input.Pointer): void {
    if (this.keysBlocked() || !this.boardBounds) return;
    const { left, top, cell } = this.boardBounds;
    const x = Math.floor((pointer.worldX - left) / cell);
    const y = Math.floor((pointer.worldY - top) / cell);
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
    if (pointer.rightButtonDown() || this.demolishMode) this.tryDemolish(x, y);
    else this.tryBuild(x, y);
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastMessage = "";
      this.renderAll();
    });
  }

  private onResize(): void {
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: CityResult): void {
    const title = result.won ? "Your city thrives!" : "City report";
    const why =
      result.reason === "target"
        ? `reached ${result.target} citizens`
        : result.reason === "bankrupt"
          ? `went bankrupt ${result.strikeLimit} time${result.strikeLimit === 1 ? "" : "s"}`
          : `finished at ${result.pop} citizens after round ${result.roundLimit}`;
    const suffix = result.cheated ? " (cheats were used)" : result.best ? " New best score!" : "";
    const body =
      `${result.won ? "You" : "Your city"} ${why}.${suffix}\n` +
      `${result.pop}/${result.target} citizens - ${result.money} cash - ${result.happy}% happy - ` +
      `${result.strikes}/${result.strikeLimit} strikes - score ${result.score}.`;
    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Retry", onClick: () => this.restartLevel() },
    ];
    if (result.won) {
      actions.push({
        label: result.endless ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const match = this.session.match;
    const e = economy(match.city);
    const net = e.income - e.upkeep;
    const roundLimit = match.level.rounds;
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : ""}`);
    this.shell.setChip("money", `${Math.floor(match.city.money)}`);
    this.shell.setChip("net", `${net >= 0 ? "+" : "-"}${Math.abs(net)}`);
    this.shell.setChip("pop", `${Math.round(match.city.pop)}/${match.level.targetPop}`);
    this.shell.setChip("happy", `${Math.round(match.city.happy)}%`);
    this.shell.setChip("round", `${Math.min(match.round + 1, roundLimit)}/${roundLimit}`);
    this.shell.setChip("strikes", `${match.city.strikes}/${match.level.strikes}`);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const metrics = this.computeMetrics();
    this.boardBounds = { left: metrics.left, top: metrics.top, size: metrics.size, cell: metrics.cell };
    this.drawBoard(metrics);
    this.drawPanel(metrics);
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const wide = width >= 720 && width / Math.max(1, height) >= 1.05;
    if (wide) {
      const panelWidth = clamp(width * 0.28, 250, 340);
      const boardMax = width - panelWidth - margin * 3;
      const cell = clamp(Math.min(boardMax / GRID, (height - margin * 2) / GRID), 12, 46);
      const size = cell * GRID;
      const left = margin;
      const top = Math.max(margin, (height - size) / 2);
      return {
        left,
        top,
        cell,
        size,
        compact: false,
        panelLeft: left + size + margin,
        panelTop: margin,
        panelWidth: width - (left + size + margin) - margin,
        panelHeight: height - margin * 2,
      };
    }
    const cell = clamp(Math.min((width - margin * 2) / GRID, (height * 0.48) / GRID), 10, 40);
    const size = cell * GRID;
    const left = (width - size) / 2;
    const top = margin;
    return {
      left,
      top,
      cell,
      size,
      compact: true,
      panelLeft: margin,
      panelTop: top + size + 8,
      panelWidth: width - margin * 2,
      panelHeight: Math.max(80, height - (top + size + 8) - margin),
    };
  }

  private drawBoard(metrics: BoardMetrics): void {
    const { left, top, cell, size } = metrics;
    const g = this.add.graphics();
    this.root?.add(g);
    const match = this.session.match;
    const city = match.city;
    const playing = match.phase === "playing";

    g.fillStyle(BOARD_BG, 1);
    g.fillRoundedRect(left - 4, top - 4, size + 8, size + 8, 12);

    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        const kind = cellAt(city.grid, x, y);
        if (kind === "road") {
          g.fillStyle(ROAD, 1);
          g.fillRect(px, py, cell, cell);
          this.drawRoadMarks(g, city.grid, x, y, px, py, cell);
        } else if (kind === "water") {
          g.fillStyle(WATER, 1);
          g.fillRect(px, py, cell, cell);
          g.lineStyle(Math.max(1, cell * 0.04), WATER_WAVE, 0.8);
          g.beginPath();
          g.moveTo(px + cell * 0.2, py + cell * 0.55);
          g.lineTo(px + cell * 0.38, py + cell * 0.45);
          g.lineTo(px + cell * 0.56, py + cell * 0.55);
          g.lineTo(px + cell * 0.74, py + cell * 0.45);
          g.strokePath();
        } else {
          g.fillStyle(GROUND, 1);
          g.fillRect(px, py, cell, cell);
          if (playing) {
            if (this.demolishMode && kind) {
              g.fillStyle(NO_TINT, 0.45);
              g.fillRect(px, py, cell, cell);
            } else if (!kind && canPlace(city, this.selected, x, y).ok) {
              g.fillStyle(OK_TINT, 0.5);
              g.fillRect(px, py, cell, cell);
            }
          }
          g.lineStyle(1, GROUND_LINE, 0.9);
          g.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        }
        if (kind && kind !== "road" && kind !== "water") {
          this.drawBuilding(g, kind, px + cell / 2, py + cell / 2, cell);
        }
      }
    }

    const cursorX = left + this.cursor.x * cell;
    const cursorY = top + this.cursor.y * cell;
    g.lineStyle(2, CURSOR, 0.95);
    g.strokeRect(cursorX + 1, cursorY + 1, cell - 2, cell - 2);

    if (this.hintCell) {
      g.lineStyle(2.5, HINT, 1);
      g.strokeRect(left + this.hintCell.x * cell + 2, top + this.hintCell.y * cell + 2, cell - 4, cell - 4);
    }

    const zone = this.add
      .zone(left, top, size, size)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleBoardPointer(pointer));
    this.root?.add(zone);

    const note = this.currentNote();
    if (note) {
      const sizeText = Math.max(7.5, Math.min(11, cell * 0.3));
      const maxChars = Math.max(16, Math.floor((size - 16) / (sizeText * 0.62)));
      const shown = note.length > maxChars ? `${note.slice(0, maxChars - 1)}…` : note;
      const noteHeight = sizeText + 8;
      const below = top + size + 6;
      const noteY = metrics.compact
        ? top + size - noteHeight - 4
        : below + noteHeight <= this.scale.height
          ? below
          : top + size - noteHeight - 4;
      g.fillStyle(0x0b1220, 0.9);
      g.fillRoundedRect(left, noteY, size, noteHeight, 5);
      this.label(left + 8, noteY + 3, shown, sizeText, TEXT);
    }
  }

  private drawRoadMarks(
    g: Phaser.GameObjects.Graphics,
    grid: Grid,
    x: number,
    y: number,
    px: number,
    py: number,
    cell: number,
  ): void {
    const cx = px + cell / 2;
    const cy = py + cell / 2;
    const horizontal =
      (x > 0 && cellAt(grid, x - 1, y) === "road") || (x < GRID - 1 && cellAt(grid, x + 1, y) === "road");
    const vertical =
      (y > 0 && cellAt(grid, x, y - 1) === "road") || (y < GRID - 1 && cellAt(grid, x, y + 1) === "road");
    g.lineStyle(Math.max(1, cell * 0.045), ROAD_MARK, 0.55);
    if (horizontal || !vertical) {
      g.beginPath();
      g.moveTo(px + cell * 0.18, cy);
      g.lineTo(px + cell * 0.82, cy);
      g.strokePath();
    }
    if (vertical) {
      g.beginPath();
      g.moveTo(cx, py + cell * 0.18);
      g.lineTo(cx, py + cell * 0.82);
      g.strokePath();
    }
  }

  private drawBuilding(
    g: Phaser.GameObjects.Graphics,
    type: BuildingType,
    cx: number,
    cy: number,
    cell: number,
  ): void {
    const s = cell / 32;
    if (type === "house") {
      g.fillStyle(0x93c5fd, 1);
      g.fillRect(cx - 9 * s, cy, 18 * s, 10 * s);
      g.fillStyle(0x2563eb, 1);
      g.fillTriangle(cx - 12 * s, cy + 1 * s, cx, cy - 11 * s, cx + 12 * s, cy + 1 * s);
      g.fillStyle(0x1e3a8a, 1);
      g.fillRect(cx - 2.5 * s, cy + 4 * s, 5 * s, 6 * s);
    } else if (type === "apartment") {
      g.fillStyle(0x6366f1, 1);
      g.fillRect(cx - 8 * s, cy - 13 * s, 16 * s, 24 * s);
      g.fillStyle(0xc7d2fe, 1);
      for (const [wx, wy] of [
        [-5, -10],
        [1, -10],
        [-5, -4],
        [1, -4],
        [-5, 2],
        [1, 2],
      ] as const) {
        g.fillRect(cx + wx * s, cy + wy * s, 4 * s, 3 * s);
      }
      g.fillStyle(0x312e81, 1);
      g.fillRect(cx - 2 * s, cy + 7 * s, 4 * s, 4 * s);
    } else if (type === "shop") {
      g.fillStyle(0x34d399, 1);
      g.fillRect(cx - 10 * s, cy - 2 * s, 20 * s, 12 * s);
      g.fillStyle(0xf59e0b, 1);
      g.fillRect(cx - 11 * s, cy - 8 * s, 22 * s, 6 * s);
      g.fillStyle(0x065f46, 1);
      g.fillRect(cx - 3 * s, cy + 2 * s, 6 * s, 8 * s);
    } else if (type === "office") {
      g.fillStyle(0x8b5cf6, 1);
      g.fillRect(cx - 7 * s, cy - 14 * s, 14 * s, 25 * s);
      g.lineStyle(Math.max(1, 1.5 * s), 0xddd6fe, 1);
      for (const wy of [-8, -2, 4]) g.lineBetween(cx - 7 * s, cy + wy * s, cx + 7 * s, cy + wy * s);
      g.fillStyle(0x4c1d95, 1);
      g.fillRect(cx - 2 * s, cy + 8 * s, 4 * s, 3 * s);
    } else if (type === "factory") {
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(cx - 11 * s, cy - 2 * s, 22 * s, 11 * s);
      g.fillStyle(0x64748b, 1);
      g.fillTriangle(cx - 11 * s, cy - 2 * s, cx - 4 * s, cy - 8 * s, cx - 4 * s, cy - 2 * s);
      g.fillTriangle(cx - 4 * s, cy - 2 * s, cx + 3 * s, cy - 8 * s, cx + 3 * s, cy - 2 * s);
      g.fillStyle(0x475569, 1);
      g.fillRect(cx + 6 * s, cy - 14 * s, 4 * s, 9 * s);
      g.fillStyle(0x334155, 1);
      g.fillRect(cx - 7 * s, cy + 2 * s, 5 * s, 5 * s);
    } else if (type === "park") {
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(cx, cy - 4 * s, 8 * s);
      g.fillStyle(0x4ade80, 1);
      g.fillCircle(cx + 7 * s, cy + 2 * s, 4 * s);
      g.fillStyle(0x92400e, 1);
      g.fillRect(cx - 1.5 * s, cy + 3 * s, 3 * s, 8 * s);
    } else if (type === "landmark") {
      g.fillStyle(0xf59e0b, 1);
      g.fillTriangle(cx, cy - 13 * s, cx + 4 * s, cy - 4 * s, cx - 4 * s, cy - 4 * s);
      g.fillRect(cx - 4 * s, cy - 4 * s, 8 * s, 14 * s);
      g.fillStyle(0xfbbf24, 1);
      g.fillCircle(cx, cy - 13 * s, 2.5 * s);
      g.fillStyle(0xd97706, 1);
      g.fillRect(cx - 8 * s, cy + 10 * s, 16 * s, 3 * s);
    }
  }

  private currentNote(): string {
    if (this.toastMessage) return this.toastMessage;
    const match = this.session.match;
    if (match.phase === "over") return "";
    if (match.eventNote) {
      const note = match.eventNote;
      match.eventNote = "";
      return note;
    }
    if (match.round === 0) {
      return `Level ${this.session.levelIndex}: reach ${match.level.targetPop} citizens in ${match.level.rounds} rounds. Build beside roads and follow demand.`;
    }
    if (match.city.money < BUILDINGS.park.cost) return "Low on cash - pass to collect taxes.";
    return "Pick a plot beside a road to build.";
  }

  private drawPanel(metrics: BoardMetrics): void {
    const panelWidth = metrics.panelWidth;
    const panelHeight = metrics.panelHeight;
    if (panelWidth < 40 || panelHeight < 40) return;
    const match = this.session.match;
    const e = economy(match.city);
    const g = this.add.graphics();
    this.root?.add(g);
    const pad = metrics.compact ? 6 : 8;
    const innerLeft = metrics.panelLeft + pad;
    const innerWidth = panelWidth - pad * 2;
    let y = metrics.panelTop + pad;

    g.fillStyle(PANEL, 0.96);
    g.fillRoundedRect(metrics.panelLeft, metrics.panelTop, panelWidth, panelHeight, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(metrics.panelLeft, metrics.panelTop, panelWidth, panelHeight, 10);

    const titleSize = metrics.compact ? 9 : 10;
    this.label(innerLeft, y, `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${match.level.name}`, titleSize, TEXT);
    y += titleSize + 4;
    this.label(
      innerLeft,
      y,
      `Target ${match.level.targetPop} · ${match.level.rounds} rounds · ${match.level.strikes} strikes · best ${this.session.bestScore ?? "—"}`,
      Math.max(7, titleSize - 2),
      MUTED,
    );
    y += titleSize + 6;

    this.label(innerLeft, y, "DEMAND", Math.max(7, titleSize - 2), MUTED);
    y += titleSize + 2;
    const demandRow = metrics.compact ? 14 : 17;
    for (const zone of ZONES) {
      const value = e.demand[zone.key];
      g.fillStyle(0x0b1220, 1);
      g.fillRoundedRect(innerLeft, y, innerWidth, demandRow - 3, 4);
      g.fillStyle(ZONE_COLORS[zone.key], 0.85);
      g.fillRoundedRect(innerLeft, y, Math.max(2, (innerWidth * value) / 100), demandRow - 3, 4);
      this.label(innerLeft + 4, y + 1, `${zone.key} ${zone.label}`, Math.max(6.5, demandRow - 7), TEXT);
      this.label(innerLeft + innerWidth - 4, y + 1, String(value), Math.max(6.5, demandRow - 7), TEXT, 1, 0);
      y += demandRow;
    }
    y += 2;

    const cols = metrics.compact && innerWidth < 300 ? 2 : 4;
    const buttonHeight = metrics.compact ? 22 : 26;
    const buttonGap = 4;
    const buttonWidth = (innerWidth - (cols - 1) * buttonGap) / cols;
    this.label(innerLeft, y, "BUILD", Math.max(7, titleSize - 2), MUTED);
    y += titleSize + 2;
    BUILDING_TYPES.forEach((type, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const spec = BUILDINGS[type];
      const enabled = match.phase === "playing" && (match.city.cheatFree || match.city.money >= spec.cost);
      this.drawButton(
        g,
        innerLeft + col * (buttonWidth + buttonGap),
        y + row * (buttonHeight + buttonGap),
        buttonWidth,
        buttonHeight,
        {
          label: `${spec.label} ${spec.cost}`,
          enabled,
          active: this.selected === type && !this.demolishMode,
          onClick: () => {
            this.selected = type;
            this.demolishMode = false;
            this.renderAll();
          },
        },
        metrics,
      );
    });
    y += Math.ceil(BUILDING_TYPES.length / cols) * (buttonHeight + buttonGap) + 2;

    const controlLabels: PanelButton[] = [
      {
        label: "Pass",
        enabled: match.phase === "playing",
        onClick: () => this.passTurn(),
      },
      {
        label: this.demolishMode ? "Demolish on" : "Demolish",
        enabled: match.phase === "playing",
        active: this.demolishMode,
        onClick: () => this.toggleDemolish(),
      },
      {
        label: "Hint",
        enabled: match.phase === "playing",
        onClick: () => this.showHint(),
      },
      {
        label: "Pad",
        enabled: true,
        active: this.padsVisible,
        onClick: () => this.togglePad(),
      },
    ];
    const controlGap = 4;
    const controlWidth = (innerWidth - controlGap * (controlLabels.length - 1)) / controlLabels.length;
    controlLabels.forEach((button, index) => {
      this.drawButton(
        g,
        innerLeft + index * (controlWidth + controlGap),
        y,
        controlWidth,
        buttonHeight,
        button,
        metrics,
      );
    });
    y += buttonHeight + 6;

    const remaining = metrics.panelTop + panelHeight - pad - y;
    if (remaining > 10) {
      const note = this.currentNote();
      if (note) {
        const text = this.add.text(innerLeft, y, note, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(7, Math.min(10, titleSize - 1))}px`,
          color: MUTED,
          wordWrap: { width: innerWidth },
        });
        this.root?.add(text);
      }
    }
  }

  private drawButton(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    button: PanelButton,
    metrics: BoardMetrics,
  ): void {
    g.fillStyle(button.active ? 0x1e3a5f : 0x16233c, button.enabled || button.active ? 1 : 0.45);
    g.fillRoundedRect(x, y, width, height, 5);
    g.lineStyle(1, button.active ? 0x38bdf8 : EDGE, button.enabled || button.active ? 1 : 0.35);
    g.strokeRoundedRect(x, y, width, height, 5);
    const label = this.add
      .text(x + width / 2, y + height / 2, button.label, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6.5, Math.min(metrics.compact ? 8 : 9.5, height * 0.38))}px`,
        color: button.enabled || button.active ? (button.active ? ACCENT : TEXT) : "#64748b",
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5);
    this.root?.add(label);
    if (button.enabled) {
      const zone = this.add
        .zone(x + width / 2, y + height / 2, width, height)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", button.onClick);
      this.root?.add(zone);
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
        fontSize: `${Math.max(6.5, size)}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }
}
