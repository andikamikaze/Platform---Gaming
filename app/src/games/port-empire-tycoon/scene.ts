/*
 * Phaser view for Port Empire. Rules live in logic.ts and campaign state in
 * session.ts; this file draws the harbor, ships, queue and panels, and turns
 * pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  cargoCapacity,
  clamp,
  craneCost,
  dailyUpkeep,
  formatMoney,
  levelLabel,
  shipsByStatus,
  warehouseCost,
  type PortResult,
  type PortState,
  type Ship,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PortEmpireSession, type CheatKind, type PortSessionResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;
const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/* Legacy harbor palette (Gaming/port-empire-tycoon.js drawCanvas). */
const SEA_DEEP = 0x0d2c47;
const SEA = 0x1e3a8a;
const WAVE = 0x3b82f6;
const PIER = 0x78350f;
const PIER_TOP = 0xa16207;
const HULL = 0xe5e7eb;
const HULL_DARK = 0x9ca3af;
const CABIN = 0x60a5fa;
const QUEUE_BG = 0x1e40af;
const CARD_OK = 0xfbbf24;
const CARD_WARN = 0xf97316;
const CARD_BAD = 0xef4444;
const INK = "#0f172a";
const WHITE = "#ffffff";

/* Shell theme tokens for the panels and buttons. */
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";
const DANGER = tokenValue("color-danger", "dark") || "#f87171";
const WARN = tokenValue("color-warning", "dark") || "#fde047";

interface ButtonSpec {
  id: string;
  title: string;
  detail: string;
  enabled: boolean;
  primary: boolean;
  onClick: () => void;
}

export interface PortSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export class PortEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PortSceneHooks;
  private readonly session: PortEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: PortSceneHooks) {
    super("port-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PortEmpireSession({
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

  cheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.onKeyDown(event));
    keyboard.addCapture("ONE,TWO,SPACE,ENTER");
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
        this.act("build_crane");
        break;
      case "Digit2":
        this.act("build_warehouse");
        break;
      case "Space":
      case "Enter":
        if (this.session.over) this.nextLevel();
        else this.act("next_day");
        break;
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

  private consumePad(): void {
    const controls: ReadonlyArray<readonly [string, string]> = [
      ["crane", "build_crane"],
      ["warehouse", "build_warehouse"],
      ["next_day", "next_day"],
    ];
    for (const [control, action] of controls) {
      if (this.shell.consumePress(0, control)) this.act(action);
    }
  }

  private act(action: string): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const outcome = this.session.act(action);
    if (!outcome.ok) this.toast(outcome.message);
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
    const ships = state.ships
      .map(
        (ship) =>
          `${ship.id}:${ship.status}:${ship.cargoToUnload}:${ship.cargoToLoad}:${ship.daysWaiting}:${ship.daysInPort}:${ship.noDockDay}`,
      )
      .join(",");
    return [
      this.session.levelIndex,
      state.money,
      state.day,
      state.daysPlayed,
      state.reputation,
      state.portCargo,
      state.cranes,
      state.warehouses,
      state.docks,
      state.rivalMoney,
      state.gameOver ? 1 : 0,
      state.result ?? "",
      state.message,
      ships,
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
      state.money,
      state.day,
      state.daysPlayed,
      state.reputation,
      state.portCargo,
      state.rivalMoney,
      state.gameOver ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip(
      "day",
      state.dayLimit > 0 ? `${state.daysPlayed}/${state.dayLimit}` : String(state.day),
    );
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(state.targetMoney));
    this.shell.setChip("rep", String(state.reputation));
    this.shell.setChip("cargo", `${state.portCargo}/${cargoCapacity(state)}`);
    this.shell.setChip("rival", state.rivalEnabled ? formatMoney(state.rivalMoney) : "—");
  }

  private handleResult(result: PortSessionResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const won = result.won;
      const titles: Record<PortResult, string> = {
        won: result.cheated ? "Target reached (assisted)" : "Level cleared!",
        bankrupt: "Port bankrupt",
        rival: "Rival port won the race",
        timeout: "Time is up",
      };
      const why = won
        ? `Level ${result.level} cleared with ${formatMoney(result.money)}.`
        : result.result === "rival"
          ? "The rival port reached the target first. Invest earlier or clear the queue faster."
          : result.result === "bankrupt"
            ? "Reputation hit zero or the port went too deep into debt."
            : "The day limit ended before the target was reached.";
      const stats =
        `${formatMoney(result.money)} / target ${formatMoney(result.target)} · ` +
        `day ${result.daysPlayed}/${result.dayLimit} · rival ${formatMoney(result.rivalMoney)}.`;
      const note =
        won && !result.cheated
          ? result.bestNew
            ? "Progress saved - new best money!"
            : "Progress saved."
          : "Retry the level to try again.";
      this.shell.showDialog("result", {
        title: titles[result.result] ?? "Level over",
        body: `${why}\n${stats}\n${note}`,
        actions: won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label:
                  result.level >= CAMPAIGN_LEVELS ? "Next: endless 101+" : "Next level",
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
    this.drawHarbor(g);
    this.drawShips(g, state);
    this.drawQueue(g, state);
    this.drawMessage(g, state);
    this.drawProgress(g, state);
    this.drawStats(g, state);
    this.drawCampaign(g, state);
    this.drawButtons(g, state);
  }

  private drawHarbor(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(SEA_DEEP, 1);
    g.fillRect(0, 210, VIEW_W, 190);
    g.fillStyle(SEA, 0.55);
    g.fillRect(0, 210, VIEW_W, 120);

    g.lineStyle(2, WAVE, 0.32);
    for (let y = 240; y < 395; y += 28) {
      const shift = (y / 28) % 2 === 0 ? 0 : 30;
      for (let x = shift; x < VIEW_W; x += 120) g.lineBetween(x, y, x + 60, y);
    }

    // Pier.
    g.fillStyle(PIER, 1);
    g.fillRect(0, 400, VIEW_W, 22);
    g.fillStyle(PIER_TOP, 1);
    g.fillRect(0, 400, VIEW_W, 6);
    g.fillStyle(0x000000, 0.25);
    for (let x = 10; x < VIEW_W; x += 40) g.fillRect(x, 406, 6, 16);

    // Waiting queue backdrop.
    g.fillStyle(QUEUE_BG, 0.8);
    g.fillRect(0, 426, VIEW_W, 62);
  }

  private drawShips(g: Phaser.GameObjects.Graphics, state: PortState): void {
    const docked = shipsByStatus(state, "docked");
    const bay = VIEW_W / Math.max(1, state.docks);
    docked.forEach((ship, index) => {
      this.drawShip(g, bay * (index + 0.5), 330, ship);
    });
    if (docked.length === 0) {
      this.label(VIEW_W / 2, 300, "No ships docked - press NEXT DAY", 14, MUTED, 0.5);
    }
  }

  private drawShip(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    ship: Ship,
  ): void {
    const width = 110;
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(cx, cy + 34, width, 12);

    g.fillStyle(HULL, 1);
    g.beginPath();
    g.moveTo(cx - width / 2, cy);
    g.lineTo(cx + width / 2, cy);
    g.lineTo(cx + width / 2 - 18, cy + 26);
    g.lineTo(cx - width / 2 + 18, cy + 26);
    g.closePath();
    g.fillPath();

    g.fillStyle(HULL_DARK, 1);
    g.fillRect(cx - width / 2, cy - 4, width, 6);

    g.fillStyle(CABIN, 1);
    g.fillRect(cx - 18, cy - 22, 36, 18);
    g.fillStyle(0xbfdbfe, 1);
    g.fillRect(cx - 12, cy - 18, 8, 6);
    g.fillRect(cx + 4, cy - 18, 8, 6);

    g.fillStyle(0xf59e0b, 1);
    g.fillRect(cx + 24, cy - 10, 16, 10);
    g.fillStyle(0x22c55e, 1);
    g.fillRect(cx + 42, cy - 10, 16, 10);

    this.label(cx, cy + 40, ellipsize(ship.name, 18), 10, WHITE, 0.5);
    this.label(
      cx,
      cy + 54,
      `U ${ship.cargoToUnload} · L ${ship.cargoToLoad} · Day ${ship.daysInPort}`,
      10,
      "#cbd5e1",
      0.5,
    );
  }

  private drawQueue(g: Phaser.GameObjects.Graphics, state: PortState): void {
    const waiting = shipsByStatus(state, "waiting");
    this.label(10, 430, "WAITING QUEUE", 10, MUTED);
    if (waiting.length === 0) {
      this.label(150, 430, "Harbor clear.", 12, "#cbd5e1");
      return;
    }
    const cardW = 146;
    const gap = 6;
    const maxCards = 6;
    waiting.slice(0, maxCards).forEach((ship, index) => {
      const x = 10 + index * (cardW + gap);
      const y = 446;
      const color =
        ship.daysWaiting >= 5 ? CARD_BAD : ship.daysWaiting >= 3 ? CARD_WARN : CARD_OK;
      g.fillStyle(color, 0.92);
      g.fillRoundedRect(x, y, cardW, 34, 5);
      this.label(x + 6, y + 4, ellipsize(ship.name, 21), 10, INK);
      this.label(
        x + 6,
        y + 18,
        `U${ship.cargoToUnload} L${ship.cargoToLoad} · wait ${ship.daysWaiting}d`,
        10,
        INK,
      );
    });
    if (waiting.length > maxCards) {
      this.label(10 + maxCards * (cardW + gap), 456, `+${waiting.length - maxCards}`, 14, WHITE);
    }
  }

  private drawMessage(g: Phaser.GameObjects.Graphics, state: PortState): void {
    g.fillStyle(0x000000, 0.72);
    g.fillRect(0, 0, VIEW_W, 36);
    this.label(12, 10, ellipsize(state.message, 105), 13, WHITE);
  }

  private drawProgress(g: Phaser.GameObjects.Graphics, state: PortState): void {
    if (state.targetMoney <= 0) return;
    const barX = 10;
    const barY = 44;
    const barW = VIEW_W - 20;
    const barH = 14;
    g.fillStyle(0x0f172a, 0.85);
    g.fillRect(barX, barY, barW, barH);
    const frac = clamp(state.money / state.targetMoney, 0, 1);
    g.fillStyle(frac >= 1 ? 0x22c55e : 0x38bdf8, 1);
    g.fillRect(barX, barY, barW * frac, barH);
    if (state.rivalEnabled) {
      const rivalFrac = clamp(state.rivalMoney / state.targetMoney, 0, 1);
      g.fillStyle(0xf97316, 1);
      g.fillRect(barX + barW * rivalFrac - 2, barY - 3, 4, barH + 6);
    }
    this.label(
      barX + 4,
      barY + 2,
      `Target ${formatMoney(state.targetMoney)}  ·  Rival ${state.rivalEnabled ? formatMoney(state.rivalMoney) : "off"}`,
      10,
      "#e2e8f0",
    );
  }

  private drawStats(g: Phaser.GameObjects.Graphics, state: PortState): void {
    g.fillStyle(PANEL, 0.9);
    g.fillRoundedRect(10, 70, 330, 126, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(10, 70, 330, 126, 8);
    this.label(22, 78, "PORT STATUS", 10, MUTED);
    this.label(22, 94, `Money ${formatMoney(state.money)}`, 15, state.money < 0 ? DANGER : TEXT);
    this.label(
      22,
      114,
      `Reputation ${state.reputation}`,
      12,
      state.reputation <= 30 ? DANGER : TEXT,
    );
    this.label(22, 132, `Cargo ${state.portCargo}/${cargoCapacity(state)}`, 12, TEXT);
    const cap = Math.max(1, cargoCapacity(state));
    g.fillStyle(0xffffff, 0.14);
    g.fillRect(150, 136, 176, 7);
    g.fillStyle(0x38bdf8, 1);
    g.fillRect(150, 136, 176 * clamp(state.portCargo / cap, 0, 1), 7);
    this.label(
      22,
      150,
      `Rival ${state.rivalEnabled ? formatMoney(state.rivalMoney) : "—"}`,
      12,
      state.rivalEnabled ? DANGER : MUTED,
    );
    this.label(
      22,
      168,
      `Cranes ${state.cranes} · Warehouses ${state.warehouses} · Docks ${state.docks}`,
      10,
      TEXT,
    );
    this.label(22, 184, `Upkeep ${formatMoney(dailyUpkeep(state))}/day`, 10, MUTED);
  }

  private drawCampaign(g: Phaser.GameObjects.Graphics, state: PortState): void {
    g.fillStyle(PANEL, 0.9);
    g.fillRoundedRect(620, 70, 330, 126, 8);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(620, 70, 330, 126, 8);
    this.label(632, 78, `LEVEL ${levelLabel(this.session.levelIndex)}`, 10, MUTED);
    this.label(632, 94, ellipsize(state.levelName, 38), 15, TEXT);
    this.label(632, 114, `Target ${formatMoney(state.targetMoney)}`, 12, TEXT);
    this.label(
      632,
      132,
      state.dayLimit > 0 ? `Days ${state.daysPlayed}/${state.dayLimit}` : `Day ${state.day}`,
      12,
      TEXT,
    );
    const best = this.session.best;
    this.label(632, 150, `Best ${best === null ? "—" : formatMoney(best)}`, 12, TEXT);
    this.label(632, 168, ellipsize(state.note, 52), 9, MUTED);
    this.label(632, 182, state.rivalEnabled ? "Rival port is racing you." : "No rival this level.", 9, state.rivalEnabled ? WARN : MUTED);
  }

  private drawButtons(g: Phaser.GameObjects.Graphics, state: PortState): void {
    const specs = this.buttonSpecs(state);
    const margin = 14;
    const gap = 8;
    const width = (VIEW_W - margin * 2 - gap * (specs.length - 1)) / specs.length;
    const top = 494;
    const height = 38;

    specs.forEach((spec, index) => {
      const x = margin + index * (width + gap);
      const fill = spec.primary ? 0xca8a04 : spec.enabled ? PANEL : 0x1f2937;
      g.fillStyle(fill, spec.enabled || spec.primary ? 1 : 0.6);
      g.fillRoundedRect(x, top, width, height, 6);
      g.lineStyle(1, spec.primary ? 0xfacc15 : spec.enabled ? EDGE : 0x374151, 1);
      g.strokeRoundedRect(x, top, width, height, 6);

      const titleColor = spec.primary ? INK : spec.enabled ? TEXT : MUTED;
      this.label(x + width / 2, top + 8, spec.title, 11, titleColor, 0.5);
      this.label(
        x + width / 2,
        top + 22,
        spec.detail,
        10,
        spec.primary ? INK : spec.enabled ? ACCENT : MUTED,
        0.5,
      );

      const zone = this.add
        .zone(x + width / 2, top + height / 2, width, height)
        .setInteractive({ useHandCursor: spec.enabled });
      if (spec.enabled) zone.on("pointerdown", spec.onClick);
      this.world?.add(zone);
    });
  }

  private buttonSpecs(state: PortState): ButtonSpec[] {
    const over = state.gameOver;
    const crane = craneCost(state);
    const warehouse = warehouseCost(state);
    return [
      {
        id: "crane",
        title: "BUILD CRANE",
        detail: formatMoney(crane),
        enabled: !over && state.money >= crane,
        primary: false,
        onClick: () => this.act("build_crane"),
      },
      {
        id: "warehouse",
        title: "BUILD WAREHOUSE",
        detail: formatMoney(warehouse),
        enabled: !over && state.money >= warehouse,
        primary: false,
        onClick: () => this.act("build_warehouse"),
      },
      {
        id: "next",
        title: "NEXT DAY",
        detail: over ? "Level over" : `Day ${state.day + 1}`,
        enabled: !over,
        primary: true,
        onClick: () => this.act("next_day"),
      },
    ];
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
