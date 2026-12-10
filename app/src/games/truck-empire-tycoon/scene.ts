/*
 * Phaser view for Truck Empire Tycoon. Rules and economy live in logic.ts and
 * campaign state in session.ts; this file draws the route map, cities, fleet,
 * depot panel, progress bar and action buttons, and turns pointer, keyboard and
 * touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  CITIES,
  ROUTES,
  clamp,
  formatMoney,
  levelLabel,
  payoutOf,
  truckPrice,
  type TruckAction,
  type TruckEmpireState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TruckEmpireSession, type CheatKind, type TruckEmpireResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/* Shell theme tokens for the panels and buttons. */
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";

/* Legacy canvas palette (Gaming/truck-empire-tycoon.js render). */
const MAP_BG = 0x1e293b;
const ROUTE_IDLE = 0x475569;
const ROUTE_ACTIVE = 0x22c55e;
const ROUTE_LABEL = "#94a3b8";
const ROUTE_LABEL_ACTIVE = "#86efac";
const ROUTE_LOCK = "#fbbf24";
const CITY = 0x3b82f6;
const CITY_INK = "#ffffff";
const TRUCK = 0xf59e0b;
const DEPOT_SLOT = 0x64748b;
const DEPOT_EDGE = 0xfbbf24;
const INK = "#0f172a";
const WHITE = "#ffffff";

/* Panel depot di kanan atas: muat sampai 20 truk tanpa menutupi rute. */
const DEPOT = { x: 686, y: 104, cols: 5, dx: 50, dy: 44 };
const DEPOT_MAX_ROWS = 8;
const BUTTON_TOP = 494;
const BUTTON_HEIGHT = 38;

interface ButtonSpec {
  id: string;
  title: string;
  detail: string;
  enabled: boolean;
  primary: boolean;
  onClick: () => void;
}

interface LaidOutButton {
  spec: ButtonSpec;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TruckEmpireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}\u2026` : value;
}

/** Legacy pointToLineDistance used by the route hit test. */
function pointToLineDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const a = px - x1;
  const b = py - y1;
  const c = x2 - x1;
  const d = y2 - y1;
  const dot = a * c + b * d;
  const lenSq = c * c + d * d;
  let param = -1;
  if (lenSq !== 0) param = dot / lenSq;
  let xx: number;
  let yy: number;
  if (param < 0) {
    xx = x1;
    yy = y1;
  } else if (param > 1) {
    xx = x2;
    yy = y2;
  } else {
    xx = x1 + param * c;
    yy = y1 + param * d;
  }
  const dx = px - xx;
  const dy = py - yy;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Grid slot of a truck inside the depot panel (legacy truckSlot). */
function truckSlot(index: number): { x: number; y: number } {
  const col = index % DEPOT.cols;
  const row = Math.floor(index / DEPOT.cols);
  return { x: DEPOT.x + col * DEPOT.dx, y: DEPOT.y + row * DEPOT.dy };
}

export class TruckEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TruckEmpireSceneHooks;
  private readonly session: TruckEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";

  constructor(shell: GameShell, hooks: TruckEmpireSceneHooks) {
    super("truck-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TruckEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    });
    this.ready = true;
    this.layout();
    this.sync(true);
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.consumePad();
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
    this.sync(true);
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.sync(true);
  }

  cheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown", this.onKeyDown, this);
      keyboard.addCapture("SPACE,ENTER");
    }
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.code === "KeyH") {
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else if (!this.shell.isDialogOpen()) this.hooks.onHelp();
      return;
    }
    if (event.code === "KeyC") {
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else if (!this.shell.isDialogOpen()) this.hooks.onCheats();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    switch (event.code) {
      case "KeyB":
        this.act({ type: "buy-truck" });
        break;
      case "Space":
      case "Enter":
        if (this.session.over) this.nextLevel();
        else this.act({ type: "next-day" });
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4":
      case "Digit5": {
        const route = ROUTES[Number(event.code.slice(-1)) - 1];
        if (route) this.act({ type: "assign", routeId: route.id });
        break;
      }
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.over) this.nextLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const x = (pointer.x - this.offset.x) / this.fit;
    const y = (pointer.y - this.offset.y) / this.fit;
    if (x < 0 || y < 0 || x > VIEW_W || y > VIEW_H) return;

    for (const button of this.buttonLayout()) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        if (button.spec.enabled) button.spec.onClick();
        return;
      }
    }

    // Klik kotak truk idle di depot = upgrade.
    const trucks = this.session.state.trucks;
    const visibleSlots = Math.min(trucks.length, DEPOT_MAX_ROWS * DEPOT.cols);
    for (let index = 0; index < visibleSlots; index += 1) {
      const truck = trucks[index];
      if (!truck || truck.status !== "idle") continue;
      const slot = truckSlot(index);
      if (x >= slot.x && x <= slot.x + 30 && y >= slot.y && y <= slot.y + 26) {
        this.act({ type: "upgrade", truckId: truck.id });
        return;
      }
    }

    // Klik garis rute = penugasan truk idle.
    for (const route of ROUTES) {
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      if (pointToLineDistance(x, y, start.x, start.y, end.x, end.y) < 20) {
        this.act({ type: "assign", routeId: route.id });
        return;
      }
    }
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "buy_truck")) this.act({ type: "buy-truck" });
    if (this.shell.consumePress(0, "next_day")) this.act({ type: "next-day" });
  }

  private act(action: TruckAction): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.act(action);
    this.sync(true);
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private layout(): void {
    if (!this.world) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setScale(this.fit).setPosition(this.offset.x, this.offset.y);
    this.sync(true);
  }

  private stateSignature(): string {
    const state = this.session.state;
    const trucks = state.trucks
      .map((truck) => `${truck.id}:${truck.level}:${truck.status}:${truck.routeId}:${truck.progress}`)
      .join(",");
    return [
      this.session.levelIndex,
      state.money,
      state.day,
      state.message,
      this.session.over ? 1 : 0,
      trucks,
    ].join("|");
  }

  private sync(force = false): void {
    this.updateHud(force);
    const signature = this.stateSignature();
    if (!force && signature === this.renderSignature) return;
    this.renderSignature = signature;
    this.renderAll();
  }

  private updateHud(force = false): void {
    const state = this.session.state;
    const level = this.session.level;
    const signature = [
      this.session.levelIndex,
      state.money,
      state.day,
      state.trucks.length,
      this.session.bestMoney,
      this.session.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("day", `${state.day}/${level.dayLimit}`);
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(level.targetMoney));
    this.shell.setChip("fleet", String(state.trucks.length));
    this.shell.setChip("daysleft", String(Math.max(0, level.dayLimit - state.day)));
    this.shell.setChip("best", formatMoney(this.session.bestMoney));
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
  }

  private handleResult(result: TruckEmpireResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const title = result.won
        ? result.cheated
          ? "Target reached (assisted)"
          : result.endless
            ? `Endless ${result.level - CAMPAIGN_LEVELS} Clear!`
            : `Level ${result.level} Clear!`
        : "Target belum tercapai";
      const stats =
        `${result.levelName} - ${formatMoney(result.money)} dari target ${formatMoney(result.target)} ` +
        `(hari ${result.day}/${result.dayLimit}, armada ${result.fleet}).`;
      const note = result.cheated
        ? "Cheat dipakai: progres tidak disimpan."
        : result.won
          ? result.bestNew
            ? "Progres tersimpan - rekor uang baru!"
            : "Progres tersimpan."
          : "Ulangi level ini?";
      this.shell.showDialog("result", {
        title,
        body: `${stats}\n${note}`,
        actions:
          result.won && !result.cheated
            ? [
                { label: "Replay", onClick: () => this.restartLevel() },
                {
                  label:
                    !result.endless && result.level >= CAMPAIGN_LEVELS
                      ? "Next: endless 101+"
                      : "Next level",
                  variant: "primary",
                  onClick: () => this.nextLevel(),
                },
              ]
            : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.world) return;
    this.world.removeAll(true);
    const g = this.add.graphics();
    this.world.add(g);
    const state = this.session.state;
    this.drawMap(g);
    this.drawRoutes(g, state);
    this.drawCities(g);
    this.drawTrucks(g, state);
    this.drawDepot(g, state);
    this.drawMessage(g, state);
    this.drawProgress(g, state);
    this.drawButtons(g, state);
  }

  private drawMap(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(MAP_BG, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.lineStyle(1, 0x334155, 0.35);
    for (let x = 0; x <= VIEW_W; x += 80) g.lineBetween(x, 64, x, VIEW_H);
    for (let y = 64; y <= VIEW_H; y += 80) g.lineBetween(0, y, VIEW_W, y);
  }

  private drawRoutes(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    const level = this.session.level;
    ROUTES.forEach((route, index) => {
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      const active = state.trucks.some((truck) => truck.routeId === route.id);
      g.lineStyle(6, active ? ROUTE_ACTIVE : ROUTE_IDLE, active ? 1 : 0.9);
      g.lineBetween(start.x, start.y, end.x, end.y);

      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      this.label(
        midX,
        midY - 20,
        `${route.name} ${formatMoney(payoutOf(route, index, level))}`,
        11,
        active ? ROUTE_LABEL_ACTIVE : ROUTE_LABEL,
        0.5,
      );
      if (route.requiredLevel > 1) {
        this.label(midX, midY - 6, `min Lv${route.requiredLevel}`, 9, ROUTE_LOCK, 0.5);
      }
    });
  }

  private drawCities(g: Phaser.GameObjects.Graphics): void {
    for (const city of Object.values(CITIES)) {
      g.fillStyle(CITY, 1);
      g.fillCircle(city.x, city.y, 10);
      g.lineStyle(2, 0xbfdbfe, 0.7);
      g.strokeCircle(city.x, city.y, 10);
      this.label(city.x + 15, city.y - 8, city.name, 13, CITY_INK);
    }
  }

  private drawTrucks(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    for (const truck of state.trucks) {
      if (truck.status !== "delivering" || !truck.routeId) continue;
      const routeIndex = ROUTES.findIndex((route) => route.id === truck.routeId);
      const route = ROUTES[routeIndex];
      if (!route) continue;
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      const progress = Math.min(100, truck.progress) / 100;
      const x = start.x + (end.x - start.x) * progress;
      const y = start.y + (end.y - start.y) * progress;
      g.fillStyle(TRUCK, 1);
      g.fillRect(x - 12, y - 12, 24, 24);
      g.lineStyle(2, 0x92400e, 1);
      g.strokeRect(x - 12, y - 12, 24, 24);
      this.label(x, y - 6, `T${truck.id}`, 10, INK, 0.5);
    }
  }

  private drawDepot(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    const trucks = state.trucks;
    const rows = Math.min(
      DEPOT_MAX_ROWS,
      Math.max(1, Math.ceil(trucks.length / DEPOT.cols)),
    );
    g.fillStyle(0x0f172a, 0.55);
    g.fillRect(DEPOT.x - 12, DEPOT.y - 26, DEPOT.cols * DEPOT.dx + 16, rows * DEPOT.dy + 20);
    g.lineStyle(1, EDGE, 0.8);
    g.strokeRect(DEPOT.x - 12, DEPOT.y - 26, DEPOT.cols * DEPOT.dx + 16, rows * DEPOT.dy + 20);
    this.label(DEPOT.x - 8, DEPOT.y - 21, "DEPOT - klik truk untuk upgrade", 10, MUTED);

    const visibleSlots = Math.min(trucks.length, rows * DEPOT.cols);
    for (let index = 0; index < visibleSlots; index += 1) {
      const truck = trucks[index];
      if (!truck || truck.status !== "idle") continue;
      const slot = truckSlot(index);
      g.fillStyle(DEPOT_SLOT, 1);
      g.fillRect(slot.x, slot.y, 30, 26);
      g.lineStyle(2, DEPOT_EDGE, 1);
      g.strokeRect(slot.x, slot.y, 30, 26);
      this.label(slot.x + 15, slot.y + 1, `T${truck.id}`, 8, WHITE, 0.5);
      this.label(slot.x + 15, slot.y + 12, `Lv${truck.level}`, 8, "#fbbf24", 0.5);
    }
    if (trucks.length > visibleSlots) {
      this.label(
        DEPOT.x + 4,
        DEPOT.y + rows * DEPOT.dy + 2,
        `+${trucks.length - visibleSlots} truk lainnya`,
        9,
        MUTED,
      );
    }
  }

  private drawMessage(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    g.fillStyle(0x000000, 0.72);
    g.fillRect(0, 0, VIEW_W, 36);
    this.label(12, 9, ellipsize(state.message, 112), 13, WHITE);
  }

  private drawProgress(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    const level = this.session.level;
    const barX = 10;
    const barY = 44;
    const barW = VIEW_W - 20;
    const barH = 14;
    g.fillStyle(0x0f172a, 0.85);
    g.fillRect(barX, barY, barW, barH);
    const frac = clamp(state.money / Math.max(1, level.targetMoney), 0, 1);
    g.fillStyle(frac >= 1 ? ROUTE_ACTIVE : 0x38bdf8, 1);
    g.fillRect(barX, barY, barW * frac, barH);
    g.lineStyle(1, EDGE, 1);
    g.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);
    this.label(
      barX + 4,
      barY + 1,
      `TARGET ${formatMoney(level.targetMoney)} - ${Math.round(frac * 100)}%`,
      10,
      "#e2e8f0",
    );
  }

  private drawButtons(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    for (const button of this.buttonLayout()) {
      const { spec, x, y, w, h } = button;
      const fill = spec.primary ? 0xca8a04 : spec.enabled ? PANEL : 0x1f2937;
      g.fillStyle(fill, spec.enabled || spec.primary ? 1 : 0.6);
      g.fillRoundedRect(x, y, w, h, 6);
      g.lineStyle(1, spec.primary ? 0xfacc15 : spec.enabled ? EDGE : 0x374151, 1);
      g.strokeRoundedRect(x, y, w, h, 6);
      const titleColor = spec.primary ? INK : spec.enabled ? TEXT : MUTED;
      this.label(x + w / 2, y + 6, spec.title, 11, titleColor, 0.5);
      this.label(
        x + w / 2,
        y + 21,
        spec.detail,
        10,
        spec.primary ? INK : spec.enabled ? ACCENT : MUTED,
        0.5,
      );
    }
    this.label(
      14,
      BUTTON_TOP - 16,
      `Armada ${state.trucks.length} - klik rute untuk menugaskan, klik truk depot untuk upgrade`,
      9,
      MUTED,
    );
  }

  private buttonSpecs(state: TruckEmpireState): ButtonSpec[] {
    const over = this.session.over;
    const buy = truckPrice(this.session.level);
    return [
      {
        id: "buy",
        title: "BELI TRUK",
        detail: formatMoney(buy),
        enabled: !over && state.money >= buy,
        primary: false,
        onClick: () => this.act({ type: "buy-truck" }),
      },
      {
        id: "next",
        title: "HARI BERIKUTNYA",
        detail: over ? "Level over" : `Hari ${state.day + 1}`,
        enabled: !over,
        primary: true,
        onClick: () => this.act({ type: "next-day" }),
      },
    ];
  }

  private buttonLayout(): LaidOutButton[] {
    const specs = this.buttonSpecs(this.session.state);
    const margin = 14;
    const gap = 8;
    const width = (VIEW_W - margin * 2 - gap * (specs.length - 1)) / specs.length;
    return specs.map((spec, index) => ({
      spec,
      x: margin + index * (width + gap),
      y: BUTTON_TOP,
      w: width,
      h: BUTTON_HEIGHT,
    }));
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
    this.world?.add(node);
    return node;
  }
}
