/*
 * Phaser view for Marble Blast. All rules live in logic.ts/session.ts; this
 * file draws the spiral track, the marble chain and the shooter, and turns
 * pointer, keyboard and touch-pad input into aims and shots.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_H,
  BOARD_W,
  CENTER_X,
  CENTER_Y,
  COLOR_HEX,
  MARBLE_RADIUS,
  MARBLE_SPACING,
  WILD,
  posAt,
  predictHit,
  type CheatKey,
  type FxEvent,
  type MarbleCheats,
  type MarbleModel,
  type PredictedHit,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MarbleBlastSession, type MarbleResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const DANGER = tokenColor("color-warning", "dark") ?? 0xf0b357;

const TRACK = 0x141c33;
const TRACK_EDGE = 0x2b3a63;
const ACCENT = 0x7dd3fc;

const MARBLE_COLORS: number[] = COLOR_HEX.map((hex) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return Number.isFinite(value) ? value : 0x94a3b8;
});

const PAD_CONTROLS = ["left", "right", "fire", "swap", "hint"] as const;
const HUD_INTERVAL_MS = 200;
const AIM_SPEED = 2.4;
const RESULT_DELAY_MS = 350;

export interface MarbleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MarbleBlastScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MarbleSceneHooks;
  private readonly session: MarbleBlastSession;

  private board!: Phaser.GameObjects.Container;
  private trackGfx!: Phaser.GameObjects.Graphics;
  private chainGfx!: Phaser.GameObjects.Graphics;
  private drainGfx!: Phaser.GameObjects.Graphics;
  private shotGfx!: Phaser.GameObjects.Graphics;
  private aimGfx!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Container;
  private toast!: Phaser.GameObjects.Text;

  private viewScale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private padVisible = false;

  private aim = -Math.PI / 2;
  private keyLeft = false;
  private keyRight = false;
  private pointerDown = false;

  private hudAccumulator = 0;
  private lastModel: MarbleModel | null = null;
  private lastFxId = 0;
  private lastNoticeId = 0;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: MarbleResult | null = null;

  constructor(shell: GameShell, hooks: MarbleSceneHooks) {
    super("marble-blast");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MarbleBlastSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.board = this.add.container(0, 0);
    this.trackGfx = this.add.graphics();
    this.chainGfx = this.add.graphics();
    this.fxLayer = this.add.container(0, 0);
    this.drainGfx = this.add.graphics();
    this.shotGfx = this.add.graphics();
    this.aimGfx = this.add.graphics();
    this.toast = this.add
      .text(BOARD_W / 2, 56, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#e2e8f0",
        backgroundColor: "#111827",
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.board.add([
      this.trackGfx,
      this.chainGfx,
      this.fxLayer,
      this.drainGfx,
      this.shotGfx,
      this.aimGfx,
      this.toast,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawTrack();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      window.removeEventListener("blur", this.onBlur);
      this.toastTween?.remove();
      this.resultTimer?.remove(false);
    });

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    if (this.frozen()) {
      this.clearPadPresses();
      this.keyLeft = false;
      this.keyRight = false;
    } else {
      const left = this.keyLeft || this.shell.isControlDown(0, "left");
      const right = this.keyRight || this.shell.isControlDown(0, "right");
      if (left !== right) this.aim += (left ? -1 : 1) * AIM_SPEED * dt;
      this.pollPad();
      this.session.tick(dt);
    }
    this.syncModelEvents();
    this.renderChain();
    this.renderShot();
    this.renderAim();
    this.renderDrain();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.clearPadPresses();
      this.keyLeft = false;
      this.keyRight = false;
      this.pointerDown = false;
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.renderAim();
  }

  restartLevel(): void {
    this.shell.setPaused(false);
    this.closeDialogs();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.pointerDown = false;
    this.aim = -Math.PI / 2;
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.closeDialogs();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.pointerDown = false;
    this.aim = -Math.PI / 2;
    this.session.next();
    this.updateHud();
  }

  cheatState(): MarbleCheats {
    return this.session.model.cheats;
  }

  toggleCheat(key: CheatKey): void {
    this.session.toggleCheat(key);
    this.updateHud();
  }

  cheat(key: "blast" | "pushback" | "skip"): void {
    this.session.cheat(key);
    this.updateHud();
  }

  hint(): void {
    if (this.frozen()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.showToast("No shot available");
      return;
    }
    this.aim = hint.angle;
    this.showToast(hint.pops > 0 ? `Hint: ${hint.pops} match` : "Hint: aim here");
    this.renderAim();
    this.renderShot();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private clearPadPresses(): void {
    for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
  }

  private bindInput(): void {
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    window.addEventListener("blur", this.onBlur);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.max(
      0.1,
      Math.min((width - margin * 2) / BOARD_W, (usableHeight - margin * 2) / BOARD_H),
    );
    this.viewScale = scale;
    this.offsetX = (width - BOARD_W * scale) / 2;
    this.offsetY = (usableHeight - BOARD_H * scale) / 2;
    this.board?.setPosition(this.offsetX, this.offsetY).setScale(scale);
  }

  private toBoard(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.offsetX) / this.viewScale,
      y: (pointer.y - this.offsetY) / this.viewScale,
    };
  }

  /* --------------------------------- input ---------------------------------- */

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const point = this.toBoard(pointer);
    this.aim = Math.atan2(point.y - CENTER_Y, point.x - CENTER_X);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (pointer.rightButtonDown()) {
      this.swap();
      return;
    }
    this.pointerDown = true;
    const point = this.toBoard(pointer);
    this.aim = Math.atan2(point.y - CENTER_Y, point.x - CENTER_X);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.frozen()) return;
    const point = this.toBoard(pointer);
    this.aim = Math.atan2(point.y - CENTER_Y, point.x - CENTER_X);
    this.fire();
  }

  private onBlur = (): void => {
    this.keyLeft = false;
    this.keyRight = false;
    this.pointerDown = false;
  };

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      if (!this.shell.isDialogOpen("help")) this.toggleCheats();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.frozen()) return;
    if (code === "ArrowLeft" || code === "KeyA") {
      event.preventDefault();
      this.keyLeft = true;
    } else if (code === "ArrowRight" || code === "KeyD") {
      event.preventDefault();
      this.keyRight = true;
    } else if (code === "Space") {
      event.preventDefault();
      if (!event.repeat) this.fire();
    } else if (code === "KeyS") {
      event.preventDefault();
      if (!event.repeat) this.swap();
    } else if (code === "KeyK") {
      event.preventDefault();
      if (!event.repeat) this.hint();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowLeft" || event.code === "KeyA") this.keyLeft = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") this.keyRight = false;
  }

  private pollPad(): void {
    for (const control of ["fire", "swap", "hint"] as const) {
      if (!this.shell.consumePress(0, control)) continue;
      if (control === "fire") this.fire();
      else if (control === "swap") this.swap();
      else this.hint();
    }
  }

  private fire(): void {
    if (this.frozen()) return;
    if (this.session.fire(this.aim)) this.updateHud();
  }

  private swap(): void {
    if (this.frozen()) return;
    if (this.session.swap()) this.updateHud();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- rendering ------------------------------- */

  private syncModelEvents(): void {
    const model = this.session.model;
    if (model !== this.lastModel) {
      this.lastModel = model;
      this.lastFxId = 0;
      this.lastNoticeId = 0;
      this.fxLayer.removeAll(true);
      this.drawTrack();
    }
    for (const event of model.fx) {
      if (event.id > this.lastFxId) {
        this.lastFxId = event.id;
        this.spawnFx(event);
      }
    }
    if (model.notice && model.notice.id > this.lastNoticeId) {
      this.lastNoticeId = model.notice.id;
      this.showToast(model.notice.text);
    }
  }

  private drawTrack(): void {
    const g = this.trackGfx;
    g.clear();
    const path = this.session.model.path;
    g.lineStyle(MARBLE_SPACING + 6, TRACK, 1);
    g.beginPath();
    const first = path.points[0];
    if (first) g.moveTo(first.x, first.y);
    for (const point of path.points) g.lineTo(point.x, point.y);
    g.strokePath();

    g.lineStyle(1.5, TRACK_EDGE, 1);
    let distance = 0;
    while (distance < path.total) {
      const a = posAt(path, distance);
      const b = posAt(path, Math.min(path.total, distance + 3));
      g.lineBetween(a.x, a.y, b.x, b.y);
      distance += 12;
    }

    const start = posAt(path, 0);
    g.lineStyle(1.5, TRACK_EDGE, 1);
    g.strokeCircle(start.x, start.y, MARBLE_RADIUS + 3);

    const hole = posAt(path, path.total);
    g.fillStyle(0x05070f, 1);
    g.fillCircle(hole.x, hole.y, 18);
    g.lineStyle(2.5, TRACK_EDGE, 1);
    g.strokeCircle(hole.x, hole.y, 18);
    g.fillStyle(0x0d1426, 1);
    g.fillCircle(hole.x, hole.y, 6);
    g.lineStyle(1.5, TRACK_EDGE, 1);
    g.strokeCircle(hole.x, hole.y, 6);
  }

  private drawMarble(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
    radius: number,
    spin: number,
  ): void {
    if (color === WILD) {
      g.fillStyle(0xeef2ff, 1);
      g.fillCircle(x, y, radius);
      g.lineStyle(1.5, 0x0a0f1e, 1);
      g.strokeCircle(x, y, radius);
      for (let i = 0; i < 3; i += 1) {
        const angle = spin + (i * Math.PI * 2) / 3;
        g.fillStyle(MARBLE_COLORS[i] ?? 0xffffff, 1);
        g.fillCircle(x + Math.cos(angle) * radius * 0.5, y + Math.sin(angle) * radius * 0.5, radius * 0.22);
      }
      return;
    }
    g.fillStyle(MARBLE_COLORS[color] ?? 0x94a3b8, 1);
    g.fillCircle(x, y, radius);
    g.lineStyle(1.5, 0x0a0f1e, 1);
    g.strokeCircle(x, y, radius);
    g.fillStyle(0xffffff, 0.45);
    g.fillCircle(x + Math.cos(spin) * radius * 0.42, y + Math.sin(spin) * radius * 0.42, radius * 0.26);
  }

  private renderChain(): void {
    const g = this.chainGfx;
    g.clear();
    const model = this.session.model;
    for (const ball of model.balls) {
      const p = posAt(model.path, ball.d);
      this.drawMarble(g, p.x, p.y, ball.c, MARBLE_RADIUS, ball.spin);
    }
  }

  private renderShot(): void {
    const g = this.shotGfx;
    g.clear();
    const model = this.session.model;
    const dx = Math.cos(this.aim);
    const dy = Math.sin(this.aim);

    if (model.proj) {
      this.drawMarble(g, model.proj.x, model.proj.y, model.proj.c, MARBLE_RADIUS, model.proj.spin);
    }

    g.lineStyle(8, 0x3a4666, 1);
    g.lineBetween(CENTER_X + dx * 12, CENTER_Y + dy * 12, CENTER_X + dx * 30, CENTER_Y + dy * 30);
    g.fillStyle(0x0d1426, 1);
    g.fillCircle(CENTER_X, CENTER_Y, 16);
    g.lineStyle(2, ACCENT, 1);
    g.strokeCircle(CENTER_X, CENTER_Y, 16);

    this.drawMarble(g, CENTER_X, CENTER_Y, model.cheats.wild ? WILD : model.shots.cur, 9.5, 0);
    this.drawMarble(
      g,
      CENTER_X - dx * 27,
      CENTER_Y - dy * 27,
      model.cheats.wild ? WILD : model.shots.next,
      6.5,
      0,
    );
  }

  private renderAim(): void {
    const g = this.aimGfx;
    g.clear();
    if (this.frozen()) return;
    const model = this.session.model;
    const dx = Math.cos(this.aim);
    const dy = Math.sin(this.aim);
    let end = 108;
    let target: PredictedHit | null = null;
    if (model.cheats.assist) {
      target = predictHit(model, this.aim);
      end = target ? Math.hypot(target.x - CENTER_X, target.y - CENTER_Y) : 300;
    }
    const alpha = model.phase === "aim" ? 0.55 : 0.2;
    this.dashedLine(
      g,
      CENTER_X + dx * 36,
      CENTER_Y + dy * 36,
      CENTER_X + dx * end,
      CENTER_Y + dy * end,
      ACCENT,
      1.5,
      4,
      8,
      alpha,
    );
    if (target) {
      g.lineStyle(1.5, ACCENT, 1);
      this.dashedCircle(g, target.x, target.y, MARBLE_RADIUS + 4);
    }
  }

  private renderDrain(): void {
    const g = this.drainGfx;
    g.clear();
    const model = this.session.model;
    const hole = posAt(model.path, model.path.total);
    const front = model.balls[0];
    const danger = Boolean(front && model.holeD - front.d < 150);
    if (danger) {
      g.lineStyle(2.5, DANGER, 1);
      g.strokeCircle(hole.x, hole.y, 21);
    }
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
    width: number,
    dash: number,
    gap: number,
    alpha = 1,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    g.lineStyle(width, color, alpha);
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      g.lineBetween(x1 + ux * travelled, y1 + uy * travelled, x1 + ux * end, y1 + uy * end);
      travelled = end + gap;
    }
  }

  private dashedCircle(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    radius: number,
  ): void {
    const segments = 24;
    for (let index = 0; index < segments; index += 2) {
      const from = (index / segments) * Math.PI * 2;
      const to = ((index + 1) / segments) * Math.PI * 2;
      g.beginPath();
      g.arc(x, y, radius, from, to);
      g.strokePath();
    }
  }

  private spawnFx(event: FxEvent): void {
    const color = event.c === WILD ? 0xeef2ff : MARBLE_COLORS[event.c] ?? 0xeef2ff;
    const count = event.big ? 8 : 6;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const dot = this.add.circle(
        event.x + Math.cos(angle) * 8,
        event.y + Math.sin(angle) * 8,
        event.big ? 5 : 3.5,
        color,
      );
      this.fxLayer.add(dot);
      this.tweens.add({
        targets: dot,
        x: event.x + Math.cos(angle) * 26,
        y: event.y + Math.sin(angle) * 26,
        alpha: 0,
        scale: 0.4,
        duration: 500,
        ease: "Quad.easeOut",
        onComplete: () => dot.destroy(),
      });
    }
    if (event.score > 0) {
      const text = this.add
        .text(event.x, event.y - 16, `+${event.score}`, {
          fontFamily: "monospace",
          fontSize: "14px",
          fontStyle: "bold",
          color: "#7dd3fc",
        })
        .setOrigin(0.5);
      this.fxLayer.add(text);
      this.tweens.add({
        targets: text,
        y: event.y - 34,
        alpha: 0,
        duration: 700,
        ease: "Quad.easeOut",
        onComplete: () => text.destroy(),
      });
    }
  }

  private showToast(text: string): void {
    if (!text) return;
    this.toast.setText(text).setAlpha(1);
    this.toastTween?.remove();
    this.toastTween = this.tweens.add({
      targets: this.toast,
      alpha: 0,
      delay: 1200,
      duration: 400,
    });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const model = this.session.model;
    this.shell.setChip("level", model.level <= CAMPAIGN_LEVELS ? `${model.level}/${CAMPAIGN_LEVELS}` : `E${model.level - CAMPAIGN_LEVELS}`);
    this.shell.setChip("score", String(model.score));
    this.shell.setChip("best", String(this.session.displayBest));
    this.shell.setChip("left", String(model.balls.length + model.queue.length));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const model = this.session.model;
    if (model.phase === "end") return model.result?.kind === "drain" ? "Drain reached" : "Chain cleared";
    if (model.phase === "clear") return `Next: ${model.level + 1 <= CAMPAIGN_LEVELS ? `Level ${model.level + 1}` : `Endless ${model.level + 1}`}`;
    if (model.phase === "aim") return `Aim · par ${model.par}`;
    return "Firing…";
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: MarbleResult): void {
    this.pendingResult = result;
    if (this.resultTimer) return;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      const pending = this.pendingResult;
      this.pendingResult = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: MarbleResult): void {
    if (this.shell.isDialogOpen()) {
      this.pendingResult = result;
      this.resultTimer?.remove(false);
      this.resultTimer = this.time.delayedCall(300, () => {
        this.resultTimer = null;
        const pending = this.pendingResult;
        this.pendingResult = null;
        if (pending) this.showResult(pending);
      });
      return;
    }
    const note = result.cheated
      ? "Cheat run - the score was not saved."
      : result.best
        ? "New best score!"
        : `Best ${this.session.bestScore}.`;
    const actions: DialogAction[] = [
      { label: "Play again", variant: "primary", onClick: () => this.restartLevel() },
    ];
    this.shell.showDialog("result", {
      title: "Drain reached",
      body: `The chain reached the drain on Level ${result.level}. Score ${result.score}. ${note}`,
      actions,
    });
  }
}
