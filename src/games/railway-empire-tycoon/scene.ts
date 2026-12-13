/*
 * Phaser view for Railway Empire Tycoon. All rules and economy live in
 * logic.ts/session.ts; this file draws the 12x12 rail board, the cities and
 * the cursor, and turns pointer, keyboard and touch-pad input into builds.
 * HUD, pause and dialogs come from the shared GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BLOCKED,
  EMPTY,
  GRID_SIZE,
  TRACK,
  adjacentToNetwork,
  buildCheck,
  buildReasonText,
  connectedCityMask,
  formatMoney,
  levelLabel,
  type GridPoint,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { RailwaySession, type RailwayResult } from "./session";

const FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const PAD_CONTROLS = ["up", "down", "left", "right", "build"] as const;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f172a;
const INK = tokenValue("color-text", "dark") || "#f8fafc";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const BOARD_BG = 0x0b1220;
const GRID_LINE = 0x1e293b;
const RAIL = 0x64748b;
const RAIL_MARK = 0xcbd5e1;
const SLEEPER = 0x475569;
const WATER = 0x16324a;
const WATER_LINE = 0x2563eb;
const CURSOR_OK = 0x38bdf8;
const CURSOR_BAD = 0xef4444;
const CURSOR_IDLE = 0x64748b;
const BUILDABLE = 0x22c55e;
const OK = 0x22c55e;

const CITY_COLORS = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xa855f7, 0xec4899];

interface BoardMetrics {
  left: number;
  top: number;
  size: number;
  cell: number;
}

export interface RailwaySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for railway-empire-tycoon; all rules live in logic.ts/session.ts. */
export class RailwayEmpireTycoonScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RailwaySceneHooks;
  private readonly session: RailwaySession;

  private boardG: Phaser.GameObjects.Graphics | null = null;
  private cityLabels: Phaser.GameObjects.Text[] = [];
  private headerText: Phaser.GameObjects.Text | null = null;
  private footerText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, size: 0, cell: 0 };
  private cursor: GridPoint = [5, 5];
  private padVisible = false;
  private ready = false;

  constructor(shell: GameShell, hooks: RailwaySceneHooks) {
    super("railway-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RailwaySession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardG = this.add.graphics();
    this.headerText = this.add
      .text(0, 0, "", { fontFamily: FONT, fontSize: "14px", fontStyle: "bold", color: INK })
      .setOrigin(0, 0);
    this.footerText = this.add
      .text(0, 0, "", { fontFamily: FONT, fontSize: "12px", color: MUTED })
      .setOrigin(0, 0);
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: FONT, fontSize: "13px", fontStyle: "bold", color: INK })
      .setOrigin(0.5, 1)
      .setAlpha(0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointer, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.toastTimer?.remove(false);
    });

    this.ready = true;
    this.rebuild();
  }

  update(): void {
    if (!this.canInteract()) {
      for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
      return;
    }
    if (this.shell.consumePress(0, "up")) this.moveCursor(0, -1);
    if (this.shell.consumePress(0, "down")) this.moveCursor(0, 1);
    if (this.shell.consumePress(0, "left")) this.moveCursor(-1, 0);
    if (this.shell.consumePress(0, "right")) this.moveCursor(1, 0);
    if (this.shell.consumePress(0, "build")) this.tryBuild(this.cursor[0], this.cursor[1]);
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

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

  cheatMoney(): void {
    this.session.cheatMoney();
    this.render();
    this.updateHud();
  }

  cheatWin(): void {
    this.session.cheatWin();
    this.render();
    this.updateHud();
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointer, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private canInteract(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    if (!this.canInteract()) return;
    const { left, top, cell } = this.metrics;
    if (cell <= 0) return;
    const c = Math.floor((pointer.x - left) / cell);
    const r = Math.floor((pointer.y - top) / cell);
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return;
    this.cursor = [r, c];
    this.tryBuild(r, c);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(0, -1);
        break;
      case "ArrowDown":
      case "KeyS":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(0, 1);
        break;
      case "ArrowLeft":
      case "KeyA":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(-1, 0);
        break;
      case "ArrowRight":
      case "KeyD":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(1, 0);
        break;
      case "Enter":
      case "NumpadEnter":
      case "Space":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.tryBuild(this.cursor[0], this.cursor[1]);
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onCheats();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private moveCursor(dr: number, dc: number): void {
    const [r, c] = this.cursor;
    this.cursor = [
      Math.max(0, Math.min(GRID_SIZE - 1, r + dr)),
      Math.max(0, Math.min(GRID_SIZE - 1, c + dc)),
    ];
    this.render();
  }

  private tryBuild(r: number, c: number): void {
    const reason = buildCheck(this.session.board, r, c);
    if (reason !== "ok") {
      this.toast(buildReasonText(reason));
      this.render();
      return;
    }
    const outcome = this.session.build(r, c);
    if (outcome === "invalid") {
      this.toast("Tidak bisa membangun di sana.");
      this.render();
      return;
    }
    this.render();
    this.updateHud();
    if (outcome === "built") this.toast("Rel dibangun.");
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const headerReserve = 32;
    const footerReserve = 28;
    const availableW = Math.max(120, width - 24);
    const availableH = Math.max(160, height - padReserve - headerReserve - footerReserve - 12);
    const size = Math.max(120, Math.min(availableW, availableH, 780));
    const cell = size / GRID_SIZE;
    const left = (width - size) / 2;
    const top = headerReserve + Math.max(0, (availableH - size) / 2);
    this.metrics = { left, top, size, cell };
    this.toastText?.setPosition(width / 2, top + size - 6);
    this.render();
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.drawBoard();
    this.drawCities();
    this.drawCursor();
    this.drawTexts();
  }

  private drawBoard(): void {
    const g = this.boardG;
    if (!g) return;
    const { left, top, size, cell } = this.metrics;
    const grid = this.session.board.grid;
    g.clear();
    g.fillStyle(BOARD_BG, 1);
    g.fillRect(left, top, size, size);

    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const x = left + c * cell;
        const y = top + r * cell;
        const value = grid[r]?.[c] ?? EMPTY;
        if (value === BLOCKED) {
          g.fillStyle(WATER, 1);
          g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
          g.lineStyle(1, WATER_LINE, 0.8);
          for (let i = 0; i < 3; i += 1) {
            const yy = y + cell * 0.28 + i * cell * 0.22;
            g.lineBetween(x + cell * 0.16, yy, x + cell * 0.84, yy);
          }
        } else if (value === TRACK) {
          g.fillStyle(RAIL, 1);
          g.fillRect(x + cell * 0.08, y + cell * 0.08, cell * 0.84, cell * 0.84);
          g.lineStyle(Math.max(2, cell * 0.06), RAIL_MARK, 1);
          g.lineBetween(x + cell * 0.36, y + cell * 0.1, x + cell * 0.36, y + cell * 0.9);
          g.lineBetween(x + cell * 0.64, y + cell * 0.1, x + cell * 0.64, y + cell * 0.9);
          g.lineStyle(Math.max(1, cell * 0.035), SLEEPER, 1);
          for (let i = 1; i <= 4; i += 1) {
            const yy = y + (cell * i) / 5;
            g.lineBetween(x + cell * 0.14, yy, x + cell * 0.86, yy);
          }
        } else if (value === EMPTY && adjacentToNetwork(grid, r, c)) {
          g.fillStyle(BUILDABLE, 0.08);
          g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        }
      }
    }

    g.lineStyle(1, GRID_LINE, 1);
    for (let i = 0; i <= GRID_SIZE; i += 1) {
      g.lineBetween(left + i * cell, top, left + i * cell, top + size);
      g.lineBetween(left, top + i * cell, left + size, top + i * cell);
    }
  }

  private drawCursor(): void {
    const g = this.boardG;
    if (!g) return;
    const { left, top, cell } = this.metrics;
    const [cr, cc] = this.cursor;
    const reason = buildCheck(this.session.board, cr, cc);
    const tint = reason === "ok" ? CURSOR_OK : reason === "over" ? CURSOR_IDLE : CURSOR_BAD;
    g.lineStyle(Math.max(2, cell * 0.06), tint, 1);
    g.strokeRect(left + cc * cell + 2, top + cr * cell + 2, cell - 4, cell - 4);
  }

  private drawCities(): void {
    const g = this.boardG;
    if (!g) return;
    const { left, top, cell } = this.metrics;
    const cities = this.session.level.cities;
    const mask = connectedCityMask(this.session.board.grid, cities);
    cities.forEach(([r, c], index) => {
      const cx = left + c * cell + cell / 2;
      const cy = top + r * cell + cell / 2;
      const radius = cell * 0.35;
      g.fillStyle(0x000000, 0.3);
      g.fillCircle(cx + 2, cy + 2, radius);
      g.fillStyle(CITY_COLORS[index % CITY_COLORS.length] ?? CURSOR_BAD, 1);
      g.fillCircle(cx, cy, radius);
      g.lineStyle(Math.max(2, cell * 0.05), mask[index] ? OK : 0xffffff, 1);
      g.strokeCircle(cx, cy, radius);
      const label = this.cityLabels[index];
      if (label) {
        label.setPosition(cx, cy + 1).setFontSize(Math.max(10, Math.floor(cell * 0.35)));
      }
    });
  }

  private drawTexts(): void {
    const { left, top, size } = this.metrics;
    const session = this.session;
    this.headerText
      ?.setPosition(left, Math.max(2, top - 24))
      .setText(`${levelLabel(session.levelIndex)} \u00b7 ${session.level.name}`);
    this.footerText
      ?.setPosition(left, top + size + 6)
      .setText(
        `Rel ${session.board.tracks} \u00b7 Par ${session.parTracks} \u00b7 ` +
          `Sisa ${formatMoney(session.remaining)} \u00b7 Kota ${session.connected}/${session.totalCities}`,
      );
  }

  private rebuild(): void {
    this.rebuildCities();
    this.cursor = [Math.floor(GRID_SIZE / 2), Math.floor(GRID_SIZE / 2)];
    this.layout();
    this.updateHud();
  }

  private rebuildCities(): void {
    for (const label of this.cityLabels) label.destroy();
    this.cityLabels = [];
    this.session.level.cities.forEach((_, index) => {
      const label = this.add
        .text(0, 0, String(index + 1), {
          fontFamily: FONT,
          fontSize: "14px",
          fontStyle: "bold",
          color: "#ffffff",
        })
        .setOrigin(0.5);
      this.cityLabels.push(label);
    });
  }

  private toast(message: string): void {
    if (!message || !this.toastText) return;
    this.toastText.setText(message).setAlpha(1);
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1400, () => this.toastText?.setAlpha(0));
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level <= CAMPAIGN_LEVELS ? `${level}/${CAMPAIGN_LEVELS}` : `${level}+`);
    this.shell.setChip("scenario", session.level.name);
    this.shell.setChip("budget", formatMoney(session.board.budget));
    this.shell.setChip("target", formatMoney(session.level.targetMoney));
    this.shell.setChip("cities", `${session.connected}/${session.totalCities}`);
    this.shell.setChip("tracks", String(session.board.tracks));
    this.shell.setChip("remaining", formatMoney(session.remaining));
    this.shell.setChip("best", `Lv ${session.unlocked}`);
  }

  /* --------------------------------- results --------------------------------- */

  private showResult(result: RailwayResult): void {
    this.updateHud();
    this.render();

    const tag = result.endless ? `Endless ${result.level - CAMPAIGN_LEVELS}` : `Level ${result.level}`;
    const title = result.won
      ? `${tag} selesai!`
      : result.reason === "budget"
        ? "Anggaran habis"
        : result.reason === "target-budget"
          ? "Target tidak mungkin tercapai"
          : "Target belum tercapai";

    const reasonLine =
      result.reason === "cheat"
        ? "Level diselesaikan dengan cheat."
        : result.won
          ? "Semua kota terhubung."
          : result.reason === "budget"
            ? "Anggaran habis sebelum semua kota terhubung."
            : result.reason === "target-budget"
              ? "Sisa anggaran sudah di bawah target level."
              : "Kota terhubung tetapi sisa anggaran belum mencapai target.";

    const note = result.cheated
      ? "Cheat dipakai: progres tidak disimpan."
      : result.won
        ? result.campaignComplete
          ? "Level 100 selesai! Endless 101+ terbuka."
          : result.endless
            ? "Endless selesai. Progres tersimpan."
            : "Progres tersimpan: level berikutnya terbuka."
        : "Ulangi level ini untuk membuka level berikutnya.";

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.endless
          ? "Endless berikutnya"
          : result.level >= CAMPAIGN_LEVELS
            ? "Mulai Endless 101"
            : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else if (!result.won) {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        h("p", { text: reasonLine }),
        h("p", {
          text:
            `${result.levelName} \u00b7 sisa ${formatMoney(result.budget)} ` +
            `(target ${formatMoney(result.targetMoney)}) dalam ${result.tracks} rel.`,
        }),
        h("p", { text: `Par rel optimal: ${result.parTracks}.` }),
        h("p", { text: note }),
      ),
      actions,
    });
  }
}
