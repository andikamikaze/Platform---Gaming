/*
 * Phaser view for Airport Empire. Rules live in logic.ts and campaign state
 * in session.ts; this file draws the airport board, the economy panels and the
 * touch buttons, and turns pointer, keyboard and pad input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  ECON,
  buildCost,
  collectRevenue,
  formatMoney,
  formatTime,
  type BuildingKind,
  type EmpireState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { AirportEmpireSession, type AirportResult, type CheatKind } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/* Legacy board palette (Gaming/airport-empire.js drawBoard). */
const SKY = 0x87ceeb;
const GRASS = 0x90ee90;
const TARMAC = 0x8a9bb0;
const RUNWAY = 0x555555;
const TERMINAL = 0x4a90e2;
const SHOP = 0xf5a623;
const TOWER = 0xd0021b;
const INK = "#0f172a";
const WHITE = "#ffffff";

/* Shell theme tokens for the panels and buttons. */
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";
const DANGER = tokenValue("color-danger", "dark") || "#f87171";
const DANGER_HEX = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const WARN = tokenValue("color-warning", "dark") || "#fde047";

const BUILD_BUTTONS: ReadonlyArray<readonly [BuildingKind, string]> = [
  ["runway", "Runway"],
  ["terminal", "Terminal"],
  ["shop", "Shop"],
  ["tower", "Tower"],
];

interface ButtonSpec {
  id: string;
  title: string;
  detail: string;
  enabled: boolean;
  primary: boolean;
  onClick: () => void;
}

export interface AirportEmpireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export class AirportEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: AirportEmpireSceneHooks;
  private readonly session: AirportEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: AirportEmpireSceneHooks) {
    super("airport-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AirportEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1120);
    this.world = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.layout();
    this.updateHud(true);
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
    const state = this.session.state;
    const toggle = (on: boolean, text: string): string => `${on ? "✓ " : ""}${text}`;
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats mark this level: progress and best cash are not saved.",
      }),
      actions: [
        { label: toggle(state.freeze, "Freeze time"), close: false, onClick: () => this.runCheat("freeze") },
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
    keyboard.addCapture("ONE,TWO,THREE,FOUR,SPACE,ENTER");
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
        this.act("build_runway");
        break;
      case "Digit2":
        this.act("build_terminal");
        break;
      case "Digit3":
        this.act("build_shop");
        break;
      case "Digit4":
        this.act("build_tower");
        break;
      case "Space":
      case "Enter":
        this.act("collect_revenue");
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
    const controls: ReadonlyArray<readonly [string, string]> = [
      ["runway", "build_runway"],
      ["terminal", "build_terminal"],
      ["shop", "build_shop"],
      ["tower", "build_tower"],
      ["collect", "collect_revenue"],
    ];
    for (const [control, action] of controls) {
      if (this.shell.consumePress(0, control)) this.act(action);
    }
  }

  private act(action: string): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const ok = this.session.act({ type: action });
    if (!ok) {
      this.toast(
        action === "collect_revenue"
          ? "No passengers to cash in yet."
          : "Not enough money for that upgrade.",
      );
    }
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
    this.sync(true);
  }

  private stateSignature(): string {
    const state = this.session.state;
    return [
      this.session.levelIndex,
      state.money,
      Math.floor(state.passengers),
      state.reputation,
      state.buildings.runway,
      state.buildings.terminal,
      state.buildings.shop,
      state.buildings.tower,
      state.timeLeft,
      state.rivalMoney,
      state.activeEvent,
      state.freeze ? 1 : 0,
      state.over ? 1 : 0,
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
    const signature = [
      this.session.levelIndex,
      Math.floor(state.money),
      state.timeLeft,
      state.rivalMoney,
      state.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}` : String(this.session.levelIndex),
    );
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(state.def.targetMoney));
    this.shell.setChip("time", formatTime(state.timeLeft));
    this.shell.setChip("rival", formatMoney(state.rivalMoney));
  }

  private handleResult(result: AirportResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const won = result.won;
      const why = won
        ? `Level ${result.level} cleared with ${formatMoney(result.money)}.`
        : result.reason === "rival"
          ? "The rival airline reached the target first. Build more aggressively or collect revenue earlier."
          : result.reason === "time"
            ? "Time ran out before the target was reached."
            : "The level ended.";
      const stats =
        `Money ${formatMoney(result.money)} / target ${formatMoney(result.target)} · ` +
        `time left ${formatTime(result.timeLeft)} · rival ${formatMoney(result.rivalMoney)}.`;
      const note =
        won && !result.cheated
          ? result.bestNew
            ? "Progress saved - new best cash!"
            : "Progress saved."
          : "Retry the level to try again.";
      this.shell.showDialog("result", {
        title: won ? (result.cheated ? "Target reached (assisted)" : "Target reached!") : "Level failed",
        body: `${why}\n${stats}\n${note}`,
        actions: won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: result.endless ? "Next endless" : "Next level",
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
    const state = this.session.state;
    const g = this.add.graphics();
    this.world.add(g);
    this.drawBackground(g);
    this.drawBuildings(g, state);
    this.drawStats(g, state);
    this.drawCampaign(g, state);
    this.drawEvent(g, state);
    this.drawWinBanner(g, state);
    this.drawButtons(g, state);
  }

  private drawBackground(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(SKY, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle(GRASS, 1);
    g.fillRect(0, VIEW_H * 0.6, VIEW_W, VIEW_H * 0.4);

    // Clouds and sun.
    g.fillStyle(0xffffff, 0.75);
    g.fillEllipse(180, 90, 110, 28);
    g.fillEllipse(230, 82, 80, 24);
    g.fillEllipse(700, 60, 130, 30);
    g.fillEllipse(760, 52, 90, 24);
    g.fillStyle(0xfde68a, 0.9);
    g.fillCircle(900, 60, 24);

    // Apron / taxiway between the buildings and the control strip.
    g.fillStyle(TARMAC, 1);
    g.fillRect(60, 432, 820, 34);
    g.lineStyle(2, 0xf8fafc, 0.5);
    for (let x = 70; x < 870; x += 40) g.lineBetween(x, 449, x + 22, 449);
  }

  private drawBuildings(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const b = state.buildings;

    // Runway.
    g.fillStyle(0x0f172a, 0.25);
    g.fillRect(104, 356, 300, 60);
    g.fillStyle(RUNWAY, 1);
    g.fillRect(100, 350, 300, 60);
    g.lineStyle(3, 0xf8fafc, 0.9);
    for (let x = 118; x < 384; x += 40) g.lineBetween(x, 380, x + 22, 380);
    this.label(250, 365, "RUNWAY", 13, WHITE, 0.5, 0);
    this.label(250, 382, `Lv.${b.runway}`, 12, "#e2e8f0", 0.5, 0);

    // Terminal.
    g.fillStyle(0x0f172a, 0.25);
    g.fillRect(454, 306, 200, 120);
    g.fillStyle(TERMINAL, 1);
    g.fillRect(450, 300, 200, 120);
    g.fillStyle(0x1e3a8a, 1);
    g.fillRect(450, 300, 200, 10);
    g.fillStyle(0xbfdbfe, 0.9);
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 5; col += 1) g.fillRect(464 + col * 38, 322 + row * 24, 26, 12);
    }
    this.label(550, 398, "TERMINAL", 13, WHITE, 0.5, 0);
    this.label(550, 414, `Lv.${b.terminal}`, 12, "#dbeafe", 0.5, 0);

    // Shop.
    g.fillStyle(0x0f172a, 0.25);
    g.fillRect(704, 356, 100, 80);
    g.fillStyle(SHOP, 1);
    g.fillRect(700, 350, 100, 80);
    g.fillStyle(0xfde68a, 1);
    g.fillRect(700, 350, 100, 12);
    g.fillStyle(0x92400e, 1);
    g.fillRect(720, 392, 24, 38);
    g.fillRect(756, 392, 24, 38);
    this.label(750, 364, "SHOP", 13, "#451a03", 0.5, 0);
    this.label(750, 416, `Lv.${b.shop}`, 12, "#451a03", 0.5, 0);

    // Control tower.
    g.fillStyle(0x0f172a, 0.25);
    g.fillRect(854, 256, 60, 180);
    g.fillStyle(TOWER, 1);
    g.fillRect(850, 250, 60, 180);
    g.fillStyle(0xfca5a5, 1);
    g.fillRect(860, 258, 40, 24);
    g.fillStyle(0x7f1d1d, 1);
    g.fillRect(876, 286, 8, 144);
    g.lineStyle(3, 0xf8fafc, 1);
    g.lineBetween(880, 250, 880, 222);
    g.fillStyle(DANGER_HEX, 1);
    g.fillCircle(880, 222, 4);
    this.label(880, 380, "TOWER", 12, WHITE, 0.5, 0);
    this.label(880, 396, `Lv.${b.tower}`, 12, "#fecaca", 0.5, 0);
  }

  private drawStats(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    g.fillStyle(0x0f172a, 0.8);
    g.fillRoundedRect(10, 10, 300, 112, 8);
    g.lineStyle(1, 0xffffff, 0.12);
    g.strokeRoundedRect(10, 10, 300, 112, 8);
    this.label(22, 18, "AIRPORT", 10, MUTED);
    this.label(22, 34, `Money ${formatMoney(state.money)}`, 16, TEXT);
    this.label(22, 60, `Passengers ${Math.floor(state.passengers)}`, 14, TEXT);
    this.label(22, 82, `Reputation ${state.reputation}`, 14, TEXT);
    this.label(
      22,
      104,
      `Tower income ${formatMoney(state.buildings.tower * ECON.towerIncome * state.def.modifiers.incomeMul)}/s`,
      10,
      MUTED,
    );
  }

  private drawCampaign(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const def = state.def;
    g.fillStyle(0x0f172a, 0.8);
    g.fillRoundedRect(560, 10, 390, 120, 8);
    g.lineStyle(1, 0xffffff, 0.12);
    g.strokeRoundedRect(560, 10, 390, 120, 8);

    this.label(572, 17, `LEVEL ${def.id}${state.endless ? " · ENDLESS" : ""}`, 10, MUTED);
    this.label(572, 31, ellipsize(def.name, 42), 15, TEXT);
    this.label(572, 54, `Target ${formatMoney(def.targetMoney)}   Time ${formatTime(state.timeLeft)}`, 13, TEXT);
    this.label(572, 72, `Rival ${formatMoney(state.rivalMoney)}`, 13, DANGER);
    const best = this.session.best;
    this.label(572, 90, `Best ${best === null ? "-" : formatMoney(best)}`, 10, MUTED);

    const moneyPct = clamp(state.money / def.targetMoney, 0, 1);
    const rivalPct = clamp(state.rivalMoney / def.targetMoney, 0, 1);
    g.fillStyle(0xffffff, 0.18);
    g.fillRect(572, 106, 360, 9);
    g.fillStyle(0x4ade80, 1);
    g.fillRect(572, 106, 360 * moneyPct, 9);
    g.fillStyle(0xf87171, 0.85);
    g.fillRect(572, 118, 360 * rivalPct, 5);
  }

  private drawEvent(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    if (!state.activeEvent) return;
    const fee = state.activeEvent.startsWith("Maintenance");
    g.fillStyle(0x0f172a, 0.7);
    g.fillRoundedRect(14, 136, 260, 24, 6);
    this.label(22, 142, `EVENT: ${state.activeEvent}`, 12, fee ? DANGER : WARN);
  }

  private drawWinBanner(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    if (state.over) return;
    const revenue = collectRevenue(state.passengers, state.buildings, state.def);
    if (state.money + revenue < state.def.targetMoney) return;
    g.fillStyle(0xfacc15, 0.95);
    g.fillRoundedRect(280, 444, 400, 34, 8);
    this.label(480, 461, "COLLECT REVENUE TO WIN!", 15, INK, 0.5, 0.5);
  }

  private drawButtons(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const specs = this.buttonSpecs(state);
    const margin = 14;
    const gap = 8;
    const width = (VIEW_W - margin * 2 - gap * (specs.length - 1)) / specs.length;
    const top = 492;
    const height = 38;

    specs.forEach((spec, index) => {
      const x = margin + index * (width + gap);
      const fill = spec.primary ? 0xca8a04 : spec.enabled ? PANEL : 0x1f2937;
      g.fillStyle(fill, spec.enabled || spec.primary ? 1 : 0.6);
      g.fillRoundedRect(x, top, width, height, 6);
      g.lineStyle(1, spec.primary ? 0xfacc15 : spec.enabled ? EDGE : 0x374151, 1);
      g.strokeRoundedRect(x, top, width, height, 6);

      const titleColor = spec.primary ? INK : spec.enabled ? TEXT : MUTED;
      this.label(x + width / 2, top + 8, spec.title, 11, titleColor, 0.5, 0);
      this.label(x + width / 2, top + 22, spec.detail, 10, spec.primary ? INK : spec.enabled ? ACCENT : MUTED, 0.5, 0);

      const zone = this.add.zone(x + width / 2, top + height / 2, width, height).setInteractive({ useHandCursor: spec.enabled });
      if (spec.enabled) zone.on("pointerdown", spec.onClick);
      this.world?.add(zone);
    });
  }

  private buttonSpecs(state: EmpireState): ButtonSpec[] {
    const over = state.over;
    const specs: ButtonSpec[] = BUILD_BUTTONS.map(([kind, title]) => {
      const cost = buildCost(kind, state.buildings, state.def);
      return {
        id: kind,
        title: `BUILD ${title.toUpperCase()}`,
        detail: formatMoney(cost),
        enabled: !over && state.money >= cost,
        primary: false,
        onClick: () => this.act(`build_${kind}`),
      };
    });
    const revenue = collectRevenue(state.passengers, state.buildings, state.def);
    specs.push({
      id: "collect",
      title: "COLLECT",
      detail: `+${formatMoney(revenue)}`,
      enabled: !over && state.passengers > 0,
      primary: !over && state.money + revenue >= state.def.targetMoney,
      onClick: () => this.act("collect_revenue"),
    });
    return specs;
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

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          fontFamily: UI_FONT,
          fontSize: "12px",
          color: "#ffffff",
          backgroundColor: "#0f172a",
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.toastText.setPosition(this.scale.width / 2, this.scale.height - 18);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }
}
