/*
 * Phaser view for Courier Company Empire. Rules and economy live in
 * logic.ts, campaign state in session.ts; this file draws the five-city map,
 * the vehicles and package routes, the control panel and the HUD, and turns
 * pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CITIES,
  PACKAGE_TYPES,
  SIZE_COLORS,
  VEHICLE_TYPES,
  VEHICLE_TYPE_IDS,
  cityById,
  formatClock,
  formatRp,
  searchCost,
  vehicleCost,
  type VehicleType,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CourierSession, type CourierCheat, type CourierResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const MAP_WIDTH = 960;
const MAP_HEIGHT = 540;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f172a;
const PANEL = tokenColor("color-surface", "dark") ?? 0x1e293b;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const BOARD_BG = 0x0f172a;
const CITY_FILL = 0x334155;
const CITY_EDGE = 0x94a3b8;
const CITY_TEXT = "#f8fafc";
const ROUTE_LINK = 0x1e293b;
const ROUTE_LINE = 0x3b82f6;
const BUTTON_FILL = 0x16233c;
const BUTTON_ACTIVE = 0x1e3a5f;
const ACCENT_N = 0x38bdf8;
const TOAST_FILL = 0x0b1220;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

interface Metrics {
  mapLeft: number;
  mapTop: number;
  mapW: number;
  mapH: number;
  scale: number;
  panelLeft: number;
  panelTop: number;
  panelWidth: number;
  panelHeight: number;
  compact: boolean;
}

interface PanelButton {
  label: string;
  enabled: boolean;
  active?: boolean;
  onClick: () => void;
}

export interface CourierSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CourierCompanyScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CourierSceneHooks;
  private readonly session: CourierSession;
  private root: Phaser.GameObjects.Container | null = null;
  private mapLayer: Phaser.GameObjects.Container | null = null;
  private panelLayer: Phaser.GameObjects.Container | null = null;
  private labelLayer: Phaser.GameObjects.Container | null = null;
  private dynG: Phaser.GameObjects.Graphics | null = null;
  private vehicleLabels: Phaser.GameObjects.Text[] = [];
  private metricsCache: Metrics | null = null;
  private lastResult: CourierResult | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private lastPanelSignature = "";
  private acc = 0;
  private hudT = 0;
  private ready = false;

  constructor(shell: GameShell, hooks: CourierSceneHooks) {
    super("courier-company-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CourierSession({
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
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
    this.syncDialogs();
  }

  update(_time: number, delta: number): void {
    const blocked = this.keysBlocked();
    const state = this.session.state;
    if (!blocked && state.phase === "play") {
      this.acc += delta;
      let steps = 0;
      while (this.acc >= 100 && steps < 5 && this.session.state.phase === "play") {
        this.acc -= 100;
        this.session.tick();
        steps += 1;
      }
      if (this.acc > 1000) this.acc = 0;
    } else if (state.phase !== "play") {
      this.acc = 0;
    }
    if (!blocked) this.consumePad();
    this.drawDynamic();
    const signature = this.panelSignature();
    if (signature !== this.lastPanelSignature) {
      this.lastPanelSignature = signature;
      this.renderAll();
    }
    this.hudT += delta;
    if (this.hudT >= 250) {
      this.hudT = 0;
      this.updateHud();
    }
    this.syncDialogs();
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
    this.shell.hideDialog("ready");
    this.lastResult = null;
    this.session.restart();
    this.renderAll();
    this.updateHud();
    this.syncDialogs();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.shell.hideDialog("ready");
    this.lastResult = null;
    this.session.next();
    this.renderAll();
    this.updateHud();
    this.syncDialogs();
  }

  cheat(id: CourierCheat): void {
    this.session.cheat(id);
    this.renderAll();
    this.updateHud();
  }

  showHint(): void {
    if (this.keysBlocked()) return;
    this.toast(this.session.hint());
    this.renderAll();
  }

  /* ---------------------------------- input --------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const guard = (action: () => void) => (): void => {
      if (!this.keysBlocked()) action();
    };
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      if (!this.keysBlocked()) this.act({ type: "spawn" });
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      if (!this.keysBlocked()) this.act({ type: "dispatch" });
    });
    keyboard.on("keydown-ONE", guard(() => this.act({ type: "spawn" })));
    keyboard.on("keydown-TWO", guard(() => this.act({ type: "dispatch" })));
    keyboard.on("keydown-THREE", guard(() => this.act({ type: "buy", vehicle: "motor" })));
    keyboard.on("keydown-FOUR", guard(() => this.act({ type: "buy", vehicle: "mobil" })));
    keyboard.on("keydown-FIVE", guard(() => this.act({ type: "buy", vehicle: "truk" })));
    keyboard.on("keydown-I", guard(() => this.showHint()));
    keyboard.on("keydown-H", guard(() => this.hooks.onHelp()));
    keyboard.on("keydown-C", guard(() => this.hooks.onCheats()));
    keyboard.on("keydown-R", guard(() => this.restartLevel()));
    keyboard.addCapture("SPACE,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "spawn")) this.act({ type: "spawn" });
    if (this.shell.consumePress(0, "dispatch")) this.act({ type: "dispatch" });
    if (this.shell.consumePress(0, "motor")) this.act({ type: "buy", vehicle: "motor" });
    if (this.shell.consumePress(0, "mobil")) this.act({ type: "buy", vehicle: "mobil" });
    if (this.shell.consumePress(0, "truk")) this.act({ type: "buy", vehicle: "truk" });
  }

  private act(action: { type: "spawn" } | { type: "dispatch" } | { type: "buy"; vehicle: VehicleType }): void {
    const result = this.session.apply(action);
    if (!result.ok && result.msg) this.toast(result.msg);
    this.renderAll();
    this.updateHud();
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2600, () => {
      this.toastMessage = "";
      this.renderAll();
    });
  }

  private onResize(): void {
    this.renderAll();
  }

  /* ------------------------------- dialogs ---------------------------------- */

  private syncDialogs(): void {
    if (this.shell.isPaused()) return;
    const state = this.session.state;
    if (state.phase === "ready") {
      if (!this.shell.isDialogOpen()) this.showReady();
    } else if (state.phase === "over" && this.lastResult) {
      if (!this.shell.isDialogOpen()) this.showResult(this.lastResult);
    } else if (state.phase === "play" && this.shell.isDialogOpen("ready")) {
      this.shell.hideDialog("ready");
    }
  }

  private showReady(): void {
    const state = this.session.state;
    const tag = this.session.levelLabel;
    const best = this.session.bestSeconds;
    const progress = best ? `Rekor level ini: ${best} detik.` : `Level ${this.session.unlocked} terbuka.`;
    const body =
      `${tag}: ${state.levelName} - capai ${formatRp(state.target)} dalam ${formatClock(state.timeLimitMs)}. ` +
      `Modal awal ${formatRp(state.money)}. ${state.levelNote} ${progress}`;
    this.shell.showDialog("ready", {
      title: "Courier Company Empire",
      body,
      actions: [
        {
          label: "Mulai Level",
          variant: "primary",
          onClick: () => {
            this.session.begin();
            this.updateHud();
          },
        },
      ],
    });
  }

  private showResult(result: CourierResult): void {
    this.lastResult = result;
    const title = result.cheated ? "Level selesai (cheat)" : result.win ? "Level selesai!" : "Waktu habis";
    const tag = result.endless ? `Endless #${result.level}` : `Level ${result.level}/${CAMPAIGN_LEVELS}`;
    const bestLine = result.best ? " Rekor baru!" : result.bestSeconds ? ` Rekor: ${result.bestSeconds} detik.` : "";
    const body = result.win
      ? `${tag} - ${result.levelName}. Target ${formatRp(result.target)} tercapai dalam ${result.elapsedSec} detik. ` +
        `Armada ${result.fleet}, paket terkirim ${result.delivered}.${bestLine}`
      : `${tag} - ${result.levelName}. Kamu mengumpulkan ${formatRp(result.money)} dari target ${formatRp(result.target)}. ` +
        `Armada ${result.fleet}, paket terkirim ${result.delivered}. Coba strategi lain.`;
    const actions: DialogAction[] = [{ label: "Ulangi Level", onClick: () => this.restartLevel() }];
    if (result.win) {
      actions.push({
        label: result.endless ? "Endless Berikutnya" : "Level Berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    if (!this.ready) return;
    const state = this.session.state;
    this.shell.setChip("level", `${state.level}${state.endless ? "+" : ""}`);
    this.shell.setChip("money", formatRp(state.money));
    this.shell.setChip("goal", formatRp(state.target));
    this.shell.setChip("clock", formatClock(state.timeLeftMs));
    this.shell.setChip("fleet", String(state.vehicles.length));
    this.shell.setChip("cargo", `${state.packages.length} / ${state.availablePackages.length}`);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    this.vehicleLabels = [];
    this.dynG = null;
    this.labelLayer = null;
    this.mapLayer = this.add.container(0, 0);
    this.panelLayer = this.add.container(0, 0);
    this.root.add(this.mapLayer);
    this.root.add(this.panelLayer);
    const metrics = this.computeMetrics();
    this.metricsCache = metrics;
    this.drawMap(metrics);
    this.drawPanel(metrics);
    this.drawDynamic();
    this.lastPanelSignature = this.panelSignature();
  }

  /** Coarse view signature: re-render the panel only when something visible changed. */
  private panelSignature(): string {
    const state = this.session.state;
    return [
      state.phase,
      state.level,
      state.money,
      state.vehicles.length,
      state.packages.length,
      state.availablePackages.map((pkg) => pkg.id).join(","),
      this.session.bestSeconds ?? 0,
      this.toastMessage,
    ].join("|");
  }

  private computeMetrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const wide = width >= 720 && width / Math.max(1, height) >= 1.05;
    if (wide) {
      const panelWidth = clamp(width * 0.28, 250, 340);
      const mapAreaWidth = width - panelWidth - margin * 3;
      const mapAreaHeight = height - margin * 2;
      const scale = Math.max(0.05, Math.min(mapAreaWidth / MAP_WIDTH, mapAreaHeight / MAP_HEIGHT));
      const mapW = MAP_WIDTH * scale;
      const mapH = MAP_HEIGHT * scale;
      return {
        mapLeft: margin + (mapAreaWidth - mapW) / 2,
        mapTop: margin + (mapAreaHeight - mapH) / 2,
        mapW,
        mapH,
        scale,
        panelLeft: margin + mapAreaWidth + margin,
        panelTop: margin,
        panelWidth,
        panelHeight: height - margin * 2,
        compact: false,
      };
    }
    const mapAreaWidth = width - margin * 2;
    const mapAreaHeight = Math.max(80, height * 0.5);
    const scale = Math.max(0.05, Math.min(mapAreaWidth / MAP_WIDTH, mapAreaHeight / MAP_HEIGHT));
    const mapW = MAP_WIDTH * scale;
    const mapH = MAP_HEIGHT * scale;
    return {
      mapLeft: (width - mapW) / 2,
      mapTop: margin,
      mapW,
      mapH,
      scale,
      panelLeft: margin,
      panelTop: margin + mapH + 8,
      panelWidth: width - margin * 2,
      panelHeight: Math.max(60, height - (margin + mapH + 8) - margin),
      compact: true,
    };
  }

  private drawMap(m: Metrics): void {
    const layer = this.mapLayer;
    if (!layer) return;
    const g = this.add.graphics();
    layer.add(g);

    g.fillStyle(BOARD_BG, 1);
    g.fillRoundedRect(m.mapLeft - 4, m.mapTop - 4, m.mapW + 8, m.mapH + 8, 12);

    g.lineStyle(Math.max(1, 2 * m.scale), ROUTE_LINK, 0.9);
    for (let i = 0; i < CITIES.length; i += 1) {
      for (let j = i + 1; j < CITIES.length; j += 1) {
        const a = CITIES[i];
        const b = CITIES[j];
        if (!a || !b) continue;
        g.lineBetween(
          m.mapLeft + a.x * m.scale,
          m.mapTop + a.y * m.scale,
          m.mapLeft + b.x * m.scale,
          m.mapTop + b.y * m.scale,
        );
      }
    }

    const radius = Math.max(5, 18 * m.scale);
    const nameSize = Math.max(8, Math.min(16, 14 * m.scale));
    for (const city of CITIES) {
      const x = m.mapLeft + city.x * m.scale;
      const y = m.mapTop + city.y * m.scale;
      g.fillStyle(CITY_FILL, 1);
      g.fillCircle(x, y, radius);
      g.lineStyle(Math.max(1, 2 * m.scale), CITY_EDGE, 1);
      g.strokeCircle(x, y, radius);
      const label = this.add
        .text(x, y - radius - 4, city.name, {
          fontFamily: UI_FONT,
          fontSize: `${nameSize}px`,
          color: CITY_TEXT,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 1);
      layer.add(label);
    }

    const dyn = this.add.graphics();
    layer.add(dyn);
    this.dynG = dyn;

    const labels = this.add.container(0, 0);
    layer.add(labels);
    this.labelLayer = labels;

    if (this.toastMessage) {
      const node = this.add
        .text(m.mapLeft + 12, m.mapTop + m.mapH - 12, this.toastMessage, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(7, Math.min(11, 10 * m.scale + 3))}px`,
          color: TEXT,
          fontStyle: "bold",
          wordWrap: { width: Math.max(60, m.mapW - 24) },
        })
        .setOrigin(0, 1);
      layer.add(node);
      const bounds = node.getBounds();
      g.fillStyle(TOAST_FILL, 0.9);
      g.fillRoundedRect(bounds.x - 6, bounds.y - 4, bounds.width + 12, bounds.height + 8, 5);
    }
  }

  private drawDynamic(): void {
    const g = this.dynG;
    const m = this.metricsCache;
    if (!g || !m) return;
    const state = this.session.state;
    g.clear();

    const marker = Math.max(2, 4 * m.scale);
    state.availablePackages.forEach((pkg, index) => {
      const from = cityById(pkg.fromId);
      if (!from) return;
      const x = m.mapLeft + (from.x - 10 + (index % 5) * 5) * m.scale;
      const y = m.mapTop + (from.y + 22 + (Math.floor(index / 5) % 3) * 5) * m.scale;
      g.fillStyle(SIZE_COLORS[pkg.size], 1);
      g.fillRect(x, y, marker, marker);
    });

    for (const pkg of state.packages) {
      const vehicle = state.vehicles.find((candidate) => candidate.id === pkg.assignedVehicleId);
      if (!vehicle || !vehicle.targetCityId) continue;
      const target = cityById(vehicle.targetCityId);
      const from = cityById(pkg.fromId);
      if (!target || !from) continue;
      this.dashedLine(
        g,
        m.mapLeft + from.x * m.scale,
        m.mapTop + from.y * m.scale,
        m.mapLeft + target.x * m.scale,
        m.mapTop + target.y * m.scale,
      );
    }

    const radius = Math.max(5, 14 * m.scale);
    const fontSize = Math.max(6, Math.min(11, 11 * m.scale));
    state.vehicles.forEach((vehicle, index) => {
      const def = VEHICLE_TYPES[vehicle.type];
      const x = m.mapLeft + vehicle.x * m.scale;
      const y = m.mapTop + vehicle.y * m.scale;
      g.fillStyle(def.color, 1);
      g.fillCircle(x, y, radius);
      g.lineStyle(Math.max(1, 2 * m.scale), 0xffffff, 1);
      g.strokeCircle(x, y, radius);

      let label = this.vehicleLabels[index];
      if (!label) {
        label = this.add
          .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "10px", color: "#ffffff", fontStyle: "bold" })
          .setOrigin(0.5);
        this.labelLayer?.add(label);
        this.vehicleLabels[index] = label;
      }
      label
        .setText(`${vehicle.carrying}/${vehicle.maxCapacity}`)
        .setPosition(x, y)
        .setFontSize(fontSize)
        .setVisible(true);
    });
    for (let index = state.vehicles.length; index < this.vehicleLabels.length; index += 1) {
      this.vehicleLabels[index]?.setVisible(false);
    }
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 1) return;
    const dash = 7;
    const gap = 5;
    const dx = (x2 - x1) / length;
    const dy = (y2 - y1) / length;
    g.lineStyle(2, ROUTE_LINE, 0.35);
    for (let travelled = 0; travelled < length; travelled += dash + gap) {
      const end = Math.min(length, travelled + dash);
      g.lineBetween(x1 + dx * travelled, y1 + dy * travelled, x1 + dx * end, y1 + dy * end);
    }
  }

  private drawPanel(m: Metrics): void {
    const layer = this.panelLayer;
    if (!layer || m.panelWidth < 40 || m.panelHeight < 40) return;
    const state = this.session.state;
    const g = this.add.graphics();
    layer.add(g);

    g.fillStyle(PANEL, 0.96);
    g.fillRoundedRect(m.panelLeft, m.panelTop, m.panelWidth, m.panelHeight, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(m.panelLeft, m.panelTop, m.panelWidth, m.panelHeight, 10);

    const pad = m.compact ? 6 : 8;
    const left = m.panelLeft + pad;
    const width = m.panelWidth - pad * 2;
    const bottom = m.panelTop + m.panelHeight - pad;
    const titleSize = m.compact ? 9 : 10;
    const smallSize = Math.max(6.5, titleSize - 2);
    let y = m.panelTop + pad;

    const tag = state.endless ? `ENDLESS #${state.level}` : `LEVEL ${state.level}/${CAMPAIGN_LEVELS}`;
    this.label(layer, left, y, `${tag} · ${state.levelName}`, titleSize, TEXT);
    y += titleSize + 3;
    this.label(
      layer,
      left,
      y,
      `Target ${formatRp(state.target)} · ${formatClock(state.timeLimitMs)} · Hari ${state.day}`,
      smallSize,
      MUTED,
    );
    y += titleSize + 5;

    const buttonHeight = m.compact ? 20 : 24;
    const gap = 4;
    const canAct = state.phase === "play";
    const half = (width - gap) / 2;
    this.drawButton(layer, g, left, y, half, buttonHeight, {
      label: `Cari Paket · ${formatRp(searchCost(state))}`,
      enabled: canAct,
      onClick: () => this.act({ type: "spawn" }),
    }, m);
    this.drawButton(layer, g, left + half + gap, y, half, buttonHeight, {
      label: "Kirim Semua",
      enabled: canAct,
      onClick: () => this.act({ type: "dispatch" }),
    }, m);
    y += buttonHeight + gap;

    if (y + buttonHeight <= bottom) {
      const third = (width - gap * 2) / 3;
      VEHICLE_TYPE_IDS.forEach((type, index) => {
        this.drawButton(layer, g, left + index * (third + gap), y, third, buttonHeight, {
          label: `${VEHICLE_TYPES[type].name} · ${formatRp(vehicleCost(state, type))}`,
          enabled: canAct,
          onClick: () => this.act({ type: "buy", vehicle: type }),
        }, m);
      });
      y += buttonHeight + gap;
    }

    if (y + buttonHeight <= bottom) {
      this.drawButton(layer, g, left, y, width, buttonHeight, {
        label: "Hint",
        enabled: canAct,
        onClick: () => this.showHint(),
      }, m);
      y += buttonHeight + 5;
    }

    const line = Math.max(8, titleSize + 1);
    if (y + line <= bottom) {
      this.label(
        layer,
        left,
        y,
        `Terkirim ${state.stats.delivered} · Untung ${formatRp(state.stats.earned)} · Belanja ${formatRp(state.stats.spent)}`,
        smallSize,
        MUTED,
      );
      y += line;
    }
    const best = this.session.bestSeconds;
    if (best && y + line <= bottom) {
      this.label(layer, left, y, `Rekor level ini: ${best} detik`, smallSize, MUTED);
      y += line;
    }

    if (state.availablePackages.length > 0 && y + line * 2 <= bottom) {
      this.label(layer, left, y, "PAKET TERSEDIA", smallSize, MUTED);
      y += line;
      const rows = Math.min(state.availablePackages.length, Math.floor((bottom - y) / line));
      for (let index = 0; index < rows; index += 1) {
        const pkg = state.availablePackages[index];
        if (!pkg) continue;
        const from = cityById(pkg.fromId)?.name ?? pkg.fromId;
        const to = cityById(pkg.toId)?.name ?? pkg.toId;
        const color = `#${SIZE_COLORS[pkg.size].toString(16).padStart(6, "0")}`;
        this.label(
          layer,
          left,
          y,
          `${PACKAGE_TYPES[pkg.size].name} ${from}→${to} ${formatRp(pkg.reward)} · ${Math.ceil(pkg.timeLeft / 10)}s`,
          smallSize,
          color,
        );
        y += line;
      }
    }
  }

  private drawButton(
    layer: Phaser.GameObjects.Container,
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    button: PanelButton,
    m: Metrics,
  ): void {
    const active = Boolean(button.active);
    g.fillStyle(active ? BUTTON_ACTIVE : BUTTON_FILL, button.enabled || active ? 1 : 0.45);
    g.fillRoundedRect(x, y, width, height, 5);
    g.lineStyle(1, active ? ACCENT_N : EDGE, button.enabled || active ? 1 : 0.35);
    g.strokeRoundedRect(x, y, width, height, 5);
    const label = this.add
      .text(x + width / 2, y + height / 2, button.label, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6.5, Math.min(m.compact ? 8 : 9.5, height * 0.38))}px`,
        color: button.enabled || active ? TEXT : "#64748b",
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5);
    layer.add(label);
    if (button.enabled) {
      const zone = this.add
        .zone(x + width / 2, y + height / 2, Math.max(2, width), Math.max(2, height))
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", button.onClick);
      layer.add(zone);
    }
  }

  private label(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
    wrap?: number,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6.5, size)}px`,
        color,
        fontStyle: "bold",
        ...(wrap ? { wordWrap: { width: Math.max(20, wrap) } } : {}),
      })
      .setOrigin(originX, originY);
    layer.add(node);
    return node;
  }
}
