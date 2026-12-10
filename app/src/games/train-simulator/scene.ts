/*
 * Phaser view for Train Simulator. All rules, physics and economy live in
 * logic.ts/session.ts; this file draws the railway, weather, station and
 * train, and turns keyboard and touch-pad input into gas/brake actions.
 * HUD, pause and dialogs come from the shared GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { botParMoney, clamp, eventProfile, formatClock, formatMoney } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { TrainSession, type TrainAction, type TrainResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;
const TRAIN_X = VIEW_W * 0.2;
const GROUND_Y = VIEW_H - 100;
const HUD_INTERVAL_MS = 100;
const PAD_REPEAT_SEC = 0.15;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const INK = tokenValue("color-text", "dark") || "#f8fafc";

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface SkyPalette {
  top: number;
  bottom: number;
}

const SKY_CLEAR: SkyPalette = { top: 0x60a5fa, bottom: 0xbfdbfe };
const SKY_BY_WEATHER: Record<string, SkyPalette> = {
  night: { top: 0x0b1026, bottom: 0x1e293b },
  storm: { top: 0x334155, bottom: 0x64748b },
  rain: { top: 0x475569, bottom: 0x94a3b8 },
  fog: { top: 0x94a3b8, bottom: 0xcbd5e1 },
};

function skyFor(key: string): SkyPalette {
  return SKY_BY_WEATHER[key] ?? SKY_CLEAR;
}

export interface TrainSceneHooks {
  onHelp: () => void;
}

/** Phaser view for train-simulator; all rules live in logic.ts/session.ts. */
export class TrainSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TrainSceneHooks;
  private readonly session: TrainSession;

  private world: Phaser.GameObjects.Container | null = null;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private trackG: Phaser.GameObjects.Graphics | null = null;
  private trainG: Phaser.GameObjects.Graphics | null = null;
  private overlayG: Phaser.GameObjects.Graphics | null = null;
  private barG: Phaser.GameObjects.Graphics | null = null;
  private stationLabel: Phaser.GameObjects.Text | null = null;
  private platformLabel: Phaser.GameObjects.Text | null = null;
  private routeLabel: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private padVisible = false;
  private hudAccumulator = 0;
  private readonly padCooldown: Record<TrainAction, number> = { gas: 0, brake: 0 };

  constructor(shell: GameShell, hooks: TrainSceneHooks) {
    super("train-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TrainSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.skyG = this.add.graphics();
    this.trackG = this.add.graphics();
    this.trainG = this.add.graphics();
    this.overlayG = this.add.graphics();
    this.barG = this.add.graphics();
    const labelStyle = { fontFamily: "monospace", fontSize: "13px", fontStyle: "bold", color: INK };
    this.stationLabel = this.add.text(0, 0, "STASIUN", labelStyle).setOrigin(0.5).setVisible(false);
    this.platformLabel = this.add.text(0, 0, "", labelStyle).setOrigin(0.5).setVisible(false);
    this.routeLabel = this.add.text(0, 0, "", labelStyle).setOrigin(0, 1);
    this.world.add([
      this.skyG,
      this.trackG,
      this.trainG,
      this.overlayG,
      this.barG,
      this.stationLabel,
      this.platformLabel,
      this.routeLabel,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.render();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad(dt);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.padCooldown.gas = 0;
    this.padCooldown.brake = 0;
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.updateHud();
  }

  addTimeCheat(): void {
    this.session.addTimeCheat();
    this.updateHud();
  }

  addMoneyCheat(): void {
    this.session.addMoneyCheat();
    this.updateHud();
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        event.preventDefault();
        if (this.canDrive()) this.session.applyAction("gas");
        break;
      case "ArrowDown":
      case "KeyS":
        event.preventDefault();
        if (this.canDrive()) this.session.applyAction("brake");
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isPaused() && !this.shell.isDialogOpen("help") && !this.shell.isDialogOpen("cheats")) {
          this.restartLevel();
        }
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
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

  private canDrive(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /** Pad buttons are held: repeat the legacy one-shot action while pressed. */
  private pollPad(dt: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPadAction("gas", dt);
    this.pollPadAction("brake", dt);
  }

  private pollPadAction(action: TrainAction, dt: number): void {
    if (this.shell.consumePress(0, action)) {
      this.session.applyAction(action);
      this.padCooldown[action] = PAD_REPEAT_SEC;
      return;
    }
    if (!this.shell.isControlDown(0, action)) {
      this.padCooldown[action] = 0;
      return;
    }
    this.padCooldown[action] -= dt;
    if (this.padCooldown[action] <= 0) {
      this.padCooldown[action] += PAD_REPEAT_SEC;
      this.session.applyAction(action);
    }
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.drawSky();
    this.drawTrack();
    this.drawTrain();
    this.drawOverlay();
    this.drawProgress();
  }

  private basePixelsPerMeter(): number {
    return clamp((0.5 * 2600) / Math.max(1200, this.session.level.distance), 0.25, 0.65);
  }

  private drawSky(): void {
    const g = this.skyG;
    if (!g) return;
    const weather = eventProfile(this.session.state.level.modifiers.eventBias);
    const palette = skyFor(weather.key);
    g.clear();
    g.fillGradientStyle(palette.top, palette.top, palette.bottom, palette.bottom, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (weather.key === "night") {
      g.fillStyle(0xffffff, 0.8);
      for (let i = 0; i < 42; i += 1) g.fillRect((i * 97) % VIEW_W, ((i * 53) % 200) + 18, 2, 2);
    }
  }

  private drawTrack(): void {
    const g = this.trackG;
    if (!g) return;
    const state = this.session.state;
    const weather = eventProfile(state.level.modifiers.eventBias);
    const night = weather.key === "night";
    const basePpm = this.basePixelsPerMeter();
    g.clear();

    /* Mountains with the legacy parallax wrap. */
    g.fillStyle(night ? 0x334155 : 0x6b7280, 1);
    for (let i = 0; i < 6; i += 1) {
      const raw = (i * 250 - state.distance * 0.1) % (VIEW_W + 250);
      const drawX = raw < -125 ? raw + VIEW_W + 250 : raw;
      g.beginPath();
      g.moveTo(drawX, VIEW_H);
      g.lineTo(drawX + 125, VIEW_H - 180);
      g.lineTo(drawX + 250, VIEW_H);
      g.closePath();
      g.fillPath();
    }

    /* Ground, rail bed, sleepers and both rails. */
    g.fillStyle(night ? 0x14532d : 0x4ade80, 1);
    g.fillRect(0, GROUND_Y, VIEW_W, 100);
    g.fillStyle(0x78350f, 1);
    g.fillRect(0, VIEW_H - 80, VIEW_W, 40);
    const offset = -((state.distance * basePpm) % 40);
    g.fillStyle(0x92400e, 1);
    for (let i = 0; i < VIEW_W / 40 + 2; i += 1) g.fillRect(i * 40 + offset, VIEW_H - 80, 12, 40);
    g.fillStyle(0x9ca3af, 1);
    g.fillRect(0, VIEW_H - 76, VIEW_W, 4);
    g.fillRect(0, VIEW_H - 44, VIEW_W, 4);

    /* Station and platform zone; the approach zooms so narrow platforms read. */
    const distToStation = state.targetDistance - state.distance;
    const zoom = clamp(1 - Math.max(0, distToStation) / 900, 0, 1);
    const ppm = basePpm + (Math.max(basePpm, 0.5) - basePpm) * zoom;
    const stationX = TRAIN_X + distToStation * ppm;
    const halfW = Math.max(10, state.level.platformHalfWidth || 50);
    const halfPx = Math.max(8, halfW * ppm);
    if (stationX > -320 && stationX < VIEW_W + 320) {
      g.fillStyle(0x9ca3af, 1);
      g.fillRect(stationX - halfPx, GROUND_Y, halfPx * 2, 20);
      g.fillStyle(0xfacc15, 1);
      g.fillRect(stationX - 2, VIEW_H - 118, 4, 38);
      g.fillStyle(0xf87171, 1);
      g.fillRect(stationX + halfPx + 12, VIEW_H - 230, 180, 130);
      g.fillStyle(0x991b1b, 1);
      g.fillTriangle(
        stationX + halfPx - 8,
        VIEW_H - 230,
        stationX + halfPx + 102,
        VIEW_H - 280,
        stationX + halfPx + 212,
        VIEW_H - 230,
      );
      g.fillStyle(0xffffff, 1);
      g.fillRect(stationX + halfPx + 62, VIEW_H - 210, 80, 40);
      this.stationLabel?.setVisible(true).setPosition(stationX + halfPx + 102, VIEW_H - 186);
      this.platformLabel
        ?.setVisible(true)
        .setPosition(stationX, VIEW_H - 104)
        .setText(`PERON \u00b1${Math.round(halfW)} m`);
    } else {
      this.stationLabel?.setVisible(false);
      this.platformLabel?.setVisible(false);
    }
  }

  private drawTrain(): void {
    const g = this.trainG;
    if (!g) return;
    g.clear();
    const trainY = VIEW_H - 160;
    g.fillStyle(0x2563eb, 1);
    g.fillRect(TRAIN_X, trainY, 160, 80);
    g.fillStyle(0x1d4ed8, 1);
    g.fillRect(TRAIN_X + 20, trainY - 20, 100, 20);
    g.fillStyle(0xbae6fd, 1);
    g.fillRect(TRAIN_X + 10, trainY + 10, 30, 30);
    g.fillRect(TRAIN_X + 50, trainY + 10, 30, 30);
    g.fillRect(TRAIN_X + 90, trainY + 10, 30, 30);
    g.fillStyle(0x1f2937, 1);
    g.fillCircle(TRAIN_X + 30, trainY + 80, 20);
    g.fillCircle(TRAIN_X + 90, trainY + 80, 20);
    g.fillCircle(TRAIN_X + 140, trainY + 80, 15);
    g.fillStyle(0x9ca3af, 1);
    g.fillCircle(TRAIN_X + 30, trainY + 80, 8);
    g.fillCircle(TRAIN_X + 90, trainY + 80, 8);
    g.fillCircle(TRAIN_X + 140, trainY + 80, 6);
  }

  private drawOverlay(): void {
    const g = this.overlayG;
    if (!g) return;
    const state = this.session.state;
    const weather = eventProfile(state.level.modifiers.eventBias);
    g.clear();
    if (weather.key === "rain" || weather.key === "storm") {
      g.lineStyle(1, 0xe2e8f0, 0.55);
      const shift = (state.time * 420) % 60;
      for (let i = 0; i < 60; i += 1) {
        const x = (i * 83 + shift * 3) % VIEW_W;
        const y = (i * 47 + shift * 5) % VIEW_H;
        g.lineBetween(x, y, x - 6, y + 18);
      }
    } else if (weather.key === "fog") {
      g.fillStyle(0xe2e8f0, 0.28);
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  private drawProgress(): void {
    const g = this.barG;
    if (!g) return;
    const state = this.session.state;
    const weather = eventProfile(state.level.modifiers.eventBias);
    const barX = 24;
    const barY = VIEW_H - 128;
    const barW = Math.min(420, VIEW_W * 0.45);
    const barH = 8;
    const frac = clamp(state.distance / Math.max(1, state.targetDistance), 0, 1);
    g.clear();
    g.fillStyle(0x0f172a, 0.45);
    g.fillRect(barX - 6, barY - 22, barW + 12, barH + 30);
    g.fillStyle(0xffffff, 0.25);
    g.fillRect(barX, barY, barW, barH);
    g.fillStyle(0x38bdf8, 1);
    g.fillRect(barX, barY, barW * frac, barH);
    g.fillStyle(0xfacc15, 1);
    g.fillRect(barX + barW - 2, barY - 4, 4, barH + 8);
    this.routeLabel?.setPosition(barX, barY - 8).setText(`RUTE ${Math.round(frac * 100)}%  \u00b7  ${weather.label}`);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip(
      "money",
      formatMoney(session.phase === "playing" ? session.projectedBalance : state.money),
    );
    this.shell.setChip("target", formatMoney(state.level.targetMoney));
    this.shell.setChip(
      "time",
      state.timeLimit > 0 ? formatClock(Math.max(0, state.timeLimit - state.time)) : formatClock(state.time),
    );
    this.shell.setChip("speed", `${Math.round(state.speed)} km/h`);
    this.shell.setChip("distance", `${Math.max(0, Math.round(state.targetDistance - state.distance))} m`);
    this.shell.setChip("weather", eventProfile(state.level.modifiers.eventBias).label);
  }

  /* --------------------------------- results --------------------------------- */

  private showResult(result: TrainResult): void {
    this.updateHud();
    const tag = result.endless ? `Endless ${result.level}` : `Level ${result.level}`;
    const rows: HTMLElement[] = [
      h("p", { text: result.reason }),
      h("p", { text: `Target ${formatMoney(result.targetMoney)} \u00b7 Result ${formatMoney(result.money)}` }),
      h("p", {
        text:
          `Platform gap ${result.errorM >= 0 ? "+" : ""}${Math.round(result.errorM)} m ` +
          `(tolerance \u00b1${result.tolerance} m)`,
      }),
      h("p", {
        text:
          `Time ${formatClock(result.timeSec)}` +
          `${result.timeLimitSec ? ` / ${formatClock(result.timeLimitSec)}` : ""} \u00b7 Score ${result.score}`,
      }),
    ];
    if (result.earnings) {
      const e = result.earnings;
      rows.push(
        h("p", {
          text:
            `Fare ${formatMoney(e.fare)} + accuracy ${formatMoney(e.accBonus)} + ` +
            `punctual ${formatMoney(e.punctual)} - cost ${formatMoney(e.cost)}`,
        }),
      );
    }
    const par = botParMoney(this.session.level);
    if (par !== null) rows.push(h("p", { text: `Bot par ${formatMoney(par)}` }));
    rows.push(h("p", { text: this.session.level.note }));
    rows.push(h("p", { text: this.resultNote(result) }));

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.endless
          ? "Next endless"
          : result.level >= CAMPAIGN_LEVELS
            ? "Start endless"
            : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? `${tag} cleared!` : `${tag} failed`,
      body: h("div", {}, ...rows),
      actions,
    });
  }

  private resultNote(result: TrainResult): string {
    if (result.cheated) return "Cheat active - progress was not saved.";
    if (!result.won) return "Replay this level to unlock the next one.";
    if (result.campaignComplete) return "Level 100 cleared! Endless 101+ unlocked.";
    if (result.endless) return "Endless run cleared. Progress saved.";
    return "Progress saved. Next level unlocked.";
  }
}
