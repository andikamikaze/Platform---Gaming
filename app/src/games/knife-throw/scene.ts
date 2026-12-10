/*
 * Phaser view for Knife Throw. Rules, timing and campaign state live in
 * logic.ts/session.ts; this file draws the spinning log and the knives and
 * turns pointer, keyboard and touch-pad input into throws.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CENTER_X,
  CENTER_Y,
  KNIFE_LENGTH,
  LAND_Y,
  LIVES,
  LOG_RADIUS,
  THROW_Y,
  TIP_DEPTH,
} from "./logic";
import { KnifeThrowSession, levelLabel, type CheatKey, type KnifeThrowResult } from "./session";

const HUD_INTERVAL_MS = 200;
const RESULT_DELAY_MS = 650;
const HINT_MS = 1800;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;

const BOARD_TOP = 0x2a2118;
const BOARD_BOTTOM = 0x110e0a;
const BOARD_EDGE = 0x3d3125;
const GLOW = 0x3a2c1c;
const LOG_FILL = 0x8b5e34;
const LOG_STROKE = 0x6d4623;
const LOG_RING = 0xa97444;
const LOG_CORE = 0x6b4524;
const LOG_CORE_STROKE = 0x5a381c;
const LOG_DOT = 0xc89b5a;
const GRAIN = 0x7a5228;
const BLADE_FILL = 0xd7dde5;
const BLADE_STROKE = 0x8f9aa8;
const GRIP_PLAYER = 0x4a5568;
const GRIP_PLAYER_STROKE = 0x2d3748;
const GRIP_PRE = 0x6b7280;
const GRIP_PRE_STROKE = 0x4b5563;
const GUARD = 0xb8894b;
const GUARD_STROKE = 0x8b6532;
const BANNER_COLOR = "#f3e7d3";
const AMBER = 0xf59e0b;
const DANGER = 0xe07a5f;

export interface KnifeThrowSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class KnifeThrowScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: KnifeThrowSceneHooks;
  private readonly session: KnifeThrowSession;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private discLayer: Phaser.GameObjects.Container | null = null;
  private stuckLayer: Phaser.GameObjects.Container | null = null;
  private hintGraphics: Phaser.GameObjects.Graphics | null = null;
  private bladeNode: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;

  private boardScale = 1;
  private boardOffsetX = 0;
  private boardOffsetY = 0;

  private padVisible = false;
  private hudAccumulator = 0;
  private stuckSignature = "";
  private hintCenter = 90;
  private hintSize = 360;
  private hintUntil = 0;
  private resultPending: KnifeThrowResult | null = null;
  private resultScheduled = false;

  constructor(shell: GameShell, hooks: KnifeThrowSceneHooks) {
    super("knife-throw");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new KnifeThrowSession({
      onHud: () => this.updateHud(),
      onStick: () => this.showStickFx(),
      onClash: () => this.showClashFx(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardLayer = this.add.container(0, 0);

    const backdrop = this.add.graphics();
    this.drawBackdrop(backdrop);
    this.boardLayer.add(backdrop);

    this.discLayer = this.add.container(CENTER_X, CENTER_Y);
    const log = this.add.graphics();
    this.drawLog(log);
    this.hintGraphics = this.add.graphics();
    this.stuckLayer = this.add.container(0, 0);
    this.discLayer.add([log, this.hintGraphics, this.stuckLayer]);
    this.boardLayer.add(this.discLayer);

    const launch = this.add.graphics();
    launch.fillStyle(0xffffff, 0.25);
    launch.fillCircle(CENTER_X, THROW_Y, 3);
    this.boardLayer.add(launch);

    this.bladeNode = this.add.container(CENTER_X, THROW_Y);
    const blade = this.add.graphics();
    this.drawKnife(blade, GRIP_PLAYER, GRIP_PLAYER_STROKE);
    this.bladeNode.add(blade);
    this.boardLayer.add(this.bladeNode);

    this.fxLayer = this.add.container(0, 0);
    this.boardLayer.add(this.fxLayer);

    this.bannerText = this.add
      .text(CENTER_X, 336, "", {
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        fontSize: "18px",
        fontStyle: "bold",
        color: BANNER_COLOR,
        align: "center",
      })
      .setOrigin(0.5)
      .setStroke("#000000", 3);
    this.boardLayer.add(this.bannerText);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointer, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.resetView();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    if (!this.frozen()) {
      if (this.session.phase === "over") this.session.ambientSpin(dt);
      else this.session.advance(dt);
    }
    this.pollPad();
    this.syncDisc();
    this.syncStuck();
    this.updateBlade();
    this.updateHint();
    this.updateBanner();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetView();
  }

  startOver(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.start(1);
    this.resetView();
  }

  skipLevel(): void {
    this.session.skipLevel();
    this.resetView();
  }

  clearBoard(): void {
    this.session.clearBoard();
    this.resetView();
  }

  cheatOn(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  /** Highlights the widest free arc on the log for a moment. */
  hint(): void {
    if (this.frozen()) return;
    const gap = this.session.hintGap();
    this.hintCenter = gap?.center ?? 90;
    this.hintSize = gap?.size ?? 360;
    this.hintUntil = this.time.now + HINT_MS;
    this.updateHint();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointer, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handlePointer(): void {
    if (this.frozen() || this.session.phase !== "playing") return;
    this.throwKnife();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, select, [contenteditable]")
    ) {
      return;
    }

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyI" || event.code === "KeyK") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (event.code === "Space" || event.code === "Enter" || event.code === "ArrowUp") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.throwKnife();
    }
  }

  private pollPad(): void {
    const throwPress = this.shell.consumePress(0, "throw");
    const hintPress = this.shell.consumePress(0, "hint");
    if (this.frozen()) return;
    if (throwPress) this.throwKnife();
    if (hintPress) this.hint();
  }

  private throwKnife(): void {
    if (this.frozen() || this.session.phase !== "playing") return;
    this.session.submit();
    this.updateHud();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    if (!this.boardLayer) return;
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.min(
      (width - margin * 2) / BOARD_WIDTH,
      (usableHeight - margin * 2) / BOARD_HEIGHT,
    );
    this.boardScale = Math.max(0.1, scale);
    this.boardOffsetX = (width - BOARD_WIDTH * this.boardScale) / 2;
    this.boardOffsetY = (usableHeight - BOARD_HEIGHT * this.boardScale) / 2;
    this.boardLayer.setPosition(this.boardOffsetX, this.boardOffsetY).setScale(this.boardScale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawBackdrop(graphics: Phaser.GameObjects.Graphics): void {
    graphics.fillGradientStyle(BOARD_TOP, BOARD_TOP, BOARD_BOTTOM, BOARD_BOTTOM, 1);
    graphics.fillRoundedRect(2, 2, BOARD_WIDTH - 4, BOARD_HEIGHT - 4, 12);
    graphics.lineStyle(1, BOARD_EDGE, 1);
    graphics.strokeRoundedRect(2, 2, BOARD_WIDTH - 4, BOARD_HEIGHT - 4, 12);
    for (let ring = 5; ring >= 1; ring -= 1) {
      graphics.fillStyle(GLOW, 0.06);
      graphics.fillCircle(CENTER_X, CENTER_Y, LOG_RADIUS + ring * 18);
    }
  }

  private drawLog(graphics: Phaser.GameObjects.Graphics): void {
    graphics.fillStyle(LOG_FILL, 1);
    graphics.fillCircle(0, 0, LOG_RADIUS);
    graphics.lineStyle(3, LOG_STROKE, 1);
    graphics.strokeCircle(0, 0, LOG_RADIUS);
    graphics.lineStyle(2, LOG_RING, 0.55);
    graphics.strokeCircle(0, 0, LOG_RADIUS - 24);
    graphics.fillStyle(LOG_CORE, 1);
    graphics.fillCircle(0, 0, 34);
    graphics.lineStyle(2, LOG_CORE_STROKE, 1);
    graphics.strokeCircle(0, 0, 34);
    graphics.fillStyle(LOG_DOT, 0.8);
    graphics.fillCircle(0, 0, 3);

    // Grain arcs make the spin readable even on levels with no obstacles.
    graphics.lineStyle(1.5, GRAIN, 0.55);
    graphics.beginPath();
    graphics.arc(0, 0, 52, Phaser.Math.DegToRad(-30), Phaser.Math.DegToRad(120));
    graphics.strokePath();
    graphics.beginPath();
    graphics.arc(0, 0, 60, Phaser.Math.DegToRad(150), Phaser.Math.DegToRad(280));
    graphics.strokePath();
  }

  private drawKnife(
    graphics: Phaser.GameObjects.Graphics,
    grip: number,
    gripStroke: number,
  ): void {
    graphics.fillStyle(BLADE_FILL, 1);
    graphics.lineStyle(1, BLADE_STROKE, 1);
    graphics.beginPath();
    graphics.moveTo(0, 0);
    graphics.lineTo(4.2, 12);
    graphics.lineTo(4.2, 26);
    graphics.lineTo(-4.2, 26);
    graphics.lineTo(-4.2, 12);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
    graphics.fillStyle(grip, 1);
    graphics.fillRoundedRect(-4.2, 26, 8.4, KNIFE_LENGTH - 26, 3);
    graphics.lineStyle(1, gripStroke, 1);
    graphics.strokeRoundedRect(-4.2, 26, 8.4, KNIFE_LENGTH - 26, 3);
    graphics.fillStyle(GUARD, 1);
    graphics.fillRoundedRect(-6, 26, 12, 3.5, 1.75);
    graphics.lineStyle(0.8, GUARD_STROKE, 1);
    graphics.strokeRoundedRect(-6, 26, 12, 3.5, 1.75);
  }

  private syncDisc(): void {
    this.discLayer?.setRotation(Phaser.Math.DegToRad(this.session.rot));
  }

  private syncStuck(): void {
    const signature = `${this.session.levelIndex}:${this.session.stuck
      .map((knife) => `${knife.a.toFixed(1)}/${knife.owner}`)
      .join(",")}`;
    if (signature === this.stuckSignature) return;
    this.stuckSignature = signature;
    const layer = this.stuckLayer;
    if (!layer) return;
    layer.removeAll(true);
    for (const knife of this.session.stuck) {
      const radians = Phaser.Math.DegToRad(knife.a);
      const node = this.add.container(
        Math.cos(radians) * TIP_DEPTH,
        Math.sin(radians) * TIP_DEPTH,
      );
      node.setRotation(Phaser.Math.DegToRad(knife.a - 90));
      const graphics = this.add.graphics();
      const player = knife.owner === 0;
      this.drawKnife(graphics, player ? GRIP_PLAYER : GRIP_PRE, player ? GRIP_PLAYER_STROKE : GRIP_PRE_STROKE);
      node.add(graphics);
      layer.add(node);
    }
  }

  private updateBlade(): void {
    const node = this.bladeNode;
    if (!node) return;
    const visible =
      this.session.phase === "playing" && !this.session.hold && !this.frozen();
    node.setVisible(visible);
    if (!visible) return;
    node.setPosition(CENTER_X, THROW_Y + (LAND_Y - THROW_Y) * this.session.flyProgress);
  }

  private updateHint(): void {
    const graphics = this.hintGraphics;
    if (!graphics) return;
    graphics.clear();
    if (this.time.now >= this.hintUntil) return;
    const inset = Math.min(4, this.hintSize / 4);
    const start = Phaser.Math.DegToRad(this.hintCenter - this.hintSize / 2 + inset);
    const end = Phaser.Math.DegToRad(this.hintCenter + this.hintSize / 2 - inset);
    graphics.lineStyle(3, AMBER, 0.9);
    graphics.beginPath();
    graphics.arc(0, 0, LOG_RADIUS + 10, start, end);
    graphics.strokePath();
  }

  private updateBanner(): void {
    const banner = this.bannerText;
    if (!banner) return;
    banner.setText(this.session.banner);
    banner.setVisible(Boolean(this.session.banner));
  }

  /* ----------------------------------- FX ------------------------------------ */

  private spawnRing(x: number, y: number, color: number): void {
    const ring = this.add.graphics();
    ring.lineStyle(3, color, 1);
    ring.strokeCircle(0, 0, 4);
    ring.setPosition(x, y);
    this.fxLayer?.add(ring);
    this.tweens.add({
      targets: ring,
      scale: 5,
      alpha: 0,
      duration: 380,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  private showStickFx(): void {
    this.spawnRing(CENTER_X, LAND_Y + 18, AMBER);
  }

  private showClashFx(): void {
    this.spawnRing(CENTER_X, LAND_Y, DANGER);
    const node = this.add.container(CENTER_X, LAND_Y);
    const graphics = this.add.graphics();
    this.drawKnife(graphics, GRIP_PLAYER, GRIP_PLAYER_STROKE);
    node.add(graphics);
    this.fxLayer?.add(node);
    this.tweens.add({
      targets: node,
      y: LAND_Y + 220,
      angle: 260,
      alpha: 0,
      duration: 700,
      ease: "Cubic.easeIn",
      onComplete: () => node.destroy(),
    });
  }

  /* ---------------------------------- result --------------------------------- */

  private cancelResult(): void {
    this.resultPending = null;
  }

  private handleResult(result: KnifeThrowResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: KnifeThrowResult): void {
    const parts = [
      `Level ${result.level} \u00b7 ${result.score} knives \u00b7 Best ${this.session.bestScore}.`,
    ];
    if (result.best) parts.push("New best score!");
    else if (result.cheated) parts.push("Cheat run - best score not saved.");
    const actions: DialogAction[] = [
      { label: "Replay level", onClick: () => this.restartLevel() },
      { label: "Start over", variant: "primary", onClick: () => this.startOver() },
    ];
    this.shell.showDialog("result", { title: "Game over", body: parts.join(" "), actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip(
      "lives",
      session.cheats.lives
        ? "\u221e"
        : "\u2665".repeat(session.lives) + "\u2661".repeat(Math.max(0, LIVES - session.lives)),
    );
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("knives", `${session.stuckCount}/${session.need}`);
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    if (this.shell.isPaused()) return "Paused";
    if (session.phase === "over") return "Game over";
    if (session.pendingAuto) return "Aiming\u2026";
    if (session.hold) return `Level ${session.levelIndex}`;
    if (session.flying) return "\u2026";
    return "Your turn";
  }

  private resetView(): void {
    this.stuckSignature = "";
    this.hintUntil = 0;
    this.updateHud();
    this.syncStuck();
    this.updateBlade();
    this.updateBanner();
  }
}
