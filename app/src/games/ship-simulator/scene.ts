/*
 * Phaser view for Ship Simulator. All rules, sailing physics and scoring live
 * in logic.ts/session.ts; this file draws the sea, ship, falling rocks and
 * coins, and turns keyboard, pointer and touch-pad input into the legacy
 * left/right steering. HUD, dialogs, pause and the pad come from GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  MAX_LEVEL,
  SHIP_Y,
  VIEW_H,
  VIEW_W,
  type ShipInput,
  type ShipRun,
  clamp,
  clampLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { ShipSimulatorSession, type ShipResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SEA = 0x0ea5e9;
const WAVE = 0xffffff;
const ROCK = 0x64748b;
const ROCK_DARK = 0x475569;
const COIN = 0xfbbf24;
const COIN_DARK = 0xf59e0b;
const SHIP = 0xffffff;
const SHIP_ACCENT = 0xef4444;
const SHADOW = 0x000000;
const TARGET_BG = 0xffffff;
const TARGET_FILL = 0xfbbf24;
const OVERLAY = 0x020617;
const INK = "#f8fafc";
const HUD_INTERVAL_MS = 100;
const RESULT_DELAY_MS = 420;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface ShipSceneHooks {
  onHelp: () => void;
}

export class ShipSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ShipSceneHooks;
  private readonly session: ShipSimulatorSession;

  private world: Phaser.GameObjects.Container | null = null;
  private seaG: Phaser.GameObjects.Graphics | null = null;
  private obstacleG: Phaser.GameObjects.Graphics | null = null;
  private shipG: Phaser.GameObjects.Graphics | null = null;
  private barG: Phaser.GameObjects.Graphics | null = null;
  private overlayDim: Phaser.GameObjects.Rectangle | null = null;
  private overlayText: Phaser.GameObjects.Text | null = null;
  private introText: Phaser.GameObjects.Text | null = null;
  private coinLayer: Phaser.GameObjects.Container | null = null;
  private readonly coinLabels = new Map<number, Phaser.GameObjects.Text>();

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { left: false, right: false };
  private pointerDown = false;
  private pointerDir = 0;
  private padVisible = false;
  private waveTime = 0;
  private hudAccumulator = 0;

  private resultPending: ShipResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: ShipSceneHooks) {
    super("ship-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShipSimulatorSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.seaG = this.add.graphics();
    this.barG = this.add.graphics();
    this.obstacleG = this.add.graphics();
    this.coinLayer = this.add.container(0, 0);
    this.shipG = this.add.graphics();
    this.overlayDim = this.add
      .rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, OVERLAY, 0.65)
      .setVisible(false);
    this.overlayText = this.add
      .text(VIEW_W / 2, VIEW_H / 2, "", {
        fontFamily: "monospace",
        fontSize: "40px",
        fontStyle: "bold",
        color: INK,
        align: "center",
        lineSpacing: 10,
      })
      .setOrigin(0.5)
      .setAlign("center")
      .setVisible(false);
    this.introText = this.add
      .text(VIEW_W / 2, VIEW_H / 2 - 40, "", {
        fontFamily: "monospace",
        fontSize: "26px",
        fontStyle: "bold",
        color: INK,
        align: "center",
        lineSpacing: 8,
      })
      .setOrigin(0.5)
      .setAlign("center")
      .setVisible(false);

    this.world.add([
      this.seaG,
      this.barG,
      this.obstacleG,
      this.coinLayer,
      this.shipG,
      this.introText,
      this.overlayDim,
      this.overlayText,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.session.start(this.session.unlocked);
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
    this.waveTime += dt;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, this.inputState());
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.keys.left = false;
      this.keys.right = false;
      this.pointerDown = false;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.next();
    this.updateHud();
  }

  jumpToLevel(index: number): void {
    if (!Number.isFinite(index)) return;
    this.closeDialogs();
    this.cancelResult();
    this.session.start(clampLevel(index));
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onHelp();
  }

  showCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const jump = (): void => {
      const index = Math.floor(Number(input.value));
      if (!Number.isFinite(index) || index < 1) return;
      this.shell.hideDialog("cheats");
      this.jumpToLevel(index);
    };

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Solo only. Any cheat disables best-score saving for this run.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          button("Extra life", () => {
            this.session.addLife();
            this.updateHud();
          }),
          button("Skip mission", () => {
            this.shell.hideDialog("cheats");
            this.session.skipLevel();
            this.updateHud();
          }),
          button("Previous level", () => {
            this.shell.hideDialog("cheats");
            this.jumpToLevel(this.session.levelIndex - 1);
          }),
          button("Next level", () => {
            this.shell.hideDialog("cheats");
            this.jumpToLevel(this.session.levelIndex + 1);
          }),
        ),
        h(
          "div",
          { class: "shell-cheats" },
          input,
          button("Load level", jump),
        ),
      ),
    });
  }

  /* -------------------------------- input -------------------------------- */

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
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) return;
    this.pointerDown = true;
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerDown) return;
    this.pointerDir = this.localX(pointer) < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
    this.pointerDir = 0;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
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
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "Enter":
        if (this.shell.isDialogOpen("result")) {
          event.preventDefault();
          if (this.session.phase === "won") this.nextLevel();
          else this.restartLevel();
        }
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
    if (this.shell.consumePress(0, "restart")) this.restartLevel();
  }

  private inputState(): ShipInput {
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
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(130, height * 0.22) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.1, 4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.drawSea();
    this.drawTargetBar();
    this.drawObstacles();
    this.drawShip();
    this.drawOverlay();
    this.syncCoinLabels();
  }

  private drawSea(): void {
    const g = this.seaG;
    if (!g) return;
    g.clear();
    g.fillStyle(SEA, 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.lineStyle(2, WAVE, 0.15);
    for (let i = 0; i < 15; i += 1) {
      const y = (this.waveTime * 40 + i * 40) % VIEW_H;
      g.lineBetween(0, y, VIEW_W, y);
    }
  }

  private drawTargetBar(): void {
    const g = this.barG;
    if (!g) return;
    g.clear();
    const run = this.session.run;
    if (!run) return;
    const frac = clamp(run.score / Math.max(1, run.cfg.targetScore), 0, 1);
    g.fillStyle(TARGET_BG, 0.35);
    g.fillRect(20, 20, 220, 8);
    g.fillStyle(TARGET_FILL, 1);
    g.fillRect(20, 20, 220 * frac, 8);
  }

  private drawObstacles(): void {
    const g = this.obstacleG;
    if (!g) return;
    g.clear();
    const run = this.session.run;
    if (!run) return;
    for (const obs of run.obstacles) {
      const x = obs.x * VIEW_W;
      const y = obs.y * VIEW_H;
      if (y < -40 || y > VIEW_H + 40) continue;
      if (obs.type === "rock") {
        g.fillStyle(ROCK, 1);
        g.fillCircle(x, y, 20);
        g.fillStyle(ROCK_DARK, 1);
        g.fillCircle(x - 6, y - 6, 8);
      } else {
        g.fillStyle(COIN, 1);
        g.fillCircle(x, y, 15);
        g.fillStyle(COIN_DARK, 1);
        g.fillCircle(x, y, 10);
      }
    }
  }

  private drawShip(): void {
    const g = this.shipG;
    if (!g) return;
    g.clear();
    const x = (this.session.run?.shipX ?? 0.5) * VIEW_W;
    const y = SHIP_Y;
    g.fillStyle(SHADOW, 0.2);
    g.fillEllipse(x, y + 25, 50, 16);
    g.fillStyle(SHIP, 1);
    g.fillTriangle(x, y - 30, x - 20, y + 20, x + 20, y + 20);
    g.fillStyle(SHIP_ACCENT, 1);
    g.fillTriangle(x, y - 15, x - 8, y + 10, x + 8, y + 10);
  }

  private drawOverlay(): void {
    const run = this.session.run;
    const intro = this.introText;
    const dim = this.overlayDim;
    const text = this.overlayText;
    if (!intro || !dim || !text) return;
    if (!run) {
      intro.setVisible(false);
      dim.setVisible(false);
      text.setVisible(false);
      return;
    }
    const finished = run.isWin || run.isGameOver;
    if (!finished && run.elapsed < 2) {
      intro
        .setVisible(true)
        .setText(`Level ${this.session.levelIndex} \u00b7 ${run.def.name}\n${run.def.note}`);
    } else {
      intro.setVisible(false);
    }
    if (finished) {
      dim.setVisible(true);
      text.setVisible(true).setText(`${run.isWin ? "LEVEL CLEAR" : "GAME OVER"}\nScore: ${run.score}`);
    } else {
      dim.setVisible(false);
      text.setVisible(false);
    }
  }

  private syncCoinLabels(): void {
    const run: ShipRun | null = this.session.run;
    const active = new Set<number>();
    if (run) {
      for (const obs of run.obstacles) {
        if (obs.type !== "coin") continue;
        active.add(obs.id);
        let label = this.coinLabels.get(obs.id);
        if (!label) {
          label = this.add
            .text(0, 0, "$", { fontFamily: "sans-serif", fontSize: "12px", fontStyle: "bold", color: "#ffffff" })
            .setOrigin(0.5);
          this.coinLayer?.add(label);
          this.coinLabels.set(obs.id, label);
        }
        label.setPosition(obs.x * VIEW_W, obs.y * VIEW_H + 1).setVisible(true);
      }
    }
    for (const [id, label] of this.coinLabels) {
      if (active.has(id)) continue;
      label.destroy();
      this.coinLabels.delete(id);
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const run = session.run;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(run?.score ?? 0));
    this.shell.setChip("target", String(session.level.target.score));
    this.shell.setChip(
      "time",
      String(run ? Math.max(0, Math.ceil(run.cfg.timeLimit - run.elapsed)) : session.level.timeLimitSec),
    );
    this.shell.setChip("lives", String(run?.lives ?? session.level.lives));
    this.shell.setChip("best", String(session.bestScore));
  }

  /* --------------------------------- results --------------------------------- */

  private handleResult(result: ShipResult): void {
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

  private showResult(result: ShipResult): void {
    const endless = result.level > CAMPAIGN_LEVELS;
    const title = result.win
      ? endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} clear`
        : result.campaignComplete
          ? "Campaign complete!"
          : `Level ${result.level} clear`
      : endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} failed`
        : "Mission failed";

    const summary = result.win
      ? `Target ${result.targetScore} reached with score ${result.score} \u00b7 ${result.timeLeftSec}s left \u00b7 ${result.lives} lives.`
      : `Score ${result.score} of target ${result.targetScore}. Try again or replay the mission.`;
    const notes: string[] = [];
    if (result.win) {
      notes.push(
        result.campaignComplete
          ? "Level 100 done. Level 101+ continues with endless missions."
          : "Progress saved. Continue to the next level.",
      );
    } else {
      notes.push("Progress does not advance until the mission succeeds.");
    }
    if (result.best) notes.push("New best score!");
    if (result.cheated) notes.push("Cheats were on: best score was not saved.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.win) {
      actions.push({
        label: result.level === CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: `${summary} ${notes.join(" ")}`,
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
