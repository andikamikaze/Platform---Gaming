/*
 * Phaser view for Motorcycle Simulator. Rules, spawning, collisions and
 * mission state live in logic.ts/session.ts; this file draws the 960x540
 * road, the bike, traffic, coins and HUD hints, and forwards keyboard,
 * pointer and touch-pad input to the session.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  FRAME_MS,
  PLAYER_H,
  PLAYER_MAX,
  PLAYER_MIN,
  PLAYER_W,
  PLAYER_Y,
  ROAD_LEFT,
  ROAD_RIGHT,
  VIEW_H,
  VIEW_W,
  clamp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MotorcycleSession, type CheatKey, type MotorcycleResult } from "./session";

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 500;

const BACKGROUND = 0x334155;
const ROAD = 0x475569;
const ROAD_EDGE = 0xcbd5e1;
const DASH = 0xe2e8f0;
const OBSTACLE = 0xf59e0b;
const OBSTACLE_DARK = 0xb45309;
const OBSTACLE_LIGHT = 0xfde68a;
const COIN = 0xeab308;
const COIN_EDGE = 0xa16207;
const COIN_LIGHT = 0xfef08a;
const WHEEL = 0x111827;
const BIKE = 0xef4444;
const BIKE_DARK = 0x0f172a;
const RIDER = 0x3b82f6;
const HINT = 0x22c55e;
const INK = "#e5e7eb";
const MUTED = "#94a3b8";
const COIN_TEXT = "#713f12";

interface WorldMetrics {
  scale: number;
  ox: number;
  oy: number;
}

export interface MotorcycleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MotorcycleSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MotorcycleSceneHooks;
  private readonly session: MotorcycleSession;

  private world: Phaser.GameObjects.Container | null = null;
  private roadG: Phaser.GameObjects.Graphics | null = null;
  private objectG: Phaser.GameObjects.Graphics | null = null;
  private riderG: Phaser.GameObjects.Graphics | null = null;
  private uiG: Phaser.GameObjects.Graphics | null = null;
  private speedText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private readonly coinLabels: Phaser.GameObjects.Text[] = [];

  private metrics: WorldMetrics = { scale: 1, ox: 0, oy: 0 };
  private padVisible = false;
  private readonly keys = new Set<string>();
  private pointerTarget: number | null = null;
  private scroll = 0;
  private lean = 0;
  private previousX = 480;
  private hudAccumulator = 0;

  private resultPending: MotorcycleResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: MotorcycleSceneHooks) {
    super("motorcycle-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MotorcycleSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.world = this.add.container(0, 0);
    this.roadG = this.add.graphics();
    this.objectG = this.add.graphics();
    this.riderG = this.add.graphics();
    this.uiG = this.add.graphics();
    this.speedText = this.add.text(16, 16, "", {
      fontFamily: "monospace",
      fontStyle: "bold",
      fontSize: "13px",
      color: MUTED,
    });
    this.levelText = this.add
      .text(VIEW_W / 2, VIEW_H - 16, "", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "16px",
        color: INK,
      })
      .setOrigin(0.5);
    for (let index = 0; index < 24; index += 1) {
      this.coinLabels.push(
        this.add
          .text(0, 0, "$", {
            fontFamily: "monospace",
            fontStyle: "bold",
            fontSize: "14px",
            color: COIN_TEXT,
          })
          .setOrigin(0.5)
          .setVisible(false),
      );
    }
    this.world.add([
      this.roadG,
      this.objectG,
      this.riderG,
      this.uiG,
      this.speedText,
      this.levelText,
      ...this.coinLabels,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.drawRoad();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.cancelResult();
    });
  }

  update(_time: number, delta: number): void {
    const frozen = this.frozen();
    this.pollPad(frozen);
    if (!frozen) {
      this.session.setDirection(this.readDirection());
      this.session.advance(Math.min(100, delta));
      this.scroll += (this.session.run.speed * delta) / FRAME_MS;
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.pointerTarget = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.goTo(target);
    this.resetView();
  }

  hint(): void {
    if (this.frozen()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.hooks.onHelp();
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.shell.hideDialog("levels");
    this.hooks.onCheats();
  }

  openLevels(): void {
    const session = this.session;
    const level = session.level;
    const body = h("div", {});
    body.append(
      h("p", {
        text: `Level ${session.levelIndex} · ${level.name}${session.endless ? " (endless)" : ""}`,
      }),
    );
    body.append(
      h("p", {
        text:
          `Target ${level.target.score} · ${level.timeLimitSec}s · traffic ${level.traffic.toFixed(2)}x` +
          ` · speed ${level.speedMul.toFixed(2)}x`,
      }),
    );
    if (level.note) body.append(h("p", { text: level.note }));
    body.append(h("p", { text: `Best score: ${session.bestScore}` }));
    body.append(h("p", { text: `Highest unlocked level: ${session.unlocked}` }));

    const actions: DialogAction[] = [
      {
        label: "◀ Previous",
        close: false,
        onClick: () => {
          this.goLevel(-1);
          this.openLevels();
        },
      },
      {
        label: "Next ▶",
        close: false,
        onClick: () => {
          this.goLevel(1);
          this.openLevels();
        },
      },
      { label: "Start mission", variant: "primary", onClick: () => this.restartLevel() },
    ];
    this.shell.showDialog("levels", { title: "Missions", body, actions });
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private resetView(): void {
    this.lean = 0;
    this.previousX = this.session.run.x;
    this.pointerTarget = null;
    this.updateHud();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.pointerTarget = null;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    const driving = ["ArrowLeft", "ArrowRight", "KeyA", "KeyD"];
    if (driving.includes(event.code)) {
      if (event.code.startsWith("Arrow")) event.preventDefault();
      this.keys.add(event.code);
      return;
    }

    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        if (this.frozen()) return;
        event.preventDefault();
        this.hint();
        break;
      case "KeyL":
        if (this.frozen()) return;
        event.preventDefault();
        this.openLevels();
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.metrics.ox) / this.metrics.scale,
      y: (pointer.y - this.metrics.oy) / this.metrics.scale,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    this.pointerTarget = clamp(this.toWorld(pointer).x, PLAYER_MIN, PLAYER_MAX);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.pointerTarget === null || this.frozen()) return;
    this.pointerTarget = clamp(this.toWorld(pointer).x, PLAYER_MIN, PLAYER_MAX);
  }

  private handlePointerUp(): void {
    this.pointerTarget = null;
  }

  private readDirection(): number {
    const left =
      this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left");
    const right =
      this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right");
    if (left !== right) return right ? 1 : -1;
    if (this.pointerTarget !== null) {
      const delta = this.pointerTarget - this.session.run.x;
      if (Math.abs(delta) > 4) return delta > 0 ? 1 : -1;
    }
    return 0;
  }

  private pollPad(frozen: boolean): void {
    if (frozen) {
      this.shell.consumePress(0, "hint");
      this.shell.consumePress(0, "levels");
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "levels")) this.openLevels();
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(160, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = clamp(
      Math.min((width - margin * 2) / VIEW_W, (usableHeight - margin * 2) / VIEW_H),
      0.1,
      2.4,
    );
    this.metrics = {
      scale,
      ox: (width - VIEW_W * scale) / 2,
      oy: (usableHeight - VIEW_H * scale) / 2,
    };
    this.world?.setPosition(this.metrics.ox, this.metrics.oy).setScale(scale);
  }

  /* ------------------------------- rendering -------------------------------- */

  private drawRoad(): void {
    const g = this.roadG;
    if (!g) return;
    g.clear();
    g.fillStyle(BACKGROUND, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle(ROAD, 1);
    g.fillRect(ROAD_LEFT, 0, ROAD_RIGHT - ROAD_LEFT, VIEW_H);
    g.fillStyle(ROAD_EDGE, 0.5);
    g.fillRect(ROAD_LEFT, 0, 3, VIEW_H);
    g.fillRect(ROAD_RIGHT - 3, 0, 3, VIEW_H);
    g.fillStyle(0x1e293b, 0.35);
    g.fillRect(ROAD_LEFT - 10, 0, 10, VIEW_H);
    g.fillRect(ROAD_RIGHT, 0, 10, VIEW_H);
  }

  private render(): void {
    const run = this.session.run;
    const delta = run.x - this.previousX;
    this.previousX = run.x;
    this.lean += (clamp(delta / 6, -1, 1) - this.lean) * 0.25;

    this.drawObjects();
    this.drawRider();
    this.drawUi();
    this.levelText?.setText(
      this.session.endless
        ? this.session.level.name
        : `LEVEL ${this.session.levelIndex} · ${this.session.level.name}`,
    );
  }

  private drawObjects(): void {
    const g = this.objectG;
    if (!g) return;
    const run = this.session.run;
    g.clear();

    const dashOffset = ((this.scroll % 40) + 40) % 40;
    g.fillStyle(DASH, 0.3);
    for (let y = -40 + dashOffset; y < VIEW_H; y += 40) g.fillRect(478, y, 4, 20);

    const postOffset = ((this.scroll % 120) + 120) % 120;
    g.fillStyle(ROAD_EDGE, 0.28);
    for (let y = -120 + postOffset; y < VIEW_H; y += 120) {
      g.fillRect(ROAD_LEFT + 6, y, 4, 18);
      g.fillRect(ROAD_RIGHT - 10, y, 4, 18);
    }

    for (const obstacle of run.obstacles) {
      g.fillStyle(0x000000, 0.28);
      g.fillRoundedRect(obstacle.x + 3, obstacle.y + 4, obstacle.w, obstacle.h, 7);
      g.fillStyle(OBSTACLE, 1);
      g.fillRoundedRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 7);
      g.fillStyle(OBSTACLE_DARK, 1);
      g.fillRoundedRect(obstacle.x + 5, obstacle.y + 5, obstacle.w - 10, obstacle.h - 10, 5);
      g.fillStyle(OBSTACLE_LIGHT, 0.7);
      g.fillRect(obstacle.x + 9, obstacle.y + 9, obstacle.w - 18, 3);
    }

    for (const coin of run.coins) {
      g.fillStyle(0x000000, 0.25);
      g.fillCircle(coin.x + 2, coin.y + 2, coin.r);
      g.fillStyle(COIN, 1);
      g.fillCircle(coin.x, coin.y, coin.r);
      g.lineStyle(2, COIN_EDGE, 1);
      g.strokeCircle(coin.x, coin.y, coin.r);
      g.fillStyle(COIN_LIGHT, 0.8);
      g.fillCircle(coin.x - 4, coin.y - 5, coin.r * 0.32);
    }

    run.coins.forEach((coin, index) => {
      this.coinLabels[index]?.setVisible(true).setPosition(coin.x, coin.y + 1);
    });
    for (let index = run.coins.length; index < this.coinLabels.length; index += 1) {
      this.coinLabels[index]?.setVisible(false);
    }
  }

  private drawRider(): void {
    const g = this.riderG;
    if (!g) return;
    g.clear();
    const run = this.session.run;
    const cx = run.x + PLAYER_W / 2;
    const cy = PLAYER_Y + PLAYER_H / 2;

    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(cx, cy + 24, 34, 10);

    g.save();
    g.translateCanvas(cx, cy);
    g.rotateCanvas(this.lean * 0.22);

    // Wheels + forks.
    g.fillStyle(WHEEL, 1);
    g.fillRoundedRect(-10, -27, 20, 10, 3);
    g.fillRoundedRect(-10, 17, 20, 10, 3);
    g.fillStyle(0x475569, 1);
    g.fillRect(-8, -23, 16, 2);
    g.fillRect(-8, 21, 16, 2);
    g.lineStyle(2, 0x94a3b8, 1);
    g.lineBetween(-7, -25, -7, -14);
    g.lineBetween(7, -25, 7, -14);

    // Handlebars + body.
    g.lineStyle(3, BIKE_DARK, 1);
    g.lineBetween(-13, -15, 13, -15);
    g.fillStyle(BIKE_DARK, 1);
    g.fillRoundedRect(-8, -22, 16, 42, 6);
    g.fillStyle(BIKE, 1);
    g.fillRoundedRect(-6, -18, 12, 34, 5);
    g.fillStyle(0xfca5a5, 0.75);
    g.fillRoundedRect(-4, -14, 8, 12, 3);

    // Rider.
    g.fillStyle(0x1d4ed8, 1);
    g.fillCircle(0, -2, 9);
    g.fillStyle(RIDER, 1);
    g.fillCircle(0, -3, 7.5);
    g.fillStyle(0xe2e8f0, 1);
    g.fillCircle(0, -6, 4.2);
    g.fillStyle(0x0f172a, 1);
    g.fillRect(-4.2, -8.2, 8.4, 2.4);

    // Lights.
    g.fillStyle(0xfef9c3, 0.95);
    g.fillCircle(0, -26, 2.6);
    g.fillStyle(0xef4444, 0.85);
    g.fillRect(-3, 24, 6, 2);

    g.restore();
  }

  private drawUi(): void {
    const g = this.uiG;
    if (!g) return;
    const run = this.session.run;
    g.clear();

    if (this.session.hintOn) {
      const safeX = run.safeX;
      g.fillStyle(HINT, 0.08);
      g.fillRect(safeX - 45, 0, 90, VIEW_H);
      g.lineStyle(2, HINT, 0.55);
      for (let y = -14; y < VIEW_H; y += 28) {
        g.lineBetween(safeX - 45, y, safeX - 45, y + 14);
        g.lineBetween(safeX + 45, y, safeX + 45, y + 14);
      }
      g.fillStyle(HINT, 0.85);
      g.fillTriangle(safeX - 8, VIEW_H - 34, safeX + 8, VIEW_H - 34, safeX, VIEW_H - 20);
    }

    // Score progress toward the target.
    g.fillStyle(0x0f172a, 0.5);
    g.fillRoundedRect(12, 40, 224, 14, 7);
    g.fillStyle(0xffffff, 0.15);
    g.fillRoundedRect(14, 42, 220, 10, 5);
    const progress = run.progress;
    g.fillStyle(progress >= 1 ? 0x22c55e : 0x38bdf8, 1);
    g.fillRoundedRect(14, 42, Math.max(2, 220 * progress), 10, 5);

    // Remaining time.
    const timeFraction = clamp(run.timeLeftMs / (this.session.level.timeLimitSec * 1000), 0, 1);
    g.fillStyle(0xffffff, 0.15);
    g.fillRoundedRect(14, 58, 220, 6, 3);
    g.fillStyle(timeFraction > 0.3 ? 0x94a3b8 : 0xef4444, 1);
    g.fillRoundedRect(14, 58, Math.max(2, 220 * timeFraction), 6, 3);

    this.speedText?.setText(`SPEED ${run.speed.toFixed(1)}x`);
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const run = session.run;
    this.shell.setChip("level", session.levelLabel());
    this.shell.setChip("score", String(Math.floor(run.score)));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("target", String(run.target));
    this.shell.setChip("time", `${run.timeLeftSec}s`);
    this.shell.setChip("status", session.statusText(this.shell.isPaused()));
    this.shell.setChip("lvlname", `${session.levelIndex} · ${session.level.name}`);
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: MotorcycleResult): void {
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

  private showResult(result: MotorcycleResult): void {
    const title = result.won ? "Mission Clear!" : result.reason === "time" ? "Time Up" : "Crashed";
    const lines: string[] = [
      `Level ${result.level} · ${result.name}`,
      `Score ${result.score} / target ${result.target} · ${result.timeLeftSec}s left`,
    ];
    if (result.cheated) lines.push("Cheat run: best score and campaign progress were not saved.");
    else if (result.best) lines.push("New best score!");
    if (result.campaignComplete) lines.push("Campaign complete - endless levels 101+ are unlocked.");
    else if (result.won && result.endless) lines.push(`Endless ${result.level} cleared.`);

    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101+" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Missions", onClick: () => this.openLevels() });

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { text: line })),
      ),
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
