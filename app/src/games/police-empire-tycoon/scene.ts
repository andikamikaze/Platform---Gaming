/*
 * Phaser view for Police Empire. Rules live in logic.ts and campaign state
 * in session.ts; this file draws the station dashboard (cells, officers,
 * prisoners, messages, target progress) and turns pointer, keyboard and
 * touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  BASE_PROCESS_INCOME,
  MAX_PREDEFINED,
  actionCost,
  netWorth,
  type ActionType,
  type PoliceResult,
  type PoliceState,
} from "./logic";
import { PoliceSession } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const STATION_BG = 0x1e293b;
const GRID_LINE = 0x334155;
const CELL_FILL = 0x475569;
const CELL_EDGE = 0x94a3b8;
const DESK = 0x3b82f6;
const HEAD = 0xfbbf24;
const PRISONER = 0xf87171;
const OK = 0x22c55e;
const DANGER = 0xef4444;
const WARN = 0xf59e0b;
const BUTTON_ON = 0x16233c;
const BUTTON_OFF = 0x1a2233;

const ACTIONS: readonly ActionType[] = ["hire", "build", "patrol", "upgrade"];
const ACTION_LABELS: Record<ActionType, string> = {
  hire: "Rekrut Petugas",
  build: "Bangun Sel",
  patrol: "Patroli",
  upgrade: "Upgrade",
};
const ACTION_SHORT: Record<ActionType, string> = {
  hire: "Rekrut",
  build: "Sel",
  patrol: "Patroli",
  upgrade: "Upgrade",
};
const PAD_CONTROLS: readonly ActionType[] = ["hire", "build", "patrol", "upgrade"];

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ActionSlot {
  action: ActionType;
  rect: Rect;
}

interface Layout {
  width: number;
  height: number;
  pad: number;
  actions: ActionSlot[];
  station: Rect;
  cells: Rect;
  officers: Rect;
  prisoners: Rect;
  messages: Rect;
  progress: Rect;
}

export interface PoliceSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export class PoliceEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PoliceSceneHooks;
  private readonly session: PoliceSession;
  private root: Phaser.GameObjects.Container | null = null;
  private tickTimer: Phaser.Time.TimerEvent | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: PoliceSceneHooks) {
    super("police-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PoliceSession({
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
      this.tickTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.startClock();
    this.renderAll();
    this.updateHud();
  }

  update(): void {
    for (const action of PAD_CONTROLS) {
      if (this.shell.consumePress(0, action)) this.doAction(action);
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

  cheat(id: Parameters<PoliceSession["cheat"]>[0]): void {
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
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-ONE", () => this.doAction("hire"));
    keyboard.on("keydown-TWO", () => this.doAction("build"));
    keyboard.on("keydown-THREE", () => this.doAction("patrol"));
    keyboard.on("keydown-FOUR", () => this.doAction("upgrade"));
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.primaryAction();
    });
    keyboard.addCapture("ONE,TWO,THREE,FOUR,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private primaryAction(): void {
    if (this.keysBlocked()) return;
    const state = this.session.state;
    if (state.phase === "over") {
      if (state.result?.win && !state.cheated) this.nextLevel();
      else this.restartLevel();
    }
  }

  private doAction(action: ActionType): void {
    if (this.keysBlocked()) return;
    if (this.session.state.phase !== "play") return;
    const ok = this.session.action(action);
    if (!ok) {
      const cost = actionCost(this.session.state, action);
      this.toast(`Butuh $${cost} untuk ${ACTION_LABELS[action]}.`);
    }
    this.renderAll();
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

  private startClock(): void {
    this.tickTimer?.remove(false);
    this.tickTimer = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.keysBlocked()) return;
        this.session.tick();
        this.renderAll();
      },
    });
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: PoliceResult): void {
    const state = this.session.state;
    const cheatWin = result.reason === "cheat";
    const title = result.win
      ? cheatWin
        ? "Level selesai (cheat)"
        : "Level selesai!"
      : result.reason === "reputation"
        ? "Reputasi hancur"
        : "Waktu habis";
    const reason = result.win
      ? cheatWin
        ? "Target tercapai lewat cheat."
        : `Target $${state.def.targetMoney} tercapai dalam ${state.tick} detik.`
      : result.reason === "reputation"
        ? "Reputasi mencapai 0. Patroli lebih sering dan bangun kantor untuk menaikkan reputasi."
        : `Kamu mengumpulkan nilai $${result.value} dari target $${state.def.targetMoney}. Coba bangun kapasitas lebih awal.`;
    const body =
      `${reason}\n` +
      `${this.session.label} - ${state.levelName} - sisa ${Math.max(0, state.def.timeLimitSec - state.tick)}s - nilai $${result.value}`;

    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Ulangi Level", onClick: () => this.restartLevel() },
    ];
    if (result.win && !state.cheated) {
      actions.push({
        label: state.level >= MAX_PREDEFINED ? "Next endless" : "Level Berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const def = state.def;
    const days = Math.max(1, Math.ceil(def.timeLimitSec / 10));
    this.shell.setChip("level", `${state.level}${this.session.endless ? "+" : `/${MAX_PREDEFINED}`}`);
    this.shell.setChip("value", `$${netWorth(state)}`);
    this.shell.setChip("target", `$${def.targetMoney}`);
    this.shell.setChip("day", `Hari ${Math.min(state.day, days)}/${days}`);
    this.shell.setChip("best", `Lv ${this.session.unlocked}`);
    this.shell.setChip("money", `$${state.money}`);
    this.shell.setChip("officers", `${state.officers} Orang`);
    this.shell.setChip("cells", `${state.cells} Unit`);
    this.shell.setChip("prisoners", `${state.prisoners} / ${state.cells}`);
    this.shell.setChip("reputation", `${state.reputation}%`);
    this.shell.setChip("crime", `${state.crimeRate}%`);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const layout = this.computeLayout();
    this.drawBackground(layout);
    this.drawActions(layout);
    this.drawStation(layout);
    this.drawMessages(layout);
    this.drawProgress(layout);
    this.drawToast(layout);
  }

  private computeLayout(): Layout {
    const width = this.scale.width;
    const height = this.scale.height;
    const pad = clamp(Math.min(width, height) * 0.02, 6, 16);
    const gap = 6;
    const buttonH = clamp(height * 0.07, 26, 42);
    const cols = width >= 560 ? 4 : 2;
    const rows = Math.ceil(ACTIONS.length / cols);
    const actionW = (width - pad * 2 - gap * (cols - 1)) / cols;
    const actions: ActionSlot[] = ACTIONS.map((action, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      return {
        action,
        rect: { x: pad + col * (actionW + gap), y: pad + row * (buttonH + gap), w: actionW, h: buttonH },
      };
    });
    const actionsBottom = pad + rows * buttonH + (rows - 1) * gap;
    const bottomH = clamp(height * 0.18, 74, 118);
    const bottomTop = height - bottomH - pad;
    const stationTop = actionsBottom + gap;
    const stationH = Math.max(70, bottomTop - gap - stationTop);
    const station: Rect = { x: pad, y: stationTop, w: width - pad * 2, h: stationH };
    const cells: Rect = { x: station.x, y: station.y, w: station.w * 0.55, h: station.h * 0.72 };
    const officers: Rect = {
      x: station.x + station.w * 0.58,
      y: station.y,
      w: station.w * 0.42,
      h: station.h * 0.5,
    };
    const prisoners: Rect = {
      x: station.x + station.w * 0.06,
      y: station.y + station.h * 0.76,
      w: station.w * 0.88,
      h: station.h * 0.24,
    };
    const messageW = (width - pad * 3) * 0.55;
    const messages: Rect = { x: pad, y: bottomTop, w: messageW, h: bottomH };
    const progress: Rect = {
      x: pad * 2 + messageW,
      y: bottomTop,
      w: width - messageW - pad * 3,
      h: bottomH,
    };
    return { width, height, pad, actions, station, cells, officers, prisoners, messages, progress };
  }

  private drawBackground(layout: Layout): void {
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(STATION_BG, 1);
    g.fillRect(0, 0, layout.width, layout.height);
    g.lineStyle(1, GRID_LINE, 0.6);
    for (let x = 0; x <= layout.width; x += 48) g.lineBetween(x, 0, x, layout.height);
    for (let y = 0; y <= layout.height; y += 48) g.lineBetween(0, y, layout.width, y);
  }

  private drawActions(layout: Layout): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    for (const slot of layout.actions) {
      const cost = actionCost(state, slot.action);
      const enabled = state.phase === "play" && state.money >= cost;
      const { x, y, w, h } = slot.rect;
      g.fillStyle(enabled ? BUTTON_ON : BUTTON_OFF, 1);
      g.fillRoundedRect(x, y, w, h, 6);
      g.lineStyle(1, enabled ? EDGE : 0x2a3446, 1);
      g.strokeRoundedRect(x, y, w, h, 6);
      const fontSize = clamp(Math.min(h * 0.38, w * 0.075), 8, 13);
      this.label(
        x + w / 2,
        y + h / 2,
        `${ACTION_SHORT[slot.action]} ($${cost})`,
        fontSize,
        enabled ? TEXT : "#64748b",
        0.5,
        0.5,
      );
      if (enabled) {
        const zone = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.doAction(slot.action));
        this.root?.add(zone);
      }
    }
  }

  private drawStation(layout: Layout): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    this.drawCells(g, layout.cells, state);
    this.drawOfficers(g, layout.officers, state);
    this.drawPrisoners(g, layout.prisoners, state);
  }

  private drawCells(g: Phaser.GameObjects.Graphics, rect: Rect, state: PoliceState): void {
    const gap = 4;
    const labelH = clamp(rect.h * 0.1, 12, 20);
    this.label(rect.x, rect.y, `SEL TAHANAN (${state.cells})`, labelH * 0.7, MUTED);
    const areaY = rect.y + labelH;
    const areaH = rect.h - labelH;
    const cols = 6;
    const rows = Math.max(1, Math.ceil(state.cells / cols));
    const size = clamp(
      Math.min((rect.w - gap * (cols + 1)) / cols, (areaH - gap * (rows + 1)) / rows),
      6,
      70,
    );
    for (let index = 0; index < state.cells; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = rect.x + gap + col * (size + gap);
      const y = areaY + gap + row * (size + gap);
      g.fillStyle(CELL_FILL, 1);
      g.fillRect(x, y, size, size);
      g.lineStyle(Math.max(1, size * 0.03), CELL_EDGE, 1);
      g.strokeRect(x, y, size, size);
      g.lineBetween(x + size * 0.25, y, x + size * 0.25, y + size);
      g.lineBetween(x + size * 0.5, y, x + size * 0.5, y + size);
      g.lineBetween(x + size * 0.75, y, x + size * 0.75, y + size);
    }
  }

  private drawOfficers(g: Phaser.GameObjects.Graphics, rect: Rect, state: PoliceState): void {
    const gap = 6;
    const labelH = clamp(rect.h * 0.12, 12, 20);
    this.label(rect.x, rect.y, `PETUGAS (${state.officers})`, labelH * 0.7, MUTED);
    const areaY = rect.y + labelH;
    const areaH = rect.h - labelH;
    const cols = 4;
    const rows = Math.max(1, Math.ceil(state.officers / cols));
    const deskW = clamp(Math.min((rect.w - gap * (cols + 1)) / cols, 60), 8, 60);
    const deskH = deskW * 0.55;
    const stepY = Math.max(deskH + 14, (areaH - gap) / rows);
    for (let index = 0; index < state.officers; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = rect.x + gap + col * (deskW + gap);
      const y = areaY + gap + row * stepY;
      g.fillStyle(DESK, 1);
      g.fillRect(x, y, deskW, deskH);
      g.fillStyle(HEAD, 1);
      g.fillCircle(x + deskW / 2, y - deskH * 0.22, Math.max(2, deskW * 0.18));
    }
  }

  private drawPrisoners(g: Phaser.GameObjects.Graphics, rect: Rect, state: PoliceState): void {
    const labelH = clamp(rect.h * 0.25, 12, 20);
    this.label(
      rect.x,
      rect.y,
      `TAHANAN (${state.prisoners}/${state.cells}) - proses ${Math.max(1, Math.floor(state.officers / 2))}/hari`,
      labelH * 0.7,
      MUTED,
    );
    const areaY = rect.y + labelH;
    const areaH = Math.max(6, rect.h - labelH);
    const cols = 8;
    const rows = Math.max(1, Math.ceil(Math.max(1, state.prisoners) / cols));
    const radius = clamp(Math.min(rect.w / cols, areaH / rows) * 0.32, 2, 10);
    for (let index = 0; index < state.prisoners; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = rect.x + radius + col * radius * 2.4;
      const y = areaY + radius + row * radius * 2.4;
      g.fillStyle(PRISONER, 1);
      g.fillCircle(x, y, radius);
    }
  }

  private drawMessages(layout: Layout): void {
    const { x, y, w, h } = layout.messages;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(PANEL, 0.92);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(x, y, w, h, 8);

    const fontSize = clamp(Math.min(h * 0.14, w * 0.028), 8, 13);
    const lineH = fontSize + 4;
    const maxChars = Math.max(8, Math.floor((w - 16) / (fontSize * 0.62)));
    const messages = this.session.state.messages.slice(0, 4);
    messages.forEach((message, index) => {
      const line = message.length > maxChars ? `${message.slice(0, maxChars - 1)}\u2026` : message;
      this.label(x + 8, y + 6 + index * lineH, `> ${line}`, fontSize, index === 0 ? TEXT : MUTED);
    });
  }

  private drawProgress(layout: Layout): void {
    const { x, y, w, h } = layout.progress;
    const state = this.session.state;
    const def = state.def;
    const value = netWorth(state);
    const pct = clamp(value / Math.max(1, def.targetMoney), 0, 1);
    const remaining = Math.max(0, def.timeLimitSec - state.tick);
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(PANEL, 0.92);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(x, y, w, h, 8);

    const pad = 8;
    const innerW = w - pad * 2;
    const titleSize = clamp(h * 0.12, 7.5, 11);
    this.label(x + pad, y + pad, `LEVEL ${this.session.levelIndex} - ${state.levelName}`, titleSize, TEXT);
    this.label(x + w - pad, y + pad, `Sisa ${remaining}s`, titleSize, remaining <= 10 ? "#f87171" : MUTED, 1, 0);

    const barTop = y + pad + titleSize + 4;
    const barH = clamp(h * 0.16, 8, 16);
    g.fillStyle(0x0b1220, 1);
    g.fillRoundedRect(x + pad, barTop, innerW, barH, 4);
    g.fillStyle(pct >= 1 ? OK : 0x3b82f6, 1);
    g.fillRoundedRect(x + pad, barTop, Math.max(2, innerW * pct), barH, 4);
    g.lineStyle(1, 0x64748b, 1);
    g.strokeRoundedRect(x + pad, barTop, innerW, barH, 4);
    this.label(
      x + pad + 5,
      barTop + barH / 2,
      `NILAI $${value} / $${def.targetMoney}`,
      clamp(barH * 0.55, 6.5, 10),
      TEXT,
      0,
      0.5,
    );

    const rowY = barTop + barH + 6;
    const meterW = (innerW - 8) / 2;
    const meterH = clamp(h * 0.1, 5, 10);
    this.drawMeter(g, x + pad, rowY, meterW, meterH, state.crimeRate / 100, DANGER, `KEJAHATAN ${state.crimeRate}%`);
    this.drawMeter(g, x + pad + meterW + 8, rowY, meterW, meterH, state.reputation / 100, WARN, `REPUTASI ${state.reputation}%`);

    const footerY = rowY + meterH + 5;
    if (footerY < y + h - 4) {
      const process = Math.max(1, Math.floor(state.officers / 2));
      this.label(
        x + pad,
        footerY,
        `+$${Math.round(process * BASE_PROCESS_INCOME * def.modifiers.incomeMul)}/hari - biaya x${def.modifiers.costMul.toFixed(2)}`,
        clamp(titleSize * 0.85, 6.5, 9),
        MUTED,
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

  private drawToast(layout: Layout): void {
    if (!this.toastMessage) return;
    const g = this.add.graphics();
    this.root?.add(g);
    const width = Math.min(layout.station.w, 420);
    const height = 26;
    const x = layout.station.x + (layout.station.w - width) / 2;
    const y = layout.station.y + layout.station.h - height - 6;
    g.fillStyle(0x0b1220, 0.94);
    g.fillRoundedRect(x, y, width, height, 6);
    g.lineStyle(1, WARN, 0.9);
    g.strokeRoundedRect(x, y, width, height, 6);
    this.label(x + width / 2, y + height / 2, this.toastMessage, 10, "#fde68a", 0.5, 0.5);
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
