/*
 * Phaser view for Car Driving Simulator. All rules, traffic and scoring live
 * in logic.ts/session.ts; this file draws the road, traffic and car, and turns
 * keyboard, pointer and touch-pad input into steering.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CAR_H,
  CAR_W,
  CAR_Y,
  MOD_LABELS,
  VIEW_H,
  VIEW_W,
  type DriveInput,
  clamp,
  hasMod,
  roadBounds,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { CarDrivingSession, type RunResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;

const DAY_SHOULDER = 0x334155;
const DAY_ROAD = 0x475569;
const DAY_EDGE = 0x64748b;
const DAY_LANE = 0xffffff;
const NIGHT_SHOULDER = 0x0b1220;
const NIGHT_ROAD = 0x1e293b;
const NIGHT_EDGE = 0x475569;
const NIGHT_LANE = 0x64748b;
const NARROW_EDGE = 0xf59e0b;

const CAR_BODY = 0xef4444;
const CAR_GLASS = 0x93c5fd;
const CAR_LIGHT = 0xfde047;
const CAR_DARK = 0xb91c1c;

const OBS_BODY = 0x3b82f6;
const OBS_GLASS = 0x93c5fd;
const OBS_LIGHT = 0xef4444;
const OBS_EDGE = 0x1e3a8a;

const TIMER_BG = 0x000000;
const TIMER_GOOD = 0x22c55e;
const TIMER_LOW = 0xef4444;

const LANE_A = 333;
const LANE_B = 626;

const OVERLAY_INK = "#f8fafc";
const HUD_INTERVAL_MS = 100;
const RESULT_DELAY_MS = 420;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface CarDrivingSceneHooks {
  onHelp: () => void;
}

export class CarDrivingScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CarDrivingSceneHooks;
  private readonly session: CarDrivingSession;

  private world: Phaser.GameObjects.Container | null = null;
  private roadG: Phaser.GameObjects.Graphics | null = null;
  private trafficG: Phaser.GameObjects.Graphics | null = null;
  private carG: Phaser.GameObjects.Graphics | null = null;
  private timerG: Phaser.GameObjects.Graphics | null = null;
  private overlayDim: Phaser.GameObjects.Rectangle | null = null;
  private overlayText: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { left: false, right: false };
  private pointerDown = false;
  private pointerDir = 0;
  private padVisible = false;
  private hudAccumulator = 0;

  private resultPending: RunResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: CarDrivingSceneHooks) {
    super("car-driving-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CarDrivingSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.roadG = this.add.graphics();
    this.trafficG = this.add.graphics();
    this.carG = this.add.graphics();
    this.timerG = this.add.graphics();
    this.overlayDim = this.add
      .rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x020617, 0.55)
      .setVisible(false);
    this.overlayText = this.add
      .text(VIEW_W / 2, VIEW_H / 2, "", {
        fontFamily: "monospace",
        fontSize: "20px",
        fontStyle: "bold",
        color: OVERLAY_INK,
        align: "center",
        lineSpacing: 8,
      })
      .setOrigin(0.5)
      .setAlign("center")
      .setVisible(false);

    this.world.add([
      this.roadG,
      this.trafficG,
      this.carG,
      this.timerG,
      this.overlayDim,
      this.overlayText,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.cancelResult();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, this.steeringInput());
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.restart();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.next();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.closeDialogs();
    this.cancelResult();
    this.session.goTo(target);
  }

  togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private localX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.metrics.originX) / this.metrics.scale;
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale;
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) return;
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) return;
    this.pointerDown = true;
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerDown) return;
    const x = this.localX(pointer);
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
    this.pointerDir = 0;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      this.keys.left = true;
      event.preventDefault();
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      this.keys.right = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "Enter":
        event.preventDefault();
        this.actStart();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowLeft" || event.code === "KeyA") this.keys.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") this.keys.right = false;
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "start")) this.actStart();
  }

  private actStart(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (!this.shell.isDialogOpen("result")) return;
      this.shell.hideDialog("result");
    }
    if (this.session.phase === "won") {
      this.nextLevel();
      return;
    }
    if (this.session.phase === "lost") {
      this.restartLevel();
      return;
    }
    if (this.session.phase === "ready") this.session.start();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onHelp();
  }

  private steeringInput(): DriveInput {
    return {
      left:
        this.keys.left ||
        this.shell.isControlDown(0, "left") ||
        (this.pointerDown && this.pointerDir < 0),
      right:
        this.keys.right ||
        this.shell.isControlDown(0, "right") ||
        (this.pointerDown && this.pointerDir > 0),
    };
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("result");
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
    this.drawRoad();
    this.drawTraffic();
    this.drawCar();
    this.drawTimer();
    this.drawOverlay();
  }

  private dashed(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: number,
    gap: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      g.lineBetween(x1 + ux * travelled, y1 + uy * travelled, x1 + ux * end, y1 + uy * end);
      travelled = end + gap;
    }
  }

  private drawRoad(): void {
    const g = this.roadG;
    if (!g) return;
    const level = this.session.level;
    const night = hasMod(level, "night");
    g.clear();

    g.fillStyle(night ? NIGHT_SHOULDER : DAY_SHOULDER, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle(night ? NIGHT_ROAD : DAY_ROAD, 1);
    g.fillRect(40, 0, VIEW_W - 80, VIEW_H);

    g.lineStyle(4, night ? NIGHT_EDGE : DAY_EDGE, 1);
    g.lineBetween(40, 0, 40, VIEW_H);
    g.lineBetween(VIEW_W - 40, 0, VIEW_W - 40, VIEW_H);

    const road = roadBounds(level);
    if (road.min > 60) {
      g.lineStyle(3, NARROW_EDGE, 0.9);
      this.dashed(g, road.min - 20, 0, road.min - 20, VIEW_H, 14, 10);
      this.dashed(g, road.max + 20, 0, road.max + 20, VIEW_H, 14, 10);
    }

    g.lineStyle(4, night ? NIGHT_LANE : DAY_LANE, 1);
    this.dashed(g, LANE_A, 0, LANE_A, VIEW_H, 20, 20);
    this.dashed(g, LANE_B, 0, LANE_B, VIEW_H, 20, 20);
  }

  private drawTraffic(): void {
    const g = this.trafficG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    if (!state) return;

    for (const obstacle of state.obstacles) {
      if (obstacle.y > VIEW_H || obstacle.y + obstacle.h < 0) continue;
      g.fillStyle(OBS_BODY, 1);
      g.fillRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      g.lineStyle(2, OBS_EDGE, 0.8);
      g.strokeRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      g.fillStyle(OBS_GLASS, 1);
      g.fillRect(obstacle.x + 5, obstacle.y + obstacle.h - 25, obstacle.w - 10, 12);
      g.fillStyle(OBS_LIGHT, 1);
      g.fillRect(obstacle.x + 4, obstacle.y + obstacle.h - 6, 8, 4);
      g.fillRect(obstacle.x + obstacle.w - 12, obstacle.y + obstacle.h - 6, 8, 4);
    }
  }

  private drawCar(): void {
    const g = this.carG;
    if (!g) return;
    g.clear();
    const x = this.session.state?.carX ?? VIEW_W / 2;

    g.fillStyle(CAR_BODY, 1);
    g.fillRect(x - CAR_W / 2, CAR_Y, CAR_W, CAR_H);
    g.fillStyle(CAR_GLASS, 1);
    g.fillRect(x - 16, CAR_Y + 12, 32, 14);
    g.fillRect(x - 16, CAR_Y + 38, 32, 10);
    g.fillStyle(CAR_LIGHT, 1);
    g.fillRect(x - 18, CAR_Y + 2, 8, 6);
    g.fillRect(x + 10, CAR_Y + 2, 8, 6);
    g.fillStyle(CAR_DARK, 1);
    g.fillRect(x - 18, CAR_Y + 54, 8, 4);
    g.fillRect(x + 10, CAR_Y + 54, 8, 4);
  }

  private drawTimer(): void {
    const g = this.timerG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    if (!state || this.session.phase !== "running") return;
    const pct = clamp(state.timeLeftMs / (this.session.level.timeLimitSec * 1000), 0, 1);
    g.fillStyle(TIMER_BG, 0.35);
    g.fillRect(40, 0, VIEW_W - 80, 8);
    g.fillStyle(pct < 0.25 ? TIMER_LOW : TIMER_GOOD, 1);
    g.fillRect(40, 0, (VIEW_W - 80) * pct, 8);
  }

  private drawOverlay(): void {
    const text = this.overlayText;
    const dim = this.overlayDim;
    if (!text || !dim) return;
    if (this.session.phase !== "ready") {
      dim.setVisible(false);
      text.setVisible(false);
      return;
    }

    const level = this.session.level;
    const mods = level.mods.map((mod) => MOD_LABELS[mod]).join(" + ");
    const lines = [
      this.session.endless
        ? `Endless ${this.session.levelIndex - CAMPAIGN_LEVELS}`
        : `Level ${this.session.levelIndex} / ${CAMPAIGN_LEVELS}`,
      level.name,
      `Target ${level.targetScore} score - ${level.timeLimitSec}s`,
    ];
    if (mods) lines.push(mods);
    lines.push("Press Start to drive");

    dim.setVisible(true);
    text.setVisible(true).setText(lines.join("\n"));
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("road", session.level.name);
    this.shell.setChip("score", String(state?.score ?? 0));
    this.shell.setChip("target", String(session.level.targetScore));
    this.shell.setChip(
      "time",
      String(state ? Math.max(0, Math.ceil(state.timeLeftMs / 1000)) : session.level.timeLimitSec),
    );
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    switch (this.session.phase) {
      case "running":
        return "Driving";
      case "won":
        return "Level won";
      case "lost":
        return "Level failed";
      default:
        return "Ready";
    }
  }

  /* --------------------------------- results --------------------------------- */

  private handleResult(result: RunResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: RunResult): void {
    const endless = result.level > CAMPAIGN_LEVELS;
    const title = result.won
      ? endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} cleared!`
        : result.campaignComplete
          ? "Campaign complete!"
          : `Level ${result.level} cleared!`
      : endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} failed`
        : `Level ${result.level} failed`;

    const reason =
      result.reason === "time" ? "time up" : result.reason === "target" ? "target reached" : "crashed";
    const lines = [
      `${result.name}: score ${result.score} / ${result.targetScore} - ${reason} - ${result.timeLeftSec}s left - best ${result.bestScore}.`,
    ];
    if (result.best) lines.push("New best score!");
    if (result.won && !endless) lines.push(`Next: level ${result.level + 1}.`);

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: endless ? "Next endless" : result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: lines.join(" "),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.resultScheduled = false;
    this.resultPending = null;
  }
}
