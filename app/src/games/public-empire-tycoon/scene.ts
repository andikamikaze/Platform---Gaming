/*
 * Phaser view for Public Empire Tycoon. Rules live in logic.ts and campaign
 * state in session.ts; this file draws the transit map, the economy panels and
 * the touch buttons, and turns pointer, keyboard and pad input into actions.
 * HUD, pause and dialogs come from the shared GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  dispatchCostOf,
  formatMoney,
  formatTime,
  routeDemand,
  upgradeCostOf,
  type SimBus,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PublicEmpireSession, type CheatKind, type PublicEmpireResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/* Shell theme tokens for panels, bars and labels. */
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x0f172a;
const EDGE = tokenColor("color-border", "dark") ?? 0x1e293b;
const TEXT = tokenValue("color-text", "dark") || "#e2e8f0";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";
const ACCENT_HEX = tokenColor("accent", "dark") ?? 0x38bdf8;
const SUCCESS = tokenValue("color-success", "dark") || "#4ade80";
const SUCCESS_HEX = tokenColor("color-success", "dark") ?? 0x4ade80;
const DANGER_HEX = tokenColor("color-danger", "dark") ?? 0xf87171;
const WARN = tokenValue("color-warning", "dark") || "#fbbf24";
const WARN_HEX = tokenColor("color-warning", "dark") ?? 0xfbbf24;

const BUTTON_TOP = 466;
const BUTTON_HEIGHT = 58;
const BUTTON_MARGIN = 12;
const BUTTON_GAP = 8;
const BUTTON_COUNT = 4;

const ROUTE_ACTIONS = [
  { control: "route1", routeId: 1, title: "RED ROUTE" },
  { control: "route2", routeId: 2, title: "BLUE ROUTE" },
  { control: "route3", routeId: 3, title: "GREEN ROUTE" },
] as const;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TextPair {
  title: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
}

export interface PublicEmpireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function hexColor(value: string): number {
  const parsed = Number.parseInt(value.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : 0x94a3b8;
}

function buttonRect(index: number): Rect {
  const w = (VIEW_W - BUTTON_MARGIN * 2 - BUTTON_GAP * (BUTTON_COUNT - 1)) / BUTTON_COUNT;
  return { x: BUTTON_MARGIN + index * (w + BUTTON_GAP), y: BUTTON_TOP, w, h: BUTTON_HEIGHT };
}

export class PublicEmpireTycoonScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PublicEmpireSceneHooks;
  private readonly session: PublicEmpireSession;

  private world: Phaser.GameObjects.Container | null = null;
  private mapG: Phaser.GameObjects.Graphics | null = null;
  private uiG: Phaser.GameObjects.Graphics | null = null;

  private readonly stopCounts = new Map<number, Phaser.GameObjects.Text>();
  private readonly busLabels: Phaser.GameObjects.Text[] = [];
  private readonly buttonTexts: TextPair[] = [];

  private eyebrowText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private noteText: Phaser.GameObjects.Text | null = null;
  private moneyText: Phaser.GameObjects.Text | null = null;
  private timeText: Phaser.GameObjects.Text | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private reputationText: Phaser.GameObjects.Text | null = null;
  private bestText: Phaser.GameObjects.Text | null = null;
  private fleetText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private statusTimer: Phaser.Time.TimerEvent | null = null;

  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";

  constructor(shell: GameShell, hooks: PublicEmpireSceneHooks) {
    super("public-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PublicEmpireSession({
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
    this.mapG = this.add.graphics();
    this.uiG = this.add.graphics();
    this.world.add([this.mapG, this.uiG]);
    this.createStopTexts();
    this.createHeaderTexts();
    this.createButtonTexts();
    this.createButtonZones();
    this.bindKeyboard();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.statusTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.layout();
    this.sync(true);
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.tick(delta);
    this.consumePad();
    this.sync();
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
    this.session.restart();
    this.sync(true);
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.next();
    this.sync(true);
  }

  openCheatDialog(): void {
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats mark this level: campaign progress and best money are not saved.",
      }),
      actions: [
        { label: "+$500", close: false, onClick: () => this.runCheat("money") },
        { label: "+30 seconds", close: false, onClick: () => this.runCheat("time") },
        { label: "Instant win", close: false, onClick: () => this.runCheat("win") },
      ],
    });
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.onKeyDown(event));
    keyboard.addCapture("ONE,TWO,THREE,U,R");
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
      case "Digit1":
        this.actDispatch(1);
        break;
      case "Digit2":
        this.actDispatch(2);
        break;
      case "Digit3":
        this.actDispatch(3);
        break;
      case "KeyU":
        this.actUpgrade();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private consumePad(): void {
    for (const action of ROUTE_ACTIONS) {
      if (this.shell.consumePress(0, action.control)) this.actDispatch(action.routeId);
    }
    if (this.shell.consumePress(0, "upgrade")) this.actUpgrade();
  }

  private actDispatch(routeId: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const state = this.session.state;
    const ok = this.session.dispatch(routeId);
    if (!ok) {
      this.toast(
        state.money < dispatchCostOf(state)
          ? "Not enough money to send a bus."
          : "A bus is already waiting at this route's first stop.",
      );
    }
    this.sync(true);
  }

  private actUpgrade(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const ok = this.session.upgrade();
    if (!ok) this.toast("Not enough money to upgrade stops.");
    this.sync(true);
  }

  private runCheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
    else this.openCheatDialog();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private layout(): void {
    if (!this.world) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setScale(this.fit).setPosition(this.offset.x, this.offset.y);
  }

  private stateSignature(): string {
    const state = this.session.state;
    const stops = state.stops.map((stop) => `${stop.passengers}:${stop.capacity}`).join(",");
    return [
      this.session.levelIndex,
      state.time,
      Math.floor(state.money),
      Math.round(state.reputation * 10),
      state.buses.length,
      state.upgrades,
      stops,
      this.session.over ? 1 : 0,
    ].join("|");
  }

  private sync(force = false): void {
    this.updateHud(force);
    const signature = this.stateSignature();
    if (!force && signature === this.renderSignature) return;
    this.renderSignature = signature;
    this.renderMap();
    this.renderPanels();
    this.syncTexts();
  }

  private updateHud(force = false): void {
    const session = this.session;
    const state = session.state;
    const signature = [
      session.levelIndex,
      Math.floor(state.money),
      Math.ceil(session.timeLeftSec),
      Math.round(state.reputation),
      state.buses.length,
      session.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(session.level.targetMoney));
    this.shell.setChip("time", formatTime(session.timeLeftSec));
    this.shell.setChip("reputation", `${clamp(Math.round(state.reputation), 0, 100)}%`);
    this.shell.setChip("buses", `${state.buses.length} Bus`);
    const best = session.best;
    this.shell.setChip("best", best === null ? "—" : formatMoney(best));
  }

  private handleResult(result: PublicEmpireResult): void {
    this.sync(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const won = result.won;
      const reason = won
        ? `Target ${formatMoney(result.target)} reached with ${formatMoney(result.money)}.`
        : result.reason === "reputation"
          ? "City reputation ran out: stops overflowed with passengers."
          : "Time ran out before the money target was reached.";
      const stats =
        `Money ${formatMoney(result.money)} / target ${formatMoney(result.target)} · ` +
        `time left ${formatTime(result.timeLeft)} · ${result.buses} buses · reputation ${result.reputation}%.`;
      const note =
        won && !result.cheated
          ? result.bestNew
            ? "Progress saved - new best money!"
            : "Progress saved."
          : "Retry the level to try again.";
      const actions: DialogAction[] = [];
      if (won && !result.cheated) {
        actions.push({
          label: result.endless ? "Next endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      }
      actions.push({
        label: won ? "Replay" : "Retry",
        variant: won ? undefined : "primary",
        onClick: () => this.restartLevel(),
      });
      this.shell.showDialog("result", {
        title: won ? (result.cheated ? "Target reached (assisted)" : "Level complete!") : "Level failed",
        body: `${reason}\n${stats}\n${note}`,
        actions,
      });
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderMap(): void {
    const g = this.mapG;
    if (!g) return;
    g.clear();
    const state = this.session.state;

    g.fillStyle(PANEL, 0.65);
    g.fillRoundedRect(24, 118, VIEW_W - 48, 330, 10);
    g.lineStyle(1, EDGE, 0.9);
    g.strokeRoundedRect(24, 118, VIEW_W - 48, 330, 10);

    /* Routes: dashed loop through their stops, like the legacy canvas. */
    for (const route of state.routes) {
      const color = hexColor(route.color);
      g.lineStyle(4, color, 0.95);
      const points = route.stopIds
        .map((id) => state.stops.find((stop) => stop.id === id))
        .filter((stop): stop is NonNullable<typeof stop> => Boolean(stop));
      for (let index = 0; index < points.length; index += 1) {
        const from = points[index];
        const to = points[(index + 1) % points.length];
        if (from && to) this.dashedLine(g, from.x, from.y, to.x, to.y, 10, 10);
      }
    }

    /* Stops and overflow rings. */
    for (const stop of state.stops) {
      g.fillStyle(0x334155, 1);
      g.fillCircle(stop.x, stop.y, 13);
      g.lineStyle(2, 0x94a3b8, 1);
      g.strokeCircle(stop.x, stop.y, 13);
      if (stop.passengers / stop.capacity >= 0.85) {
        g.lineStyle(2, DANGER_HEX, 1);
        g.strokeCircle(stop.x, stop.y, 18);
      }
      if (stop.passengers > 0) {
        g.fillStyle(WARN_HEX, 1);
        g.fillCircle(stop.x, stop.y - 26, 6 + Math.min(stop.passengers, 8));
      }
    }

    /* Buses on top of the routes. */
    for (const bus of state.buses) {
      const position = this.busPosition(bus);
      if (!position) continue;
      const route = state.routes.find((item) => item.id === bus.routeId);
      const color = route ? hexColor(route.color) : 0x94a3b8;
      g.fillStyle(color, 1);
      g.fillRoundedRect(position.x - 15, position.y - 11, 30, 22, 5);
      g.lineStyle(2, 0xffffff, 0.9);
      g.strokeRoundedRect(position.x - 15, position.y - 11, 30, 22, 5);
    }
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    dash: number,
    gap: number,
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (length <= 0) return;
    const ux = dx / length;
    const uy = dy / length;
    for (let distance = 0; distance < length; distance += dash + gap) {
      const end = Math.min(length, distance + dash);
      g.lineBetween(ax + ux * distance, ay + uy * distance, ax + ux * end, ay + uy * end);
    }
  }

  private busPosition(bus: SimBus): { x: number; y: number } | null {
    const state = this.session.state;
    const route = state.routes.find((item) => item.id === bus.routeId);
    if (!route) return null;
    const currentId = route.stopIds[bus.currentStopIndex];
    const nextId = route.stopIds[(bus.currentStopIndex + 1) % route.stopIds.length];
    const current = state.stops.find((stop) => stop.id === currentId);
    const next = state.stops.find((stop) => stop.id === nextId);
    if (!current || !next) return null;
    if (bus.state !== "moving") return { x: current.x, y: current.y };
    const t = bus.progress / 100;
    return { x: current.x + (next.x - current.x) * t, y: current.y + (next.y - current.y) * t };
  }

  private renderPanels(): void {
    const g = this.uiG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    const level = this.session.level;

    /* Header cards. */
    g.fillStyle(PANEL, 0.92);
    g.fillRoundedRect(12, 10, 440, 96, 8);
    g.fillRoundedRect(468, 10, 480, 96, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(12, 10, 440, 96, 8);
    g.strokeRoundedRect(468, 10, 480, 96, 8);

    /* Money progress and reputation bars. */
    const moneyPct = clamp(state.money / level.targetMoney, 0, 1);
    g.fillStyle(0xffffff, 0.12);
    g.fillRect(482, 46, 344, 8);
    g.fillStyle(SUCCESS_HEX, 1);
    g.fillRect(482, 46, 344 * moneyPct, 8);

    const repPct = clamp(state.reputation / 100, 0, 1);
    g.fillStyle(0xffffff, 0.12);
    g.fillRect(570, 60, 160, 8);
    g.fillStyle(repPct > 0.6 ? SUCCESS_HEX : repPct > 0.3 ? WARN_HEX : DANGER_HEX, 1);
    g.fillRect(570, 60, 160 * repPct, 8);

    /* Action buttons. */
    for (let index = 0; index < BUTTON_COUNT; index += 1) {
      const rect = buttonRect(index);
      const enabled = this.buttonEnabled(index);
      g.fillStyle(enabled ? PANEL : 0x111827, enabled ? 1 : 0.55);
      g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
      g.lineStyle(1, index === 3 ? ACCENT_HEX : EDGE, enabled ? 1 : 0.5);
      g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 8);
      if (index < 3) {
        const routeId = ROUTE_ACTIONS[index]?.routeId;
        const route = state.routes.find((item) => item.id === routeId);
        if (route) {
          g.fillStyle(hexColor(route.color), enabled ? 1 : 0.45);
          g.fillRoundedRect(rect.x + 10, rect.y + 12, 5, rect.h - 24, 2);
        }
      }
    }
  }

  private buttonEnabled(index: number): boolean {
    if (this.session.over || this.session.paused) return false;
    const state = this.session.state;
    if (index === 3) return state.money >= upgradeCostOf(state);
    const action = ROUTE_ACTIONS[index];
    if (!action) return false;
    const busy = state.buses.some(
      (bus) => bus.routeId === action.routeId && bus.currentStopIndex === 0 && bus.state === "waiting",
    );
    return state.money >= dispatchCostOf(state) && !busy;
  }

  private syncTexts(): void {
    const state = this.session.state;
    const level = this.session.level;
    const endless = this.session.endless;

    this.setText(this.eyebrowText, endless ? `LEVEL ${this.session.levelIndex} · ENDLESS` : `LEVEL ${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.setText(this.titleText, level.name);
    this.setText(this.noteText, level.note ?? "");
    this.setText(this.moneyText, formatMoney(state.money));
    this.setText(this.timeText, formatTime(this.session.timeLeftSec));
    this.setText(this.targetText, `TARGET ${formatMoney(level.targetMoney)}`);
    this.setText(this.reputationText, `${clamp(Math.round(state.reputation), 0, 100)}%`);
    const best = this.session.best;
    this.setText(this.bestText, `BEST ${best === null ? "—" : formatMoney(best)}`);
    this.setText(this.fleetText, `FLEET ${state.buses.length} · UPGRADES ${state.upgrades}`);

    for (const stop of state.stops) {
      this.setText(this.stopCounts.get(stop.id) ?? null, `${stop.passengers}/${stop.capacity}`);
    }

    ROUTE_ACTIONS.forEach((action, index) => {
      const pair = this.buttonTexts[index];
      if (!pair) return;
      const cost = dispatchCostOf(state);
      this.setText(pair.title, action.title);
      this.setText(pair.detail, `${formatMoney(cost)} · ${routeDemand(state, action.routeId)} waiting`);
    });
    const upgradePair = this.buttonTexts[3];
    if (upgradePair) {
      this.setText(upgradePair.title, "UPGRADE STOPS");
      this.setText(upgradePair.detail, `${formatMoney(upgradeCostOf(state))} · capacity +15`);
    }

    this.syncBusLabels();
  }

  private syncBusLabels(): void {
    const buses = this.session.state.buses;
    buses.forEach((bus, index) => {
      let label = this.busLabels[index];
      if (!label) {
        label = this.text(0, 0, "", 10, "#ffffff", 0.5, 0.5);
        this.busLabels[index] = label;
      }
      const position = this.busPosition(bus);
      if (!position) {
        label.setVisible(false);
        return;
      }
      this.setText(label, String(bus.passengers));
      label.setPosition(position.x, position.y).setVisible(true);
    });
    for (let index = buses.length; index < this.busLabels.length; index += 1) {
      this.busLabels[index]?.setVisible(false);
    }
  }

  private setText(node: Phaser.GameObjects.Text | null, value: string): void {
    if (node && node.text !== value) node.setText(value);
  }

  /* ------------------------------ text creation ----------------------------- */

  private text(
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

  private createStopTexts(): void {
    for (const stop of this.session.state.stops) {
      this.text(stop.x, stop.y + 20, stop.name, 12, TEXT, 0.5, 0);
      this.stopCounts.set(stop.id, this.text(stop.x, stop.y + 36, "0/0", 11, MUTED, 0.5, 0));
    }
  }

  private createHeaderTexts(): void {
    this.eyebrowText = this.text(26, 18, "", 10, MUTED);
    this.titleText = this.text(26, 32, "", 17, TEXT);
    this.noteText = this.text(26, 56, "", 11, MUTED);
    this.noteText.setWordWrapWidth(412);

    this.moneyText = this.text(482, 16, "", 20, SUCCESS);
    this.timeText = this.text(934, 16, "", 16, TEXT, 1, 0);
    this.targetText = this.text(700, 22, "", 10, MUTED);
    this.reputationText = this.text(790, 56, "", 10, TEXT);
    this.text(482, 58, "REPUTATION", 9, MUTED);
    this.bestText = this.text(482, 76, "", 10, MUTED);
    this.fleetText = this.text(640, 76, "", 10, ACCENT);
    this.statusText = this.text(934, 90, "", 10, WARN, 1, 0).setVisible(false);
  }

  private createButtonTexts(): void {
    for (let index = 0; index < BUTTON_COUNT; index += 1) {
      const rect = buttonRect(index);
      const title = this.text(rect.x + rect.w / 2, rect.y + 12, "", 12, TEXT, 0.5, 0);
      const detail = this.text(rect.x + rect.w / 2, rect.y + 32, "", 10, MUTED, 0.5, 0);
      this.buttonTexts.push({ title, detail });
    }
  }

  private createButtonZones(): void {
    for (let index = 0; index < BUTTON_COUNT; index += 1) {
      const rect = buttonRect(index);
      const zone = this.add
        .zone(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.pressButton(index));
      this.world?.add(zone);
    }
  }

  private pressButton(index: number): void {
    if (index === 3) {
      this.actUpgrade();
      return;
    }
    const action = ROUTE_ACTIONS[index];
    if (action) this.actDispatch(action.routeId);
  }

  private toast(message: string): void {
    this.statusTimer?.remove(false);
    this.statusTimer = null;
    if (!this.statusText) return;
    this.statusText.setText(message).setVisible(true);
    this.statusTimer = this.time.delayedCall(2200, () => {
      this.statusTimer = null;
      this.statusText?.setVisible(false);
    });
  }
}
