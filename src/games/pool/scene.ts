/*
 * Phaser view for Pool. Rules, physics and campaign state live in
 * logic.ts/session.ts; this file draws the table and turns pointer, keyboard
 * and touch-pad input into shots.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameMenuData } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BALL_COLORS,
  BR,
  FOUL_MAX,
  H,
  POCKETS,
  PR,
  W,
  WALL,
  clamp,
  findBestShot,
  groupLabel,
  groupOfSeat,
  inGroup,
  isStripe,
  raycast,
  type Ball,
  type Vec,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { PoolOnline } from "./online";
import { PoolSession, type PoolMode, type PoolRoundResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;

const RAIL = 0x0c3b2e;
const RAIL_EDGE = 0x07130d;
const FELT = 0x1a7a5c;
const FELT_DARK = 0x14624a;
const POCKET = 0x07130d;
const CUE_EDGE = 0xcbd5e1;
const AIM = 0xf8fafc;
const AMBER = 0xf59e0b;

const HUD_INTERVAL_MS = 150;
const RESULT_DELAY_MS = 700;
const FONT = "monospace";

type HeldKey = "rotL" | "rotR" | "powU" | "powD" | "fine";

export interface PoolSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

interface AimState {
  angle: number;
  power: number;
  visible: boolean;
  init: boolean;
}

export class PoolScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PoolSceneHooks;
  readonly session: PoolSession;
  online: PoolOnline | null = null;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private tableGfx: Phaser.GameObjects.Graphics | null = null;
  private ballGfx: Phaser.GameObjects.Graphics | null = null;
  private aimGfx: Phaser.GameObjects.Graphics | null = null;
  private labelLayer: Phaser.GameObjects.Container | null = null;
  private labels: Phaser.GameObjects.Text[] = [];

  private boardScale = 1;
  private boardX = 0;
  private boardY = 0;

  private aim: AimState = { angle: 0, power: 0.5, visible: false, init: false };
  private held: Record<HeldKey, boolean> = { rotL: false, rotR: false, powU: false, powD: false, fine: false };
  private dragging = false;
  private dragMoved = false;
  private dragType = "mouse";
  private downPoint: Vec | null = null;
  private padVisible = false;
  private padRepeat = new Map<string, number>();
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private hudAccumulator = 0;
  private resultPending: PoolRoundResult | null = null;
  private resultScheduled = false;

  constructor(shell: GameShell, hooks: PoolSceneHooks) {
    super("pool");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PoolSession({
      onHud: () => this.updateHud(),
      onEnd: (result) => this.handleEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardLayer = this.add.container(0, 0);
    this.tableGfx = this.add.graphics();
    this.ballGfx = this.add.graphics();
    this.aimGfx = this.add.graphics();
    this.labelLayer = this.add.container(0, 0);
    this.boardLayer.add([this.tableGfx, this.ballGfx, this.aimGfx, this.labelLayer]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawTable();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.aiTimer = null;
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      window.removeEventListener("blur", this.onBlur);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad(delta);
    if (!this.frozen()) {
      if (this.online) this.online.update();
      else this.session.advance(dt);
      this.applyHeldAim(dt);
    }
    this.renderBalls();
    this.renderAim();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
    this.scheduleAi();
  }

  /* ------------------------------- public API ------------------------------- */

  setOnline(online: PoolOnline): void {
    this.online = online;
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.aiTimer?.remove(false);
      this.aiTimer = null;
      this.scene.pause();
    } else {
      this.scene.resume();
      this.scheduleAi();
    }
  }

  restartLevel(): void {
    if (this.online) return;
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.session.restart();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  nextLevel(): void {
    if (this.online) return;
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.session.next();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  /** Cheat: snap the aim to the best available pot. */
  autoAim(): boolean {
    const shot = this.session.hint();
    if (!shot) return false;
    this.aim = { angle: shot.angle, power: shot.power, visible: true, init: true };
    return true;
  }

  get cheats(): PoolSession["cheats"] {
    return this.session.cheats;
  }

  toggleCheat(key: "guide" | "slow" | "noFoul"): boolean {
    return this.session.toggleCheat(key);
  }

  cheatPot(): void {
    if (this.session.cheatPot()) this.updateHud();
  }

  cheatWin(): void {
    if (this.session.cheatWin()) this.updateHud();
  }

  resetFouls(): void {
    this.session.resetFouls();
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.shell.isPassDeviceOpen() ||
      this.shell.isRoomLobbyOpen()
    );
  }

  private canAim(): boolean {
    if (this.frozen()) return false;
    if (this.online) {
      const state = this.online.state;
      return state.phase === "aim" && state.turn === this.online.seat;
    }
    return this.session.canAim;
  }

  private balls(): Ball[] {
    return this.online ? this.online.state.balls : this.session.currentBalls;
  }

  private clearAiTimer(): void {
    if (this.aiTimer) {
      this.aiTimer.remove(false);
      this.aiTimer = null;
    }
  }

  private scheduleAi(): void {
    const active = this.session.needsAi && !this.frozen();
    if (active) {
      if (!this.aiTimer) {
        this.aiTimer = this.time.delayedCall(900, () => {
          this.aiTimer = null;
          if (!this.session.needsAi || this.frozen()) {
            this.scheduleAi();
            return;
          }
          if (this.session.botShoot()) this.updateHud();
        });
      }
      return;
    }
    this.clearAiTimer();
  }

  private resetAim(): void {
    this.aim = { angle: 0, power: 0.5, visible: false, init: false };
    this.held = { rotL: false, rotR: false, powU: false, powD: false, fine: false };
    this.dragging = false;
    this.dragMoved = false;
    this.downPoint = null;
  }

  private begin(mode: PoolMode, level: number): void {
    this.clearAiTimer();
    this.session.start(mode, level);
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  menuData(): GameMenuData {
    const unlocked = this.session.levelIndex;
    const actions: GameMenuData["actions"] = [];
    if (unlocked > 1) {
      actions.push({
        id: "continue",
        label: `Continue L${unlocked}`,
        primary: true,
        onSelect: () => this.begin("solo", unlocked),
      });
      actions.push({ id: "solo-1", label: "Solo from L1", onSelect: () => this.begin("solo", 1) });
    } else {
      actions.push({
        id: "solo",
        label: "Play solo",
        primary: true,
        onSelect: () => this.begin("solo", 1),
      });
    }
    actions.push({ id: "bot", label: "Vs bot", onSelect: () => this.begin("bot", unlocked) });
    actions.push({ id: "help", label: "How to play", keepOpen: true, onSelect: () => this.hooks.onHelp() });

    return {
      eyebrow: "Casual",
      title: "Pool - mini 8-ball",
      tagline:
        "100-level campaign plus endless from 101. Pot every ball in your group, then the 8-ball before the shot limit runs out.",
      badges: ["Solo", "Vs Bot", "Room"],
      stats: [
        { label: "LEVEL", value: String(unlocked) },
        { label: "BEST", value: String(this.session.bestLevel ?? 0) },
      ],
      actions,
      note: "Solo: stripes jadi penghalang. Foul karena scratch atau memotong stripe.",
    };
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.min((width - margin * 2) / W, (usableHeight - margin * 2) / H);
    this.boardScale = Math.max(0.1, scale);
    this.boardX = (width - W * this.boardScale) / 2;
    this.boardY = (usableHeight - H * this.boardScale) / 2;
    this.boardLayer?.setPosition(this.boardX, this.boardY).setScale(this.boardScale);
  }

  private toBoard(pointer: Phaser.Input.Pointer): Vec {
    return {
      x: (pointer.x - this.boardX) / this.boardScale,
      y: (pointer.y - this.boardY) / this.boardScale,
    };
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawTable(): void {
    const g = this.tableGfx;
    if (!g) return;
    g.clear();
    g.fillStyle(RAIL, 1);
    g.fillRoundedRect(0, 0, W, H, 16);
    g.fillStyle(FELT, 1);
    g.fillRoundedRect(WALL - 3, WALL - 3, W - 2 * WALL + 6, H - 2 * WALL + 6, 10);
    g.fillStyle(FELT_DARK, 1);
    g.fillRoundedRect(WALL + 1, WALL + 1, W - 2 * WALL - 2, H - 2 * WALL - 2, 8);
    g.fillStyle(FELT, 1);
    g.fillRoundedRect(WALL + 3, WALL + 3, W - 2 * WALL - 6, H - 2 * WALL - 6, 7);

    g.lineStyle(1.5, 0xffffff, 0.09);
    g.lineBetween(WALL + 60, WALL + 3, WALL + 60, H - WALL - 3);
    g.fillStyle(0xffffff, 0.16);
    g.fillCircle(WALL + 60, H / 2, 2);

    for (const pocket of POCKETS) {
      g.fillStyle(POCKET, 1);
      g.fillCircle(pocket.x, pocket.y, PR);
      g.lineStyle(2, RAIL_EDGE, 1);
      g.strokeCircle(pocket.x, pocket.y, PR);
    }
  }

  private renderBalls(): void {
    const g = this.ballGfx;
    if (!g) return;
    g.clear();
    const balls = this.balls();
    for (const ball of balls) this.drawBall(g, ball);
    this.syncLabels(balls);
  }

  private drawBall(g: Phaser.GameObjects.Graphics, ball: Ball): void {
    g.fillStyle(0x000000, 0.22);
    g.fillCircle(ball.x + 1.2, ball.y + 1.6, BR);
    if (ball.n === 0) {
      g.fillStyle(0xf8fafc, 1);
      g.fillCircle(ball.x, ball.y, BR);
      g.lineStyle(1, CUE_EDGE, 1);
      g.strokeCircle(ball.x, ball.y, BR);
      g.fillStyle(0xb91c1c, 1);
      g.fillCircle(ball.x, ball.y, 1.8);
      return;
    }
    if (isStripe(ball.n)) {
      g.fillStyle(0xf8fafc, 1);
      g.fillCircle(ball.x, ball.y, BR);
      const half = 4.1;
      const chord = Math.sqrt(BR * BR - half * half);
      g.fillStyle(colorOf(ball.n), 1);
      g.fillRect(ball.x - chord, ball.y - half, chord * 2, half * 2);
    } else {
      g.fillStyle(ball.n === 8 ? 0x111827 : colorOf(ball.n), 1);
      g.fillCircle(ball.x, ball.y, BR);
    }
    g.lineStyle(1, 0x06110c, 1);
    g.strokeCircle(ball.x, ball.y, BR);
    if (ball.n !== 8) {
      g.fillStyle(0xf8fafc, 1);
      g.fillCircle(ball.x, ball.y, 4.1);
    }
  }

  private syncLabels(balls: readonly Ball[]): void {
    const layer = this.labelLayer;
    if (!layer) return;
    while (this.labels.length < balls.length) {
      const text = this.add
        .text(0, 0, "", { fontFamily: FONT, fontSize: "7px", fontStyle: "bold", color: "#0f172a" })
        .setOrigin(0.5);
      layer.add(text);
      this.labels.push(text);
    }
    balls.forEach((ball, index) => {
      const label = this.labels[index];
      if (!label) return;
      const show = ball.n !== 0;
      label.setVisible(show);
      if (!show) return;
      label.setText(String(ball.n)).setPosition(ball.x, ball.y + 0.4);
      label.setColor(ball.n === 8 ? "#f8fafc" : "#0f172a");
    });
    for (let index = balls.length; index < this.labels.length; index += 1) {
      this.labels[index]?.setVisible(false);
    }
  }

  private renderAim(): void {
    const g = this.aimGfx;
    if (!g) return;
    g.clear();
    if (!this.aim.visible || !this.canAim()) return;
    const cue = this.balls().find((ball) => ball.n === 0);
    if (!cue) return;
    const dx = Math.cos(this.aim.angle);
    const dy = Math.sin(this.aim.angle);
    const sx = cue.x + dx * (BR + 2);
    const sy = cue.y + dy * (BR + 2);

    if (!this.online && this.session.cheats.guide) {
      const cast = raycast(cue, { x: dx, y: dy }, this.balls());
      this.dashedLine(g, sx, sy, cast.x, cast.y, AIM, 2, 6, 5);
      g.lineStyle(1.5, AIM, 0.8);
      g.strokeCircle(cast.x, cast.y, BR);
      if (cast.ball) {
        let ux = cast.ball.x - cast.x;
        let uy = cast.ball.y - cast.y;
        const length = Math.hypot(ux, uy) || 1;
        ux /= length;
        uy /= length;
        g.lineStyle(2, AMBER, 0.9);
        g.lineBetween(cast.ball.x, cast.ball.y, cast.ball.x + ux * 36, cast.ball.y + uy * 36);
      }
    } else {
      const length = 40 + this.aim.power * 120;
      this.dashedLine(g, sx, sy, cue.x + dx * length, cue.y + dy * length, AIM, 2, 8, 5);
      g.fillStyle(AIM, 1);
      g.fillCircle(cue.x + dx * length, cue.y + dy * length, 3);
    }

    g.fillStyle(0xffffff, 0.16);
    g.fillRoundedRect(WALL, H - 9, W - 2 * WALL, 4, 2);
    g.fillStyle(AMBER, 1);
    g.fillRoundedRect(WALL, H - 9, (W - 2 * WALL) * this.aim.power, 4, 2);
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
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    g.lineStyle(width, color, 1);
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      g.lineBetween(x1 + ux * travelled, y1 + uy * travelled, x1 + ux * end, y1 + uy * end);
      travelled = end + gap;
    }
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    window.addEventListener("blur", this.onBlur);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    const point = this.toBoard(pointer);
    if (point.x < 0 || point.y < 0 || point.x > W || point.y > H) return;
    this.dragging = true;
    this.dragMoved = false;
    this.dragType = pointer.wasTouch ? "touch" : "mouse";
    this.downPoint = point;
    this.aimFromPoint(point, true);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    const point = this.toBoard(pointer);
    if (this.dragging) {
      if (this.downPoint && Math.hypot(point.x - this.downPoint.x, point.y - this.downPoint.y) > 6) {
        this.dragMoved = true;
      }
      this.aimFromPoint(point, true);
    } else if (!pointer.wasTouch) {
      this.aimFromPoint(point, false);
    }
  }

  private onPointerUp(): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.canAim() && (this.dragType === "mouse" || this.dragMoved)) this.fire();
  }

  private aimFromPoint(point: Vec, withPower: boolean): void {
    const cue = this.balls().find((ball) => ball.n === 0);
    if (!cue) return;
    const dx = point.x - cue.x;
    const dy = point.y - cue.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 2) return;
    this.aim.angle = Math.atan2(dy, dx);
    this.aim.init = true;
    if (withPower) this.aim.power = clamp((distance - 10) / 170, 0.05, 1);
    this.aim.visible = true;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.frozen()) return;
    if (code === "KeyI") {
      event.preventDefault();
      this.useHint();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "ShiftLeft" || code === "ShiftRight") {
      this.held.fine = true;
      return;
    }
    if (!this.session.canAim) return;
    const map: Record<string, HeldKey | undefined> = {
      ArrowLeft: "rotL",
      KeyA: "rotL",
      ArrowRight: "rotR",
      KeyD: "rotR",
      ArrowUp: "powU",
      KeyW: "powU",
      ArrowDown: "powD",
      KeyS: "powD",
    };
    const key = map[code];
    if (key) {
      event.preventDefault();
      this.held[key] = true;
      this.ensureAim();
      this.aim.visible = true;
      return;
    }
    if (code === "Space" || code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.fire();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.held.fine = false;
    const map: Record<string, HeldKey | undefined> = {
      ArrowLeft: "rotL",
      KeyA: "rotL",
      ArrowRight: "rotR",
      KeyD: "rotR",
      ArrowUp: "powU",
      KeyW: "powU",
      ArrowDown: "powD",
      KeyS: "powD",
    };
    const key = map[event.code];
    if (key) this.held[key] = false;
  }

  private readonly onBlur = (): void => {
    this.held = { rotL: false, rotR: false, powU: false, powD: false, fine: false };
  };

  private applyHeldAim(dt: number): void {
    if (!this.canAim()) return;
    let rotate = 0;
    let power = 0;
    if (this.held.rotL) rotate -= 1;
    if (this.held.rotR) rotate += 1;
    if (this.held.powU) power += 1;
    if (this.held.powD) power -= 1;
    if (!rotate && !power) return;
    this.ensureAim();
    this.aim.angle += rotate * (this.held.fine ? 0.4 : 1.7) * dt;
    this.aim.power = clamp(this.aim.power + power * 0.85 * dt, 0.05, 1);
    this.aim.visible = true;
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["left", "right", "up", "down"]);
    for (const control of ["left", "right", "up", "down", "hint", "shoot"]) {
      const pressed = this.shell.consumePress(0, control);
      const down = this.shell.isControlDown(0, control);
      if (pressed) {
        this.actPad(control);
        if (repeatable.has(control)) this.padRepeat.set(control, 260);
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
        this.rotateAim(-0.06);
        break;
      case "right":
        this.rotateAim(0.06);
        break;
      case "up":
        this.adjustPower(0.05);
        break;
      case "down":
        this.adjustPower(-0.05);
        break;
      case "hint":
        this.useHint();
        break;
      case "shoot":
        this.fire();
        break;
      default:
        break;
    }
  }

  private ensureAim(): void {
    if (this.aim.init) return;
    const balls = this.balls();
    const cue = balls.find((ball) => ball.n === 0);
    if (!cue) return;
    let targets = balls.filter((ball) => inGroup(ball.n, groupOfSeat(this.online?.seat ?? 0)));
    if (!targets.length) targets = balls.filter((ball) => ball.n === 8);
    if (!targets.length) {
      this.aim.init = true;
      return;
    }
    let target = targets[0];
    let nearest = Infinity;
    for (const ball of targets) {
      const distance = (ball.x - cue.x) ** 2 + (ball.y - cue.y) ** 2;
      if (distance < nearest) {
        nearest = distance;
        target = ball;
      }
    }
    if (!target) return;
    this.aim.angle = Math.atan2(target.y - cue.y, target.x - cue.x);
    this.aim.init = true;
  }

  private rotateAim(delta: number): void {
    this.ensureAim();
    this.aim.angle += delta;
    this.aim.visible = true;
  }

  private adjustPower(delta: number): void {
    this.ensureAim();
    this.aim.power = clamp(this.aim.power + delta, 0.05, 1);
    this.aim.visible = true;
  }

  private fire(): void {
    if (!this.canAim()) return;
    this.ensureAim();
    this.aim.visible = false;
    if (this.online) {
      this.online.sendLocalInput({ angle: this.aim.angle, power: this.aim.power });
      this.updateHud();
      return;
    }
    if (this.session.shoot(Math.cos(this.aim.angle), Math.sin(this.aim.angle), this.aim.power, 0)) {
      this.updateHud();
    }
  }

  private useHint(): void {
    if (!this.canAim()) return;
    if (this.online) {
      const shot = findBestShot(this.balls(), groupOfSeat(this.online.seat));
      if (shot) this.aim = { angle: shot.angle, power: shot.power, visible: true, init: true };
      return;
    }
    const shot = this.session.hint();
    if (shot) {
      this.aim = { angle: shot.angle, power: shot.power, visible: true, init: true };
      this.updateHud();
    }
  }

  /* --------------------------------- panels --------------------------------- */

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen() && !this.shell.isDialogOpen("start")) return;
    this.session.markHelpSeen();
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help") || this.shell.isDialogOpen("start")) return;
    this.hooks.onCheats();
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    if (this.online) {
      this.updateOnlineHud();
      return;
    }
    const state = this.session.state;
    this.shell.setChip("level", this.session.endless ? `${state.level}+` : `${state.level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("group", groupLabel(groupOfSeat(0)));
    const balls = this.session.currentBalls;
    this.shell.setChip("left", String(balls.filter((ball) => inGroup(ball.n, groupOfSeat(0))).length));
    this.shell.setChip("fouls", `${state.fouls[0]}/${state.foulLimit || FOUL_MAX}`);
    this.shell.setChip("shots", `${state.shots[0]}/${state.shotLimit || "\u221e"}`);
    this.shell.setChip("best", this.session.bestLevel > 0 ? `Lv ${this.session.bestLevel}` : "0");
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("note", shorten(state.msg, 44));
  }

  private updateOnlineHud(): void {
    const online = this.online;
    if (!online) return;
    const state = online.state;
    const seat = online.seat;
    this.shell.setChip("level", "Online");
    this.shell.setChip("group", groupLabel(state.groups[seat]));
    this.shell.setChip("left", String(state.remaining[seat]));
    this.shell.setChip("fouls", `${state.fouls[seat]}/${FOUL_MAX}`);
    this.shell.setChip("shots", "\u2013");
    this.shell.setChip("best", "\u2013");
    this.shell.setChip("status", this.onlineStatusText());
    const note = state.reason || (state.turn === seat ? "Your turn" : "Opponent's turn");
    this.shell.setChip("note", shorten(note, 44));
  }

  private onlineStatusText(): string {
    const online = this.online;
    if (!online) return "";
    const state = online.state;
    if (state.over) return state.winner === online.seat ? "You win!" : "You lose";
    if (state.phase === "shooting") return "Balls moving";
    return state.turn === online.seat ? "Your turn" : "Opponent";
  }

  private statusText(): string {
    const state = this.session.state;
    if (state.winner !== null) return "Finished";
    if (state.phase === "shooting") return "Balls moving";
    if (state.mode === "bot" && state.turn === 1) return "Bot thinking";
    return "Your turn";
  }

  /* --------------------------------- result --------------------------------- */

  private handleEnd(result: PoolRoundResult): void {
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

  private showResult(result: PoolRoundResult): void {
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level clear!"
      : "Level failed";
    const parts = [`Level ${result.level} - ${result.name}.`];
    if (result.won) {
      parts.push(
        `Cleared with ${result.shots} shot${result.shots === 1 ? "" : "s"} and ${result.fouls} foul${result.fouls === 1 ? "" : "s"}.`,
      );
    } else if (result.reason) {
      parts.push(result.reason);
    }
    if (result.best) parts.push("New best level!");
    else if (result.assisted) parts.push("Hint or cheat used - best level not saved.");
    if (result.campaignComplete) parts.push("Endless levels are unlocked.");

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    actions.push({
      label: result.won ? "Replay" : "Try again",
      variant: result.won ? undefined : "primary",
      onClick: () => this.restartLevel(),
    });
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

function colorOf(n: number): number {
  const hex = BALL_COLORS[n] ?? "#f8fafc";
  return Number.parseInt(hex.slice(1), 16);
}

function shorten(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}\u2026`;
}
