/*
 * Phaser view for Bowling. Rules, physics, scoring and campaign state live in
 * logic.ts/session.ts; this file renders the lane in perspective and turns
 * pointer, keyboard and touch-pad input into rolls.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell, PadEvent } from "../../shell/GameShell";
import { BowlingAudio } from "./audio";
import {
  AIM_LIMIT,
  BALL_R,
  HEAD_Z,
  LANE_HALF,
  PIN_H,
  PIN_POS,
  PIN_R,
  SWEEP_MS,
  clamp,
  frameMarks,
  pinRadius,
  predictPath,
  scoreGame,
  type FrameScore,
  type GuidePath,
  type SimPin,
  type Vec2,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BowlingSession,
  type BowlingRoundResult,
  type CheatKey,
  type PendingRoll,
  type RollBanner,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x121116;

const INK = 0xf2efe9;
const SEAT_COLOR: readonly [number, number] = [0x8b93ff, 0xff8fa3];
const HUD_INTERVAL_MS = 150;
const RESULT_DELAY_MS = 700;
const CHARGE_PERIOD = 0.55;

type PinVisual = Pick<
  SimPin,
  "i" | "x" | "z" | "active" | "down" | "tilt" | "tx" | "tz" | "wob" | "ph"
>;

export interface BowlingSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BowlingScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BowlingSceneHooks;
  readonly session: BowlingSession;

  private laneGfx: Phaser.GameObjects.Graphics | null = null;
  private pinGfx: Phaser.GameObjects.Graphics | null = null;
  private ballGfx: Phaser.GameObjects.Graphics | null = null;
  private guideGfx: Phaser.GameObjects.Graphics | null = null;
  private scoreLayer: Phaser.GameObjects.Container | null = null;
  private bannerWord: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;

  private readonly audio: BowlingAudio;
  private offPad: (() => void) | null = null;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private bannerTimer: Phaser.Time.TimerEvent | null = null;
  private resultPending: BowlingRoundResult | null = null;
  private resultScheduled = false;

  private viewW = 1;
  private viewH = 1;
  private scoreH = 56;
  private laneH = 1;
  private cam = { cx: 0, horizon: 0, f: 1, camY: 130, camZ: -180 };

  private aimX = 0;
  private hook = 0;
  private steer = 0;
  private charging = false;
  private chargeTime = 0;
  private power = 0;
  private hintPower: number | null = null;
  private padVisible = false;
  private padRepeat = new Map<string, number>();
  private padSteerActive = false;
  private lastTurnKey = "";
  private hudAccumulator = 0;
  private lastScoreKey = "";
  private trail: Vec2[] = [];
  private sweepAt = 0;
  private guideCache: { key: string; path: GuidePath } = {
    key: "",
    path: { pts: [], hit: false, gutter: false },
  };
  private seenImpact = 0;
  private seenDown = 0;
  private seenGutter = false;

  constructor(shell: GameShell, hooks: BowlingSceneHooks) {
    super("bowling");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BowlingSession({
      onHud: () => this.updateHud(),
      onRollStart: () => this.handleRollStart(),
      onRollEnd: (pending) => this.handleRollEnd(pending),
      onBanner: (banner) => this.showBanner(banner),
      onGameEnd: (result) => this.handleGameEnd(result),
    });
    this.audio = new BowlingAudio(this.session.muted);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.laneGfx = this.add.graphics();
    this.pinGfx = this.add.graphics();
    this.ballGfx = this.add.graphics();
    this.guideGfx = this.add.graphics();
    this.scoreLayer = this.add.container(0, 0);
    this.bannerWord = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "26px", color: "#f2efe9", fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);
    this.bannerSub = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "10px", color: "#9b98a6", letterSpacing: 3 })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.offPad = this.shell.onPad((event) => this.onPadEvent(event));

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.scheduleAi();
    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.time.delayedCall(0, () => this.hooks.onHelp());
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      window.removeEventListener("blur", this.onBlur);
      this.offPad?.();
      this.offPad = null;
      this.clearAiTimer();
      this.bannerTimer?.remove(false);
      this.bannerTimer = null;
      this.audio.dispose();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    if (this.frozen()) {
      if (this.charging) this.cancelCharge();
    } else {
      if (this.charging) {
        this.chargeTime += dt;
        this.power = 1 - Math.abs(1 - ((this.chargeTime / CHARGE_PERIOD) % 2));
      }
      this.pollPad(delta);
      this.session.advance(dt);
      this.trackAudio();
      this.syncTurn();
    }
    this.renderLane();
    this.renderPins();
    this.renderBall();
    this.renderGuide();
    this.renderScoreboard();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
    this.scheduleAi();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.cancelCharge();
      this.clearAiTimer();
      this.scene.pause();
    } else {
      this.scene.resume();
      this.scheduleAi();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.cancelCharge();
    this.resetVisuals();
    this.session.restart();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.cancelCharge();
    this.resetVisuals();
    this.session.next();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  get cheats(): BowlingSession["cheats"] {
    return this.session.cheats;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.guideCache.key = "";
    if (key === "pocket" && on && this.session.canAct) this.aimX = 7;
    this.updateHud();
    return on;
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private canAct(): boolean {
    return this.session.canAct && !this.frozen();
  }

  private clearAiTimer(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private scheduleAi(): void {
    /* `time` is absent when the scene is constructed without a Phaser game (unit tests). */
    if (!this.time) return;
    const active = this.session.needsAi && !this.frozen();
    if (!active) {
      this.clearAiTimer();
      return;
    }
    if (this.aiTimer) return;
    this.aiTimer = this.time.delayedCall(950, () => {
      this.aiTimer = null;
      if (!this.session.needsAi || this.frozen()) {
        this.scheduleAi();
        return;
      }
      if (this.session.botRoll()) this.updateHud();
      this.scheduleAi();
    });
  }

  private resetVisuals(): void {
    this.trail = [];
    this.sweepAt = 0;
    this.guideCache.key = "";
    this.seenImpact = 0;
    this.seenDown = 0;
    this.seenGutter = false;
    this.hideBanner();
  }

  private resetAim(): void {
    this.aimX = this.session.cheats.pocket ? 7 : 0;
    this.hook = 0;
    this.steer = 0;
    this.hintPower = null;
    this.lastTurnKey = "";
  }

  private syncTurn(): void {
    const s = this.session.state;
    const key = `${s.frame}:${s.turn}:${s.pending ? s.pending.id : "idle"}:${s.phase}`;
    if (key === this.lastTurnKey) return;
    this.lastTurnKey = key;
    if (this.session.canAct && !this.charging) {
      this.aimX = this.session.cheats.pocket ? 7 : 0;
      this.hook = 0;
      this.steer = 0;
    }
  }

  /* --------------------------------- input ---------------------------------- */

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

  private readonly onBlur = (): void => {
    this.cancelCharge();
  };

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    this.audio.ensure();
    if (this.frozen() || pointer.rightButtonDown()) return;
    if (!this.session.canAct || pointer.y < this.scoreH) return;
    this.setAim(this.worldXAtFoul(pointer.x));
    if (!pointer.wasTouch) this.startCharge();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (this.session.simulating && this.session.pending?.by === 0 && !pointer.wasTouch) {
      this.pushSteer(((pointer.x - this.viewW / 2) / (this.viewW / 2)) * 0.85);
      return;
    }
    if (!this.session.canAct) return;
    if (pointer.isDown && pointer.wasTouch) this.setAim(this.worldXAtFoul(pointer.x));
    else if (!pointer.wasTouch && !this.charging) this.setAim(this.worldXAtFoul(pointer.x));
  }

  private onPointerUp(): void {
    this.releaseCharge();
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
    if (code === "KeyM") {
      event.preventDefault();
      this.toggleMute();
      return;
    }
    if (this.frozen()) return;
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyI") {
      event.preventDefault();
      this.useHint();
      return;
    }
    const state = this.session.state;
    if (code === "Space") {
      event.preventDefault();
      if (state.phase === "over") {
        this.restartLevel();
        return;
      }
      if (!event.repeat) this.startCharge();
      return;
    }
    if (code === "Enter" && state.phase === "over") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.charging) return;
    if (state.phase === "rolling") {
      if (code === "ArrowLeft") {
        event.preventDefault();
        this.pushSteer(clamp(this.steer - 0.2, -1, 1));
      } else if (code === "ArrowRight") {
        event.preventDefault();
        this.pushSteer(clamp(this.steer + 0.2, -1, 1));
      }
      return;
    }
    if (!this.session.canAct) return;
    if (code === "ArrowLeft") {
      event.preventDefault();
      this.setAim(this.aimX - 5);
    } else if (code === "ArrowRight") {
      event.preventDefault();
      this.setAim(this.aimX + 5);
    } else if (code === "KeyA") {
      this.hook = -1;
      this.updateHud();
    } else if (code === "KeyS") {
      this.hook = 0;
      this.updateHud();
    } else if (code === "KeyD") {
      this.hook = 1;
      this.updateHud();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "Space") this.releaseCharge();
  }

  private onPadEvent(event: PadEvent): void {
    if (event.seat !== 0 || event.control !== "bowl") return;
    if (event.pressed) {
      this.audio.ensure();
      this.startCharge();
    } else {
      this.releaseCharge();
    }
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["left", "right", "up", "down"]);
    for (const control of ["left", "right", "up", "down", "hint"]) {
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
    if (
      this.padSteerActive &&
      this.session.simulating &&
      !this.shell.isControlDown(0, "left") &&
      !this.shell.isControlDown(0, "right")
    ) {
      this.pushSteer(0);
      this.padSteerActive = false;
    }
  }

  private actPad(control: string): void {
    if (control === "hint") {
      this.useHint();
      return;
    }
    if (control === "left" || control === "right") {
      const direction = control === "left" ? -1 : 1;
      if (this.session.simulating) {
        this.pushSteer(clamp(this.steer + direction * 0.2, -1, 1));
        this.padSteerActive = true;
      } else if (this.session.canAct) {
        this.setAim(this.aimX + direction * 5);
      }
      return;
    }
    if (control === "up" || control === "down") {
      if (!this.session.canAct) return;
      const direction = control === "up" ? 1 : -1;
      this.hook = this.hook === direction ? 0 : direction;
      this.updateHud();
    }
  }

  /* ------------------------------ aim helpers ------------------------------- */

  private worldXAtFoul(px: number): number {
    return (px - this.cam.cx) / (this.cam.f / -this.cam.camZ);
  }

  private setAim(x: number): void {
    if (!this.canAct() || this.charging) return;
    this.aimX = clamp(x, -AIM_LIMIT, AIM_LIMIT);
    this.guideCache.key = "";
  }

  private pushSteer(value: number): void {
    const v = clamp(value, -1, 1);
    this.steer = v;
    this.session.pushSteer(v);
  }

  private startCharge(): void {
    if (!this.canAct() || this.charging) return;
    this.audio.ensure();
    this.audio.resume();
    this.charging = true;
    this.chargeTime = 0;
    this.power = 0;
  }

  private releaseCharge(): void {
    if (!this.charging) return;
    this.charging = false;
    const held = this.chargeTime;
    let power = held < 0.15 ? (this.hintPower ?? 0.85) : this.power;
    this.hintPower = null;
    if (this.session.cheats.power) power = 1;
    if (this.session.cheats.pocket) this.aimX = 7;
    this.power = 0;
    if (!this.canAct()) return;
    this.audio.click();
    const seed = (Math.random() * 0x7fffffff) | 0;
    if (
      this.session.roll({
        x0: this.aimX,
        hook: this.hook,
        power,
        seed,
        cheat: this.session.cheats.strike,
      })
    ) {
      this.updateHud();
    }
  }

  private cancelCharge(): void {
    this.charging = false;
    this.power = 0;
    this.chargeTime = 0;
  }

  private useHint(): void {
    if (this.frozen() || !this.session.canAct) return;
    const hint = this.session.hint();
    if (!hint) return;
    this.aimX = hint.x0;
    this.hook = hint.hook;
    this.hintPower = hint.power;
    this.guideCache.key = "";
    this.updateHud();
  }

  private toggleMute(): void {
    this.audio.ensure();
    const muted = this.session.toggleMuted();
    this.audio.setMuted(muted);
  }

  /* --------------------------------- panels --------------------------------- */

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.session.markHelpSeen();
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

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = Math.max(1, this.scale.width);
    const height = Math.max(1, this.scale.height);
    this.viewW = width;
    this.viewH = height;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usable = Math.max(160, height - padReserve);
    this.scoreH = clamp(usable * 0.13, 44, 64);
    this.laneH = usable - this.scoreH;
    this.cam = {
      cx: width / 2,
      horizon: this.scoreH + Math.max(30, this.laneH * 0.14),
      f: this.laneH * 1.02,
      camY: 130,
      camZ: -180,
    };
    this.bannerWord?.setPosition(width / 2, this.scoreH + this.laneH * 0.32);
    this.bannerSub?.setPosition(width / 2, this.scoreH + this.laneH * 0.32 + 34);
    this.lastScoreKey = "";
    this.guideCache.key = "";
  }

  private project(x: number, z: number, h = 0): { x: number; y: number; s: number } {
    const s = this.cam.f / (z - this.cam.camZ);
    return {
      x: this.cam.cx + x * s,
      y: this.cam.horizon + (this.cam.camY - h) * s,
      s,
    };
  }

  /* -------------------------------- rendering ------------------------------- */

  private renderLane(): void {
    const g = this.laneGfx;
    if (!g) return;
    g.clear();
    g.fillStyle(0x121116, 1);
    g.fillRect(0, 0, this.viewW, this.viewH);

    /* pit + surround */
    this.quad(g, -LANE_HALF - 28, -20, LANE_HALF + 28, -20, LANE_HALF + 28, 520, -LANE_HALF - 28, 520, 0x0b0a0e);
    /* approach */
    this.quad(g, -LANE_HALF, -20, LANE_HALF, -20, LANE_HALF, 0, -LANE_HALF, 0, 0xb3a284);
    /* lane: warm maple, oiled sheen toward the pins */
    const strips = 16;
    for (let i = 0; i < strips; i += 1) {
      const z0 = (510 * i) / strips;
      const z1 = (510 * (i + 1)) / strips;
      this.quad(
        g,
        -LANE_HALF,
        z0,
        LANE_HALF,
        z0,
        LANE_HALF,
        z1,
        -LANE_HALF,
        z1,
        lerpColor(0xcdbb98, 0xe6d9bd, (i + 1) / strips),
      );
    }
    for (let x = -80; x <= 80; x += 20) this.line3(g, x, 0, x, 505, 0x604a2c, 1, 0.1);
    /* pin deck tint + spots */
    this.quad(g, -LANE_HALF, 330, LANE_HALF, 330, LANE_HALF, 505, -LANE_HALF, 505, 0xfffcf4, 0.1);
    for (const spot of PIN_POS) {
      const p = this.project(spot.x, spot.z);
      g.fillStyle(0x604a2c, 0.16);
      g.fillCircle(p.x, p.y, Math.max(1, 2.4 * p.s));
    }
    /* gutters */
    this.quad(g, -LANE_HALF - 18, 0, -LANE_HALF, 0, -LANE_HALF, 505, -LANE_HALF - 18, 505, 0x141318);
    this.quad(g, LANE_HALF, 0, LANE_HALF + 18, 0, LANE_HALF + 18, 505, LANE_HALF, 505, 0x141318);
    /* range-finder arrows (7, in a V) + approach dots */
    for (let k = -3; k <= 3; k += 1) {
      const x = k * 20;
      const z = 128 + (3 - Math.abs(k)) * 14;
      const p = this.project(x, z);
      const s = Math.max(1.6, p.s);
      g.fillStyle(0x604a2c, 0.34);
      g.fillTriangle(p.x, p.y + 5 * s, p.x - 3.6 * s, p.y - 4 * s, p.x + 3.6 * s, p.y - 4 * s);
    }
    for (let k = -3; k <= 3; k += 1) {
      const p = this.project(k * 20, 46);
      g.fillStyle(0x604a2c, 0.28);
      g.fillCircle(p.x, p.y, Math.max(1, 1.7 * p.s));
    }
    /* foul line - glows while charging */
    this.line3(
      g,
      -LANE_HALF,
      0,
      LANE_HALF,
      0,
      this.charging ? 0x8b93ff : INK,
      this.charging ? 2 : 1.5,
      this.charging ? 0.35 + this.power * 0.5 : 0.35,
    );

    this.drawMeters(g);
  }

  private drawMeters(g: Phaser.GameObjects.Graphics): void {
    if (this.charging) {
      const w = Math.min(220, this.viewW * 0.5);
      const x = this.viewW / 2 - w / 2;
      const y = this.scoreH + this.laneH - 16;
      g.fillStyle(INK, 0.1);
      g.fillRoundedRect(x, y, w, 5, 2.5);
      g.fillStyle(0x8b93ff, 0.25);
      g.fillRoundedRect(x + w * 0.68, y, w * 0.24, 5, 2.5);
      const sweet = this.power >= 0.68 && this.power <= 0.92;
      g.fillStyle(sweet ? 0xe0e7ff : 0x8b93ff, 1);
      g.fillRoundedRect(x, y, Math.max(1, w * this.power), 5, 2.5);
    }
    if (this.session.state.phase === "rolling") {
      const tw = Math.min(150, this.viewW * 0.34);
      const cx = this.viewW / 2;
      const by = this.scoreH + this.laneH - 8;
      g.fillStyle(INK, 0.16);
      g.fillRect(cx - tw / 2, by, tw, 2);
      g.fillStyle(INK, 0.35);
      g.fillRect(cx - 0.5, by - 3, 1, 8);
      g.fillStyle(SEAT_COLOR[this.session.state.turn], 1);
      g.fillCircle(cx + (this.steer * tw) / 2, by + 1, 3.4);
    }
  }

  private renderPins(): void {
    const g = this.pinGfx;
    if (!g) return;
    g.clear();
    const sim = this.session.sim;
    const pending = this.session.pending;
    const pins: PinVisual[] = sim ? sim.pins : this.staticPins();
    const sweep =
      pending && pending.knocked !== null
        ? clamp((this.time.now - this.sweepAt - 140) / SWEEP_MS, 0, 1)
        : 0;
    const sorted = [...pins].sort((a, b) => b.z - a.z);
    for (const pin of sorted) {
      const alpha = pin.down ? 1 - sweep : 1;
      if (alpha <= 0) continue;
      this.drawPin(g, pin, alpha);
    }
  }

  private staticPins(): PinVisual[] {
    const s = this.session.state;
    const standing = s.pending ? s.pending.standing : s.standing[s.turn];
    return standing.map((index) => {
      const spot = PIN_POS[index] ?? { x: 0, z: HEAD_Z };
      return {
        i: index,
        x: spot.x,
        z: spot.z,
        active: true,
        down: false,
        tilt: 0,
        tx: 0,
        tz: 0,
        wob: 0,
        ph: 0,
      };
    });
  }

  private drawPin(g: Phaser.GameObjects.Graphics, pin: PinVisual, alpha: number): void {
    if (!pin.active) return;
    const lying = pin.down;
    const tilt = pin.tilt || 1;
    const ax = lying ? pin.tx || 0 : 0;
    const az = lying ? pin.tz || 0.2 : 0;
    const len = PIN_H * (lying ? tilt : 1);
    const h0 = lying ? PIN_R * 0.8 : 2;
    const h1 = lying ? PIN_R * 0.8 : PIN_H;
    const wob = lying ? 0 : pin.wob * Math.sin(this.time.now * 0.02 + pin.ph) * 5;

    const base = this.project(pin.x, pin.z, 0);
    g.fillStyle(0x000000, 0.3 * alpha);
    if (lying) {
      const mid = this.project(pin.x + ax * len * 0.5, pin.z + az * len * 0.5, 0);
      g.fillEllipse(
        mid.x,
        mid.y,
        Math.max(3, PIN_H * mid.s * 0.5),
        Math.max(1.5, 3 * mid.s),
      );
    } else {
      g.fillEllipse(
        base.x,
        base.y,
        Math.max(2, 6.6 * base.s * 2),
        Math.max(1, 2.4 * base.s * 2),
      );
    }

    const segments = 16;
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const c = this.project(
        pin.x + wob * t + ax * len * t,
        pin.z + az * len * t,
        h0 + (h1 - h0) * t,
      );
      const width = Math.max(0.7, pinRadius(t) * c.s);
      const band = (t > 0.64 && t < 0.71) || (t > 0.74 && t < 0.81);
      g.fillStyle(band ? 0xd84848 : 0xfaf7f0, alpha);
      g.fillCircle(c.x, c.y, width);
    }
  }

  private renderBall(): void {
    const g = this.ballGfx;
    if (!g) return;
    g.clear();
    const s = this.session;
    if (s.state.phase === "over") return;
    const sim = s.sim;
    if (sim) {
      this.drawBall(g, sim.ball.x, sim.ball.z, sim.ball.r, sim.ball.gutter, s.pending?.by ?? s.state.turn);
    } else if (s.canAct) {
      this.drawBall(g, this.aimX, 0, BALL_R, false, 0);
    } else {
      this.drawBall(g, 0, 0, BALL_R, false, s.state.turn);
    }
  }

  private drawBall(
    g: Phaser.GameObjects.Graphics,
    x: number,
    z: number,
    radius: number,
    gutter: boolean,
    seat: number,
  ): void {
    const h = gutter ? -4 : radius;
    const ground = this.project(x, z, 0);
    const center = this.project(x, z, h);
    const rad = Math.max(2, radius * center.s);
    g.fillStyle(0x000000, 0.34);
    g.fillEllipse(ground.x, ground.y, rad * 1.9, rad * 0.72);
    g.fillStyle(SEAT_COLOR[seat === 1 ? 1 : 0], 1);
    g.fillCircle(center.x, center.y, rad);
    g.fillStyle(0xffffff, 0.45);
    g.fillCircle(center.x - rad * 0.3, center.y - rad * 0.35, Math.max(1, rad * 0.28));
    g.fillStyle(0x0f172a, 0.55);
    for (const [dx, dy] of [
      [-0.28, -0.3],
      [0.05, -0.42],
      [0.28, -0.12],
    ] as const) {
      g.fillCircle(center.x + dx * rad, center.y + dy * rad, Math.max(0.8, rad * 0.09));
    }
  }

  private renderGuide(): void {
    const g = this.guideGfx;
    if (!g) return;
    g.clear();
    const s = this.session;
    if (s.state.phase === "rolling") {
      for (let i = 0; i < this.trail.length; i += 1) {
        const point = this.trail[i];
        if (!point) continue;
        const p = this.project(point.x, point.z, BALL_R * 0.6);
        g.fillStyle(SEAT_COLOR[0], (i / Math.max(1, this.trail.length)) * 0.3);
        g.fillCircle(p.x, p.y, Math.max(1, 2.4 * p.s));
      }
      return;
    }
    if (!s.canAct) return;
    if (s.cheats.guide) {
      const path = this.guidePath();
      if (!path) return;
      let previous = this.project(path.pts[0]?.x ?? 0, path.pts[0]?.z ?? 0);
      for (let i = 1; i < path.pts.length; i += 1) {
        const point = path.pts[i];
        if (!point) continue;
        const current = this.project(point.x, point.z);
        this.dashedLine(g, previous.x, previous.y, current.x, current.y, 0x8b93ff, 1.5, 5, 7);
        previous = current;
      }
      const end = path.pts[path.pts.length - 1];
      if (!end) return;
      const p = this.project(end.x, end.z);
      if (path.hit) {
        g.lineStyle(1.5, 0x8b93ff, 0.9);
        g.strokeCircle(p.x, p.y, Math.max(3, 5 * p.s));
      } else if (path.gutter) {
        const r = Math.max(3, 4 * p.s);
        g.lineStyle(1.5, 0x9b98a6, 0.8);
        g.lineBetween(p.x - r, p.y - r, p.x + r, p.y + r);
        g.lineBetween(p.x + r, p.y - r, p.x - r, p.y + r);
      }
      return;
    }
    const a = this.project(this.aimX, 4);
    const b = this.project(this.aimX, 78);
    g.lineStyle(1.5, INK, 0.22);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.fillStyle(INK, 0.3);
    g.fillTriangle(b.x, b.y - 4, b.x - 3.5, b.y + 3, b.x + 3.5, b.y + 3);
  }

  private guidePath(): GuidePath | null {
    const s = this.session;
    if (!s.canAct) return null;
    const standing = s.state.standing[0];
    const arena = s.arena();
    const power = this.charging ? this.power : (this.hintPower ?? 0.85);
    const key = `${this.aimX.toFixed(1)}|${this.hook}|${Math.round(power * 20)}|${standing.join(",")}|${arena.oil}:${arena.bite}`;
    if (this.guideCache.key === key) return this.guideCache.path;
    const path = predictPath({ x0: this.aimX, hook: this.hook, power, seed: 4242 }, standing, arena);
    this.guideCache = { key, path };
    return path;
  }

  private renderScoreboard(): void {
    const layer = this.scoreLayer;
    if (!layer) return;
    const s = this.session.state;
    const key = JSON.stringify([s.rolls, s.frame, s.turn, s.phase, s.names]);
    if (key === this.lastScoreKey) return;
    this.lastScoreKey = key;
    layer.removeAll(true);
    const nameW = clamp(this.viewW * 0.16, 44, 80);
    const totalW = clamp(this.viewW * 0.07, 24, 44);
    const frameW = Math.max(18, (this.viewW - nameW - totalW) / 10);
    const headerH = Math.min(14, this.scoreH * 0.22);
    const rowH = (this.scoreH - headerH) / 2;
    const headerStyle = this.textStyle(Math.min(8, headerH * 0.7), "#9b98a6");
    const rollSize = Math.min(9, rowH * 0.32);
    const cumSize = Math.min(10, rowH * 0.38);
    for (let f = 0; f < 10; f += 1) {
      layer.add(
        this.add
          .text(nameW + frameW * (f + 0.5), headerH / 2, String(f + 1), headerStyle)
          .setOrigin(0.5),
      );
    }
    layer.add(
      this.add
        .text(nameW + frameW * 10 + totalW / 2, headerH / 2, "TOT", headerStyle)
        .setOrigin(0.5),
    );
    for (let seat = 0; seat < 2; seat += 1) {
      const y = headerH + rowH * seat;
      const score = scoreGame(s.rolls[seat] ?? []);
      layer.add(
        this.add
          .text(3, y + rowH / 2, s.names[seat] ?? `P${seat + 1}`, this.textStyle(cumSize, "#f2efe9", true))
          .setOrigin(0, 0.5),
      );
      score.frames.forEach((frame: FrameScore, f: number) => {
        const x = nameW + frameW * f;
        const current = s.phase !== "over" && f === s.frame && seat === s.turn;
        if (current) {
          layer.add(
            this.add
              .rectangle(x + 1, y + 1, frameW - 2, rowH - 2, 0x8b93ff, 0.12)
              .setOrigin(0, 0),
          );
        }
        const marks = frameMarks(frame)
          .map((mark) => mark.t)
          .join(" ");
        layer.add(
          this.add
            .text(x + frameW - 3, y + 2, marks, this.textStyle(rollSize, "#cbd5e1"))
            .setOrigin(1, 0),
        );
        layer.add(
          this.add
            .text(
              x + frameW / 2,
              y + rowH - 1,
              frame.cum === null ? "" : String(frame.cum),
              this.textStyle(cumSize, "#f2efe9", true),
            )
            .setOrigin(0.5, 1),
        );
      });
      layer.add(
        this.add
          .text(
            nameW + frameW * 10 + totalW / 2,
            y + rowH / 2,
            String(score.total),
            this.textStyle(Math.min(11, rowH * 0.4), "#f2efe9", true),
          )
          .setOrigin(0.5),
      );
    }
  }

  private textStyle(size: number, color: string, bold = false): Phaser.Types.GameObjects.Text.TextStyle {
    return {
      fontFamily: "monospace",
      fontSize: `${Math.max(6, Math.round(size))}px`,
      color,
      fontStyle: bold ? "bold" : "normal",
    };
  }

  private quad(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    x3: number,
    z3: number,
    x4: number,
    z4: number,
    color: number,
    alpha = 1,
  ): void {
    const a = this.project(x1, z1);
    const b = this.project(x2, z2);
    const c = this.project(x3, z3);
    const d = this.project(x4, z4);
    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.lineTo(c.x, c.y);
    g.lineTo(d.x, d.y);
    g.closePath();
    g.fillPath();
  }

  private line3(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    color: number,
    width = 1,
    alpha = 1,
  ): void {
    const a = this.project(x1, z1);
    const b = this.project(x2, z2);
    g.lineStyle(width, color, alpha);
    g.lineBetween(a.x, a.y, b.x, b.y);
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

  /* -------------------------------- banners --------------------------------- */

  private showBanner(banner: RollBanner): void {
    const wordEl = this.bannerWord;
    const subEl = this.bannerSub;
    if (!wordEl || !subEl) return;
    let word = "";
    let sub = "";
    let tone = "";
    switch (banner.kind) {
      case "strike": {
        const streak = banner.streak;
        word = streak >= 4 ? `${streak} IN A ROW` : streak === 3 ? "TURKEY" : streak === 2 ? "DOUBLE" : "STRIKE";
        sub = "+10 + next two rolls";
        tone = "strike";
        this.audio.strike();
        this.burstConfetti(26);
        this.cameras.main.shake(140, 0.004);
        break;
      }
      case "spare":
        word = "SPARE";
        sub = "clean pickup";
        tone = "spare";
        this.audio.spare();
        this.burstConfetti(14);
        this.cameras.main.shake(100, 0.002);
        break;
      case "split":
        word = "SPLIT";
        sub = "tough leave";
        tone = "warn";
        break;
      case "gutter":
        word = "GUTTER";
        sub = "into the channel";
        break;
      case "miss":
        word = "MISS";
        sub = "no count";
        break;
      default:
        word = `${banner.count} PIN${banner.count === 1 ? "" : "S"}`;
        sub = "down";
        break;
    }
    wordEl.setText(word).setColor(tone === "strike" ? "#c7d2fe" : "#f2efe9");
    subEl
      .setText(sub)
      .setColor(
        tone === "strike"
          ? "#8b93ff"
          : tone === "spare"
            ? "#ff8fa3"
            : tone === "warn"
              ? "#fbbf24"
              : "#9b98a6",
      );
    this.tweens.killTweensOf([wordEl, subEl]);
    wordEl.setVisible(true).setAlpha(1).setScale(0.92);
    subEl.setVisible(true).setAlpha(1);
    this.tweens.add({ targets: wordEl, scaleX: 1, scaleY: 1, duration: 180, ease: "Back.Out" });
    this.bannerTimer?.remove(false);
    const hold = tone === "strike" ? 1400 : tone === "spare" ? 1150 : 900;
    this.bannerTimer = this.time.delayedCall(hold, () => {
      this.bannerTimer = null;
      this.tweens.add({
        targets: [wordEl, subEl],
        alpha: 0,
        duration: 260,
        onComplete: () => {
          wordEl.setVisible(false);
          subEl.setVisible(false);
        },
      });
    });
  }

  private hideBanner(): void {
    this.bannerTimer?.remove(false);
    this.bannerTimer = null;
    if (this.bannerWord) {
      this.tweens.killTweensOf(this.bannerWord);
      this.bannerWord.setVisible(false);
    }
    if (this.bannerSub) {
      this.tweens.killTweensOf(this.bannerSub);
      this.bannerSub.setVisible(false);
    }
  }

  private burstConfetti(count: number): void {
    const origin = this.project(0, HEAD_Z + 10, 26);
    const colors = [0x8b93ff, 0xf2efe9, 0xff8fa3, 0x9b98a6];
    for (let i = 0; i < count && i < 40; i += 1) {
      const color = colors[Math.floor(Math.random() * colors.length)] ?? 0x8b93ff;
      const rect = this.add.rectangle(
        origin.x + (Math.random() - 0.5) * 40,
        origin.y + (Math.random() - 0.5) * 12,
        2 + Math.random() * 3,
        3 + Math.random() * 4,
        color,
      );
      rect.setDepth(5);
      this.tweens.add({
        targets: rect,
        x: rect.x + (Math.random() - 0.5) * 200,
        y: rect.y + 120 + Math.random() * 120,
        angle: (Math.random() - 0.5) * 360,
        alpha: 0,
        duration: 700 + Math.random() * 500,
        ease: "Quad.In",
        onComplete: () => rect.destroy(),
      });
    }
  }

  /* --------------------------------- audio ---------------------------------- */

  private handleRollStart(): void {
    this.trail = [];
    this.sweepAt = 0;
    this.seenImpact = 0;
    this.seenDown = 0;
    this.seenGutter = false;
    this.audio.rollStart();
  }

  private handleRollEnd(_pending: PendingRoll): void {
    this.sweepAt = this.time.now;
    this.audio.rollStop();
  }

  private trackAudio(): void {
    const sim = this.session.sim;
    if (!sim) return;
    if (sim.impact > this.seenImpact) {
      this.audio.hit(clamp((sim.impact - this.seenImpact) / 650, 0.25, 1));
      this.seenImpact = sim.impact;
    }
    if (sim.downCount > this.seenDown) {
      this.audio.crash(sim.downCount - this.seenDown);
      this.seenDown = sim.downCount;
    }
    if (sim.ball.gutter && !this.seenGutter) {
      this.seenGutter = true;
      this.audio.gutter();
    }
    this.audio.rollUpdate(Math.hypot(sim.ball.vx, sim.ball.vz), sim.ball.gutter);
    if (sim.ball.active && sim.steps % 2 === 0) {
      this.trail.push({ x: sim.ball.x, z: sim.ball.z });
      if (this.trail.length > 22) this.trail.shift();
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const s = this.session.state;
    const level = this.session.currentLevel;
    this.shell.setChip(
      "level",
      this.session.endless ? `${this.session.levelIndex}+` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("target", String(level.target));
    this.shell.setChip("frame", `${Math.min(s.frame + 1, 10)}/10`);
    this.shell.setChip("turn", this.statusText());
    this.shell.setChip("you", String(scoreGame(s.rolls[0]).total));
    this.shell.setChip("bot", String(scoreGame(s.rolls[1]).total));
    const sim = this.session.sim;
    const standing = sim
      ? sim.pins.filter((pin) => pin.active && !pin.down).length
      : s.pending
        ? s.pending.standing.length
        : s.standing[s.turn].length;
    this.shell.setChip("pins", String(Math.max(0, standing)));
    this.shell.setChip("best", this.session.bestScore > 0 ? String(this.session.bestScore) : "\u2013");
  }

  private statusText(): string {
    const s = this.session.state;
    if (s.phase === "over") return "Game over";
    if (s.pending) return `${s.names[s.pending.by] ?? "Player"} rolls`;
    if (s.turn === 0) return "Your turn";
    return "Bot to bowl";
  }

  /* --------------------------------- result --------------------------------- */

  private handleGameEnd(result: BowlingRoundResult): void {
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

  private showResult(result: BowlingRoundResult): void {
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level cleared!"
      : "Level failed";
    const parts = [
      `Level ${result.level} - ${result.name}.`,
      `You ${result.score} - ${result.botScore} Bot (target ${result.target}).`,
    ];
    if (result.best) parts.push("New best score!");
    else if (result.assisted) parts.push("Hint or cheat used - best score not saved.");
    if (result.campaignComplete) parts.push("Endless levels are unlocked.");
    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

function lerpColor(from: number, to: number, t: number): number {
  const fr = (from >> 16) & 0xff;
  const fg = (from >> 8) & 0xff;
  const fb = from & 0xff;
  const tr = (to >> 16) & 0xff;
  const tg = (to >> 8) & 0xff;
  const tb = to & 0xff;
  const r = Math.round(fr + (tr - fr) * t);
  const g = Math.round(fg + (tg - fg) * t);
  const b = Math.round(fb + (tb - fb) * t);
  return (r << 16) | (g << 8) | b;
}
