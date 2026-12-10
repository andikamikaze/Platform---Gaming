/*
 * Phaser view for Golf Mini. Rules, physics and campaign state live in
 * logic.ts/session.ts; this file draws the course and turns pointer, keyboard
 * and touch-pad input into putts.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { BALL_R, VIEW_H_VISIBLE, VIEW_W, VIEW_Y, type Vec } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { GolfSession, type GolfCheatKey, type GolfResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;

const FAIR = 0x14532d;
const FAIR_EDGE = 0x052e16;
const WALL = 0xe2e8f0;
const WATER = 0x2563eb;
const WAVE = 0xdbeafe;
const SAND = 0xd6b25e;
const CUP = 0x0b1020;
const FLAG = 0xef4444;
const INK = 0x0f172a;
const BALL = 0xf8fafc;
const AIM = 0xfde047;
const METER_BG = 0x1f2a55;
const METER_EDGE = 0x8792c8;

const HUD_INTERVAL_MS = 150;
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

export interface GolfSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class GolfMiniScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: GolfSceneHooks;
  private readonly session: GolfSession;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private courseLayer: Phaser.GameObjects.Container | null = null;
  private ballGraphics: Phaser.GameObjects.Graphics | null = null;
  private aimGraphics: Phaser.GameObjects.Graphics | null = null;
  private meterGraphics: Phaser.GameObjects.Graphics | null = null;
  private meterValue: Phaser.GameObjects.Text | null = null;

  private boardScale = 1;
  private boardOffsetX = 0;
  private boardOffsetY = 0;

  private padVisible = false;
  private padCharging = false;
  private padRepeat = new Map<string, number>();
  private hudAccumulator = 0;
  private lastStaticKey = "";

  constructor(shell: GameShell, hooks: GolfSceneHooks) {
    super("golf-mini");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new GolfSession({
      onHud: () => this.updateHud(),
      onLevelEnd: (result) => this.handleLevelEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardLayer = this.add.container(0, 0);
    this.courseLayer = this.add.container(0, 0);
    this.ballGraphics = this.add.graphics();
    this.aimGraphics = this.add.graphics();
    this.meterGraphics = this.add.graphics();
    this.meterValue = this.add
      .text(14, 338, "0", { fontFamily: MONO, fontSize: "11px", color: "#9ca3af" })
      .setOrigin(0.5, 0.5);
    this.boardLayer.add([
      this.courseLayer,
      this.ballGraphics,
      this.aimGraphics,
      this.meterGraphics,
      this.meterValue,
    ]);

    this.drawMeterLabels();

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawStatic(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad(delta);
    if (!this.frozen()) this.session.advance(dt);
    this.drawStatic();
    this.redrawBall();
    this.redrawAim();
    this.redrawMeter();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.session.charging = false;
      this.session.power = 0;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
  }

  get cheats(): Readonly<GolfSession["cheats"]> {
    return this.session.cheats;
  }

  toggleCheat(key: GolfCheatKey): void {
    this.session.toggleCheat(key);
  }

  cheatSkip(): void {
    this.closeDialogs();
    this.session.cheatSkip();
  }

  cheatSink(): void {
    this.session.cheatSink();
  }

  cheatReset(): void {
    this.session.cheatReset();
  }

  useHint(): void {
    if (this.frozen() || !this.session.canAim) return;
    this.session.hint();
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.min(
      (width - margin * 2) / VIEW_W,
      (usableHeight - margin * 2) / VIEW_H_VISIBLE,
    );
    this.boardScale = Math.max(0.1, scale);
    this.boardOffsetX = (width - VIEW_W * this.boardScale) / 2;
    this.boardOffsetY = (usableHeight - VIEW_H_VISIBLE * this.boardScale) / 2;
    this.boardLayer
      ?.setPosition(this.boardOffsetX, this.boardOffsetY - VIEW_Y * this.boardScale)
      .setScale(this.boardScale);
  }

  private toBoard(pointer: Phaser.Input.Pointer): Vec {
    return {
      x: (pointer.x - this.boardOffsetX) / this.boardScale,
      y: (pointer.y - this.boardOffsetY) / this.boardScale + VIEW_Y,
    };
  }

  /* --------------------------------- input ---------------------------------- */

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen() || pointer.rightButtonDown()) return;
    this.aimAt(this.toBoard(pointer));
    this.session.startCharge();
    this.updateHud();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    this.aimAt(this.toBoard(pointer));
  }

  private handlePointerUp(): void {
    if (!this.session.charging) return;
    this.session.releaseCharge();
    this.updateHud();
  }

  private aimAt(point: Vec): void {
    if (!this.session.canAim) return;
    const ball = this.session.ball;
    const dx = point.x - ball.x;
    const dy = point.y - ball.y;
    if (Math.hypot(dx, dy) < 5) return;
    this.session.setAim((Math.atan2(dy, dx) * 180) / Math.PI);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, select, [contenteditable]")
    ) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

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
    if (event.code === "KeyI") {
      event.preventDefault();
      this.useHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }

    if (this.frozen()) return;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      event.preventDefault();
      this.session.adjustAim(-4);
      this.updateHud();
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      event.preventDefault();
      this.session.adjustAim(4);
      this.updateHud();
      return;
    }
    if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.session.adjustPower(0.05);
      this.updateHud();
      return;
    }
    if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.session.adjustPower(-0.05);
      this.updateHud();
      return;
    }
    if ((event.code === "Space" || event.code === "Enter") && !event.repeat) {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.session.startCharge();
      return;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code !== "Space" && event.code !== "Enter") return;
    if (!this.session.charging) return;
    event.preventDefault();
    this.session.releaseCharge();
    this.updateHud();
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["left", "right", "up", "down"]);
    for (const control of ["left", "right", "up", "down", "hint", "putt"]) {
      if (control === "putt") {
        const down = this.shell.isControlDown(0, "putt");
        if (down && !this.padCharging) {
          this.padCharging = true;
          this.session.startCharge();
        } else if (!down && this.padCharging) {
          this.padCharging = false;
          this.session.releaseCharge();
          this.updateHud();
        }
        continue;
      }
      const pressed = this.shell.consumePress(0, control);
      const down = this.shell.isControlDown(0, control);
      if (pressed) {
        this.actPad(control);
        if (repeatable.has(control)) this.padRepeat.set(control, 280);
      } else if (down && repeatable.has(control)) {
        const remaining = (this.padRepeat.get(control) ?? 0) - delta;
        if (remaining <= 0) {
          this.actPad(control);
          this.padRepeat.set(control, 90);
        } else {
          this.padRepeat.set(control, remaining);
        }
      } else if (!down) {
        this.padRepeat.delete(control);
      }
    }
  }

  private actPad(control: string): void {
    switch (control) {
      case "left":
        this.session.adjustAim(-4);
        break;
      case "right":
        this.session.adjustAim(4);
        break;
      case "up":
        this.session.adjustPower(0.05);
        break;
      case "down":
        this.session.adjustPower(-0.05);
        break;
      case "hint":
        this.session.hint();
        break;
      default:
        break;
    }
    this.updateHud();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* --------------------------------- panels --------------------------------- */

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

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  private handleLevelEnd(result: GolfResult): void {
    this.updateHud();
    this.showResult(result);
  }

  private showResult(result: GolfResult): void {
    const title = result.cleared ? "Level cleared!" : "Level failed";
    const lines: string[] = [
      `Level ${result.level} "${result.name}" - ${result.strokes} stroke${result.strokes === 1 ? "" : "s"} (par ${result.par}, target ${result.target}).`,
      `Rival ${result.rivalName} target: ${result.rivalTarget}.`,
      `Wind ${result.windX},${result.windY} \u00b7 Cup R ${result.cupR} \u00b7 Friction x${result.friction}.`,
    ];
    if (result.cleared) {
      lines.push(result.beatAi ? "You beat the rival target!" : "Cleared, but the rival target was tougher.");
      if (result.best) lines.push("New best score for this hole!");
      if (result.campaignComplete) lines.push("Milestone: level 100 cleared! 101+ is endless.");
    } else {
      lines.push("Level not cleared. Retry to advance.");
    }
    if (result.assisted) lines.push("Hint used.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({
        label: this.session.endless ? "Next hole" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { class: "shell-cheat-note", text: line })),
      ),
      actions,
    });
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawStatic(force = false): void {
    const layer = this.courseLayer;
    if (!layer) return;
    const key = `${this.session.levelIndex}|${this.session.level.arena.cupR}`;
    if (!force && key === this.lastStaticKey) return;
    this.lastStaticKey = key;
    layer.removeAll(true);

    const hole = this.session.level.hole;
    const cupR = this.session.level.arena.cupR;
    const graphics = this.add.graphics();

    const points = hole.poly.map((point) => new Phaser.Math.Vector2(point[0], point[1]));
    graphics.fillStyle(FAIR, 1);
    graphics.lineStyle(4, FAIR_EDGE, 1);
    graphics.fillPoints(points, true);
    graphics.strokePoints(points, true);

    graphics.fillStyle(SAND, 0.95);
    for (const rect of hole.sand) graphics.fillRect(rect[0], rect[1], rect[2], rect[3]);

    for (const rect of hole.water) {
      graphics.fillStyle(WATER, 0.9);
      graphics.fillRect(rect[0], rect[1], rect[2], rect[3]);
      graphics.lineStyle(1.6, WAVE, 0.4);
      graphics.lineBetween(rect[0] + 8, rect[1] + rect[3] * 0.4, rect[0] + rect[2] - 8, rect[1] + rect[3] * 0.4);
    }

    graphics.lineStyle(5, WALL, 1);
    for (const wall of hole.walls) graphics.lineBetween(wall[0], wall[1], wall[2], wall[3]);

    graphics.fillStyle(BALL, 0.5);
    graphics.fillCircle(hole.tee.x, hole.tee.y, 3);

    graphics.fillStyle(CUP, 1);
    graphics.fillCircle(hole.cup.x, hole.cup.y, cupR);
    graphics.lineStyle(1.5, 0xf8fafc, 1);
    graphics.strokeCircle(hole.cup.x, hole.cup.y, cupR);
    graphics.lineStyle(2, 0xf8fafc, 1);
    graphics.lineBetween(hole.cup.x, hole.cup.y - 4, hole.cup.x, hole.cup.y - 30);
    graphics.fillStyle(FLAG, 1);
    graphics.fillTriangle(
      hole.cup.x,
      hole.cup.y - 30,
      hole.cup.x + 16,
      hole.cup.y - 24,
      hole.cup.x,
      hole.cup.y - 18,
    );
    layer.add(graphics);

    layer.add(
      this.add
        .text(280, 78, `L${this.session.levelIndex}: ${this.session.level.name}`, {
          fontFamily: MONO,
          fontSize: "12px",
          color: "#d1fae5",
        })
        .setOrigin(0.5),
    );
  }

  private drawMeterLabels(): void {
    const layer = this.boardLayer;
    if (!layer) return;
    const style = { fontFamily: MONO, fontSize: "11px", color: "#9ca3af" } as const;
    layer.add(this.add.text(14, 112, "Pwr", style).setOrigin(0.5));
    layer.add(this.add.text(14, 364, "HOLD & RELEASE", { ...style, fontSize: "9px", color: "#6b7280" }).setOrigin(0, 0.5));
  }

  private redrawBall(): void {
    const graphics = this.ballGraphics;
    if (!graphics) return;
    graphics.clear();
    const ball = this.session.ball;
    graphics.fillStyle(BALL, 1);
    graphics.fillCircle(ball.x, ball.y, BALL_R);
    graphics.lineStyle(1.2, INK, 1);
    graphics.strokeCircle(ball.x, ball.y, BALL_R);
  }

  private redrawAim(): void {
    const graphics = this.aimGraphics;
    if (!graphics) return;
    graphics.clear();
    if (!this.session.canAim || this.frozen()) return;
    const ball = this.session.ball;
    const angle = (this.session.aimAngle * Math.PI) / 180;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const length = 26 + 40 * (this.session.charging ? this.session.power : 0);
    const start = 10;
    const end = start + length;
    graphics.lineStyle(2.5, AIM, 1);
    graphics.lineBetween(ball.x + ux * start, ball.y + uy * start, ball.x + ux * end, ball.y + uy * end);
    graphics.fillStyle(AIM, 1);
    graphics.fillTriangle(
      ball.x + ux * (end - 8) - uy * 6,
      ball.y + uy * (end - 8) + ux * 6,
      ball.x + ux * (end + 6),
      ball.y + uy * (end + 6),
      ball.x + ux * (end - 8) + uy * 6,
      ball.y + uy * (end - 8) - ux * 6,
    );
  }

  private redrawMeter(): void {
    const graphics = this.meterGraphics;
    if (!graphics) return;
    graphics.clear();
    graphics.fillStyle(METER_BG, 1);
    graphics.lineStyle(1.5, METER_EDGE, 1);
    graphics.fillRoundedRect(6, 120, 16, 200, 4);
    graphics.strokeRoundedRect(6, 120, 16, 200, 4);
    const power = this.session.power;
    if (power > 0) {
      const color = power < 0.5 ? 0xa3e635 : power < 0.8 ? 0xfbbf24 : 0xf87171;
      graphics.fillStyle(color, 1);
      graphics.fillRect(8.5, 318 - 194 * power, 11, 194 * power);
    }
    this.meterValue?.setText(String(Math.round(power * 100)));
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("par", String(session.level.par));
    this.shell.setChip("target", String(session.level.targetStrokes));
    this.shell.setChip("strokes", String(session.strokes));
    this.shell.setChip("rival", `${session.level.ai.name} (${session.level.ai.target})`);
    this.shell.setChip("wind", `${session.level.arena.windX},${session.level.arena.windY}`);
    const best = session.best;
    this.shell.setChip("best", best === null ? "\u2013" : String(best));
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setChip(
      "status",
      session.message.length > 42 ? `${session.message.slice(0, 41)}\u2026` : session.message,
    );
  }
}
