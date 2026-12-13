/*
 * Phaser view for Courthouse Empire. Rules live in logic.ts and the campaign
 * state in session.ts; this file draws the 12x6 courthouse board and the
 * footer, and turns pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BUILDING_LABELS,
  BUILDING_SHORT,
  GRID_COLS,
  GRID_ROWS,
  buildingCost,
  capacityNow,
  clamp,
  timeLimit,
  type BuildingType,
  type CheatId,
} from "./logic";
import { CourthouseSession, type CourthouseLevelResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD = tokenColor("color-surface", "dark") ?? 0x171b23;
const GRID_LINE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const SELECT = 0x38bdf8;

const BUILDING_COLORS: Record<BuildingType, number> = {
  courtroom: 0x3b82f6,
  cell: 0x6b7280,
  office: 0x10b981,
};

const PAD_CONTROLS = ["courtroom", "cell", "office", "speed"] as const;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  width: number;
  height: number;
}

export interface CourthouseSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CourthouseEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CourthouseSceneHooks;
  private readonly session: CourthouseSession;
  private root: Phaser.GameObjects.Container | null = null;
  private boardBounds: BoardMetrics | null = null;
  private accumulator = 0;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: CourthouseSceneHooks) {
    super("courthouse-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CourthouseSession({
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
    this.scale.on("resize", this.onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.renderAll();
    this.ready = true;
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.consumePad();
    if (this.keysBlocked()) {
      this.accumulator = 0;
      return;
    }
    if (this.session.state.phase !== "play") return;

    const interval = 1000 / Math.max(1, this.session.state.speed);
    this.accumulator += Math.min(delta, 250);
    let ticks = 0;
    while (this.accumulator >= interval && ticks < 4 && this.session.state.phase === "play") {
      this.accumulator -= interval;
      ticks += 1;
      this.session.tick();
    }
    if (ticks > 0) this.renderAll();
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.accumulator = 0;
    this.toastMessage = "";
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.accumulator = 0;
    this.toastMessage = "";
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  cheat(id: CheatId): void {
    this.session.cheat(id);
    this.renderAll();
    this.updateHud();
  }

  /* ----------------------------------- input --------------------------------- */

  private readonly onResize = (): void => {
    this.renderAll();
  };

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-ONE", () => this.toggleBuild("courtroom"));
    keyboard.on("keydown-TWO", () => this.toggleBuild("cell"));
    keyboard.on("keydown-THREE", () => this.toggleBuild("office"));
    keyboard.on("keydown-ZERO", () => this.cancelBuild());
    keyboard.on("keydown-S", () => this.cycleSpeed());
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
  }

  private consumePad(): void {
    for (const control of PAD_CONTROLS) {
      if (!this.shell.consumePress(0, control)) continue;
      if (this.keysBlocked()) continue;
      if (control === "speed") this.cycleSpeed();
      else this.toggleBuild(control);
    }
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private toggleBuild(type: BuildingType): void {
    if (this.keysBlocked()) return;
    this.session.toggleBuildMode(type);
    this.renderAll();
  }

  private cancelBuild(): void {
    if (this.keysBlocked()) return;
    const mode = this.session.state.buildMode;
    if (mode) this.session.toggleBuildMode(mode);
    this.renderAll();
  }

  private cycleSpeed(): void {
    if (this.keysBlocked()) return;
    const speed = this.session.toggleSpeed();
    this.toast(`Kecepatan ${speed}x`);
  }

  private handleBoardPointer(pointer: Phaser.Input.Pointer): void {
    const bounds = this.boardBounds;
    if (!bounds || this.keysBlocked()) return;
    const state = this.session.state;
    if (state.phase !== "play") return;
    const x = Math.floor((pointer.worldX - bounds.left) / bounds.cell);
    const y = Math.floor((pointer.worldY - bounds.top) / bounds.cell);
    if (x < 0 || y < 0 || x >= GRID_COLS || y >= GRID_ROWS) return;
    if (!state.buildMode) {
      this.toast("Pilih bangunan dulu: Sidang, Sel, atau Kantor.");
      return;
    }
    const outcome = this.session.build(state.buildMode, x, y);
    if (!outcome.ok) this.toast(outcome.msg);
    else this.renderAll();
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastMessage = "";
      this.renderAll();
    });
    this.renderAll();
  }

  /* ---------------------------------- result ---------------------------------- */

  private showResult(result: CourthouseLevelResult): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    const title = result.won
      ? result.reason === "cheat"
        ? "Level selesai (cheat)"
        : "Level selesai!"
      : "Waktu habis";
    const summary = result.won
      ? result.reason === "cheat"
        ? "Target tercapai lewat cheat."
        : `Target $${result.target} tercapai dalam ${result.day} hari.`
      : `Kamu mengumpulkan $${result.money} dari target $${result.target}. Coba bangun kapasitas lebih awal.`;
    const detail =
      `${result.levelName} · hari ${result.day}/${result.timeLimit} · reputasi ${result.reputation}` +
      (result.cheated ? " · cheat dipakai" : result.best ? " · rekor baru!" : "");
    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.endless ? "Next endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", {
      title,
      body: h("div", {}, h("p", { text: summary }), h("p", { text: detail })),
      actions,
    });
  }

  /* ------------------------------------ HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const limit = timeLimit(state);
    this.shell.setChip("level", this.session.endless ? `${this.session.levelIndex}+` : `${this.session.levelIndex}/100`);
    this.shell.setChip("money", `$${state.money}`);
    this.shell.setChip("target", `$${state.level.targetMoney}`);
    this.shell.setChip("day", `${Math.min(state.day, limit)}/${limit}`);
    this.shell.setChip("best", `Lv ${this.session.unlocked}`);
    this.shell.setChip("rep", String(state.reputation));
    this.shell.setChip("cases", String(state.casesPending));
    this.shell.setChip("cap", String(capacityNow(state)));
    this.shell.setChip("levelname", state.level.name);
  }

  /* --------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const metrics = this.computeMetrics();
    this.boardBounds = metrics;
    this.drawBoard(metrics);
    this.drawFooter(metrics);
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 10;
    const footer = 34;
    const padBand = 72;
    const availableW = Math.max(60, width - margin * 2);
    const availableH = Math.max(60, height - margin * 2 - footer - padBand);
    const cell = clamp(Math.min(availableW / GRID_COLS, availableH / GRID_ROWS), 8, 96);
    const boardW = cell * GRID_COLS;
    const boardH = cell * GRID_ROWS;
    return {
      left: (width - boardW) / 2,
      top: margin + Math.max(0, (availableH - boardH) / 2),
      cell,
      width: boardW,
      height: boardH,
    };
  }

  private drawBoard(metrics: BoardMetrics): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const { left, top, cell, width, height } = metrics;

    g.fillStyle(BOARD, 1);
    g.fillRoundedRect(left - 5, top - 5, width + 10, height + 10, 10);
    g.lineStyle(1, GRID_LINE, 1);
    g.strokeRoundedRect(left - 5, top - 5, width + 10, height + 10, 10);

    const occupied = new Set(state.buildings.map((building) => `${building.x},${building.y}`));
    const canPlace = state.phase === "play" && state.buildMode !== null;
    for (let y = 0; y < GRID_ROWS; y += 1) {
      for (let x = 0; x < GRID_COLS; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        if (canPlace && !occupied.has(`${x},${y}`)) {
          g.fillStyle(SELECT, 0.08);
          g.fillRect(px, py, cell, cell);
        }
        g.lineStyle(1, GRID_LINE, 0.8);
        g.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
      }
    }

    for (const building of state.buildings) {
      const px = left + building.x * cell;
      const py = top + building.y * cell;
      g.fillStyle(BUILDING_COLORS[building.type], 1);
      g.fillRoundedRect(px + 3, py + 3, cell - 6, cell - 6, Math.max(3, cell * 0.12));
    }

    for (const building of state.buildings) {
      if (cell < 18) break;
      this.label(
        left + (building.x + 0.5) * cell,
        top + (building.y + 0.5) * cell,
        BUILDING_SHORT[building.type],
        Math.max(6, Math.min(11, cell * 0.22)),
        "#ffffff",
        0.5,
        0.5,
      );
    }

    if (state.buildMode) {
      g.lineStyle(2, SELECT, 0.9);
      g.strokeRoundedRect(left - 2, top - 2, width + 4, height + 4, 8);
    }

    const zone = this.add
      .zone(left, top, width, height)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleBoardPointer(pointer));
    this.root?.add(zone);
  }

  private drawFooter(metrics: BoardMetrics): void {
    const width = this.scale.width - 24;
    const baseY = metrics.top + metrics.height + 10;
    const size = Math.max(8, Math.min(10.5, this.scale.width / 80));
    const note = this.toastMessage || this.session.state.level.note;
    this.label(12, baseY, this.truncate(note, width, size), size, TEXT);
    this.label(12, baseY + size + 5, this.truncate(this.footerText(), width, size - 1), Math.max(7.5, size - 1), MUTED);
  }

  private footerText(): string {
    const state = this.session.state;
    const speed = `Kecepatan ${state.speed}x (S)`;
    if (state.phase === "over") return `Level selesai · ${speed}`;
    const build = state.buildMode
      ? `Bangun: ${BUILDING_LABELS[state.buildMode]} ($${buildingCost(state, state.buildMode)})`
      : "Pilih bangunan di pad atau tekan 1-3";
    const last = state.lastTick;
    const report = last
      ? `Hari ${last.day}: +${last.arrivals} kasus, ${last.processed} diproses, +$${last.income}`
      : "Klik petak kosong untuk membangun.";
    return `${build} · ${report} · ${speed}`;
  }

  private truncate(value: string, width: number, size: number): string {
    const maxChars = Math.max(12, Math.floor(width / Math.max(4, size * 0.62)));
    return value.length > maxChars ? `${value.slice(0, maxChars - 1)}…` : value;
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
