/*
 * Phaser view for Prison Empire. Rules live in logic.ts and the campaign state
 * in session.ts; this file draws the cell block, the guard detail, the daily
 * message and progress meters, and turns pointer, keyboard and touch-pad input
 * into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GRID_COLS,
  GRID_ROWS,
  MAX_CELLS,
  MAX_PREDEFINED,
  clamp,
  levelCosts,
  type PrisonAction,
  type PrisonState,
} from "./logic";
import { PrisonSession, type PrisonLevelResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f172a;
const PANEL = tokenColor("color-surface", "dark") ?? 0x1e293b;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const BLOCK_BG = 0x1e293b;
const GRID_LINE = 0x334155;
const SLOT_FILL = 0x334155;
const CELL_FILL = 0x3b82f6;
const CELL_BAR = 0x1e293b;
const GUARD = 0xf97316;
const OK = 0x22c55e;
const DANGER = 0xef4444;
const WARN = 0xf59e0b;
const BUTTON_ON = 0x16233c;
const BUTTON_OFF = 0x1a2233;

type PadControl = PrisonAction | "next-day";

const PAD_CONTROLS: readonly PadControl[] = ["build-cell", "hire-guard", "upgrade-food", "next-day"];

const CONTROL_SHORT: Record<PadControl, string> = {
  "build-cell": "Sel",
  "hire-guard": "Penjaga",
  "upgrade-food": "Makanan",
  "next-day": "Hari +",
};

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ControlSlot {
  control: PadControl;
  rect: Rect;
}

interface Layout {
  width: number;
  height: number;
  pad: number;
  controls: ControlSlot[];
  board: Rect;
  cell: number;
  bottom: Rect;
}

export interface PrisonSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PrisonEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PrisonSceneHooks;
  private readonly session: PrisonSession;
  private root: Phaser.GameObjects.Container | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: PrisonSceneHooks) {
    super("prison-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PrisonSession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.root = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(): void {
    for (const control of PAD_CONTROLS) {
      if (!this.shell.consumePress(0, control)) continue;
      this.runControl(control);
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  cheat(id: Parameters<PrisonSession["cheat"]>[0]): void {
    this.session.cheat(id);
    this.renderAll();
    this.updateHud();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-ONE", () => this.runControl("build-cell"));
    keyboard.on("keydown-TWO", () => this.runControl("hire-guard"));
    keyboard.on("keydown-THREE", () => this.runControl("upgrade-food"));
    keyboard.on("keydown-FOUR", () => this.runControl("next-day"));
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      if (this.keysBlocked()) return;
      if (this.session.state.result) this.primaryAction();
      else this.runControl("next-day");
    });
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    keyboard.addCapture("ONE,TWO,THREE,FOUR,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private primaryAction(): void {
    if (this.keysBlocked()) return;
    const state = this.session.state;
    if (state.result) {
      if (state.result.win && !state.cheated) this.nextLevel();
      else this.restartLevel();
    }
  }

  private runControl(control: PadControl): void {
    if (this.keysBlocked()) return;
    if (this.session.state.result) return;
    if (control === "next-day") this.session.nextDay();
    else this.session.act(control);
    this.renderAll();
  }

  private onResize(): void {
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: PrisonLevelResult): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    const title = result.won
      ? result.reason === "cheat"
        ? "Level selesai (cheat)"
        : result.endless
          ? `Endless ${result.level} selesai`
          : `Level ${result.level} selesai`
      : "Hari habis";

    const summary = result.won
      ? result.reason === "cheat"
        ? "Target tercapai lewat cheat."
        : `Target $${result.target} tercapai dengan $${result.money}.`
      : `Target $${result.target} belum tercapai. Uang akhir $${result.money}.`;
    const detail =
      `${result.levelName} · hari ${result.daysPlayed}/${result.dayLimit} · sel ${result.cells} · penjaga ${result.guards}` +
      (result.cheated ? " · cheat dipakai" : result.best ? " · rekor baru!" : "");

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.level >= MAX_PREDEFINED ? "Mulai endless 101" : "Level berikutnya",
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

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : `/${MAX_PREDEFINED}`}`);
    this.shell.setChip("day", `${Math.min(state.day, state.dayLimit)}/${state.dayLimit}`);
    this.shell.setChip("target", `$${state.targetMoney}`);
    this.shell.setChip("best", `$${this.session.best}`);
    this.shell.setChip("money", `$${state.money}`);
    this.shell.setChip("cells", String(state.cells));
    this.shell.setChip("guards", String(state.guards));
    this.shell.setChip("security", `${state.security}%`);
    this.shell.setChip("happiness", `${state.happiness}%`);
    this.shell.setChip(
      "ai",
      `S${Math.round(state.ai.skill * 100)} A${Math.round(state.ai.aggression * 100)}`,
    );
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const layout = this.computeLayout();
    this.drawBackground(layout);
    this.drawControls(layout);
    this.drawBoard(layout);
    this.drawBottom(layout);
  }

  private computeLayout(): Layout {
    const width = this.scale.width;
    const height = this.scale.height;
    const pad = clamp(Math.min(width, height) * 0.02, 6, 16);
    const gap = 6;
    const buttonH = clamp(height * 0.07, 26, 42);
    const cols = width >= 560 ? 4 : 2;
    const rows = Math.ceil(PAD_CONTROLS.length / cols);
    const buttonW = (width - pad * 2 - gap * (cols - 1)) / cols;
    const controls: ControlSlot[] = PAD_CONTROLS.map((control, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      return {
        control,
        rect: { x: pad + col * (buttonW + gap), y: pad + row * (buttonH + gap), w: buttonW, h: buttonH },
      };
    });

    const controlsBottom = pad + rows * buttonH + (rows - 1) * gap;
    const bottomH = clamp(height * 0.2, 86, 132);
    const bottomTop = height - bottomH - pad;
    const boardTop = controlsBottom + gap;
    const boardSpace = Math.max(60, bottomTop - gap - boardTop);
    const boardSpaceW = width - pad * 2;
    const cell = clamp(Math.min(boardSpaceW / GRID_COLS, boardSpace / GRID_ROWS), 8, 96);
    const board: Rect = {
      x: (width - cell * GRID_COLS) / 2,
      y: boardTop + Math.max(0, (boardSpace - cell * GRID_ROWS) / 2),
      w: cell * GRID_COLS,
      h: cell * GRID_ROWS,
    };
    return {
      width,
      height,
      pad,
      controls,
      board,
      cell,
      bottom: { x: pad, y: bottomTop, w: width - pad * 2, h: bottomH },
    };
  }

  private drawBackground(layout: Layout): void {
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(BLOCK_BG, 1);
    g.fillRect(0, 0, layout.width, layout.height);
    g.lineStyle(1, GRID_LINE, 0.5);
    for (let x = 0; x <= layout.width; x += 48) g.lineBetween(x, 0, x, layout.height);
    for (let y = 0; y <= layout.height; y += 48) g.lineBetween(0, y, layout.width, y);
  }

  private drawControls(layout: Layout): void {
    const state = this.session.state;
    const costs = levelCosts(state);
    const g = this.add.graphics();
    this.root?.add(g);
    for (const slot of layout.controls) {
      const { x, y, w, h } = slot.rect;
      const enabled = this.controlEnabled(slot.control, state, costs);
      g.fillStyle(enabled ? BUTTON_ON : BUTTON_OFF, 1);
      g.fillRoundedRect(x, y, w, h, 6);
      g.lineStyle(1, enabled ? EDGE : 0x2a3446, 1);
      g.strokeRoundedRect(x, y, w, h, 6);

      const label =
        slot.control === "build-cell"
          ? `${CONTROL_SHORT[slot.control]} ($${costs.cell})`
          : slot.control === "hire-guard"
            ? `${CONTROL_SHORT[slot.control]} ($${costs.guard})`
            : slot.control === "upgrade-food"
              ? `${CONTROL_SHORT[slot.control]} ($${costs.food})`
              : CONTROL_SHORT[slot.control];
      const fontSize = clamp(Math.min(h * 0.38, w * 0.1), 8, 13);
      this.label(x + w / 2, y + h / 2, label, fontSize, enabled ? TEXT : "#64748b", 0.5, 0.5);

      if (enabled) {
        const zone = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.runControl(slot.control));
        this.root?.add(zone);
      }
    }
  }

  private controlEnabled(control: PadControl, state: PrisonState, costs: ReturnType<typeof levelCosts>): boolean {
    if (state.result) return false;
    if (control === "build-cell") return state.cells < MAX_CELLS && state.money >= costs.cell;
    if (control === "hire-guard") return state.money >= costs.guard;
    if (control === "upgrade-food") return state.money >= costs.food;
    return true;
  }

  private drawBoard(layout: Layout): void {
    const state = this.session.state;
    const { board, cell } = layout;
    const g = this.add.graphics();
    this.root?.add(g);

    g.fillStyle(PANEL, 1);
    g.fillRoundedRect(board.x - 5, board.y - 5, board.w + 10, board.h + 10, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(board.x - 5, board.y - 5, board.w + 10, board.h + 10, 10);

    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLS; col += 1) {
        const index = row * GRID_COLS + col;
        const x = board.x + col * cell;
        const y = board.y + row * cell;
        if (index < state.cells) {
          g.fillStyle(CELL_FILL, 1);
          g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
          g.fillStyle(CELL_BAR, 1);
          g.fillRect(x + cell * 0.25, y + 2, Math.max(1, cell * 0.07), cell - 4);
          g.fillRect(x + cell * 0.5, y + 2, Math.max(1, cell * 0.07), cell - 4);
          g.fillRect(x + cell * 0.75, y + 2, Math.max(1, cell * 0.07), cell - 4);
        } else {
          g.fillStyle(SLOT_FILL, 1);
          g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        }
      }
    }

    const guardCount = Math.min(state.guards, MAX_CELLS);
    for (let index = 0; index < guardCount; index += 1) {
      const col = index % GRID_COLS;
      const row = Math.floor(index / GRID_COLS);
      const x = board.x + col * cell + cell / 2;
      const y = board.y + row * cell + cell / 2;
      g.fillStyle(GUARD, 1);
      g.fillCircle(x, y, Math.max(3, cell * 0.22));
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(x, y, Math.max(1.5, cell * 0.08));
    }
  }

  private drawBottom(layout: Layout): void {
    const { x, y, w, h } = layout.bottom;
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(PANEL, 0.94);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(x, y, w, h, 8);

    const pad = 8;
    const innerW = w - pad * 2;
    const titleSize = clamp(h * 0.1, 8, 11);
    const title =
      `HARI ${Math.min(state.day, state.dayLimit)}/${state.dayLimit}` +
      ` · SEL ${state.cells}` +
      ` · PENJAGA ${state.guards}` +
      ` · KEPUASAN ${state.happiness}%` +
      ` · KEAMANAN ${state.security}%`;
    this.label(x + pad, y + pad, title, titleSize, TEXT);

    const maxChars = Math.max(16, Math.floor(innerW / (titleSize * 0.62)));
    const message = state.message.length > maxChars ? `${state.message.slice(0, maxChars - 1)}…` : state.message;
    this.label(x + pad, y + pad + titleSize + 3, message, Math.max(7, titleSize - 0.5), MUTED);

    const barTop = y + pad + titleSize * 2 + 8;
    const barH = clamp(h * 0.13, 8, 14);
    const pct = clamp(state.money / Math.max(1, state.targetMoney), 0, 1);
    g.fillStyle(0x0b1220, 1);
    g.fillRoundedRect(x + pad, barTop, innerW, barH, 4);
    g.fillStyle(pct >= 1 ? OK : 0x3b82f6, 1);
    g.fillRoundedRect(x + pad, barTop, Math.max(2, innerW * pct), barH, 4);
    g.lineStyle(1, 0x64748b, 1);
    g.strokeRoundedRect(x + pad, barTop, innerW, barH, 4);
    this.label(
      x + pad + 5,
      barTop + barH / 2,
      `UANG $${state.money} / TARGET $${state.targetMoney}`,
      clamp(barH * 0.55, 6.5, 10),
      TEXT,
      0,
      0.5,
    );

    const rowY = barTop + barH + 6;
    const meterW = (innerW - 8) / 2;
    const meterH = clamp(h * 0.1, 5, 10);
    if (rowY + meterH <= y + h - 4) {
      this.drawMeter(g, x + pad, rowY, meterW, meterH, state.happiness / 100, OK, `KEPUASAN ${state.happiness}%`);
      this.drawMeter(
        g,
        x + pad + meterW + 8,
        rowY,
        meterW,
        meterH,
        state.security / 100,
        state.security < 35 ? DANGER : WARN,
        `KEAMANAN ${state.security}%`,
      );
    }
  }

  private drawMeter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: number,
    text: string,
  ): void {
    g.fillStyle(0x0b1220, 1);
    g.fillRoundedRect(x, y, w, h, 3);
    g.fillStyle(color, 0.9);
    g.fillRoundedRect(x, y, Math.max(1, w * clamp(ratio, 0, 1)), h, 3);
    this.label(x + 4, y + h / 2, text, clamp(h * 0.8, 6, 8.5), TEXT, 0, 0.5);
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
        fontSize: `${Math.max(6, size)}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }
}
